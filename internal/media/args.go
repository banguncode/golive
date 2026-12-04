package media

import (
	"fmt"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
)

// Job is a fully resolved description of one FFmpeg relay process.
type Job struct {
	SourceURL       string
	SourceType      string
	DestinationURL  string
	OutputProtocol  string
	Resolution      string
	Orientation     string
	FPS             int
	VideoBitrate    string
	AudioBitrate    string
	VideoCodec      string
	AudioCodec      string
	Preset          string
	BGMPath         string
	BGMVolume       float64
	MuteSourceAudio bool
	LoopbackDir     string
}

var (
	reResolution = regexp.MustCompile(`^[1-9][0-9]{2,4}x[1-9][0-9]{2,4}$`)
	reBitrate    = regexp.MustCompile(`^[1-9][0-9]{2,5}k$`)
	videoCodecs  = map[string]bool{"libx264": true, "libx265": true, "h264_nvenc": true, "h264_qsv": true}
	audioCodecs  = map[string]bool{"aac": true, "libopus": true, "libmp3lame": true}
	presets      = map[string]bool{"ultrafast": true, "superfast": true, "veryfast": true, "faster": true, "fast": true, "medium": true}
)

// Passthrough reports whether the job copies codecs without re-encoding.
func (j *Job) Passthrough() bool {
	return j.Resolution == "original" && j.BGMPath == "" && !j.MuteSourceAudio
}

// Validate checks every field that is placed on the command line.
func (j *Job) Validate() error {
	if j.Resolution != "original" && !reResolution.MatchString(j.Resolution) {
		return fmt.Errorf("invalid resolution %q", j.Resolution)
	}
	if j.Orientation != "landscape" && j.Orientation != "portrait" {
		return fmt.Errorf("invalid orientation %q", j.Orientation)
	}
	if j.FPS < 10 || j.FPS > 60 {
		return fmt.Errorf("fps must be between 10 and 60")
	}
	if !reBitrate.MatchString(j.VideoBitrate) {
		return fmt.Errorf("invalid video bitrate %q", j.VideoBitrate)
	}
	if !reBitrate.MatchString(j.AudioBitrate) {
		return fmt.Errorf("invalid audio bitrate %q", j.AudioBitrate)
	}
	if !videoCodecs[j.VideoCodec] {
		return fmt.Errorf("unsupported video codec %q", j.VideoCodec)
	}
	if !audioCodecs[j.AudioCodec] {
		return fmt.Errorf("unsupported audio codec %q", j.AudioCodec)
	}
	if !presets[j.Preset] {
		return fmt.Errorf("unsupported preset %q", j.Preset)
	}
	if j.BGMVolume < 0 || j.BGMVolume > 4 {
		return fmt.Errorf("bgm volume must be between 0 and 4")
	}
	return nil
}

// Args builds the FFmpeg argument vector. No shell is involved, so values are
// never interpreted beyond FFmpeg's own parsing.
func (j *Job) Args() ([]string, error) {
	if err := j.Validate(); err != nil {
		return nil, err
	}
	a := []string{"-hide_banner", "-loglevel", "warning", "-progress", "pipe:1", "-nostats", "-stats_period", "1"}
	a = append(a, inputArgs(j.SourceType)...)
	if j.OutputProtocol == "loopback" {
		a = append(a, "-re")
	}
	a = append(a, "-i", j.SourceURL)
	hasBGM := j.BGMPath != ""
	if hasBGM {
		a = append(a, "-stream_loop", "-1", "-protocol_whitelist", "file", "-i", j.BGMPath)
	}

	size := j.Resolution
	if j.Resolution != "original" && j.Orientation == "portrait" {
		parts := strings.SplitN(size, "x", 2)
		size = parts[1] + "x" + parts[0]
	}

	vol := strconv.FormatFloat(j.BGMVolume, 'f', 2, 64)
	var maps []string
	audioFilter := "aresample=async=1"
	switch {
	case hasBGM && j.MuteSourceAudio:
		a = append(a, "-filter_complex", "[1:a]volume="+vol+"[aout]")
		maps = []string{"-map", "0:v:0", "-map", "[aout]"}
	case hasBGM:
		a = append(a, "-filter_complex",
			"[0:a]volume=1.0[a0];[1:a]volume="+vol+"[a1];[a0][a1]amix=inputs=2:duration=first:dropout_transition=2[aout]")
		maps = []string{"-map", "0:v:0", "-map", "[aout]"}
	default:
		maps = []string{"-map", "0:v:0", "-map", "0:a:0?"}
		if j.MuteSourceAudio {
			audioFilter = "volume=0,aresample=async=1"
		}
	}
	a = append(a, maps...)

	if j.Resolution == "original" {
		a = append(a, "-c:v", "copy")
	} else {
		gop := strconv.Itoa(j.FPS * 2)
		a = append(a, "-c:v", j.VideoCodec, "-b:v", j.VideoBitrate,
			"-maxrate", j.VideoBitrate, "-bufsize", doubleBitrate(j.VideoBitrate),
			"-r", strconv.Itoa(j.FPS), "-s", size, "-pix_fmt", "yuv420p",
			"-g", gop, "-keyint_min", gop, "-sc_threshold", "0", "-fps_mode", "cfr")
		if strings.HasPrefix(j.VideoCodec, "libx") {
			a = append(a, "-preset", j.Preset, "-tune", "zerolatency", "-threads", "0")
		}
	}
	if j.Passthrough() {
		a = append(a, "-c:a", "copy")
	} else {
		a = append(a, "-c:a", j.AudioCodec, "-b:a", j.AudioBitrate, "-ar", "48000", "-ac", "2",
			"-af", audioFilter)
	}
	a = append(a, "-max_muxing_queue_size", "4096")

	return append(a, j.outputArgs()...), nil
}

func (j *Job) outputArgs() []string {
	if j.OutputProtocol == "loopback" {
		return j.localHLS()
	}
	primary := j.primaryOutput()
	if j.LoopbackDir == "" {
		return append(primary.opts, primary.target)
	}
	local := filepath.ToSlash(filepath.Join(j.LoopbackDir, "index.m3u8"))
	seg := filepath.ToSlash(filepath.Join(j.LoopbackDir, "seg_%05d.ts"))
	tee := fmt.Sprintf("[%s]%s|[onfail=ignore:f=hls:hls_time=2:hls_list_size=6:hls_flags=delete_segments+omit_endlist:hls_segment_filename=%s]%s",
		primary.teeOpts, primary.target, escapeTee(seg), escapeTee(local))
	return []string{"-f", "tee", tee}
}

func (j *Job) localHLS() []string {
	return []string{"-f", "hls", "-hls_time", "2", "-hls_list_size", "6",
		"-hls_flags", "delete_segments+omit_endlist",
		"-hls_segment_filename", filepath.Join(j.LoopbackDir, "seg_%05d.ts"),
		filepath.Join(j.LoopbackDir, "index.m3u8")}
}

type output struct {
	opts    []string
	teeOpts string
	target  string
}

func (j *Job) primaryOutput() output {
	switch j.OutputProtocol {
	case "hls":
		return output{
			opts: []string{"-f", "hls", "-method", "PUT", "-hls_time", "2", "-hls_list_size", "5",
				"-hls_flags", "delete_segments", "-hls_segment_type", "mpegts"},
			teeOpts: "f=hls:method=PUT:hls_time=2:hls_list_size=5:hls_flags=delete_segments",
			target:  j.DestinationURL,
		}
	case "srt":
		return output{opts: []string{"-f", "mpegts"}, teeOpts: "f=mpegts", target: j.DestinationURL}
	default:
		return output{opts: []string{"-f", "flv", "-flvflags", "no_duration_filesize"},
			teeOpts: "f=flv:flvflags=no_duration_filesize", target: j.DestinationURL}
	}
}

func inputArgs(sourceType string) []string {
	a := []string{
		"-protocol_whitelist", "http,https,tcp,tls,crypto,rtmp,rtmps,srt,udp,tcp",
		"-fflags", "+genpts+discardcorrupt",
		"-rw_timeout", "15000000",
	}
	switch sourceType {
	case TypeHLS, TypeFLV:
		a = append(a, "-reconnect", "1", "-reconnect_streamed", "1", "-reconnect_delay_max", "5",
			"-user_agent", "golive/1.0")
		if sourceType == TypeFLV {
			a = append(a, "-reconnect_at_eof", "1")
		}
	case TypeRTMP:
		a = append(a, "-rtmp_live", "live")
	}
	return a
}

func doubleBitrate(b string) string {
	n, err := strconv.Atoi(strings.TrimSuffix(b, "k"))
	if err != nil {
		return b
	}
	return strconv.Itoa(n*2) + "k"
}

func escapeTee(s string) string {
	r := strings.NewReplacer(`\`, `\\`, `:`, `\:`, `'`, `\'`)
	return r.Replace(s)
}

// RedactURL hides credentials and stream keys inside a URL for logging.
func RedactURL(raw string) string {
	idx := strings.Index(raw, "://")
	if idx < 0 {
		return "***"
	}
	rest := raw[idx+3:]
	if at := strings.LastIndex(rest, "@"); at >= 0 {
		rest = "***@" + rest[at+1:]
	}
	slash := strings.Index(rest, "/")
	if slash < 0 {
		return raw[:idx+3] + rest
	}
	host, p := rest[:slash], rest[slash:]
	segs := strings.Split(strings.SplitN(p, "?", 2)[0], "/")
	if len(segs) > 2 {
		segs[len(segs)-1] = "****"
	}
	return raw[:idx+3] + host + strings.Join(segs, "/")
}
