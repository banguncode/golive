import { useEffect, useState } from "react";
import { api, type Telemetry } from "@/lib/api";
import { useEvents } from "@/context/EventsContext";
import { formatBitrate, formatBytes, formatDuration, statusColor } from "@/lib/format";
import { PageBreadcrumb } from "@/components/common/PageBreadcrumb";
import { ComponentCard } from "@/components/common/ComponentCard";
import { HlsPlayer } from "@/components/common/HlsPlayer";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";

export function LoopbackPage() {
  const [url, setUrl] = useState("");
  const [type, setType] = useState("");
  const [sessionId, setSessionId] = useState("");
  const [playlist, setPlaylist] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { telemetryByStream, recentLogs } = useEvents();

  const live: Telemetry | undefined = sessionId ? telemetryByStream[sessionId] : undefined;
  const sessionLogs = recentLogs.filter((l) => l.streamId === sessionId);

  useEffect(() => {
    return () => {
      if (sessionId) {
        void api.stopLoopback(sessionId).catch(() => {});
      }
    };
  }, [sessionId]);

  const start = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      if (sessionId) {
        await api.stopLoopback(sessionId).catch(() => {});
      }
      const res = await api.startLoopback(url, type);
      setSessionId(res.id);
      setPlaylist(res.playlist);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start loopback monitor");
    } finally {
      setBusy(false);
    }
  };

  const stop = async () => {
    if (!sessionId) return;
    setBusy(true);
    try {
      await api.stopLoopback(sessionId);
    } finally {
      setSessionId("");
      setPlaylist("");
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageBreadcrumb title="Loopback Monitor" />

      {error && <Alert variant="error" title="Loopback Error" message={error} />}

      <ComponentCard
        title="Local HLS Loopback Test"
        description="Ingest any HLS (.m3u8), HTTP-FLV (.flv), RTMP, or SRT feed into a local ephemeral HLS playlist to verify audio and video before pushing live. Sessions stop automatically after 10 minutes."
      >
        <form onSubmit={start} className="grid grid-cols-1 gap-4 md:grid-cols-12">
          <div className="md:col-span-7">
            <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">Source URL</label>
            <input
              required
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="rtmp://example.com/live/feed or https://example.com/index.m3u8"
              className="h-10 w-full rounded-lg border border-gray-300 bg-transparent px-3 font-mono text-sm dark:border-gray-700"
            />
          </div>
          <div className="md:col-span-3">
            <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">Protocol Hint</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value)}
              className="h-10 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-900"
            >
              <option value="">Auto-detect</option>
              <option value="hls">HLS (.m3u8)</option>
              <option value="flv">HTTP-FLV (.flv)</option>
              <option value="rtmp">RTMP</option>
              <option value="srt">SRT</option>
            </select>
          </div>
          <div className="flex items-end gap-2 md:col-span-2">
            {sessionId ? (
              <Button variant="danger" onClick={stop} disabled={busy} className="w-full">
                Stop
              </Button>
            ) : (
              <Button type="submit" variant="primary" disabled={busy} className="w-full">
                {busy ? "Starting..." : "Start Test"}
              </Button>
            )}
          </div>
        </form>
      </ComponentCard>

      {playlist && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <div className="xl:col-span-8">
            <ComponentCard
              title="Local HLS Playback"
              description={`Playlist endpoint: ${playlist}`}
              action={live ? <Badge color={statusColor(live.status)}>{live.status}</Badge> : undefined}
            >
              <HlsPlayer src={playlist} />
            </ComponentCard>
          </div>

          <div className="space-y-6 xl:col-span-4">
            <ComponentCard title="Loopback Telemetry">
              <dl className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <dt className="text-xs text-gray-500">Bitrate</dt>
                  <dd className="font-semibold">{formatBitrate(live?.bitrateKbps ?? 0)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-gray-500">FPS</dt>
                  <dd className="font-semibold">{(live?.fps ?? 0).toFixed(1)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-gray-500">Speed</dt>
                  <dd className="font-semibold">{(live?.speed ?? 0).toFixed(2)}x</dd>
                </div>
                <div>
                  <dt className="text-xs text-gray-500">Transferred</dt>
                  <dd className="font-semibold">{formatBytes(live?.outBytes ?? 0)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-gray-500">Frames</dt>
                  <dd className="font-semibold">{live?.frame ?? 0}</dd>
                </div>
                <div>
                  <dt className="text-xs text-gray-500">Uptime</dt>
                  <dd className="font-semibold">{formatDuration(live?.uptimeSec ?? 0)}</dd>
                </div>
              </dl>
            </ComponentCard>

            <ComponentCard title="Session Log">
              <div className="max-h-56 overflow-y-auto rounded-lg bg-gray-950 p-3 font-mono text-xs text-gray-200">
                {sessionLogs.length === 0 ? (
                  <p className="text-gray-500">Waiting for FFmpeg output...</p>
                ) : (
                  sessionLogs.map((l, idx) => (
                    <div key={idx} className="py-0.5">
                      <span className="text-gray-500">{new Date(l.ts).toLocaleTimeString()} </span>
                      {l.message}
                    </div>
                  ))
                )}
              </div>
            </ComponentCard>
          </div>
        </div>
      )}
    </div>
  );
}
