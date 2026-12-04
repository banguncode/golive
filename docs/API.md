# REST API Reference

All endpoints under `/api/` return JSON and send `Cache-Control: no-store`. Authenticated routes require the `golive_session` cookie. Unsafe methods (`POST`, `PUT`, `PATCH`, `DELETE`) also require the `X-CSRF-Token` header returned by `/api/auth/login`, `/api/setup`, or `/api/auth/me`.

## Health and Setup

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Liveness check and binary version |
| `GET` | `/api/ready` | Public | Readiness check including database ping |
| `GET` | `/api/setup/status` | Public | Reports whether initial admin setup is required |
| `POST` | `/api/setup` | Public (once) | Creates the initial admin account and starts a session |

## Authentication and Profile

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/login` | Public | Authenticates user and sets session cookie |
| `POST` | `/api/auth/logout` | Session | Invalidates current session |
| `GET` | `/api/auth/me` | Session | Returns current user and CSRF token |
| `PUT` | `/api/profile` | Session | Updates username |
| `POST` | `/api/profile/password` | Session | Changes password and revokes other sessions |
| `POST` | `/api/profile/avatar` | Session | Uploads PNG/JPEG/GIF/WebP avatar (max 5 MB) |

## Streams and Relay Control

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/options` | Session | Lists platform presets and encoder options |
| `GET` | `/api/dashboard` | Session | Summary counts, active relays, aggregate bitrate, recent history |
| `GET` | `/api/streams` | Session | Lists user streams (optional `?status=` filter) |
| `POST` | `/api/streams` | Session | Creates a new stream |
| `GET` | `/api/streams/{id}` | Session | Returns stream details with masked key hint |
| `PUT` | `/api/streams/{id}` | Session | Updates an offline stream |
| `DELETE` | `/api/streams/{id}` | Session | Stops (if running) and deletes a stream |
| `POST` | `/api/streams/{id}/duplicate` | Session | Clones an existing stream configuration |
| `POST` | `/api/streams/{id}/start` | Session | Starts the FFmpeg relay supervisor |
| `POST` | `/api/streams/{id}/stop` | Session | Gracefully stops the running relay |
| `GET` | `/api/streams/{id}/telemetry` | Session | Current telemetry and rolling sample window |
| `GET` | `/api/streams/{id}/logs` | Session | Live or persisted logs for the stream |

## Signal Probe, Loopback, Events, and Diagnostics

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/tools/probe` | Session | Runs ffprobe signal check and optional decode throughput sample |
| `POST` | `/api/tools/loopback` | Session | Starts an ephemeral local HLS loopback test (10 minute TTL) |
| `DELETE` | `/api/tools/loopback/{id}` | Session | Stops a loopback test session |
| `GET` | `/api/loopback/{id}/{file}` | Session | Serves `index.m3u8` and `seg_XXXXX.ts` for owner only |
| `GET` | `/api/events` | Session | Server-Sent Events stream (`telemetry` and `log` events) |
| `GET` | `/api/history` | Session | Paginated session history (`?limit=&offset=`) |
| `DELETE` | `/api/history/{id}` | Session | Deletes a history entry |
| `GET` | `/api/logs` | Session | Queries persisted event logs (`?stream=&level=&before=&limit=`) |
| `GET` | `/api/diagnostics` | Session | Health checks, FFmpeg encoders, Go runtime stats, active config |

## Background Music Library

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/bgm` | Session | Lists user uploaded audio tracks |
| `POST` | `/api/bgm` | Session | Uploads and ffprobe-validates an audio track |
| `DELETE` | `/api/bgm/{name}` | Session | Deletes a user audio track |

## Administration

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/admin/users` | Admin | Lists all accounts |
| `POST` | `/api/admin/users` | Admin | Creates a new account |
| `PATCH` | `/api/admin/users/{id}` | Admin | Updates role or active/disabled status |
| `DELETE` | `/api/admin/users/{id}` | Admin | Stops user streams and deletes account |
| `GET` | `/api/admin/audit` | Admin | Lists recent security audit entries |
