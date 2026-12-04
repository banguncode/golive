---
name: add-platform
description: Add a new streaming destination platform or output protocol to GoLive across backend presets, validation, and UI.
---

# Adding a Streaming Platform

1. Add the preset entry to `Presets` in `internal/platform/platform.go` with `ID`, `Name`, `IngestURL`, `OutputProtocol`, `Description`, and `Editable`.
2. If introducing a new output protocol:
   - Update the `CHECK` constraint in a new SQL migration under `internal/store/migrations/`.
   - Add scheme validation in `media.ParseDestination` (`internal/media/source.go`).
   - Add primary and tee muxer output options in `Job.primaryOutput` (`internal/media/args.go`).
   - Add unit tests in `internal/media/media_test.go`.
3. Update `web/src/pages/golive/StreamsPage.tsx` if any protocol-specific form fields are required (platform dropdown populates automatically from `GET /api/options`).
4. Run `go test ./...` and `cd web && npm run build`.
