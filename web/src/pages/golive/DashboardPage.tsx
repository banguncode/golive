import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "@inertiajs/react";
import type { ApexOptions } from "apexcharts";
import { api, type DashboardData, type Telemetry } from "@/lib/api";
import { useEvents } from "@/context/EventsContext";
import { useI18n } from "@/context/I18nContext";
import { formatBitrate, formatBytes, formatDuration, formatTimestamp, statusColor } from "@/lib/format";
import { ApexChart } from "@/components/common/ApexChart";
import { ComponentCard } from "@/components/common/ComponentCard";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";

export function DashboardPage() {
  const { t } = useI18n();
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState("");
  const [bitrateHistory, setBitrateHistory] = useState<{ t: string; kbps: number }[]>([]);
  const { telemetryByStream } = useEvents();

  const load = useCallback(async () => {
    try {
      const res = await api.dashboard();
      setData(res);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load dashboard");
    }
  }, []);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 10000);
    return () => window.clearInterval(timer);
  }, [load]);

  const activeList: Telemetry[] = useMemo(() => {
    const map = new Map<string, Telemetry>();
    for (const item of data?.active ?? []) {
      map.set(item.streamId, item);
    }
    for (const [id, item] of Object.entries(telemetryByStream)) {
      if (item.status === "streaming" || item.status === "starting" || item.status === "retrying") {
        map.set(id, item);
      } else {
        map.delete(id);
      }
    }
    return Array.from(map.values());
  }, [data, telemetryByStream]);

  const liveTotalBitrate = useMemo(
    () => activeList.reduce((sum, item) => sum + (item.bitrateKbps || 0), 0),
    [activeList],
  );

  useEffect(() => {
    setBitrateHistory((prev) => {
      const next = [...prev, { t: new Date().toLocaleTimeString(), kbps: Math.round(liveTotalBitrate) }];
      return next.slice(-24);
    });
  }, [liveTotalBitrate]);

  const capacityPct = data && data.capacity > 0 ? Math.min(100, Math.round((activeList.length / data.capacity) * 100)) : 0;

  const radialOptions: ApexOptions = useMemo(
    () => ({
      colors: ["#465FFF"],
      plotOptions: {
        radialBar: {
          startAngle: -90,
          endAngle: 90,
          hollow: { size: "72%" },
          track: { background: "#E4E7EC", strokeWidth: "100%", margin: 5 },
          dataLabels: {
            name: { show: false },
            value: { fontSize: "28px", fontWeight: 600, offsetY: -12, formatter: (val) => `${Math.round(val)}%` },
          },
        },
      },
      stroke: { lineCap: "round" },
    }),
    [],
  );

  const areaOptions: ApexOptions = useMemo(
    () => ({
      colors: ["#465FFF"],
      stroke: { curve: "smooth", width: 2 },
      fill: { type: "gradient", gradient: { opacityFrom: 0.35, opacityTo: 0.02 } },
      dataLabels: { enabled: false },
      xaxis: { categories: bitrateHistory.map((p) => p.t), labels: { show: false } },
      yaxis: { title: { text: "kbps" } },
      grid: { borderColor: "#E4E7EC", strokeDashArray: 4 },
    }),
    [bitrateHistory],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-gray-800 dark:text-white/90">{t("dashboard.title")}</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400">{t("dashboard.subtitle")}</p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/signal-test">
            <Button variant="outline" size="sm">{t("nav.signalTest")}</Button>
          </Link>
          <Link href="/streams">
            <Button variant="primary" size="sm">{t("dashboard.manageStreams")}</Button>
          </Link>
        </div>
      </div>

      {error && <Alert variant="error" title="Dashboard Error" message={error} />}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4 md:gap-6">
        <div className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/[0.03]">
          <p className="text-sm text-gray-500 dark:text-gray-400">{t("dashboard.configuredStreams")}</p>
          <div className="mt-3 flex items-end justify-between">
            <h4 className="text-title-sm font-bold text-gray-800 dark:text-white/90">{data?.totalStreams ?? 0}</h4>
            <Badge color="primary" size="sm">{activeList.length} live</Badge>
          </div>
        </div>

        <div className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/[0.03]">
          <p className="text-sm text-gray-500 dark:text-gray-400">{t("dashboard.aggregateBitrate")}</p>
          <div className="mt-3 flex items-end justify-between">
            <h4 className="text-title-sm font-bold text-gray-800 dark:text-white/90">
              {formatBitrate(liveTotalBitrate)}
            </h4>
            <Badge color={liveTotalBitrate > 0 ? "success" : "gray"} size="sm">Live</Badge>
          </div>
        </div>

        <div className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/[0.03]">
          <p className="text-sm text-gray-500 dark:text-gray-400">{t("dashboard.completedSessions")}</p>
          <div className="mt-3 flex items-end justify-between">
            <h4 className="text-title-sm font-bold text-gray-800 dark:text-white/90">{data?.totalSessions ?? 0}</h4>
            <Badge color="info" size="sm">{t("nav.history")}</Badge>
          </div>
        </div>

        <div className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/[0.03]">
          <p className="text-sm text-gray-500 dark:text-gray-400">{t("dashboard.totalTime")}</p>
          <div className="mt-3 flex items-end justify-between">
            <h4 className="text-title-sm font-bold text-gray-800 dark:text-white/90">
              {formatDuration(data?.totalSeconds ?? 0)}
            </h4>
            <Badge color="gray" size="sm">Cumulative</Badge>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-12 gap-4 md:gap-6">
        <div className="col-span-12 xl:col-span-8">
          <ComponentCard title="Aggregate Output Bitrate" description="Live sum of active relay bitrates (kbps)">
            <ApexChart
              type="area"
              height={260}
              options={areaOptions}
              series={[{ name: "Bitrate (kbps)", data: bitrateHistory.map((p) => p.kbps) }]}
            />
          </ComponentCard>
        </div>

        <div className="col-span-12 xl:col-span-4">
          <ComponentCard
            title="Relay Capacity"
            description={`${activeList.length} of ${data?.capacity ?? 0} concurrent slots in use`}
          >
            <ApexChart type="radialBar" height={240} options={radialOptions} series={[capacityPct]} />
            <div className="mt-2 grid grid-cols-2 gap-3 border-t border-gray-100 pt-4 text-center dark:border-gray-800">
              <div>
                <p className="text-xs text-gray-500 dark:text-gray-400">Active</p>
                <p className="text-lg font-semibold text-gray-800 dark:text-white">{activeList.length}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500 dark:text-gray-400">Max Slots</p>
                <p className="text-lg font-semibold text-gray-800 dark:text-white">{data?.capacity ?? 0}</p>
              </div>
            </div>
          </ComponentCard>
        </div>
      </div>

      <ComponentCard
        title="Active Relays"
        description="Live encoder telemetry pushed over Server-Sent Events"
        action={
          <Link href="/telemetry" className="text-sm font-medium text-brand-500 hover:underline">
            Full Telemetry
          </Link>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-gray-100 text-xs font-medium text-gray-500 uppercase dark:border-gray-800 dark:text-gray-400">
                <th className="py-3 pr-4">Stream ID</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Health</th>
                <th className="px-4 py-3">FPS</th>
                <th className="px-4 py-3">Bitrate</th>
                <th className="px-4 py-3">Speed</th>
                <th className="px-4 py-3">Transferred</th>
                <th className="px-4 py-3">Uptime</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
              {activeList.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-gray-500 dark:text-gray-400">
                    No active relays right now. Start a stream from the Streams page.
                  </td>
                </tr>
              ) : (
                activeList.map((item) => (
                  <tr key={item.streamId}>
                    <td className="py-3 pr-4 font-mono text-xs text-gray-800 dark:text-white/90">
                      <Link href={`/telemetry?stream=${encodeURIComponent(item.streamId)}`} className="text-brand-500 hover:underline">
                        {item.streamId.slice(0, 14)}
                      </Link>
                    </td>
                    <td className="px-4 py-3"><Badge color={statusColor(item.status)} size="sm">{item.status}</Badge></td>
                    <td className="px-4 py-3"><Badge color={statusColor(item.health)} size="sm">{item.health}</Badge></td>
                    <td className="px-4 py-3">{item.fps.toFixed(1)}</td>
                    <td className="px-4 py-3">{formatBitrate(item.bitrateKbps)}</td>
                    <td className="px-4 py-3">{item.speed.toFixed(2)}x</td>
                    <td className="px-4 py-3">{formatBytes(item.outBytes)}</td>
                    <td className="px-4 py-3">{formatDuration(item.uptimeSec)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </ComponentCard>

      <ComponentCard
        title="Recent Sessions"
        action={
          <Link href="/history" className="text-sm font-medium text-brand-500 hover:underline">
            View All History
          </Link>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-gray-100 text-xs font-medium text-gray-500 uppercase dark:border-gray-800 dark:text-gray-400">
                <th className="py-3 pr-4">Title</th>
                <th className="px-4 py-3">Platform</th>
                <th className="px-4 py-3">Resolution</th>
                <th className="px-4 py-3">Duration</th>
                <th className="px-4 py-3">Ended</th>
                <th className="px-4 py-3">Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
              {(data?.recent ?? []).length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-gray-500 dark:text-gray-400">
                    No completed sessions yet.
                  </td>
                </tr>
              ) : (
                (data?.recent ?? []).map((row) => (
                  <tr key={row.id}>
                    <td className="py-3 pr-4 font-medium text-gray-800 dark:text-white/90">{row.title}</td>
                    <td className="px-4 py-3 capitalize">{row.platform}</td>
                    <td className="px-4 py-3">{row.resolution}</td>
                    <td className="px-4 py-3">{formatDuration(row.durationSec)}</td>
                    <td className="px-4 py-3 text-gray-500">{formatTimestamp(row.endedAt)}</td>
                    <td className="px-4 py-3">
                      <Badge color={row.exitReason === "failed" ? "error" : "gray"} size="sm">
                        {row.exitReason || "stopped"}
                      </Badge>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </ComponentCard>
    </div>
  );
}
