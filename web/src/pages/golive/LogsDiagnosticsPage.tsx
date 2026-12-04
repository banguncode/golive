import { useCallback, useEffect, useState } from "react";
import { api, type DiagnosticsData, type LogLine } from "@/lib/api";
import { useI18n } from "@/context/I18nContext";
import { formatDuration } from "@/lib/format";
import { PageBreadcrumb } from "@/components/common/PageBreadcrumb";
import { ComponentCard } from "@/components/common/ComponentCard";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { SelectDropdown } from "@/components/ui/SelectDropdown";

export function LogsDiagnosticsPage() {
  const { t } = useI18n();
  const [diag, setDiag] = useState<DiagnosticsData | null>(null);
  const [logs, setLogs] = useState<LogLine[]>([]);
  const [level, setLevel] = useState("");
  const [streamFilter, setStreamFilter] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const [dRes, lRes] = await Promise.all([
        api.diagnostics(),
        api.logs({ level, stream: streamFilter.trim(), limit: 150 }),
      ]);
      setDiag(dRes);
      setLogs(lRes.logs || []);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load diagnostics");
    }
  }, [level, streamFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-6">
      <PageBreadcrumb title={t("diagnostics.title")} />

      {error && <Alert variant="error" title="Diagnostics Error" message={error} />}

      {diag && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <div className="xl:col-span-6">
            <ComponentCard
              title="System Health Checks"
              action={<Badge color={diag.healthy ? "success" : "error"}>{diag.healthy ? "Healthy" : "Degraded"}</Badge>}
            >
              <div className="space-y-3">
                {diag.checks.map((c) => (
                  <div
                    key={c.name}
                    className="flex items-center justify-between rounded-xl border border-gray-100 p-3 dark:border-gray-800"
                  >
                    <div>
                      <p className="text-sm font-medium text-gray-800 dark:text-white/90">{c.name}</p>
                      <p className="text-xs text-gray-500 dark:text-gray-400">{c.detail}</p>
                    </div>
                    <Badge color={c.ok ? "success" : "error"} size="sm">
                      {c.ok ? "OK" : "FAIL"}
                    </Badge>
                  </div>
                ))}
              </div>
            </ComponentCard>
          </div>

          <div className="xl:col-span-6">
            <ComponentCard
              title="Runtime & Encoder Capabilities"
              action={
                <Button size="sm" variant="outline" onClick={() => void load()}>
                  Refresh
                </Button>
              }
            >
              <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-3">
                <div>
                  <dt className="text-xs text-gray-500">Version</dt>
                  <dd className="font-medium">{diag.runtime.version}</dd>
                </div>
                <div>
                  <dt className="text-xs text-gray-500">Go Runtime</dt>
                  <dd className="font-medium">{diag.runtime.goVersion}</dd>
                </div>
                <div>
                  <dt className="text-xs text-gray-500">Platform</dt>
                  <dd className="font-medium">{diag.runtime.os}/{diag.runtime.arch}</dd>
                </div>
                <div>
                  <dt className="text-xs text-gray-500">CPUs / Goroutines</dt>
                  <dd className="font-medium">{diag.runtime.cpus} / {diag.runtime.goroutines}</dd>
                </div>
                <div>
                  <dt className="text-xs text-gray-500">Heap / Sys</dt>
                  <dd className="font-medium">
                    {diag.runtime.heapAllocMb.toFixed(1)} MB / {diag.runtime.sysMb.toFixed(1)} MB
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-gray-500">Server Uptime</dt>
                  <dd className="font-medium">{formatDuration(diag.runtime.uptimeSec)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-gray-500">Active Relays</dt>
                  <dd className="font-medium">{diag.relay.running} / {diag.relay.capacity}</dd>
                </div>
                <div>
                  <dt className="text-xs text-gray-500">Environment</dt>
                  <dd className="font-medium">{diag.config.env}</dd>
                </div>
                <div>
                  <dt className="text-xs text-gray-500">Log Retention</dt>
                  <dd className="font-medium">{diag.config.logRetentionDays} days</dd>
                </div>
              </dl>

              <div className="mt-5 border-t border-gray-100 pt-4 dark:border-gray-800">
                <p className="mb-2 text-xs font-medium text-gray-500 uppercase">FFmpeg Encoders</p>
                <div className="flex flex-wrap gap-2">
                  {Object.entries(diag.encoders).map(([name, ok]) => (
                    <Badge key={name} color={ok ? "success" : "gray"} size="sm">
                      {name}
                    </Badge>
                  ))}
                </div>
              </div>
            </ComponentCard>
          </div>
        </div>
      )}

      <ComponentCard
        title="Event Logs"
        description="Persisted relay and FFmpeg diagnostics"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={streamFilter}
              onChange={(e) => setStreamFilter(e.target.value)}
              placeholder="Stream ID..."
              className="h-9 rounded-lg border border-gray-300 bg-transparent px-3 font-mono text-xs dark:border-gray-700"
            />
            <SelectDropdown
              size="sm"
              value={level}
              onChange={setLevel}
              className="w-36"
              options={[
                { label: t("diagnostics.allLevels"), value: "" },
                { label: "Info", value: "info" },
                { label: "Warn", value: "warn" },
                { label: "Error", value: "error" },
              ]}
            />
            <Button size="sm" variant="outline" onClick={() => void load()}>
              {t("common.filter")}
            </Button>
          </div>
        }
      >
        <div className="max-h-96 overflow-y-auto rounded-xl bg-gray-950 p-4 font-mono text-xs text-gray-200">
          {logs.length === 0 ? (
            <p className="text-gray-500">No log entries matched the current filter.</p>
          ) : (
            logs.map((l, idx) => (
              <div key={l.id ?? idx} className="border-b border-gray-900 py-1">
                <span className="text-gray-500">{new Date(l.ts).toLocaleString()} </span>
                <span
                  className={
                    l.level === "error" ? "text-error-400" : l.level === "warn" ? "text-warning-400" : "text-success-400"
                  }
                >
                  [{l.level.toUpperCase()}]
                </span>{" "}
                <span className="text-brand-400">({l.source})</span>{" "}
                {l.streamId ? <span className="text-gray-400">[{l.streamId.slice(0, 8)}] </span> : null}
                {l.message}
              </div>
            ))
          )}
        </div>
      </ComponentCard>
    </div>
  );
}
