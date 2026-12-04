import { useState } from "react";
import { api, type ProbeResult } from "@/lib/api";
import { formatBitrate } from "@/lib/format";
import { PageBreadcrumb } from "@/components/common/PageBreadcrumb";
import { ComponentCard } from "@/components/common/ComponentCard";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";

export function SignalTestPage() {
  const [url, setUrl] = useState("");
  const [type, setType] = useState("");
  const [sampleSeconds, setSampleSeconds] = useState(3);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sourceType, setSourceType] = useState("");
  const [result, setResult] = useState<ProbeResult | null>(null);

  const runProbe = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await api.probe(url, type, sampleSeconds);
      setSourceType(res.sourceType);
      setResult(res.result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Signal test failed");
      setResult(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageBreadcrumb title="Signal Test" />

      {error && <Alert variant="error" title="Probe Request Failed" message={error} />}

      <ComponentCard
        title="Source Signal Probe"
        description="Inspect reachability, startup latency, codecs, resolution, frame rate, audio tracks, and realtime decode throughput for HLS (.m3u8), HTTP-FLV (.flv), RTMP, or SRT feeds."
      >
        <form onSubmit={runProbe} className="grid grid-cols-1 gap-4 md:grid-cols-12">
          <div className="md:col-span-6">
            <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">Source URL</label>
            <input
              required
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://example.com/live/index.m3u8"
              className="h-10 w-full rounded-lg border border-gray-300 bg-transparent px-3 font-mono text-sm dark:border-gray-700"
            />
          </div>
          <div className="md:col-span-2">
            <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">Protocol</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value)}
              className="h-10 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-900"
            >
              <option value="">Auto</option>
              <option value="hls">HLS</option>
              <option value="flv">HTTP-FLV</option>
              <option value="rtmp">RTMP</option>
              <option value="srt">SRT</option>
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">Sample (sec)</label>
            <input
              type="number"
              min={0}
              max={15}
              value={sampleSeconds}
              onChange={(e) => setSampleSeconds(Number(e.target.value))}
              className="h-10 w-full rounded-lg border border-gray-300 bg-transparent px-3 text-sm dark:border-gray-700"
            />
          </div>
          <div className="flex items-end md:col-span-2">
            <Button type="submit" disabled={busy} className="w-full">
              {busy ? "Probing..." : "Run Test"}
            </Button>
          </div>
        </form>
      </ComponentCard>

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
            <ComponentCard title="Decode Throughput Sample" description={`Measured over ${result.sample.seconds.toFixed(1)}s`}>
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

          <ComponentCard title="Elementary Streams">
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
