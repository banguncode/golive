package media

import (
	"context"
	"slices"
	"strings"
	"testing"
)

func TestParseSource(t *testing.T) {
	cases := []struct {
		name, url, hint, want string
		wantErr               bool
	}{
		{"hls", "https://example.com/live/index.m3u8", "", TypeHLS, false},
		{"flv", "http://example.com/live/stream.flv?token=a", "", TypeFLV, false},
		{"rtmp", "rtmp://example.com/live/key", "", TypeRTMP, false},
		{"rtmps", "rtmps://example.com/live/key", "", TypeRTMP, false},
		{"srt", "srt://example.com:9000?streamid=a", "", TypeSRT, false},
		{"hint for extensionless", "https://example.com/playlist", "hls", TypeHLS, false},
		{"unknown scheme", "ftp://example.com/a.m3u8", "", "", true},
		{"file scheme", "file:///etc/passwd", "", "", true},
		{"no hint extensionless", "https://example.com/watch", "", "", true},
		{"mismatched hint", "https://example.com/a.m3u8", "flv", "", true},
		{"whitespace", "https://example.com/a b.m3u8", "", "", true},
		{"empty", "", "", "", true},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			src, err := ParseSource(context.Background(), c.url, c.hint, true)
			if (err != nil) != c.wantErr {
				t.Fatalf("err = %v, wantErr %v", err, c.wantErr)
			}
			if err == nil && src.Type != c.want {
				t.Fatalf("type = %s, want %s", src.Type, c.want)
			}
		})
	}
}

func TestParseSourceBlocksPrivate(t *testing.T) {
	for _, u := range []string{"http://127.0.0.1/a.m3u8", "http://10.0.0.5/a.m3u8", "rtmp://192.168.1.2/live/x", "http://169.254.169.254/a.flv"} {
		if _, err := ParseSource(context.Background(), u, "", false); err == nil {
			t.Errorf("expected rejection for %s", u)
		}
	}
}

func TestParseDestination(t *testing.T) {
	ok := []struct{ url, proto string }{
		{"rtmp://a.example.com/live/key", "rtmp"},
		{"rtmps://a.example.com/live/key", "rtmp"},
		{"https://a.example.com/up/index.m3u8", "hls"},
		{"srt://a.example.com:9000", "srt"},
	}
	for _, c := range ok {
		if _, err := ParseDestination(c.url, c.proto); err != nil {
			t.Errorf("%s: %v", c.url, err)
		}
	}
	bad := []struct{ url, proto string }{
		{"http://a.example.com/x", "rtmp"},
		{"rtmp://a.example.com/x|y", "rtmp"},
		{"rtmp://a.example.com/[x]", "rtmp"},
		{"srt://a.example.com", "hls"},
		{"rtmp://a.example.com/x", "bogus"},
	}
	for _, c := range bad {
		if _, err := ParseDestination(c.url, c.proto); err == nil {
			t.Errorf("expected error for %s as %s", c.url, c.proto)
		}
	}
}

func baseJob() Job {
	return Job{
		SourceURL: "https://example.com/live.m3u8", SourceType: TypeHLS,
		DestinationURL: "rtmp://a.example.com/live/key", OutputProtocol: "rtmp",
		Resolution: "1280x720", Orientation: "landscape", FPS: 30, VideoBitrate: "2500k",
		AudioBitrate: "128k", VideoCodec: "libx264", AudioCodec: "aac", Preset: "veryfast", BGMVolume: 1,
	}
}

func TestArgsEncode(t *testing.T) {
	j := baseJob()
	a, err := j.Args()
	if err != nil {
		t.Fatal(err)
	}
	joined := strings.Join(a, " ")
	for _, want := range []string{"-c:v libx264", "-s 1280x720", "-r 30", "-b:v 2500k", "-f flv", "-protocol_whitelist"} {
		if !strings.Contains(joined, want) {
			t.Errorf("missing %q in %s", want, joined)
		}
	}
	if a[len(a)-1] != j.DestinationURL {
		t.Errorf("destination must be last argument, got %s", a[len(a)-1])
	}
}

func TestArgsPortraitSwapsSize(t *testing.T) {
	j := baseJob()
	j.Orientation = "portrait"
	a, _ := j.Args()
	if !slices.Contains(a, "720x1280") {
		t.Fatalf("expected swapped size in %v", a)
	}
}

func TestArgsPassthrough(t *testing.T) {
	j := baseJob()
	j.Resolution = "original"
	a, err := j.Args()
	if err != nil {
		t.Fatal(err)
	}
	joined := strings.Join(a, " ")
	if !strings.Contains(joined, "-c:v copy") || !strings.Contains(joined, "-c:a copy") {
		t.Fatalf("expected copy codecs: %s", joined)
	}
	if strings.Contains(joined, "libx264") {
		t.Fatalf("passthrough must not encode: %s", joined)
	}
}

func TestArgsBGMAndLoopback(t *testing.T) {
	j := baseJob()
	j.BGMPath, j.BGMVolume, j.LoopbackDir = "/tmp/a.mp3", 0.5, "/tmp/lb"
	a, err := j.Args()
	if err != nil {
		t.Fatal(err)
	}
	joined := strings.Join(a, " ")
	if !strings.Contains(joined, "amix=inputs=2") || !strings.Contains(joined, "-f tee") {
		t.Fatalf("expected amix and tee: %s", joined)
	}
	j.MuteSourceAudio = true
	a, _ = j.Args()
	if strings.Contains(strings.Join(a, " "), "amix") {
		t.Fatal("muted source must not mix")
	}
}

func TestArgsLoopbackOnly(t *testing.T) {
	j := baseJob()
	j.OutputProtocol, j.DestinationURL, j.LoopbackDir, j.Resolution = "loopback", "", "/tmp/lb", "original"
	a, err := j.Args()
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(strings.Join(a, " "), "index.m3u8") {
		t.Fatalf("expected local playlist: %v", a)
	}
}

func TestValidateRejectsInjection(t *testing.T) {
	for _, mut := range []func(*Job){
		func(j *Job) { j.VideoBitrate = "2500k -f null" },
		func(j *Job) { j.Resolution = "1280x720;rm" },
		func(j *Job) { j.VideoCodec = "libx264 -y" },
		func(j *Job) { j.Preset = "../x" },
		func(j *Job) { j.FPS = 500 },
		func(j *Job) { j.BGMVolume = 99 },
	} {
		j := baseJob()
		mut(&j)
		if _, err := j.Args(); err == nil {
			t.Errorf("expected validation error for %+v", j)
		}
	}
}

func TestRedactURL(t *testing.T) {
	got := RedactURL("rtmp://user:pw@a.example.com/live2/SECRETKEY")
	if strings.Contains(got, "SECRETKEY") || strings.Contains(got, "pw") {
		t.Fatalf("not redacted: %s", got)
	}
}

func TestProgressFeed(t *testing.T) {
	var p Progress
	for _, l := range []string{"frame=120", "fps=29.97", "bitrate=2400.5kbits/s", "total_size=1048576",
		"out_time_us=4000000", "dup_frames=1", "drop_frames=2", "speed=1.01x"} {
		if p.Feed(l) {
			t.Fatal("block must not end early")
		}
	}
	if !p.Feed("progress=continue") {
		t.Fatal("expected block end")
	}
	if p.Frame != 120 || p.Dropped != 2 || p.Speed != 1.01 || p.BitrateKbps != 2400.5 || p.OutTime.Seconds() != 4 {
		t.Fatalf("unexpected progress %+v", p)
	}
}

func TestMatchStreamURL(t *testing.T) {
	cases := []struct {
		url, ct, want string
		ok            bool
	}{
		{"https://play-hw-las.livetech.shopee.co.id/live/id-live-3715098869338624-233210411.flv?cdnID=HUAWEI", "", TypeFLV, true},
		{"https://pull-flv-f10-sg01.tiktokcdn.com/stage/stream-2138165168718217285_sd5cr.flv?sign=abc", "", TypeFLV, true},
		{"https://cdn.example.com/live/master.m3u8?token=1", "", TypeHLS, true},
		{"https://cdn.example.com/live/feed", "application/vnd.apple.mpegurl", TypeHLS, true},
		{"https://cdn.example.com/live/chunk.ts", "video/mp2t", "", false},
		{"https://id.shp.ee/XCghjSPp", "text/html", "", false},
	}
	for _, c := range cases {
		got, ok := MatchStreamURL(c.url, c.ct)
		if ok != c.ok || got != c.want {
			t.Errorf("MatchStreamURL(%q, %q) = (%q, %v), want (%q, %v)", c.url, c.ct, got, ok, c.want, c.ok)
		}
	}
}

func TestScanStreamURLsInText(t *testing.T) {
	samples := []struct {
		name, body, wantType string
		ok                   bool
	}{
		{
			name:     "tiktok json escaped flv",
			body:     `{"flv_pull_url":{"FULL_HD1":"https:\/\/pull-flv-f10-sg01.tiktokcdn.com\/stage\/stream-2138165168718217285_sd5cr.flv?_session_id=074\u0026expire=1797585248"}}`,
			wantType: TypeFLV,
			ok:       true,
		},
		{
			name:     "shopee unicode escaped flv",
			body:     `{"play_url":"https:\u002F\u002Fplay-hw-las.livetech.shopee.co.id\u002Flive\u002Fid-live-123.flv?cdnID=HUAWEI\u0026resolution=1080x1920"}`,
			wantType: TypeFLV,
			ok:       true,
		},
		{
			name:     "html escaped m3u8",
			body:     `<video src="https://cdn.example.com/live/master.m3u8?a=1&amp;b=2"></video>`,
			wantType: TypeHLS,
			ok:       true,
		},
		{
			name:     "tiktok double escaped stream_data",
			body:     `{"stream_data":"{\"data\":{\"origin\":{\"main\":{\"flv\":\"https:\\u002F\\u002Fpull-flv-f10-sg01.tiktokcdn.com\\u002Fstage\\u002Fstream-2138165168718217285_sd5cr.flv?_session_id=074\\u0026expire=1797585248\"}}}}"}`,
			wantType: TypeFLV,
			ok:       true,
		},
		{
			name:     "no stream url",
			body:     `<html><body>hello</body></html>`,
			wantType: "",
			ok:       false,
		},
	}
	for _, tc := range samples {
		t.Run(tc.name, func(t *testing.T) {
			u, typ, ok := ScanStreamURLsInText(tc.body)
			if ok != tc.ok || typ != tc.wantType {
				t.Fatalf("got (%q, %q, %v), want type %q ok=%v", u, typ, ok, tc.wantType, tc.ok)
			}
			if ok && strings.Contains(u, `\u0026`) {
				t.Fatalf("url still escaped: %q", u)
			}
		})
	}
}
