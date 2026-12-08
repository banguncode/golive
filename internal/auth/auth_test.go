package auth

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestValidatePassword(t *testing.T) {
	for pw, ok := range map[string]bool{
		"Short1":            false,
		"alllowercase123":   false,
		"ALLUPPERCASE123":   false,
		"NoDigitsHereAtAll": false,
		"GoodPassw0rd":      true,
	} {
		if err := ValidatePassword(pw); (err == nil) != ok {
			t.Errorf("%q: err=%v want ok=%v", pw, err, ok)
		}
	}
}

func TestValidateUsername(t *testing.T) {
	for u, ok := range map[string]bool{"ab": false, "good_user-1.x": true, "bad user": false, "emoji<>": false} {
		if err := ValidateUsername(u); (err == nil) != ok {
			t.Errorf("%q: err=%v want ok=%v", u, err, ok)
		}
	}
}

func TestLimiterLockout(t *testing.T) {
	l := NewLimiter(3, time.Minute, time.Minute)
	for range 3 {
		if ok, _ := l.Allowed("ip"); !ok {
			t.Fatal("should be allowed before limit")
		}
		l.Fail("ip")
	}
	if ok, wait := l.Allowed("ip"); ok || wait <= 0 {
		t.Fatal("expected lockout")
	}
	l.Reset("ip")
	if ok, _ := l.Allowed("ip"); !ok {
		t.Fatal("reset must clear lockout")
	}
}

func TestClientIP(t *testing.T) {
	req := httptest.NewRequest(http.MethodGet, "/", nil)
	req.RemoteAddr = "198.51.100.99:54321"
	req.Header.Set("CF-Connecting-IP", "203.0.113.42")
	req.Header.Set("X-Forwarded-For", "198.51.100.7, 172.20.0.3")

	untrusted := New(nil, time.Hour, false, false)
	if got := untrusted.ClientIP(req); got != "198.51.100.99" {
		t.Fatalf("untrusted public peer got %q, want 198.51.100.99", got)
	}

	req.RemoteAddr = "172.20.0.3:54321"
	if got := untrusted.ClientIP(req); got != "203.0.113.42" {
		t.Fatalf("docker private peer got %q, want 203.0.113.42", got)
	}

	trusted := New(nil, time.Hour, false, true)
	req.RemoteAddr = "198.51.100.99:54321"
	if got := trusted.ClientIP(req); got != "203.0.113.42" {
		t.Fatalf("trusted CF-Connecting-IP got %q, want 203.0.113.42", got)
	}

	req.Header.Del("CF-Connecting-IP")
	if got := trusted.ClientIP(req); got != "198.51.100.7" {
		t.Fatalf("trusted X-Forwarded-For got %q, want 198.51.100.7", got)
	}

	req.Header.Del("X-Forwarded-For")
	req.Header.Set("X-Real-IP", "192.0.2.9")
	if got := trusted.ClientIP(req); got != "192.0.2.9" {
		t.Fatalf("trusted X-Real-IP got %q, want 192.0.2.9", got)
	}
}
