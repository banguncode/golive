FROM node:22-alpine AS web
WORKDIR /src/web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/ ./
RUN npm run build

FROM golang:1.27-alpine AS builder
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY main.go ./
COPY bootstrap/ ./bootstrap/
COPY database/ ./database/
COPY resources/ ./resources/
COPY routes/ ./routes/
COPY internal/ ./internal/
COPY --from=web /src/internal/webui/dist ./internal/webui/dist
ARG VERSION=dev
RUN CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w -X main.version=${VERSION}" -o /out/golive .

FROM mwader/static-ffmpeg:latest AS ffmpeg

FROM alpine:3.21
RUN apk add --no-cache chromium xz gcompat ca-certificates tzdata \
  && addgroup -S golive && adduser -S -G golive golive \
  && mkdir -p /data && chown -R golive:golive /data
COPY --from=ffmpeg /ffmpeg /usr/local/bin/ffmpeg
COPY --from=ffmpeg /ffprobe /usr/local/bin/ffprobe
COPY --from=builder /out/golive /usr/local/bin/golive
USER golive
WORKDIR /data
ENV GOLIVE_ADDR=:7474 \
    GOLIVE_ENV=production \
    GOLIVE_DATA_DIR=/data \
    GOLIVE_CHROME_PATH=/usr/bin/chromium-browser
EXPOSE 7474
VOLUME ["/data"]
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:7474/api/health || exit 1
ENTRYPOINT ["golive"]
