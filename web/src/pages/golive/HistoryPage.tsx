import { useCallback, useEffect, useState } from "react";
import { api, type HistoryRecord } from "@/lib/api";
import { useI18n } from "@/context/I18nContext";
import { formatDuration, formatTimestamp } from "@/lib/format";
import { PageBreadcrumb } from "@/components/common/PageBreadcrumb";
import { ComponentCard } from "@/components/common/ComponentCard";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";

export function HistoryPage() {
  const { t } = useI18n();
  const [rows, setRows] = useState<HistoryRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [error, setError] = useState("");
  const limit = 20;

  const load = useCallback(async () => {
    try {
      const res = await api.history(limit, offset);
      setRows(res.history || []);
      setTotal(res.total || 0);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load history");
    }
  }, [offset]);

  useEffect(() => {
    void load();
  }, [load]);

  const remove = async (id: string) => {
    try {
      await api.deleteHistory(id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    }
  };

  return (
    <div className="space-y-6">
      <PageBreadcrumb title={t("history.title")} />

      {error && <Alert variant="error" title="History Error" message={error} />}

      <ComponentCard title={t("history.cardTitle")} description={`${total} sessions`}>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-gray-100 text-xs font-medium text-gray-500 uppercase dark:border-gray-800">
                <th className="py-3 pr-4">Title</th>
                <th className="px-4 py-3">Platform</th>
                <th className="px-4 py-3">Profile</th>
                <th className="px-4 py-3">Started</th>
                <th className="px-4 py-3">Duration</th>
                <th className="px-4 py-3">Restarts</th>
                <th className="px-4 py-3">Exit</th>
                <th className="py-3 pl-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-gray-500 dark:text-gray-400">
                    No streaming sessions recorded yet.
                  </td>
                </tr>
              ) : (
                rows.map((h) => (
                  <tr key={h.id}>
                    <td className="py-3 pr-4 font-medium text-gray-800 dark:text-white/90">{h.title}</td>
                    <td className="px-4 py-3 capitalize">{h.platform}</td>
                    <td className="px-4 py-3 text-xs">
                      {h.resolution} / {h.fps}fps / {h.videoBitrate}
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-500">{formatTimestamp(h.startedAt)}</td>
                    <td className="px-4 py-3">{formatDuration(h.durationSec)}</td>
                    <td className="px-4 py-3">{h.restarts}</td>
                    <td className="px-4 py-3">
                      <Badge color={h.exitReason === "failed" ? "error" : "gray"} size="sm">
                        {h.exitReason || "stopped"}
                      </Badge>
                    </td>
                    <td className="py-3 pl-4 text-right">
                      <Button size="sm" variant="ghost" className="text-error-600" onClick={() => void remove(h.id)}>
                        Delete
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {total > limit && (
          <div className="mt-4 flex items-center justify-between border-t border-gray-100 pt-4 text-sm dark:border-gray-800">
            <span className="text-gray-500">
              Showing {offset + 1} to {Math.min(offset + limit, total)} of {total}
            </span>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" disabled={offset === 0} onClick={() => setOffset((o) => Math.max(0, o - limit))}>
                Previous
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={offset + limit >= total}
                onClick={() => setOffset((o) => o + limit)}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </ComponentCard>
    </div>
  );
}
