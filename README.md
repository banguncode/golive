![Social Preview](https://repository-images.githubusercontent.com/1483006993/109f4a48-e593-4479-8e97-3f8a6ac2aba3)

# GoLive

GoLive is a self-hosted, multi-user live stream relay platform written in Go with a React dashboard built on TailAdmin. It ingests live media from HLS (.m3u8), HTTP-FLV (.flv), RTMP, or SRT sources and relays to YouTube Live, Facebook Live, TikTok Live, Twitch, or custom RTMP, HLS HTTP PUT, and SRT destinations.

## Key Features

1. Multi-protocol ingest: direct support for HLS (.m3u8), HTTP-FLV (.flv), RTMP/RTMPS, and SRT sources with SSRF protection.
2. Multi-destination output: YouTube Live, Facebook Live, TikTok Live, Twitch, and custom RTMP, HLS PUT, or SRT endpoints.
3. Smart stream copy (passthrough) and configurable transcoding (resolution, landscape/portrait orientation, FPS, bitrate, codec, encoder preset).
4. Background music (BGM) library with ffprobe validation, audio mixing, volume control, and source audio mute.
5. Local HLS loopback monitor: preview any source locally in the browser via hls.js without pushing to an external platform, or mirror an active relay using FFmpeg tee muxing.
6. Real-time encoder relay telemetry: live FPS, output bitrate, encode speed, dropped and duplicated frames, bytes transferred, uptime, restart count, and health status pushed over Server-Sent Events (SSE).
7. Signal test probe: inspect source reachability, startup latency, container format, elementary video/audio codecs, optional decode throughput sampling, and compatibility warnings.
8. Logs and diagnostics: live and persisted redacted process logs, FFmpeg/FFprobe/encoder capability checks, database latency, and Go runtime metrics.
9. Multi-user RBAC and security: bcrypt password hashing, server-side PostgreSQL sessions, CSRF protection, login lockout rate limiting, AES-256-GCM encryption for stream keys at rest, and security audit logging.
10. Single-binary deployment: compiled React assets and Outfit fonts are embedded directly into the Go binary via `embed.FS`.

## Prerequisites

1. Go 1.27+
2. Node.js 22+ and npm
3. PostgreSQL 15+ (or use the included `docker-compose.yml`)
4. FFmpeg and FFprobe available in `PATH`

## Quick Start (Local Development)

1. Copy `.env.example` to `.env` and adjust values if needed.
2. Build the React frontend into `internal/webui/dist`:

```bash
cd web
npm ci
npm run build
cd ..
```

3. Run the Go server:

```bash
go run ./cmd/golive
```

4. Open `http://localhost:7474` in your browser. On first launch you will be guided to create the initial administrator account.

For frontend hot-reload development, run the Go backend on `:7474` and start Vite in a second terminal:

```bash
cd web
npm run dev
```

Vite proxies `/api` and `/avatars` to `http://localhost:7474`.

## Docker Deployment (Optional)

Generate a 32-byte hex secret and start the full local stack (GoLive + PostgreSQL):

```bash
export GOLIVE_SECRET=$(openssl rand -hex 32)
docker compose up -d --build
```

To deploy GoLive against an external PostgreSQL instance with Cloudflare Tunnel (without starting a PostgreSQL container), set `GOLIVE_DATABASE_URL`, `GOLIVE_SECRET`, and `CLOUDFLARE_TUNNEL_TOKEN` in `.env`, point the tunnel Public Hostname to `http://golive:7474` in Cloudflare Zero Trust, and run:

```bash
docker compose -f docker-compose.prod.yml up -d --build
```

The container runs as a non-root `golive` user, mounts persistent data at `/data`, and exposes port `7474` with a built-in `/api/health` healthcheck.

## Configuration

All settings are loaded from environment variables. See `.env.example` for the complete list.

| Variable | Default | Description |
| :--- | :--- | :--- |
| `GOLIVE_ADDR` | `:7474` | HTTP listen address |
| `GOLIVE_ENV` | `development` | `development` or `production` |
| `GOLIVE_DATA_DIR` | `data` | Base directory for uploaded avatars, BGM files, and loopback segments |
| `GOLIVE_DATABASE_URL` | `postgres://golive:golive@localhost:5432/golive?sslmode=disable` | PostgreSQL connection URL |
| `GOLIVE_SECRET` | auto (dev only) | Required in production. 64 hex chars (32 bytes) for AES-256-GCM |
| `GOLIVE_MAX_STREAMS` | `8` | Maximum concurrent FFmpeg relay and loopback processes |
| `GOLIVE_SECURE_COOKIES` | `false` | Set `true` behind HTTPS to set Secure cookies and HSTS |
| `GOLIVE_TRUST_PROXY` | `false` | Trust `X-Forwarded-For` when behind a reverse proxy |
| `GOLIVE_ALLOW_PRIVATE_SOURCES` | `false` | Allow loopback/private IP source URLs |
| `GOLIVE_SESSION_HOURS` | `24` | Sliding session duration in hours |
| `GOLIVE_LOG_RETENTION_DAYS` | `14` | Event log retention period in days |
| `GOLIVE_MAX_UPLOAD_MB` | `50` | Maximum BGM upload size in MB |
| `GOLIVE_FFMPEG` | `ffmpeg` | Path to ffmpeg binary |
| `GOLIVE_FFPROBE` | `ffprobe` | Path to ffprobe binary |

## Testing and Verification

Run backend tests (includes unit tests and end-to-end FFmpeg probe, loopback, and HLS PUT relay tests):

```bash
go vet ./...
go test -count=1 ./...
```

Run frontend typecheck and production build:

```bash
cd web
npm run typecheck
npm run build
```

## Documentation

1. [Architecture Overview](docs/ARCHITECTURE.md)
2. [REST API Reference](docs/API.md)
