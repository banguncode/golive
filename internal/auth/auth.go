// Package auth implements password hashing, server side sessions and request guards.
package auth

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"net"
	"net/http"
	"strings"
	"time"
	"unicode"

	"go.laravel.com/hash"

	"github.com/banguncode/golive/internal/store"
)

// CookieName is the session cookie name.
const CookieName = "golive_session"

// CSRFHeader carries the anti forgery token on unsafe requests.
const CSRFHeader = "X-CSRF-Token"

type ctxKey int

const (
	userKey ctxKey = iota
	sessionKey
)

// Service issues and validates sessions.
type Service struct {
	st     *store.Store
	ttl    time.Duration
	secure bool
	proxy  bool
}

// New creates an auth Service.
func New(st *store.Store, ttl time.Duration, secureCookies, trustProxy bool) *Service {
	return &Service{st: st, ttl: ttl, secure: secureCookies, proxy: trustProxy}
}

var defaultHasher = hash.Hasher{Rounds: 12}

// HashPassword derives a bcrypt hash using Laravel Go's hash package.
func HashPassword(pw string) (string, error) {
	return defaultHasher.Make(pw)
}

// CheckPassword compares a password with a stored bcrypt hash.
func CheckPassword(hashed, pw string) bool {
	return hash.Check(pw, hashed)
}

// dummyHash equalizes timing for unknown usernames.
var dummyHash, _ = defaultHasher.Make("golive-timing-pad")

// BurnPasswordCheck spends the cost of one comparison.
func BurnPasswordCheck(pw string) { _ = hash.Check(pw, dummyHash) }

// ValidatePassword enforces the password policy.
func ValidatePassword(pw string) error {
	if len(pw) < 10 {
		return errors.New("password must be at least 10 characters")
	}
	if len(pw) > 72 {
		return errors.New("password must be at most 72 bytes")
	}
	var lower, upper, digit bool
	for _, r := range pw {
		switch {
		case unicode.IsLower(r):
			lower = true
		case unicode.IsUpper(r):
			upper = true
		case unicode.IsDigit(r):
			digit = true
		}
	}
	if !lower || !upper || !digit {
		return errors.New("password needs lower case, upper case and a digit")
	}
	return nil
}

// ValidateUsername enforces the username policy.
func ValidateUsername(u string) error {
	if len(u) < 3 || len(u) > 32 {
		return errors.New("username must be 3 to 32 characters")
	}
	for _, r := range u {
		if !(unicode.IsLetter(r) || unicode.IsDigit(r) || r == '_' || r == '-' || r == '.') {
			return errors.New("username may only contain letters, digits, dot, dash and underscore")
		}
	}
	return nil
}

func hashToken(t string) string {
	h := sha256.Sum256([]byte(t))
	return hex.EncodeToString(h[:])
}

func randToken(n int) string {
	b := make([]byte, n)
	if _, err := rand.Read(b); err != nil {
		panic(err)
	}
	return base64.RawURLEncoding.EncodeToString(b)
}

// Login creates a session for the user and sets the cookie.
func (s *Service) Login(ctx context.Context, w http.ResponseWriter, r *http.Request, userID string) (csrf string, err error) {
	token, csrf := randToken(32), randToken(24)
	exp := time.Now().Add(s.ttl)
	err = s.st.CreateSession(ctx, &store.Session{
		TokenHash: hashToken(token), UserID: userID, CSRFToken: csrf,
		IP: s.ClientIP(r), UserAgent: truncate(r.UserAgent(), 200), ExpiresAt: exp,
	})
	if err != nil {
		return "", err
	}
	http.SetCookie(w, s.cookie(token, exp))
	return csrf, nil
}

// Logout destroys the current session.
func (s *Service) Logout(ctx context.Context, w http.ResponseWriter, r *http.Request) {
	if c, err := r.Cookie(CookieName); err == nil {
		_ = s.st.DeleteSession(ctx, hashToken(c.Value))
	}
	http.SetCookie(w, s.cookie("", time.Unix(0, 0)))
}

func (s *Service) cookie(value string, exp time.Time) *http.Cookie {
	c := &http.Cookie{
		Name: CookieName, Value: value, Path: "/", HttpOnly: true, Secure: s.secure,
		SameSite: http.SameSiteLaxMode, Expires: exp,
	}
	if value == "" {
		c.MaxAge = -1
	}
	return c
}

// CurrentHash returns the stored hash of the request session token.
func CurrentHash(r *http.Request) string {
	if c, err := r.Cookie(CookieName); err == nil {
		return hashToken(c.Value)
	}
	return ""
}

// Authenticate resolves the session and attaches user and session to the context.
func (s *Service) Authenticate(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if c, err := r.Cookie(CookieName); err == nil && c.Value != "" {
			h := hashToken(c.Value)
			if sess, err := s.st.SessionByHash(r.Context(), h); err == nil {
				if u, err := s.st.UserByID(r.Context(), sess.UserID); err == nil && u.Status == "active" {
					if time.Until(sess.ExpiresAt) < s.ttl/2 {
						exp := time.Now().Add(s.ttl)
						_ = s.st.ExtendSession(r.Context(), h, exp)
						http.SetCookie(w, s.cookie(c.Value, exp))
					}
					ctx := context.WithValue(r.Context(), userKey, u)
					ctx = context.WithValue(ctx, sessionKey, sess)
					r = r.WithContext(ctx)
				}
			}
		}
		next.ServeHTTP(w, r)
	})
}

// User returns the authenticated user, if any.
func User(r *http.Request) *store.User {
	u, _ := r.Context().Value(userKey).(*store.User)
	return u
}

// Session returns the active session, if any.
func Session(r *http.Request) *store.Session {
	s, _ := r.Context().Value(sessionKey).(*store.Session)
	return s
}

// Require rejects unauthenticated requests and enforces CSRF on unsafe methods.
func Require(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		u, sess := User(r), Session(r)
		if u == nil || sess == nil {
			writeErr(w, http.StatusUnauthorized, "authentication required")
			return
		}
		switch r.Method {
		case http.MethodGet, http.MethodHead, http.MethodOptions:
		default:
			got := r.Header.Get(CSRFHeader)
			if subtle.ConstantTimeCompare([]byte(got), []byte(sess.CSRFToken)) != 1 {
				writeErr(w, http.StatusForbidden, "invalid csrf token")
				return
			}
		}
		next(w, r)
	}
}

// RequireAdmin extends Require with an admin role check.
func RequireAdmin(next http.HandlerFunc) http.HandlerFunc {
	return Require(func(w http.ResponseWriter, r *http.Request) {
		if User(r).Role != "admin" {
			writeErr(w, http.StatusForbidden, "administrator role required")
			return
		}
		next(w, r)
	})
}

// ClientIP returns the caller address, honouring Cloudflare and proxy headers
// when GOLIVE_TRUST_PROXY is enabled or when the direct peer is a private or
// loopback reverse-proxy address (such as Docker cloudflared or local nginx).
func (s *Service) ClientIP(r *http.Request) string {
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		host = r.RemoteAddr
	}
	peer := net.ParseIP(host)
	trustedPeer := s.proxy || (peer != nil && (peer.IsLoopback() || peer.IsPrivate()))
	if trustedPeer {
		for _, hdr := range []string{"CF-Connecting-IP", "True-Client-IP", "X-Real-IP"} {
			if raw := strings.TrimSpace(r.Header.Get(hdr)); raw != "" {
				if ip := net.ParseIP(raw); ip != nil {
					return ip.String()
				}
			}
		}
		if xff := r.Header.Get("X-Forwarded-For"); xff != "" {
			first := strings.TrimSpace(strings.Split(xff, ",")[0])
			if ip := net.ParseIP(first); ip != nil {
				return ip.String()
			}
		}
	}
	return host
}

func writeErr(w http.ResponseWriter, code int, msg string) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(code)
	_, _ = w.Write([]byte(`{"error":"` + msg + `"}`))
}

func truncate(s string, n int) string {
	if len(s) > n {
		return s[:n]
	}
	return s
}
