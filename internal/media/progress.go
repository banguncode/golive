package media

import (
	"strconv"
	"strings"
	"time"
)

// Progress accumulates key=value lines emitted by ffmpeg -progress.
type Progress struct {
	Frame       int64
	FPS         float64
	BitrateKbps float64
	TotalSize   int64
	OutTime     time.Duration
	Dup         int64
	Dropped     int64
	Speed       float64
	State       string
}

// Feed consumes one line and reports true when a complete block ended.
func (p *Progress) Feed(line string) bool {
	k, v, ok := strings.Cut(strings.TrimSpace(line), "=")
	if !ok {
		return false
	}
	v = strings.TrimSpace(v)
	switch k {
	case "frame":
		p.Frame, _ = strconv.ParseInt(v, 10, 64)
	case "fps":
		p.FPS, _ = strconv.ParseFloat(v, 64)
	case "bitrate":
		p.BitrateKbps = parseBitrate(v)
	case "total_size":
		p.TotalSize, _ = strconv.ParseInt(v, 10, 64)
	case "out_time_us", "out_time_ms":
		if n, err := strconv.ParseInt(v, 10, 64); err == nil && n >= 0 {
			p.OutTime = time.Duration(n) * time.Microsecond
		}
	case "dup_frames":
		p.Dup, _ = strconv.ParseInt(v, 10, 64)
	case "drop_frames":
		p.Dropped, _ = strconv.ParseInt(v, 10, 64)
	case "speed":
		p.Speed, _ = strconv.ParseFloat(strings.TrimSuffix(v, "x"), 64)
	case "progress":
		p.State = v
		return true
	}
	return false
}

func parseBitrate(v string) float64 {
	v = strings.TrimSuffix(v, "kbits/s")
	n, err := strconv.ParseFloat(strings.TrimSpace(v), 64)
	if err != nil {
		return 0
	}
	return n
}
