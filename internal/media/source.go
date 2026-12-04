// Package media validates stream endpoints and builds FFmpeg command lines.
package media

import (
	"context"
	"errors"
	"fmt"
	"net"
	"net/url"
	"path"
	"regexp"
	"strings"
)

// Source types accepted as relay input.
const (
	TypeHLS  = "hls"
	TypeFLV  = "flv"
	TypeRTMP = "rtmp"
	TypeSRT  = "srt"
)

// ErrInvalidSource describes a rejected source or destination URL.
var ErrInvalidSource = errors.New("invalid source")

// Source is a validated relay input.
type Source struct {
	URL  string
	Type string
}

var controlChars = regexp.MustCompile(`[\x00-\x20\x7f]`)

// DetectType infers the source type from the URL scheme and path.
func DetectType(u *url.URL) (string, bool) {
	switch strings.ToLower(u.Scheme) {
	case "rtmp", "rtmps", "rtsp":
		if strings.EqualFold(u.Scheme, "rtsp") {
			return "", false
		}
		return TypeRTMP, true
	case "srt":
		return TypeSRT, true
	case "http", "https":
		ext := strings.ToLower(path.Ext(u.Path))
		switch ext {
		case ".m3u8", ".m3u":
			return TypeHLS, true
		case ".flv":
			return TypeFLV, true
		}
	}
	return "", false
}

// ParseSource validates raw and returns a normalized Source. When the URL has
// no recognizable extension the hint is used as the type.
func ParseSource(ctx context.Context, raw, hint string, allowPrivate bool) (*Source, error) {
	raw = strings.TrimSpace(raw)
	if raw == "" || len(raw) > 2048 {
		return nil, fmt.Errorf("%w: url is empty or too long", ErrInvalidSource)
	}
	if controlChars.MatchString(raw) {
		return nil, fmt.Errorf("%w: url contains whitespace or control characters", ErrInvalidSource)
	}
	u, err := url.Parse(raw)
	if err != nil || u.Host == "" {
		return nil, fmt.Errorf("%w: malformed url", ErrInvalidSource)
	}
	typ, ok := DetectType(u)
	if !ok {
		hint = strings.ToLower(hint)
		valid := (hint == TypeHLS || hint == TypeFLV) && (u.Scheme == "http" || u.Scheme == "https")
		if !valid {
			return nil, fmt.Errorf("%w: supported sources are .m3u8, .flv, rtmp(s)://, srt://", ErrInvalidSource)
		}
		typ = hint
	}
	if hint != "" && hint != typ && ok {
		return nil, fmt.Errorf("%w: url looks like %s but type %s was given", ErrInvalidSource, typ, hint)
	}
	if !allowPrivate {
		if err := rejectPrivateHost(ctx, u.Hostname()); err != nil {
			return nil, err
		}
	}
	return &Source{URL: u.String(), Type: typ}, nil
}

// ParseDestination validates an output URL for the given protocol.
func ParseDestination(raw, protocol string) (*url.URL, error) {
	raw = strings.TrimSpace(raw)
	if raw == "" || len(raw) > 2048 || controlChars.MatchString(raw) {
		return nil, fmt.Errorf("%w: destination url is empty or contains invalid characters", ErrInvalidSource)
	}
	if strings.ContainsAny(raw, "|[]") {
		return nil, fmt.Errorf("%w: destination url contains reserved characters", ErrInvalidSource)
	}
	u, err := url.Parse(raw)
	if err != nil || u.Host == "" {
		return nil, fmt.Errorf("%w: malformed destination url", ErrInvalidSource)
	}
	scheme := strings.ToLower(u.Scheme)
	switch protocol {
	case "rtmp":
		if scheme != "rtmp" && scheme != "rtmps" {
			return nil, fmt.Errorf("%w: rtmp output needs rtmp:// or rtmps://", ErrInvalidSource)
		}
	case "hls":
		if scheme != "http" && scheme != "https" {
			return nil, fmt.Errorf("%w: hls output needs http:// or https://", ErrInvalidSource)
		}
	case "srt":
		if scheme != "srt" {
			return nil, fmt.Errorf("%w: srt output needs srt://", ErrInvalidSource)
		}
	default:
		return nil, fmt.Errorf("%w: unknown output protocol", ErrInvalidSource)
	}
	return u, nil
}

func rejectPrivateHost(ctx context.Context, host string) error {
	if host == "" {
		return fmt.Errorf("%w: missing host", ErrInvalidSource)
	}
	var ips []net.IP
	if ip := net.ParseIP(host); ip != nil {
		ips = []net.IP{ip}
	} else {
		addrs, err := net.DefaultResolver.LookupIPAddr(ctx, host)
		if err != nil {
			return fmt.Errorf("%w: cannot resolve host %q", ErrInvalidSource, host)
		}
		for _, a := range addrs {
			ips = append(ips, a.IP)
		}
	}
	for _, ip := range ips {
		if ip.IsLoopback() || ip.IsPrivate() || ip.IsLinkLocalUnicast() || ip.IsLinkLocalMulticast() ||
			ip.IsUnspecified() || ip.IsMulticast() {
			return fmt.Errorf("%w: host resolves to a private or loopback address", ErrInvalidSource)
		}
	}
	return nil
}
