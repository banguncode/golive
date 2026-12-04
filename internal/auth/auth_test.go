package auth

import (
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
