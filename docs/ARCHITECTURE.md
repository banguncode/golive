# Architecture Overview

## Repository Layout

```text
cmd/golive/          Application entry point, signal handling, maintenance loop
internal/auth/       Bcrypt password policy, server-side sessions, CSRF, rate limiter
internal/config/     Environment variable loading and validation
internal/httpapi/    REST API handlers, SSE event stream, SPA static handler
internal/media/      Source/destination validation, FFmpeg arg builder, ffprobe signal test
internal/platform/   Streaming platform presets and encoder option catalog
internal/relay/      FFmpeg process supervisor, watchdog, auto-restart, telemetry ring, pub/sub hub
internal/secret/     AES-256-GCM encryption and masking for stream keys
internal/store/      Pure-Go SQLite persistence (WAL mode) and embedded SQL migrations
internal/webui/      go:embed wrapper for compiled React assets
web/                 React + TypeScript + Tailwind CSS v4 (TailAdmin) frontend
docs/                Technical documentation
```

## Backend Data Flow

1. Every HTTP request passes through panic recovery, access logging, security headers (CSP, X-Frame-Options, X-Content-Type-Options), rate limiting, and session authentication.
2. All state-changing API endpoints require a valid session cookie (`HttpOnly`, `SameSite=Lax`) and a matching `X-CSRF-Token` header verified in constant time.
3. Stream keys are encrypted with AES-256-GCM before storage and never returned in plaintext. Responses only include `hasKey` and a 4-character `keyHint`.
4. `relay.Manager` launches FFmpeg directly via `exec.Command` without a shell. All codec, preset, bitrate, and resolution parameters are allow-listed before execution.
5. FFmpeg writes structured key-value metrics to stdout (`-progress pipe:1`). The supervisor parses progress blocks, updates in-memory telemetry and a rolling sample window, and broadcasts updates through `relay.Hub` to per-user SSE clients.
6. A watchdog monitors progress timestamps and terminates stalled or hung processes. When `autoRestart` is enabled, the supervisor applies exponential backoff up to `maxRestarts`.
7. When local loopback is enabled on a relay, FFmpeg uses the `tee` muxer to mirror segments into an isolated per-stream directory with `onfail=ignore`, so local preview never interrupts primary broadcast delivery.

## Frontend Architecture

1. Built with Vite, React 19, TypeScript, React Router, Tailwind CSS v4, ApexCharts, and hls.js.
2. Uses TailAdmin design tokens, dark mode persistence, layout shell, components, and reference pages.
3. Outfit fonts are bundled locally via `@fontsource/outfit` so the application satisfies a strict `default-src 'self'` Content Security Policy without external font requests.
4. `EventsContext` maintains a single `/api/events` SSE connection per browser tab and fans live telemetry and log events out to Dashboard, Streams, Encoder Telemetry, Loopback Monitor, and the Header notification feed.
