import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import type { ApexOptions } from "apexcharts";
import { api, type LogLine, type StreamRecord, type Telemetry, type TelemetrySample } from "@/lib/api";
import { useEvents } from "@/context/EventsContext";
import { formatBitrate, formatBytes, formatDuration, statusColor } from "@/lib/format";
import { PageBreadcrumb } from "@/components/common/PageBreadcrumb";
import { ComponentCard } from "@/components/common/ComponentCard";
import { ApexChart } from "@/components/common/ApexChart";
import { HlsPlayer } from "@/components/common/HlsPlayer";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";

export function TelemetryPage() {
  const [params, setParams] = useSearchParams();
  const [streams, setStreams] = useState<StreamRecord[]>([]);
  const [selectedId, setSelectedId] = useState(params.get("stream") || "");
  const [tel, setTel] = useState<Telemetry | null>(null);
  const [samples, setSamples] = useState<TelemetrySample[]>([]);
  const [logs, setLogs] = useState<LogLine[]>([]);
  const [running, setRunning] = useState(false);
  const { telemetryByStream, recentLogs } = useEvents();

  useEffect(() => {
    void api.listStreams().then((res) => {
      const list = res.streams || [];
      setStreams(list);
      if (!selectedId && list.length > 0) {
        const active = list.find((s) => s.status === "streaming") || list[0];
        setSelectedId(active.id);
      }
    });
  }, [selectedId]);

  const loadSelected = useCallback(async (id: string) => {
    if (!id) return;
    const [tRes, lRes] = await Promise.all([api.telemetry(id), api.streamLogs(id)]);
    setTel(tRes.telemetry);
    setSamples(tRes.samples || []);
    setRunning(tRes.running);
    setLogs(lRes.logs || []);
  }, []);

  useEffect(() => {
    if (!selectedId) return;
    void loadSelected(selectedId);
  }, [selectedId, loadSelected]);

  useEffect(() => {
    if (!selectedId) return;
    const live = telemetryByStream[selectedId];
    if (!live) return;
    setTel(live);
    setRunning(live.status === "streaming" || live.status === "starting" || live.status === "retrying");
    if (live.status === "streaming") {
      setSamples((prev) => {
        const point: TelemetrySample = { t: live.updatedAt, bitrate: live.bitrateKbps, fps: live.fps, speed: live.speed };
        if (prev.length > 0 && prev[prev.length - 1].t === point.t) return prev;
        return [...prev, point].slice(-120);
      });
    }
  }, [selectedId, telemetryByStream]);

  useEffect(() => {
    if (!selectedId || recentLogs.length === 0) return;
    const newest = recentLogs[0];
    if (newest.streamId !== selectedId) return;
    setLogs((prev) => [...prev, newest].slice(-200));
  }, [selectedId, recentLogs]);

  const selectedStream = streams.find((s) => s.id === selectedId) || null;

  const bitrateOptions: ApexOptions = useMemo(
    () => ({
      colors: ["#465FFF"],
      stroke: { curve: "smooth", width: 2 },
      dataLabels: { enabled: false },
      xaxis: {
        categories: samples.map((s) => new Date(s.t).toLocaleTimeString()),
        labels: { show: false },
      },
      yaxis: { title: { text: "kbps" } },
      grid: { borderColor: "#E4E7EC", strokeDashArray: 4 },
    }),
    [samples],
  );

  const fpsOptions: ApexOptions = useMemo(
    () => ({
      colors: ["#12B76A", "#F79009"],
      stroke: { curve: "smooth", width: 2 },
      dataLabels: { enabled: false },
      xaxis: {
        categories: samples.map((s) => new Date(s.t).toLocaleTimeString()),
        labels: { show: false },
      },
      grid: { borderColor: "#E4E7EC", strokeDashArray: 4 },
    }),
    [samples],
  );

  const onSelect = (id: string) => {
    setSelectedId(id);
    setParams(id ? { stream: id } : {});
  };

  return (
    <div className="space-y-6">
      <PageBreadcrumb title="Encoder Telemetry" />

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-white/[0.03]">
        <div className="flex flex-wrap items-center gap-3">
          <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Channel</label>
          <select
            value={selectedId}
            onChange={(e) => onSelect(e.target.value)}
            className="h-10 min-w-64 rounded-lg border border-gray-300 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-900"
          >
            {streams.length === 0 && <option value="">No streams configured</option>}
            {streams.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title} ({s.platform})
              </option>
            ))}
          </select>
          {tel && (
            <>
              <Badge color={statusColor(tel.status)}>{tel.status}</Badge>
              <Badge color={statusColor(tel.health)}>{tel.health}</Badge>
            </>
          )}
        </div>
        {selectedId && (
          <div className="flex items-center gap-2">
            {running ? (
              <Button size="sm" variant="danger" onClick={() => void api.stopStream(selectedId).then(() => loadSelected(selectedId))}>
                Stop Relay
              </Button>
            ) : (
              <Button size="sm" variant="primary" onClick={() => void api.startStream(selectedId).then(() => loadSelected(selectedId))}>
                Start Relay
              </Button>
            )}
            <Button size="sm" variant="outline" onClick={() => void loadSelected(selectedId)}>
              Refresh
            </Button>
          </div>
        )}
      </div>

      {tel && (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4 xl:grid-cols-6">
          <div className="rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-white/[0.03]">
            <p className="text-xs text-gray-500">Bitrate</p>
            <p className="mt-1 text-lg font-semibold">{formatBitrate(tel.bitrateKbps)}</p>
          </div>
          <div className="rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-white/[0.03]">
            <p className="text-xs text-gray-500">FPS</p>
            <p className="mt-1 text-lg font-semibold">{tel.fps.toFixed(1)}</p>
          </div>
          <div className="rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-white/[0.03]">
            <p className="text-xs text-gray-500">Encode Speed</p>
            <p className="mt-1 text-lg font-semibold">{tel.speed.toFixed(2)}x</p>
          </div>
          <div className="rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-white/[0.03]">
            <p className="text-xs text-gray-500">Dropped / Dup</p>
            <p className="mt-1 text-lg font-semibold">{tel.dropped} / {tel.duplicated}</p>
          </div>
          <div className="rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-white/[0.03]">
            <p className="text-xs text-gray-500">Output Volume</p>
            <p className="mt-1 text-lg font-semibold">{formatBytes(tel.outBytes)}</p>
          </div>
          <div className="rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-white/[0.03]">
            <p className="text-xs text-gray-500">Uptime / Restarts</p>
            <p className="mt-1 text-lg font-semibold">{formatDuration(tel.uptimeSec)} ({tel.restarts})</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <ComponentCard title="Output Bitrate History" description="Live encoder bitrate samples (kbps)">
          <ApexChart
            type="line"
            height={260}
            options={bitrateOptions}
            series={[{ name: "Bitrate (kbps)", data: samples.map((s) => Math.round(s.bitrate)) }]}
          />
        </ComponentCard>

        <ComponentCard title="Frame Rate & Realtime Speed" description="Target speed is 1.00x or higher">
          <ApexChart
            type="line"
            height={260}
            options={fpsOptions}
            series={[
              { name: "FPS", data: samples.map((s) => Number(s.fps.toFixed(1))) },
              { name: "Speed (x10)", data: samples.map((s) => Number((s.speed * 10).toFixed(1))) },
            ]}
          />
        </ComponentCard>
      </div>

      {selectedStream?.loopback && running && (
        <ComponentCard
          title="Local HLS Loopback Preview"
          description="Mirrored locally via FFmpeg tee muxer without extra re-encoding"
        >
          <HlsPlayer src={`/api/loopback/${encodeURIComponent(selectedStream.id)}/index.m3u8`} />
        </ComponentCard>
      )}

      <ComponentCard title="Encoder Process Log" description="Credentials and stream keys are redacted automatically">
        <div className="max-h-72 overflow-y-auto rounded-xl bg-gray-950 p-4 font-mono text-xs text-gray-200">
          {logs.length === 0 ? (
            <p className="text-gray-500">No log entries for this channel.</p>
          ) : (
            logs.map((l, i) => (
              <div key={i} className="py-0.5">
                <span className="text-gray-500">{new Date(l.ts).toLocaleTimeString()} </span>
                <span
                  className={
                    l.level === "error" ? "text-error-400" : l.level === "warn" ? "text-warning-400" : "text-success-400"
                  }
                >
                  [{l.level.toUpperCase()}]
                </span>{" "}
                <span className="text-brand-400">({l.source})</span> {l.message}
              </div>
            ))
          )}
        </div>
      </ComponentCard>
    </div>
  );
}
