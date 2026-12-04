---
name: release-build
description: Build the React TailAdmin frontend, embed it into the Go binary, run full verification tests, and build the optional Docker image.
---

# Release Build Procedure

1. Build the React frontend into `internal/webui/dist`:
   ```bash
   cd web
   npm ci
   npm run typecheck
   npm run build
   cd ..
   ```
2. Verify Go formatting, static analysis, and tests:
   ```bash
   gofmt -l .
   go vet ./...
   go test -count=1 ./...
   ```
3. Compile the self-contained binary:
   ```bash
   CGO_ENABLED=0 go build -trimpath -ldflags="-s -w -X main.version=1.0.0" -o bin/golive ./cmd/golive
   ```
4. Optional Docker build:
   ```bash
   docker build --build-arg VERSION=1.0.0 -t golive:1.0.0 .
   ```
5. Smoke test the binary by hitting `GET /api/health` and `GET /api/ready`.
