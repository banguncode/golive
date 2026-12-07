import { useCallback, useEffect, useState } from "react";
import { api, type DiagnosticsData, type LogLine, type UpdatesResult } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { useI18n } from "@/context/I18nContext";
import { formatDuration } from "@/lib/format";
import { PageBreadcrumb } from "@/components/common/PageBreadcrumb";
import { ComponentCard } from "@/components/common/ComponentCard";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { SelectDropdown } from "@/components/ui/SelectDropdown";

export function LogsDiagnosticsPage() {
  const { user } = useAuth();
  const { t } = useI18n();
  const [diag, setDiag] = useState<DiagnosticsData | null>(null);
  const [logs, setLogs] = useState<LogLine[]>([]);
  const [level, setLevel] = useState("");
  const [streamFilter, setStreamFilter] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [updates, setUpdates] = useState<UpdatesResult | null>(null);
  const [checkingUpdates, setCheckingUpdates] = useState(false);
  const [updatingFFmpeg, setUpdatingFFmpeg] = useState(false);
  const [goliveUpdateModal, setGoliveUpdateModal] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState(false);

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

  const onCheckUpdates = async () => {
    setCheckingUpdates(true);
    setError("");
    try {
      const res = await api.checkUpdates();
      setUpdates(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to check updates");
    } finally {
      setCheckingUpdates(false);
    }
  };

  const onUpdateFFmpeg = async () => {
    setUpdatingFFmpeg(true);
    setError("");
    setNotice("");
    try {
      const res = await api.updateFFmpeg();
      setNotice(`FFmpeg updated: ${res.version}`);
      await load();
      const next = await api.checkUpdates();
      setUpdates(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update FFmpeg");
    } finally {
      setUpdatingFFmpeg(false);
    }
  };

  const updateCommand = "git pull origin main && docker compose up -d --build";
  const onCopyCommand = () => {
    void navigator.clipboard.writeText(updateCommand).then(() => {
      setCopiedCmd(true);
      window.setTimeout(() => setCopiedCmd(false), 2000);
    });
  };

  return (
    <div className="space-y-6">
      <PageBreadcrumb title={t("diagnostics.title")} />

      {error && <Alert variant="error" title="Diagnostics Error" message={error} />}
      {notice && <Alert variant="success" title="Updated" message={notice} />}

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
              title={t("diagnostics.runtimeCaps")}
              action={
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="primary" disabled={checkingUpdates} onClick={() => void onCheckUpdates()}>
                    {checkingUpdates ? t("diagnostics.checkingUpdates") : t("diagnostics.checkUpdates")}
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => void load()}>
                    {t("common.refresh")}
                  </Button>
                </div>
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
                  <dt className="text-xs text-gray-500">{t("diagnostics.uptime")}</dt>
                  <dd className="font-medium">{formatDuration(diag.runtime.uptimeSec)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-gray-500">{t("diagnostics.activeRelays")}</dt>
                  <dd className="font-medium">{diag.relay.running} / {diag.relay.capacity}</dd>
                </div>
                <div>
                  <dt className="text-xs text-gray-500">{t("diagnostics.environment")}</dt>
                  <dd className="font-medium">{diag.config.env}</dd>
                </div>
                <div>
                  <dt className="text-xs text-gray-500">{t("diagnostics.logRetention")}</dt>
                  <dd className="font-medium">{diag.config.logRetentionDays} {t("diagnostics.days")}</dd>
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

              {updates && (
                <div className="mt-5 space-y-2.5 border-t border-gray-100 pt-4 dark:border-gray-800">
                  <p className="text-xs font-medium text-gray-500 uppercase">{t("diagnostics.updateStatus")}</p>
                  {[
                    { key: "golive" as const, label: "GoLive", item: updates.golive },
                    { key: "ffmpeg" as const, label: "FFmpeg", item: updates.ffmpeg },
                  ].map(({ key, label, item }) => (
                    <div
                      key={key}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-gray-100 p-3 text-xs dark:border-gray-800"
                    >
                      <div>
                        <span className="font-semibold text-gray-800 dark:text-white/90">{label}</span>
                        <span className="ms-2 text-gray-500">
                          current: {item.current}
                          {item.latest ? ` / latest: ${item.latest}` : ""}
                        </span>
                        {item.error && <span className="ms-2 text-red-500">({item.error})</span>}
                      </div>
                      <div className="flex items-center gap-2">
                        {!item.error && (
                          <Badge color={item.upToDate ? "success" : "warning"} size="sm">
                            {item.upToDate ? t("diagnostics.upToDate") : t("diagnostics.updateAvailable")}
                          </Badge>
                        )}
                        {key === "ffmpeg" && user?.role === "admin" && (
                          <Button
                            size="sm"
                            variant="primary"
                            disabled={updatingFFmpeg}
                            onClick={() => void onUpdateFFmpeg()}
                          >
                            {updatingFFmpeg ? t("diagnostics.updating") : t("diagnostics.updateNow")}
                          </Button>
                        )}
                        {key === "golive" && (
                          <Button size="sm" variant="outline" onClick={() => setGoliveUpdateModal(true)}>
                            {t("diagnostics.updateNow")}
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </ComponentCard>
          </div>
        </div>
      )}

      <ComponentCard
        title={t("diagnostics.eventLogs")}
        description={t("diagnostics.eventLogsDesc")}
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
                    l.level === "error" ? "text-red-400" : l.level === "warn" ? "text-amber-400" : "text-green-400"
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
      {goliveUpdateModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-99999 flex items-center justify-center bg-gray-900/50 p-4 backdrop-blur-xs"
          onClick={() => setGoliveUpdateModal(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-gray-200 bg-white p-6 shadow-theme-xl dark:border-gray-800 dark:bg-gray-900"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-semibold text-gray-800 dark:text-white/90">Update GoLive</h3>
            <p className="mt-1.5 text-sm text-gray-500 dark:text-gray-400">
              Run the following command on your Docker host to pull the latest code and rebuild the container:
            </p>
            <div className="mt-4 flex items-center justify-between gap-2 rounded-xl bg-gray-950 p-3 font-mono text-xs text-gray-200">
              <span className="overflow-x-auto whitespace-nowrap">{updateCommand}</span>
              <Button size="sm" variant="primary" onClick={onCopyCommand}>
                {copiedCmd ? t("diagnostics.copied") : t("common.copy")}
              </Button>
            </div>
            <div className="mt-5 flex justify-end">
              <Button size="sm" variant="outline" onClick={() => setGoliveUpdateModal(false)}>
                {t("common.close")}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
