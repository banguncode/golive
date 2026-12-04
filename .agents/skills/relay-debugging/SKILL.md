---
name: relay-debugging
description: Diagnose FFmpeg relay failures, stalled streams, signal probe errors, and local HLS loopback monitor issues in GoLive.
---

# Relay Debugging Procedure

1. Query `GET /api/diagnostics` to verify `ffmpeg`, `ffprobe`, database ping, and required encoders (`libx264`, `aac`).
2. Run a signal probe (`POST /api/tools/probe` with `sampleSeconds: 3`) against the failing source URL:
   - Check `reachable`, `latencyMs`, and `error`.
   - Check `warnings` for non-H.264 video codecs when using passthrough (`resolution: original`) to RTMP.
   - Check `sample.speed`: values below `0.95` indicate upstream bandwidth or decode bottlenecks.
3. Inspect stream logs via `GET /api/streams/{id}/logs` or `GET /api/logs?stream={id}` to read scrubbed FFmpeg stderr output.
4. If local HLS loopback fails to play:
   - Confirm the stream has `loopback: true` or was started via `POST /api/tools/loopback`.
   - Verify segments (`index.m3u8` and `seg_00000.ts`) are generated in `GOLIVE_LOOPBACK_DIR/<id>`.
   - Ensure the source produces keyframes at least every 2 to 4 seconds; long GOP intervals delay the first HLS segment.
5. For unit-level reproduction, run `go test ./internal/httpapi -run TestLoopbackEndToEnd -count=1` and `go test ./internal/media -v`.
