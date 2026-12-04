package media

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"os/exec"
	"strconv"
	"strings"
	"time"
)

// StreamInfo describes one elementary stream found by ffprobe.
type StreamInfo struct {
	Index      int     `json:"index"`
	Type       string  `json:"type"`
	Codec      string  `json:"codec"`
	Profile    string  `json:"profile,omitempty"`
	Width      int     `json:"width,omitempty"`
	Height     int     `json:"height,omitempty"`
	FPS        float64 `json:"fps,omitempty"`
	BitrateKbp float64 `json:"bitrateKbps,omitempty"`
	SampleRate int     `json:"sampleRate,omitempty"`
	Channels   int     `json:"channels,omitempty"`
}

// ProbeResult is the outcome of a signal test.
type ProbeResult struct {
	Reachable  bool         `json:"reachable"`
	LatencyMs  int64        `json:"latencyMs"`
	Format     string       `json:"format"`
	BitrateKbp float64      `json:"bitrateKbps"`
	Streams    []StreamInfo `json:"streams"`
	Warnings   []string     `json:"warnings"`
	Error      string       `json:"error,omitempty"`
	Sample     *SampleStats `json:"sample,omitempty"`
}

// SampleStats are measured while decoding a short window of the source.
type SampleStats struct {
	Seconds     float64 `json:"seconds"`
	Frames      int64   `json:"frames"`
	AvgFPS      float64 `json:"avgFps"`
	BitrateKbps float64 `json:"bitrateKbps"`
	Speed       float64 `json:"speed"`
	Dropped     int64   `json:"dropped"`
	Duplicated  int64   `json:"duplicated"`
}

// Prober runs ffprobe and ffmpeg based signal checks.
type Prober struct {
	FFprobe string
	FFmpeg  string
}

type probeJSON struct {
	Streams []struct {
		Index      int    `json:"index"`
		CodecType  string `json:"codec_type"`
		CodecName  string `json:"codec_name"`
		Profile    string `json:"profile"`
		Width      int    `json:"width"`
		Height     int    `json:"height"`
		AvgFrame   string `json:"avg_frame_rate"`
		BitRate    string `json:"bit_rate"`
		SampleRate string `json:"sample_rate"`
		Channels   int    `json:"channels"`
	} `json:"streams"`
	Format struct {
		FormatName string `json:"format_name"`
		BitRate    string `json:"bit_rate"`
	} `json:"format"`
}

// Probe inspects a source. When sampleSeconds is positive the source is also
// decoded for that long to measure real throughput.
func (p *Prober) Probe(ctx context.Context, src *Source, sampleSeconds int) *ProbeResult {
	res := &ProbeResult{Warnings: []string{}, Streams: []StreamInfo{}}
	pctx, cancel := context.WithTimeout(ctx, 25*time.Second)
	defer cancel()

	args := append([]string{"-v", "error", "-print_format", "json", "-show_format", "-show_streams"},
		inputArgs(src.Type)...)
	args = append(args, "-rw_timeout", "10000000", src.URL)
	args = stripFFmpegOnly(args)

	started := time.Now()
	var out, errb bytes.Buffer
	cmd := exec.CommandContext(pctx, p.FFprobe, args...)
	cmd.Stdout, cmd.Stderr = &out, &errb
	if err := cmd.Run(); err != nil {
		res.Error = firstLine(errb.String(), err.Error())
		return res
	}
	res.LatencyMs = time.Since(started).Milliseconds()
	res.Reachable = true

	var pj probeJSON
	if err := json.Unmarshal(out.Bytes(), &pj); err != nil {
		res.Reachable = false
		res.Error = "ffprobe returned unreadable output"
		return res
	}
	res.Format = pj.Format.FormatName
	res.BitrateKbp = kbps(pj.Format.BitRate)
	var hasVideo, hasAudio bool
	for _, s := range pj.Streams {
		info := StreamInfo{Index: s.Index, Type: s.CodecType, Codec: s.CodecName, Profile: s.Profile,
			Width: s.Width, Height: s.Height, FPS: parseRate(s.AvgFrame), BitrateKbp: kbps(s.BitRate),
			Channels: s.Channels}
		info.SampleRate, _ = strconv.Atoi(s.SampleRate)
		res.Streams = append(res.Streams, info)
		hasVideo = hasVideo || s.CodecType == "video"
		hasAudio = hasAudio || s.CodecType == "audio"
	}
	if !hasVideo {
		res.Warnings = append(res.Warnings, "no video stream found")
	}
	if !hasAudio {
		res.Warnings = append(res.Warnings, "no audio stream found")
	}
	for _, s := range res.Streams {
		if s.Type == "video" {
			if s.Codec != "h264" {
				res.Warnings = append(res.Warnings, fmt.Sprintf("video codec %s is not H.264, passthrough to RTMP may be rejected", s.Codec))
			}
			if s.FPS > 60 {
				res.Warnings = append(res.Warnings, "frame rate above 60 fps")
			}
		}
	}
	if res.LatencyMs > 5000 {
		res.Warnings = append(res.Warnings, "slow startup, probe took more than 5 seconds")
	}

	if sampleSeconds > 0 && hasVideo {
		res.Sample = p.sample(ctx, src, sampleSeconds)
		if res.Sample != nil && res.Sample.Speed > 0 && res.Sample.Speed < 0.95 {
			res.Warnings = append(res.Warnings, "source delivers slower than realtime, expect stalls")
		}
	}
	return res
}

func (p *Prober) sample(ctx context.Context, src *Source, seconds int) *SampleStats {
	if seconds > 15 {
		seconds = 15
	}
	sctx, cancel := context.WithTimeout(ctx, time.Duration(seconds+20)*time.Second)
	defer cancel()
	args := []string{"-hide_banner", "-nostdin", "-loglevel", "error", "-progress", "pipe:1", "-nostats"}
	args = append(args, inputArgs(src.Type)...)
	args = append(args, "-i", src.URL, "-t", strconv.Itoa(seconds), "-map", "0:v:0", "-f", "null", "-")
	cmd := exec.CommandContext(sctx, p.FFmpeg, args...)
	stdout, err := cmd.StdoutPipe()
	if err != nil {
		return nil
	}
	if err := cmd.Start(); err != nil {
		return nil
	}
	last := &Progress{}
	sc := bufio.NewScanner(stdout)
	for sc.Scan() {
		last.Feed(sc.Text())
	}
	_ = cmd.Wait()
	if last.Frame == 0 {
		return nil
	}
	return &SampleStats{
		Seconds: last.OutTime.Seconds(), Frames: last.Frame, AvgFPS: last.FPS,
		BitrateKbps: last.BitrateKbps, Speed: last.Speed, Dropped: last.Dropped, Duplicated: last.Dup,
	}
}

func stripFFmpegOnly(args []string) []string {
	skip := map[string]int{"-fflags": 1, "-rtmp_live": 1, "-reconnect": 1, "-reconnect_streamed": 1,
		"-reconnect_delay_max": 1, "-reconnect_at_eof": 1}
	out := make([]string, 0, len(args))
	for i := 0; i < len(args); i++ {
		if n, ok := skip[args[i]]; ok {
			i += n
			continue
		}
		out = append(out, args[i])
	}
	return out
}

func kbps(s string) float64 {
	n, err := strconv.ParseFloat(s, 64)
	if err != nil {
		return 0
	}
	return n / 1000
}

func parseRate(s string) float64 {
	parts := strings.SplitN(s, "/", 2)
	if len(parts) != 2 {
		return 0
	}
	n, e1 := strconv.ParseFloat(parts[0], 64)
	d, e2 := strconv.ParseFloat(parts[1], 64)
	if e1 != nil || e2 != nil || d == 0 {
		return 0
	}
	return n / d
}

func firstLine(s, fallback string) string {
	s = strings.TrimSpace(s)
	if s == "" {
		return fallback
	}
	if i := strings.IndexByte(s, '\n'); i > 0 {
		s = s[:i]
	}
	return s
}
