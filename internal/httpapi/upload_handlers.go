package httpapi

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strings"
	"time"

	"github.com/banguncode/golive/internal/auth"
)

var avatarName = regexp.MustCompile(`^[a-f0-9]{32}\.(png|jpg|gif|webp)$`)

func randHex(n int) string {
	b := make([]byte, n)
	_, _ = rand.Read(b)
	return hex.EncodeToString(b)
}

func (s *Server) handleAvatarUpload(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, 5<<20+4096)
	if err := r.ParseMultipartForm(1 << 20); err != nil {
		s.fail(w, http.StatusRequestEntityTooLarge, "avatar must be smaller than 5 MB")
		return
	}
	file, _, err := r.FormFile("avatar")
	if err != nil {
		s.fail(w, http.StatusBadRequest, "avatar file is required")
		return
	}
	defer file.Close()
	head := make([]byte, 512)
	n, _ := io.ReadFull(file, head)
	ext := map[string]string{"image/png": "png", "image/jpeg": "jpg", "image/gif": "gif", "image/webp": "webp"}[http.DetectContentType(head[:n])]
	if ext == "" {
		s.fail(w, http.StatusUnsupportedMediaType, "only png, jpeg, gif and webp images are allowed")
		return
	}
	if _, err := file.Seek(0, io.SeekStart); err != nil {
		s.serverErr(w, err)
		return
	}
	dir := filepath.Join(s.cfg.UploadDir, "avatars")
	if err := os.MkdirAll(dir, 0o750); err != nil {
		s.serverErr(w, err)
		return
	}
	name := randHex(16) + "." + ext
	out, err := os.OpenFile(filepath.Join(dir, name), os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o640)
	if err != nil {
		s.serverErr(w, err)
		return
	}
	if _, err := io.Copy(out, io.LimitReader(file, 5<<20)); err != nil {
		out.Close()
		s.serverErr(w, err)
		return
	}
	out.Close()
	u := auth.User(r)
	old := u.AvatarPath
	if err := s.st.UpdateAvatar(r.Context(), u.ID, name); err != nil {
		s.serverErr(w, err)
		return
	}
	if old != "" && avatarName.MatchString(old) {
		_ = os.Remove(filepath.Join(dir, old))
	}
	u.AvatarPath = name
	s.json(w, http.StatusOK, map[string]any{"user": viewOf(u)})
}

func (s *Server) handleAvatar(w http.ResponseWriter, r *http.Request) {
	name := r.PathValue("file")
	if !avatarName.MatchString(name) {
		http.NotFound(w, r)
		return
	}
	w.Header().Set("Cache-Control", "public, max-age=86400")
	http.ServeFile(w, r, filepath.Join(s.cfg.UploadDir, "avatars", name))
}

var audioExt = map[string]bool{".mp3": true, ".wav": true, ".m4a": true, ".aac": true, ".ogg": true, ".flac": true}
var unsafeName = regexp.MustCompile(`[^a-zA-Z0-9._-]+`)

type bgmItem struct {
	Name  string `json:"name"`
	Label string `json:"label"`
	Size  int64  `json:"size"`
}

func (s *Server) bgmDir() string { return filepath.Join(s.cfg.UploadDir, "bgm") }

func (s *Server) handleBGMList(w http.ResponseWriter, r *http.Request) {
	entries, _ := os.ReadDir(s.bgmDir())
	prefix := auth.User(r).ID + "_"
	items := []bgmItem{}
	for _, e := range entries {
		if e.IsDir() || !strings.HasPrefix(e.Name(), prefix) {
			continue
		}
		info, err := e.Info()
		if err != nil {
			continue
		}
		parts := strings.SplitN(strings.TrimPrefix(e.Name(), prefix), "_", 2)
		label := e.Name()
		if len(parts) == 2 {
			label = parts[1]
		}
		items = append(items, bgmItem{Name: e.Name(), Label: label, Size: info.Size()})
	}
	s.json(w, http.StatusOK, map[string]any{"files": items})
}

func (s *Server) handleBGMUpload(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, s.cfg.MaxUploadBytes+4096)
	if err := r.ParseMultipartForm(1 << 20); err != nil {
		s.fail(w, http.StatusRequestEntityTooLarge, "audio file is too large")
		return
	}
	file, hdr, err := r.FormFile("audio")
	if err != nil {
		s.fail(w, http.StatusBadRequest, "audio file is required")
		return
	}
	defer file.Close()
	ext := strings.ToLower(filepath.Ext(hdr.Filename))
	if !audioExt[ext] {
		s.fail(w, http.StatusUnsupportedMediaType, "allowed formats: mp3, wav, m4a, aac, ogg, flac")
		return
	}
	if err := os.MkdirAll(s.bgmDir(), 0o750); err != nil {
		s.serverErr(w, err)
		return
	}
	base := unsafeName.ReplaceAllString(strings.TrimSuffix(filepath.Base(hdr.Filename), ext), "-")
	if len(base) > 40 {
		base = base[:40]
	}
	name := auth.User(r).ID + "_" + randHex(4) + "_" + base + ext
	path := filepath.Join(s.bgmDir(), name)
	out, err := os.OpenFile(path, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o640)
	if err != nil {
		s.serverErr(w, err)
		return
	}
	_, cerr := io.Copy(out, io.LimitReader(file, s.cfg.MaxUploadBytes))
	out.Close()
	if cerr != nil || !s.hasAudio(r.Context(), path) {
		_ = os.Remove(path)
		s.fail(w, http.StatusUnprocessableEntity, "file is not a readable audio track")
		return
	}
	info, _ := os.Stat(path)
	s.audit(r, "bgm.upload", name)
	s.json(w, http.StatusCreated, bgmItem{Name: name, Label: base + ext, Size: info.Size()})
}

func (s *Server) hasAudio(ctx context.Context, path string) bool {
	ctx, cancel := context.WithTimeout(ctx, 15*time.Second)
	defer cancel()
	out, err := exec.CommandContext(ctx, s.cfg.FFprobePath, "-v", "error", "-protocol_whitelist", "file",
		"-select_streams", "a:0", "-show_entries", "stream=codec_type", "-of", "csv=p=0", path).Output()
	return err == nil && strings.Contains(string(out), "audio")
}

func (s *Server) handleBGMDelete(w http.ResponseWriter, r *http.Request) {
	name := filepath.Base(r.PathValue("name"))
	if !strings.HasPrefix(name, auth.User(r).ID+"_") {
		s.fail(w, http.StatusNotFound, "file not found")
		return
	}
	if err := os.Remove(filepath.Join(s.bgmDir(), name)); err != nil {
		if errors.Is(err, os.ErrNotExist) {
			s.fail(w, http.StatusNotFound, "file not found")
			return
		}
		s.serverErr(w, err)
		return
	}
	s.audit(r, "bgm.delete", name)
	s.json(w, http.StatusOK, map[string]bool{"ok": true})
}
