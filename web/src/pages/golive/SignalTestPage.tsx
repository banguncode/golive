import { useEffect, useRef, useState } from "react";
import { api, type ProbeResult, type Telemetry } from "@/lib/api";
import { useEvents } from "@/context/EventsContext";
import { useI18n } from "@/context/I18nContext";
import { formatBitrate, formatBytes, formatDuration, statusColor } from "@/lib/format";
import { PageBreadcrumb } from "@/components/common/PageBreadcrumb";
import { ComponentCard } from "@/components/common/ComponentCard";
import { HlsPlayer } from "@/components/common/HlsPlayer";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { SelectDropdown } from "@/components/ui/SelectDropdown";

const protocolOptions = [
  { label: "Auto-detect", value: "" },
  { label: "HLS (.m3u8)", value: "hls" },
  { label: "HTTP-FLV (.flv)", value: "flv" },
  { label: "RTMP", value: "rtmp" },
  { label: "SRT", value: "srt" },
];

export function SignalTestPage() {
  const { t } = useI18n();
  const { telemetryByStream, recentLogs } = useEvents();

  const [url, setUrl] = useState("");
  const [type, setType] = useState("");
  const [sampleSeconds, setSampleSeconds] = useState(3);
  const [probing, setProbing] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [error, setError] = useState("");
  const [sourceType, setSourceType] = useState("");
  const [result, setResult] = useState<ProbeResult | null>(null);

  const [sessionId, setSessionId] = useState("");
  const [playlist, setPlaylist] = useState("");
  const sessionIdRef = useRef("");

  const live: Telemetry | undefined = sessionId ? telemetryByStream[sessionId] : undefined;
  const sessionLogs = recentLogs.filter((l) => l.streamId === sessionId);

  useEffect(() => {
    sessionIdRef.current = sessionId;
  }, [sessionId]);

  useEffect(() => {
    return () => {
      if (sessionIdRef.current) {
        void api.stopLoopback(sessionIdRef.current).catch(() => {});
      }
    };
  }, []);

  const handleExtract = async () => {
    if (!url.trim()) return;
    setError("");
    setExtracting(true);
    try {
      const res = await api.extract(url);
      setUrl(res.url);
      setType(res.sourceType);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to extract stream URL");
    } finally {
      setExtracting(false);
    }
  };

  const runProbe = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setProbing(true);
    try {
      const res = await api.probe(url, type, sampleSeconds);
      setSourceType(res.sourceType);
      setResult(res.result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Signal test failed");
      setResult(null);
    } finally {
      setProbing(false);
    }
  };

  const togglePreview = async () => {
    setError("");
    if (sessionId) {
      setPreviewBusy(true);
      try {
        await api.stopLoopback(sessionId);
      } finally {
        setSessionId("");
        setPlaylist("");
        setPreviewBusy(false);
      }
      return;
    }
    if (!url.trim()) {
      setError("Source URL is required");
      return;
    }
    setPreviewBusy(true);
    try {
      const res = await api.startLoopback(url, type);
      setSessionId(res.id);
      setPlaylist(res.playlist);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start local preview");
    } finally {
      setPreviewBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageBreadcrumb title={t("signal.title")} />

      {error && <Alert variant="error" title="Signal Test Error" message={error} />}

      <ComponentCard title={t("signal.cardTitle")} description={t("signal.cardDesc")}>
        <form onSubmit={runProbe} className="grid grid-cols-1 gap-4 md:grid-cols-12">
          <div className="md:col-span-5">
            <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">
              {t("signal.sourceUrl")}
            </label>
            <div className="flex gap-2">
              <input
                required
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://id.shp.ee/... or https://example.com/live/index.m3u8"
                className="h-10 flex-1 rounded-[10px] border border-gray-300 bg-transparent px-3 font-mono text-sm dark:border-gray-700"
              />
              <Button
                variant="outline"
                size="sm"
                disabled={extracting || !url.trim()}
                onClick={() => void handleExtract()}
              >
                {extracting ? t("common.extracting") : t("common.extractUrl")}
              </Button>
            </div>
          </div>
          <div className="md:col-span-2">
            <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">
              {t("signal.protocol")}
            </label>
            <SelectDropdown value={type} options={protocolOptions} onChange={setType} />
          </div>
          <div className="md:col-span-2">
            <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">
              {t("signal.sampleSec")}
            </label>
            <input
              type="number"
              min={0}
              max={15}
              value={sampleSeconds}
              onChange={(e) => setSampleSeconds(Number(e.target.value))}
              className="h-10 w-full rounded-[10px] border border-gray-300 bg-transparent px-3 text-sm dark:border-gray-700"
            />
          </div>
          <div className="flex items-end gap-2 md:col-span-3">
            <Button type="submit" disabled={probing} className="flex-1">
              {probing ? t("signal.probing") : t("signal.runProbe")}
            </Button>
            <Button
              type="button"
              variant={sessionId ? "danger" : "outline"}
              disabled={previewBusy}
              onClick={() => void togglePreview()}
              className="flex-1"
            >
              {sessionId ? t("signal.stopPreview") : t("signal.startPreview")}
            </Button>
          </div>
        </form>
      </ComponentCard>

      {playlist && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <div className="xl:col-span-8">
            <ComponentCard
              title={t("signal.previewTitle")}
              description={`Playlist: ${playlist}`}
              action={live ? <Badge color={statusColor(live.status)}>{live.status}</Badge> : undefined}
            >
              <HlsPlayer src={playlist} />
            </ComponentCard>
          </div>

          <div className="space-y-6 xl:col-span-4">
            <ComponentCard title={t("signal.previewTelemetry")}>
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
              <div className="max-h-48 overflow-y-auto rounded-lg bg-gray-950 p-3 font-mono text-xs text-gray-200">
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

      {result && (
        <div className="space-y-6">
          {!result.reachable && (
            <Alert variant="error" title="Source Unreachable" message={result.error || "Probe failed"} />
          )}

          {result.warnings.length > 0 && (
            <Alert
              variant="warning"
              title="Compatibility Warnings"
              message={
                <ul className="list-disc space-y-1 pl-4">
                  {result.warnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              }
            />
          )}

          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <div className="rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-white/[0.03]">
              <p className="text-xs text-gray-500">Reachability</p>
              <div className="mt-2">
                <Badge color={result.reachable ? "success" : "error"}>
                  {result.reachable ? "Reachable" : "Unreachable"}
                </Badge>
              </div>
            </div>
            <div className="rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-white/[0.03]">
              <p className="text-xs text-gray-500">Probe Latency</p>
              <p className="mt-1 text-lg font-semibold">{result.latencyMs} ms</p>
            </div>
            <div className="rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-white/[0.03]">
              <p className="text-xs text-gray-500">Detected Format</p>
              <p className="mt-1 text-lg font-semibold">{result.format || sourceType || "-"}</p>
            </div>
            <div className="rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-white/[0.03]">
              <p className="text-xs text-gray-500">Container Bitrate</p>
              <p className="mt-1 text-lg font-semibold">{formatBitrate(result.bitrateKbps)}</p>
            </div>
          </div>

          {result.sample && (
            <ComponentCard
              title={t("signal.throughputSample")}
              description={`Measured over ${result.sample.seconds.toFixed(1)}s`}
            >
              <div className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-5">
                <div>
                  <p className="text-xs text-gray-500">Frames Decoded</p>
                  <p className="font-semibold">{result.sample.frames}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Average FPS</p>
                  <p className="font-semibold">{result.sample.avgFps.toFixed(1)}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Measured Speed</p>
                  <p className="font-semibold">{result.sample.speed.toFixed(2)}x</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Dropped Frames</p>
                  <p className="font-semibold">{result.sample.dropped}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Duplicated Frames</p>
                  <p className="font-semibold">{result.sample.duplicated}</p>
                </div>
              </div>
            </ComponentCard>
          )}

          <ComponentCard title={t("signal.elementaryStreams")}>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-gray-100 text-xs font-medium text-gray-500 uppercase dark:border-gray-800">
                    <th className="py-3 pr-4">Index</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Codec</th>
                    <th className="px-4 py-3">Profile</th>
                    <th className="px-4 py-3">Resolution / Audio</th>
                    <th className="px-4 py-3">FPS</th>
                    <th className="px-4 py-3">Bitrate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {result.streams.map((s) => (
                    <tr key={s.index}>
                      <td className="py-3 pr-4">#{s.index}</td>
                      <td className="px-4 py-3 capitalize">{s.type}</td>
                      <td className="px-4 py-3 font-mono text-xs">{s.codec}</td>
                      <td className="px-4 py-3">{s.profile || "-"}</td>
                      <td className="px-4 py-3">
                        {s.type === "video"
                          ? `${s.width}x${s.height}`
                          : s.sampleRate
                            ? `${s.sampleRate} Hz, ${s.channels} ch`
                            : "-"}
                      </td>
                      <td className="px-4 py-3">{s.fps ? s.fps.toFixed(2) : "-"}</td>
                      <td className="px-4 py-3">{s.bitrateKbps ? formatBitrate(s.bitrateKbps) : "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </ComponentCard>
        </div>
      )}
    </div>
  );
}
