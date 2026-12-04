// Package config loads runtime configuration from environment variables.
package config

import (
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"
)

// Config holds every tunable of the application.
type Config struct {
	Addr             string
	Env              string
	DataDir          string
	DatabaseURL      string
	UploadDir        string
	LoopbackDir      string
	SecretKey        []byte
	SecureCookies    bool
	SessionTTL       time.Duration
	FFmpegPath       string
	FFprobePath      string
	ChromePath       string
	MaxConcurrent    int
	AllowPrivateNets bool
	TrustProxy       bool
	LogLevel         string
	LogRetention     time.Duration
	MaxUploadBytes   int64
}

// Load reads configuration from the environment and validates it.
func Load() (*Config, error) {
	c := &Config{
		Addr:             getenv("GOLIVE_ADDR", ":7474"),
		Env:              getenv("GOLIVE_ENV", "development"),
		DataDir:          getenv("GOLIVE_DATA_DIR", "data"),
		FFmpegPath:       getenv("GOLIVE_FFMPEG", "ffmpeg"),
		FFprobePath:      getenv("GOLIVE_FFPROBE", "ffprobe"),
		ChromePath:       getenv("GOLIVE_CHROME_PATH", ""),
		LogLevel:         getenv("GOLIVE_LOG_LEVEL", "info"),
		SecureCookies:    getbool("GOLIVE_SECURE_COOKIES", false),
		AllowPrivateNets: getbool("GOLIVE_ALLOW_PRIVATE_SOURCES", false),
		TrustProxy:       getbool("GOLIVE_TRUST_PROXY", false),
		MaxConcurrent:    getint("GOLIVE_MAX_STREAMS", 8),
		SessionTTL:       time.Duration(getint("GOLIVE_SESSION_HOURS", 24)) * time.Hour,
		LogRetention:     time.Duration(getint("GOLIVE_LOG_RETENTION_DAYS", 14)) * 24 * time.Hour,
		MaxUploadBytes:   int64(getint("GOLIVE_MAX_UPLOAD_MB", 50)) << 20,
	}

	c.DatabaseURL = getenv("GOLIVE_DATABASE_URL", "postgres://golive:golive@localhost:5432/golive?sslmode=disable")
	c.UploadDir = getenv("GOLIVE_UPLOAD_DIR", filepath.Join(c.DataDir, "uploads"))
	c.LoopbackDir = getenv("GOLIVE_LOOPBACK_DIR", filepath.Join(c.DataDir, "loopback"))

	if os.Getenv("GOLIVE_FFMPEG") == "" {
		if p := filepath.Join(c.DataDir, "bin", "ffmpeg"); fileExists(p) {
			c.FFmpegPath = p
		}
	}
	if os.Getenv("GOLIVE_FFPROBE") == "" {
		if p := filepath.Join(c.DataDir, "bin", "ffprobe"); fileExists(p) {
			c.FFprobePath = p
		}
	}

	key, err := loadSecret(c)
	if err != nil {
		return nil, err
	}
	c.SecretKey = key

	if c.MaxConcurrent < 1 {
		return nil, errors.New("GOLIVE_MAX_STREAMS must be at least 1")
	}
	return c, nil
}

// Production reports whether the app runs in production mode.
func (c *Config) Production() bool { return strings.EqualFold(c.Env, "production") }

func loadSecret(c *Config) ([]byte, error) {
	if v := os.Getenv("GOLIVE_SECRET"); v != "" {
		raw, err := hex.DecodeString(v)
		if err != nil || len(raw) != 32 {
			return nil, errors.New("GOLIVE_SECRET must be 64 hex characters (32 bytes)")
		}
		return raw, nil
	}
	if c.Production() {
		return nil, errors.New("GOLIVE_SECRET is required in production")
	}
	if err := os.MkdirAll(c.DataDir, 0o700); err != nil {
		return nil, fmt.Errorf("create data dir: %w", err)
	}
	path := filepath.Join(c.DataDir, ".secret")
	if b, err := os.ReadFile(path); err == nil {
		if raw, derr := hex.DecodeString(strings.TrimSpace(string(b))); derr == nil && len(raw) == 32 {
			return raw, nil
		}
	}
	raw := make([]byte, 32)
	if _, err := rand.Read(raw); err != nil {
		return nil, err
	}
	if err := os.WriteFile(path, []byte(hex.EncodeToString(raw)), 0o600); err != nil {
		return nil, fmt.Errorf("persist dev secret: %w", err)
	}
	return raw, nil
}

func fileExists(p string) bool {
	st, err := os.Stat(p)
	return err == nil && !st.IsDir()
}

func getenv(key, def string) string {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		return v
	}
	return def
}

func getint(key string, def int) int {
	if v := os.Getenv(key); v != "" {
		if n, err := strconv.Atoi(v); err == nil {
			return n
		}
	}
	return def
}

func getbool(key string, def bool) bool {
	if v := os.Getenv(key); v != "" {
		if b, err := strconv.ParseBool(v); err == nil {
			return b
		}
	}
	return def
}
