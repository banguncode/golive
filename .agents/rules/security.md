---
trigger: always_on
---

# Security and Media Execution Rules

1. Never execute FFmpeg or FFprobe through a shell (`sh -c`, `cmd /c`, `powershell`). Always use `exec.Command` with explicit argument slices.
2. Validate every user-supplied encoder parameter (resolution, bitrate, codec, preset, fps, volume) against strict allow-lists before invoking FFmpeg.
3. Validate source URLs with `media.ParseSource` to enforce protocol allow-lists (`hls`, `flv`, `rtmp`, `srt`) and block private/loopback IP ranges unless `GOLIVE_ALLOW_PRIVATE_SOURCES=true`.
4. Encrypt stream keys with `secret.Box` (AES-256-GCM) before persistence, return only `hasKey` and `keyHint` in API responses, and scrub secrets from all FFmpeg stderr logs.
5. Enforce session authentication and constant-time `X-CSRF-Token` validation on every unsafe HTTP method (`POST`, `PUT`, `PATCH`, `DELETE`).
6. Validate uploaded avatars by magic bytes (`http.DetectContentType`) and uploaded BGM audio tracks via `ffprobe` before accepting them.
