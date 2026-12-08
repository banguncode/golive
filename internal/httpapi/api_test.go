package httpapi_test

import (
	"bytes"
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	_ "github.com/jackc/pgx/v5/stdlib"

	"github.com/banguncode/golive/internal/auth"
	"github.com/banguncode/golive/internal/config"
	"github.com/banguncode/golive/internal/httpapi"
	"github.com/banguncode/golive/internal/relay"
	"github.com/banguncode/golive/internal/secret"
	"github.com/banguncode/golive/internal/store"
)

type env struct {
	t      *testing.T
	srv    *httptest.Server
	client *http.Client
	csrf   string
	mgr    *relay.Manager
}

func newEnv(t *testing.T) *env {
	t.Helper()
	baseDSN := os.Getenv("GOLIVE_TEST_DATABASE_URL")
	if baseDSN == "" {
		baseDSN = "postgres://golive:golive@127.0.0.1:5432/golive?sslmode=disable"
	}
	adminDB, err := sql.Open("pgx", baseDSN)
	if err != nil {
		t.Skipf("postgres unavailable: %v", err)
	}
	pingCtx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	if err := adminDB.PingContext(pingCtx); err != nil {
		adminDB.Close()
		t.Skipf("postgres unavailable: %v", err)
	}
	schema := "test_" + strings.ReplaceAll(uuid.NewString(), "-", "")[:16]
	if _, err := adminDB.Exec(fmt.Sprintf(`CREATE SCHEMA "%s"`, schema)); err != nil {
		adminDB.Close()
		t.Fatalf("create test schema: %v", err)
	}
	u, err := url.Parse(baseDSN)
	if err != nil {
		t.Fatal(err)
	}
	q := u.Query()
	q.Set("search_path", schema)
	u.RawQuery = q.Encode()

	dir := t.TempDir()
	cfg := &config.Config{
		Addr: ":0", Env: "test", DataDir: dir, DatabaseURL: u.String(),
		UploadDir: filepath.Join(dir, "up"), LoopbackDir: filepath.Join(dir, "lb"),
		SecretKey: bytes.Repeat([]byte{7}, 32), SessionTTL: time.Hour, FFmpegPath: "ffmpeg", FFprobePath: "ffprobe",
		MaxConcurrent: 4, AllowPrivateNets: true, LogRetention: time.Hour, MaxUploadBytes: 1 << 20,
	}
	st, err := store.Open(cfg.DatabaseURL)
	if err != nil {
		_, _ = adminDB.Exec(fmt.Sprintf(`DROP SCHEMA IF EXISTS "%s" CASCADE`, schema))
		adminDB.Close()
		t.Fatal(err)
	}
	box, _ := secret.New(cfg.SecretKey)
	hub := relay.NewHub()
	log := slog.New(slog.NewTextHandler(io.Discard, nil))
	mgr := relay.NewManager(cfg, st, box, hub, log)
	api := httpapi.New(httpapi.Deps{Config: cfg, Store: st, Auth: auth.New(st, cfg.SessionTTL, false, false),
		Box: box, Relay: mgr, Hub: hub, Logger: log, Version: "test"})
	srv := httptest.NewServer(api.Handler())
	jar, _ := cookiejar.New(nil)
	t.Cleanup(func() {
		ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		mgr.Shutdown(ctx)
		srv.Close()
		st.Close()
		_, _ = adminDB.Exec(fmt.Sprintf(`DROP SCHEMA IF EXISTS "%s" CASCADE`, schema))
		adminDB.Close()
	})
	return &env{t: t, srv: srv, client: &http.Client{Jar: jar}, mgr: mgr}
}

func (e *env) do(method, path string, body any) (int, map[string]any) {
	e.t.Helper()
	var rd io.Reader
	if body != nil {
		b, _ := json.Marshal(body)
		rd = bytes.NewReader(b)
	}
	req, _ := http.NewRequest(method, e.srv.URL+path, rd)
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	if e.csrf != "" {
		req.Header.Set(auth.CSRFHeader, e.csrf)
	}
	resp, err := e.client.Do(req)
	if err != nil {
		e.t.Fatal(err)
	}
	defer resp.Body.Close()
	var out map[string]any
	_ = json.NewDecoder(resp.Body).Decode(&out)
	return resp.StatusCode, out
}

func (e *env) setup() {
	e.t.Helper()
	code, out := e.do("POST", "/api/setup", map[string]string{"username": "admin", "password": "StrongPass123"})
	if code != 201 {
		e.t.Fatalf("setup: %d %v", code, out)
	}
	e.csrf = out["csrfToken"].(string)
}

func TestSetupLoginFlow(t *testing.T) {
	e := newEnv(t)
	if code, out := e.do("GET", "/api/setup/status", nil); code != 200 || out["needsSetup"] != true {
		t.Fatalf("status: %d %v", code, out)
	}
	if code, _ := e.do("GET", "/api/streams", nil); code != 401 {
		t.Fatalf("unauthenticated must be 401, got %d", code)
	}
	if code, _ := e.do("POST", "/api/setup", map[string]string{"username": "admin", "password": "weak"}); code != 422 {
		t.Fatalf("weak password must be rejected, got %d", code)
	}
	e.setup()
	if code, _ := e.do("POST", "/api/setup", map[string]string{"username": "x2", "password": "StrongPass123"}); code != 409 {
		t.Fatalf("second setup must conflict, got %d", code)
	}
	if code, _ := e.do("GET", "/api/streams", nil); code != 200 {
		t.Fatalf("authenticated list: %d", code)
	}
	saved := e.csrf
	e.csrf = ""
	if code, _ := e.do("POST", "/api/streams", map[string]string{"title": "x"}); code != 403 {
		t.Fatalf("missing csrf must be 403, got %d", code)
	}
	e.csrf = saved
	if code, _ := e.do("POST", "/api/auth/logout", nil); code != 200 {
		t.Fatal("logout failed")
	}
	if code, _ := e.do("GET", "/api/streams", nil); code != 401 {
		t.Fatal("session must be gone after logout")
	}
	if code, _ := e.do("POST", "/api/auth/login", map[string]string{"username": "admin", "password": "wrong"}); code != 401 {
		t.Fatal("wrong password must be 401")
	}
	code, out := e.do("POST", "/api/auth/login", map[string]string{"username": "ADMIN", "password": "StrongPass123"})
	if code != 200 {
		t.Fatalf("login: %d %v", code, out)
	}
}

func TestLoginLockout(t *testing.T) {
	e := newEnv(t)
	e.setup()
	e.do("POST", "/api/auth/logout", nil)
	for range 5 {
		e.do("POST", "/api/auth/login", map[string]string{"username": "admin", "password": "nope"})
	}
	if code, _ := e.do("POST", "/api/auth/login", map[string]string{"username": "admin", "password": "StrongPass123"}); code != 429 {
		t.Fatalf("expected lockout 429, got %d", code)
	}
}

func TestStreamCRUDAndKeyMasking(t *testing.T) {
	e := newEnv(t)
	e.setup()
	body := map[string]any{
		"title": "Test", "sourceUrl": "https://example.com/live.m3u8", "platform": "youtube",
		"streamKey": "abcd-efgh-ijkl-mnop", "resolution": "1280x720",
	}
	code, out := e.do("POST", "/api/streams", body)
	if code != 201 {
		t.Fatalf("create: %d %v", code, out)
	}
	if out["keyHint"] != "****mnop" || out["hasKey"] != true {
		t.Fatalf("key must be masked: %v", out)
	}
	if strings.Contains(toJSON(out), "abcd-efgh") {
		t.Fatal("plain key leaked in response")
	}
	id := out["id"].(string)
	body["title"] = "Renamed"
	body["streamKey"] = ""
	if code, out = e.do("PUT", "/api/streams/"+id, body); code != 200 || out["keyHint"] != "****mnop" {
		t.Fatalf("update must keep key: %d %v", code, out)
	}
	if code, _ = e.do("POST", "/api/streams", map[string]any{"title": "x", "sourceUrl": "https://e.com/x.m3u8", "platform": "youtube"}); code != 422 {
		t.Fatalf("rtmp without key must be 422, got %d", code)
	}
	if code, _ = e.do("DELETE", "/api/streams/"+id, nil); code != 200 {
		t.Fatalf("delete: %d", code)
	}
	if code, _ = e.do("GET", "/api/streams/"+id, nil); code != 404 {
		t.Fatalf("deleted stream must be 404, got %d", code)
	}
}

func TestStreamIsolationBetweenUsers(t *testing.T) {
	e := newEnv(t)
	e.setup()
	code, out := e.do("POST", "/api/streams", map[string]any{
		"title": "Mine", "sourceUrl": "https://example.com/a.m3u8", "platform": "youtube", "streamKey": "k1234567"})
	if code != 201 {
		t.Fatal(code, out)
	}
	id := out["id"].(string)
	if code, _ = e.do("POST", "/api/admin/users", map[string]string{"username": "bob", "password": "BobPassw0rd1"}); code != 201 {
		t.Fatalf("create user: %d", code)
	}
	e.do("POST", "/api/auth/logout", nil)
	code, out = e.do("POST", "/api/auth/login", map[string]string{"username": "bob", "password": "BobPassw0rd1"})
	if code != 200 {
		t.Fatal("bob login", code)
	}
	e.csrf = out["csrfToken"].(string)
	for _, c := range []struct{ m, p string }{{"GET", "/api/streams/" + id}, {"DELETE", "/api/streams/" + id}, {"POST", "/api/streams/" + id + "/start"}} {
		if code, _ := e.do(c.m, c.p, nil); code != 404 {
			t.Errorf("%s %s must be 404 for other user, got %d", c.m, c.p, code)
		}
	}
	if code, _ := e.do("GET", "/api/admin/users", nil); code != 403 {
		t.Fatalf("non admin must be 403, got %d", code)
	}
}

func TestSourceValidationBlocksPrivateWhenConfigured(t *testing.T) {
	e := newEnv(t)
	e.setup()
	code, _ := e.do("POST", "/api/tools/probe", map[string]any{"url": "file:///etc/passwd"})
	if code != 422 {
		t.Fatalf("file scheme must be rejected, got %d", code)
	}
}

func TestLoopbackEndToEnd(t *testing.T) {
	if _, err := exec.LookPath("ffmpeg"); err != nil {
		t.Skip("ffmpeg not installed")
	}
	srcDir := t.TempDir()
	gen := exec.Command("ffmpeg", "-hide_banner", "-loglevel", "error", "-f", "lavfi", "-i", "testsrc=size=320x240:rate=15",
		"-f", "lavfi", "-i", "sine=frequency=440", "-t", "6", "-c:v", "libx264", "-preset", "ultrafast", "-g", "15", "-keyint_min", "15", "-pix_fmt", "yuv420p",
		"-c:a", "aac", "-f", "hls", "-hls_time", "2", "-hls_playlist_type", "vod", filepath.Join(srcDir, "index.m3u8"))
	if out, err := gen.CombinedOutput(); err != nil {
		t.Skipf("cannot generate fixture: %v %s", err, out)
	}
	files := httptest.NewServer(http.FileServer(http.Dir(srcDir)))
	defer files.Close()

	e := newEnv(t)
	e.setup()

	code, out := e.do("POST", "/api/tools/probe", map[string]any{"url": files.URL + "/index.m3u8", "sampleSeconds": 2})
	if code != 200 {
		t.Fatalf("probe: %d %v", code, out)
	}
	res := out["result"].(map[string]any)
	if res["reachable"] != true || len(res["streams"].([]any)) < 2 {
		t.Fatalf("probe result: %v", res)
	}

	code, out = e.do("POST", "/api/tools/loopback", map[string]any{"url": files.URL + "/index.m3u8"})
	if code != 202 {
		t.Fatalf("loopback: %d %v", code, out)
	}
	id := out["id"].(string)
	playlist := e.srv.URL + out["playlist"].(string)
	deadline := time.Now().Add(20 * time.Second)
	var body string
	var lastLogs []relay.LogLine
	for time.Now().Before(deadline) {
		if l, ok := e.mgr.Logs(id); ok {
			lastLogs = l
		}
		resp, err := e.client.Get(playlist)
		if err == nil && resp.StatusCode == 200 {
			b, _ := io.ReadAll(resp.Body)
			resp.Body.Close()
			body = string(b)
			if strings.Contains(body, ".ts") {
				break
			}
		} else if resp != nil {
			b, _ := io.ReadAll(resp.Body)
			body = "status " + resp.Status + " " + string(b)
			resp.Body.Close()
		}
		time.Sleep(300 * time.Millisecond)
	}
	if !strings.Contains(body, "#EXTM3U") || !strings.Contains(body, "seg_") {
		logs := lastLogs
		t.Fatalf("loopback playlist not produced: %q logs=%+v", body, logs)
	}
	if code, _ = e.do("DELETE", "/api/tools/loopback/"+id, nil); code != 200 {
		t.Fatalf("stop loopback: %d", code)
	}
}

func TestRelayToHLSPutEndToEnd(t *testing.T) {
	if _, err := exec.LookPath("ffmpeg"); err != nil {
		t.Skip("ffmpeg not installed")
	}
	srcDir := t.TempDir()
	gen := exec.Command("ffmpeg", "-hide_banner", "-loglevel", "error", "-f", "lavfi", "-i", "testsrc=size=320x240:rate=15",
		"-f", "lavfi", "-i", "sine=frequency=440", "-t", "8", "-c:v", "libx264", "-preset", "ultrafast", "-g", "15", "-keyint_min", "15", "-pix_fmt", "yuv420p",
		"-c:a", "aac", "-f", "hls", "-hls_time", "2", "-hls_playlist_type", "vod", filepath.Join(srcDir, "index.m3u8"))
	if out, err := gen.CombinedOutput(); err != nil {
		t.Skipf("cannot generate fixture: %v %s", err, out)
	}
	files := httptest.NewServer(http.FileServer(http.Dir(srcDir)))
	defer files.Close()

	puts := make(chan string, 64)
	sink := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method == http.MethodPut {
			io.Copy(io.Discard, r.Body)
			select {
			case puts <- r.URL.Path:
			default:
			}
		}
		w.WriteHeader(http.StatusOK)
	}))
	defer sink.Close()

	e := newEnv(t)
	e.setup()
	code, out := e.do("POST", "/api/streams", map[string]any{
		"title": "HLS relay", "sourceUrl": files.URL + "/index.m3u8", "platform": "custom",
		"outputProtocol": "hls", "destinationUrl": sink.URL + "/ingest/", "streamKey": "index.m3u8",
		"resolution": "original", "autoRestart": false, "loopback": true,
	})
	if code != 201 {
		t.Fatalf("create: %d %v", code, out)
	}
	id := out["id"].(string)
	if code, out = e.do("POST", "/api/streams/"+id+"/start", nil); code != 202 {
		t.Fatalf("start: %d %v", code, out)
	}
	select {
	case p := <-puts:
		if !strings.HasPrefix(p, "/ingest/") {
			t.Fatalf("unexpected put path %s", p)
		}
	case <-time.After(25 * time.Second):
		_, logs := e.do("GET", "/api/streams/"+id+"/logs", nil)
		t.Fatalf("no PUT received: %v", logs)
	}
	code, out = e.do("GET", "/api/streams/"+id+"/telemetry", nil)
	if code != 200 {
		t.Fatalf("telemetry: %d", code)
	}
	if code, _ = e.do("POST", "/api/streams/"+id+"/stop", nil); code != 200 {
		t.Fatalf("stop: %d", code)
	}
	code, out = e.do("GET", "/api/history", nil)
	if code != 200 || out["total"].(float64) < 1 {
		t.Fatalf("history not recorded: %v", out)
	}
}

func toJSON(v any) string {
	b, _ := json.Marshal(v)
	return string(b)
}
