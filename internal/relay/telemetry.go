package relay

import (
	"strings"
	"sync"
	"time"
)

// Telemetry is the live state of one relay.
type Telemetry struct {
	StreamID    string  `json:"streamId"`
	Status      string  `json:"status"`
	Mode        string  `json:"mode"`
	StartedAt   int64   `json:"startedAt"`
	UptimeSec   int64   `json:"uptimeSec"`
	Frame       int64   `json:"frame"`
	FPS         float64 `json:"fps"`
	BitrateKbps float64 `json:"bitrateKbps"`
	Speed       float64 `json:"speed"`
	Dropped     int64   `json:"dropped"`
	Duplicated  int64   `json:"duplicated"`
	OutBytes    int64   `json:"outBytes"`
	Restarts    int     `json:"restarts"`
	LastError   string  `json:"lastError"`
	Health      string  `json:"health"`
	UpdatedAt   int64   `json:"updatedAt"`
}

// Sample is one point of the telemetry time series.
type Sample struct {
	T       int64   `json:"t"`
	Bitrate float64 `json:"bitrate"`
	FPS     float64 `json:"fps"`
	Speed   float64 `json:"speed"`
}

// LogLine is a captured process or lifecycle message.
type LogLine struct {
	TS      string `json:"ts"`
	Level   string `json:"level"`
	Source  string `json:"source"`
	Message string `json:"message"`
}

const (
	maxSamples = 180
	maxLogs    = 300
)

type ring struct {
	mu      sync.Mutex
	samples []Sample
	logs    []LogLine
}

func (r *ring) addSample(s Sample) {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.samples = append(r.samples, s)
	if len(r.samples) > maxSamples {
		r.samples = r.samples[len(r.samples)-maxSamples:]
	}
}

func (r *ring) addLog(l LogLine) {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.logs = append(r.logs, l)
	if len(r.logs) > maxLogs {
		r.logs = r.logs[len(r.logs)-maxLogs:]
	}
}

func (r *ring) snapshotSamples() []Sample {
	r.mu.Lock()
	defer r.mu.Unlock()
	return append([]Sample(nil), r.samples...)
}

func (r *ring) snapshotLogs() []LogLine {
	r.mu.Lock()
	defer r.mu.Unlock()
	return append([]LogLine(nil), r.logs...)
}

// healthOf derives a coarse health label from live numbers.
func healthOf(t *Telemetry) string {
	switch {
	case t.Status != "streaming":
		return t.Status
	case t.Speed > 0 && t.Speed < 0.9:
		return "degraded"
	case t.Dropped > 0 && t.Frame > 0 && float64(t.Dropped)/float64(t.Frame) > 0.02:
		return "degraded"
	default:
		return "healthy"
	}
}

func classify(line string) string {
	l := strings.ToLower(line)
	switch {
	case strings.Contains(l, "error"), strings.Contains(l, "failed"), strings.Contains(l, "refused"),
		strings.Contains(l, "denied"), strings.Contains(l, "invalid data"), strings.Contains(l, "timed out"):
		return "error"
	case strings.Contains(l, "warn"), strings.Contains(l, "discard"), strings.Contains(l, "non-monoton"),
		strings.Contains(l, "reconnect"), strings.Contains(l, "dts"):
		return "warn"
	default:
		return "info"
	}
}

func nowMs() int64 { return time.Now().UnixMilli() }
