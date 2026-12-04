package auth

import (
	"sync"
	"time"
)

// Limiter is a fixed window attempt counter with lockout, keyed by string.
type Limiter struct {
	mu       sync.Mutex
	max      int
	window   time.Duration
	lockout  time.Duration
	entries  map[string]*entry
	lastScan time.Time
}

type entry struct {
	count       int
	windowStart time.Time
	lockedUntil time.Time
}

// NewLimiter allows max failures per window, then locks the key out.
func NewLimiter(max int, window, lockout time.Duration) *Limiter {
	return &Limiter{max: max, window: window, lockout: lockout, entries: map[string]*entry{}}
}

// Allowed reports whether key may attempt, and how long to wait otherwise.
func (l *Limiter) Allowed(key string) (bool, time.Duration) {
	l.mu.Lock()
	defer l.mu.Unlock()
	l.sweep()
	e, ok := l.entries[key]
	if !ok {
		return true, 0
	}
	if now := time.Now(); now.Before(e.lockedUntil) {
		return false, e.lockedUntil.Sub(now)
	}
	return true, 0
}

// Fail records a failed attempt.
func (l *Limiter) Fail(key string) {
	l.mu.Lock()
	defer l.mu.Unlock()
	now := time.Now()
	e, ok := l.entries[key]
	if !ok || now.Sub(e.windowStart) > l.window {
		e = &entry{windowStart: now}
		l.entries[key] = e
	}
	e.count++
	if e.count >= l.max {
		e.lockedUntil = now.Add(l.lockout)
		e.count = 0
		e.windowStart = now
	}
}

// Reset clears a key after a successful attempt.
func (l *Limiter) Reset(key string) {
	l.mu.Lock()
	delete(l.entries, key)
	l.mu.Unlock()
}

func (l *Limiter) sweep() {
	now := time.Now()
	if now.Sub(l.lastScan) < time.Minute {
		return
	}
	l.lastScan = now
	for k, e := range l.entries {
		if now.After(e.lockedUntil) && now.Sub(e.windowStart) > l.window {
			delete(l.entries, k)
		}
	}
}
