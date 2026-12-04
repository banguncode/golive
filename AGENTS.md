# GoLive Agent Guide

GoLive is a Go + React (TailAdmin) live stream relay platform.

## Build and Verification Commands

1. Frontend typecheck and production build (writes to `internal/webui/dist`):
   `cd web && npm run typecheck && npm run build`
2. Backend format, vet, and tests:
   `gofmt -l . && go vet ./... && go test -count=1 ./...`
3. Full binary build:
   `go build -o bin/golive ./cmd/golive`

## Project Conventions

1. Backend packages live under `internal/` (`auth`, `config`, `httpapi`, `media`, `platform`, `relay`, `secret`, `store`, `webui`).
2. Frontend source lives under `web/src/` using React 19, TypeScript, Tailwind CSS v4 (TailAdmin tokens in `web/src/index.css`), ApexCharts, and hls.js.
3. Never commit co-author or contributor trailers in git commits.
4. After every verified change, commit with a clear message and push directly to `origin/main` without asking for confirmation.
5. Keep code and documentation free of emojis, em-dashes, decorative symbols, and redundant inline comments. Write docstrings on exported Go symbols and complex module entry points.
