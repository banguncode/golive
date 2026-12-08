import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, usePage } from "@inertiajs/react";
import {
  api,
  type BgmItem,
  type OptionsCatalog,
  type PlatformAccount,
  type StreamInput,
  type StreamRecord,
} from "@/lib/api";
import { useEvents } from "@/context/EventsContext";
import { useI18n } from "@/context/I18nContext";
import { formatBitrate, statusColor } from "@/lib/format";
import { PageBreadcrumb } from "@/components/common/PageBreadcrumb";
import { ComponentCard } from "@/components/common/ComponentCard";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { SelectDropdown } from "@/components/ui/SelectDropdown";

const emptyForm: StreamInput = {
  title: "",
  sourceUrl: "",
  sourceType: "",
  platform: "youtube",
  destinationUrl: "",
  outputProtocol: "rtmp",
  streamKey: "",
  orientation: "landscape",
  resolution: "1280x720",
  fps: 30,
  videoBitrate: "2500k",
  audioBitrate: "128k",
  videoCodec: "libx264",
  audioCodec: "aac",
  preset: "veryfast",
  bgmFile: "",
  bgmVolume: 1,
  muteSourceAudio: false,
  loopback: true,
  autoRestart: true,
  maxRestarts: 5,
};

export function StreamsPage() {
  const { t } = useI18n();
  const { url } = usePage();
  const [streams, setStreams] = useState<StreamRecord[]>([]);
  const [options, setOptions] = useState<OptionsCatalog | null>(null);
  const [bgmFiles, setBgmFiles] = useState<BgmItem[]>([]);
  const [platformAccounts, setPlatformAccounts] = useState<PlatformAccount[]>([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState(() => new URLSearchParams(url.split("?")[1] || "").get("q") || "");
  const [error, setError] = useState("");
  const [modalError, setModalError] = useState("");
  const [modalNotice, setModalNotice] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<StreamRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StreamRecord | null>(null);
  const [form, setForm] = useState<StreamInput>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const { telemetryByStream } = useEvents();

  const load = useCallback(async () => {
    try {
      const [sRes, oRes, bRes, pRes] = await Promise.all([
        api.listStreams(statusFilter),
        api.options(),
        api.listBgm(),
        api.listPlatforms(),
      ]);
      setStreams(sRes.streams || []);
      setOptions(oRes);
      setBgmFiles(bRes.files || []);
      setPlatformAccounts(pRes.accounts || []);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load streams");
    }
  }, [statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const acctId = query.get("account");
    if (!acctId || platformAccounts.length === 0) return;
    const acct = platformAccounts.find((a) => a.id === acctId);
    if (!acct) return;
    setEditing(null);
    setModalError("");
    setModalNotice(`Loaded saved ${acct.platform === "shopee" ? "Shopee Live" : "TikTok Live"} account: ${acct.label}`);
    setForm({
      ...emptyForm,
      title: acct.label,
      platform: acct.platform,
      platformAccountId: acct.id,
      destinationUrl: acct.rtmpUrl,
      outputProtocol: "rtmp",
      streamKey: "",
    });
    setModalOpen(true);
    query.delete("account");
    const qs = query.toString();
    window.history.replaceState(null, "", qs ? `/streams?${qs}` : "/streams");
  }, [platformAccounts]);

  const mergedStreams = useMemo(() => {
    const q = search.trim().toLowerCase();
    return streams
      .map((s) => {
        const live = telemetryByStream[s.id] ?? s.live;
        return {
          ...s,
          status: live?.status || s.status,
          lastError: live?.lastError || s.lastError,
          live,
        };
      })
      .filter((s) => {
        if (!q) return true;
        return (
          s.title.toLowerCase().includes(q) ||
          s.platform.toLowerCase().includes(q) ||
          s.sourceType.toLowerCase().includes(q)
        );
      });
  }, [streams, telemetryByStream, search]);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setModalError("");
    setModalNotice("");
    setModalOpen(true);
  };

  const openEdit = (s: StreamRecord) => {
    setEditing(s);
    setModalError("");
    setModalNotice("");
    setForm({
      title: s.title,
      sourceUrl: s.sourceUrl,
      sourceType: s.sourceType,
      platform: s.platform,
      destinationUrl: s.destinationUrl,
      outputProtocol: s.outputProtocol,
      streamKey: "",
      orientation: s.orientation,
      resolution: s.resolution,
      fps: s.fps,
      videoBitrate: s.videoBitrate,
      audioBitrate: s.audioBitrate,
      videoCodec: s.videoCodec,
      audioCodec: s.audioCodec,
      preset: s.preset,
      bgmFile: s.bgmFile,
      bgmVolume: s.bgmVolume,
      muteSourceAudio: s.muteSourceAudio,
      loopback: s.loopback,
      autoRestart: s.autoRestart,
      maxRestarts: s.maxRestarts,
    });
    setModalOpen(true);
  };

  const handleExtract = async () => {
    if (!form.sourceUrl.trim()) return;
    setExtracting(true);
    setModalError("");
    setModalNotice("");
    try {
      const res = await api.extract(form.sourceUrl);
      setForm((prev) => ({ ...prev, sourceUrl: res.url, sourceType: res.sourceType }));
      setModalNotice(`Stream URL extracted (${res.sourceType.toUpperCase()}).`);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : "Failed to extract stream URL");
    } finally {
      setExtracting(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setModalError("");
    setModalNotice("");
    try {
      if (editing) {
        await api.updateStream(editing.id, form);
      } else {
        await api.createStream(form);
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : "Failed to save stream");
    } finally {
      setSaving(false);
    }
  };

  const runAction = async (fn: () => Promise<unknown>) => {
    setError("");
    try {
      await fn();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed");
    }
  };

  const selectedPlatform = options?.platforms.find((p) => p.id === form.platform);

  return (
    <div>
      <PageBreadcrumb title={t("streams.title")} />

      {error && <Alert variant="error" title="Stream Error" message={error} className="mb-5" />}

      <ComponentCard
        title={t("streams.cardTitle")}
        description={t("streams.cardDesc")}
        action={
          <Button variant="primary" size="sm" onClick={openCreate}>
            {t("streams.newStream")}
          </Button>
        }
      >
        <div className="mb-5 flex flex-wrap items-center gap-3">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("streams.filterPlaceholder")}
            className="h-10 w-full max-w-xs rounded-[10px] border border-gray-300 bg-transparent px-3.5 text-sm dark:border-gray-700"
          />
          <SelectDropdown
            value={statusFilter}
            onChange={setStatusFilter}
            className="w-44"
            options={[
              { label: t("streams.allStatuses"), value: "" },
              { label: "Streaming", value: "streaming" },
              { label: "Offline", value: "offline" },
              { label: "Error", value: "error" },
            ]}
          />
          <Button variant="outline" size="sm" onClick={() => void load()}>
            {t("common.refresh")}
          </Button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-gray-100 text-xs font-medium text-gray-500 uppercase dark:border-gray-800 dark:text-gray-400">
                <th className="py-3 pr-4">Title</th>
                <th className="px-4 py-3">Source</th>
                <th className="px-4 py-3">Destination</th>
                <th className="px-4 py-3">Profile</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Live Metrics</th>
                <th className="py-3 pl-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
              {mergedStreams.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-gray-500 dark:text-gray-400">
                    No streams found. Create your first relay channel.
                  </td>
                </tr>
              ) : (
                mergedStreams.map((s) => {
                  const running = s.status === "streaming" || s.status === "starting" || s.status === "retrying";
                  return (
                    <tr key={s.id}>
                      <td className="py-3.5 pr-4">
                        <div className="font-medium text-gray-800 dark:text-white/90">{s.title}</div>
                        {s.lastError && <div className="mt-0.5 max-w-xs truncate text-xs text-red-500">{s.lastError}</div>}
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge color="info" size="sm">{s.sourceType.toUpperCase()}</Badge>
                        <div className="mt-1 max-w-[200px] truncate font-mono text-xs text-gray-500">{s.sourceUrl}</div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="capitalize">{s.platform}</div>
                        <div className="text-xs text-gray-500">
                          {s.outputProtocol.toUpperCase()} {s.keyHint ? `(${s.keyHint})` : ""}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-gray-600 dark:text-gray-300">
                        <div>{s.resolution === "original" ? "Copy (Passthrough)" : `${s.resolution} @ ${s.fps}fps`}</div>
                        <div>{s.videoBitrate} / {s.orientation}</div>
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge color={statusColor(s.status)} size="sm">{s.status}</Badge>
                      </td>
                      <td className="px-4 py-3.5 text-xs">
                        {running && s.live ? (
                          <div>
                            <div>{s.live.fps.toFixed(1)} fps, {formatBitrate(s.live.bitrateKbps)}</div>
                            <div className="text-gray-500">Speed {s.live.speed.toFixed(2)}x</div>
                          </div>
                        ) : (
                          <span className="text-gray-400">-</span>
                        )}
                      </td>
                      <td className="py-3.5 pl-4 text-right">
                        <div className="flex flex-wrap justify-end gap-1.5">
                          {running ? (
                            <Button size="sm" variant="danger" onClick={() => void runAction(() => api.stopStream(s.id))}>
                              Stop
                            </Button>
                          ) : (
                            <Button size="sm" variant="primary" onClick={() => void runAction(() => api.startStream(s.id))}>
                              Start
                            </Button>
                          )}
                          <Link href={`/telemetry?stream=${encodeURIComponent(s.id)}`}>
                            <Button size="sm" variant="outline">Telemetry</Button>
                          </Link>
                          <Button size="sm" variant="outline" disabled={running} onClick={() => openEdit(s)}>
                            Edit
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => void runAction(() => api.duplicateStream(s.id))}>
                            Copy
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-red-600"
                            onClick={() => setDeleteTarget(s)}
                          >
                            Delete
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </ComponentCard>

      {modalOpen && (
        <div className="fixed inset-0 z-99999 flex items-center justify-center bg-gray-900/60 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-gray-200 bg-white p-6 shadow-theme-xl dark:border-gray-800 dark:bg-gray-900">
            <div className="mb-5 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-gray-800 dark:text-white">
                {editing ? "Edit Stream" : "Create Stream"}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg px-2 py-1 text-sm text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800"
              >
                Close
              </button>
            </div>

            {modalError && <Alert variant="error" title="Validation Error" message={modalError} className="mb-4" />}
            {modalNotice && <Alert variant="success" title="URL Extracted" message={modalNotice} className="mb-4" />}

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">Title</label>
                  <input
                    required
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    placeholder="Main Broadcast Feed"
                    className="h-10 w-full rounded-lg border border-gray-300 bg-transparent px-3 text-sm dark:border-gray-700"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">
                    Source URL (HLS .m3u8, HTTP-FLV .flv, RTMP, SRT, or webpage link)
                  </label>
                  <div className="flex gap-2">
                    <input
                      required
                      value={form.sourceUrl}
                      onChange={(e) => setForm({ ...form, sourceUrl: e.target.value })}
                      placeholder="https://id.shp.ee/... or https://example.com/live/index.m3u8"
                      className="h-10 flex-1 rounded-[10px] border border-gray-300 bg-transparent px-3 font-mono text-sm dark:border-gray-700"
                    />
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={extracting || !form.sourceUrl.trim()}
                      onClick={() => void handleExtract()}
                    >
                      {extracting ? t("common.extracting") : t("common.extractUrl")}
                    </Button>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">
                    Source Type Hint (optional)
                  </label>
                  <SelectDropdown
                    value={form.sourceType}
                    onChange={(v) => setForm({ ...form, sourceType: v })}
                    options={[
                      { label: "Auto-detect from URL", value: "" },
                      { label: "HLS (.m3u8)", value: "hls" },
                      { label: "HTTP-FLV (.flv)", value: "flv" },
                      { label: "RTMP", value: "rtmp" },
                      { label: "SRT", value: "srt" },
                    ]}
                  />
                </div>

                {platformAccounts.length > 0 && (
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">
                      {t("streams.savedAccount")}
                    </label>
                    <SelectDropdown
                      value={form.platformAccountId || ""}
                      onChange={(id) => {
                        if (!id) {
                          setForm({ ...form, platformAccountId: "" });
                          return;
                        }
                        const acct = platformAccounts.find((a) => a.id === id);
                        if (!acct) return;
                        setForm({
                          ...form,
                          platformAccountId: acct.id,
                          platform: acct.platform,
                          destinationUrl: acct.rtmpUrl,
                          outputProtocol: "rtmp",
                          streamKey: "",
                        });
                      }}
                      options={[
                        { label: t("streams.manualAccount"), value: "" },
                        ...platformAccounts.map((a) => ({
                          label: `${a.platform === "shopee" ? "Shopee" : "TikTok"} - ${a.label} (${a.keyHint || "saved"})`,
                          value: a.id,
                        })),
                      ]}
                    />
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">Platform</label>
                  <SelectDropdown
                    value={form.platform}
                    onChange={(v) => {
                      const p = options?.platforms.find((x) => x.id === v);
                      setForm({
                        ...form,
                        platform: v,
                        platformAccountId: "",
                        outputProtocol: p?.outputProtocol || "rtmp",
                        destinationUrl: p?.ingestUrl || "",
                      });
                    }}
                    options={(options?.platforms ?? []).map((p) => ({ label: p.name, value: p.id }))}
                  />
                </div>

                {selectedPlatform?.editable && (
                  <>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">Output Protocol</label>
                      <SelectDropdown
                        value={form.outputProtocol}
                        onChange={(v) => setForm({ ...form, outputProtocol: v })}
                        options={[
                          { label: "RTMP", value: "rtmp" },
                          { label: "HLS HTTP PUT", value: "hls" },
                          { label: "SRT", value: "srt" },
                        ]}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">Destination URL</label>
                      <input
                        required
                        value={form.destinationUrl}
                        onChange={(e) => setForm({ ...form, destinationUrl: e.target.value })}
                        placeholder="rtmp://ingest.example.com/live/"
                        className="h-10 w-full rounded-[10px] border border-gray-300 bg-transparent px-3 font-mono text-sm dark:border-gray-700"
                      />
                    </div>
                  </>
                )}

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">
                    Stream Key{" "}
                    {form.platformAccountId
                      ? t("streams.usingSavedKey")
                      : editing?.hasKey
                        ? `(saved: ${editing.keyHint}, leave blank to keep)`
                        : ""}
                  </label>
                  <input
                    type="password"
                    value={form.streamKey}
                    onChange={(e) => setForm({ ...form, streamKey: e.target.value })}
                    placeholder="Enter platform stream key"
                    className="h-10 w-full rounded-[10px] border border-gray-300 bg-transparent px-3 font-mono text-sm dark:border-gray-700"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">Resolution</label>
                  <SelectDropdown
                    value={form.resolution}
                    onChange={(v) => setForm({ ...form, resolution: v })}
                    options={options?.resolutions ?? []}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">Orientation</label>
                  <SelectDropdown
                    value={form.orientation}
                    onChange={(v) => setForm({ ...form, orientation: v })}
                    options={[
                      { label: "Landscape", value: "landscape" },
                      { label: "Portrait", value: "portrait" },
                    ]}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">Video Bitrate</label>
                  <SelectDropdown
                    value={form.videoBitrate}
                    onChange={(v) => setForm({ ...form, videoBitrate: v })}
                    options={options?.bitrates ?? []}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">Frame Rate</label>
                  <SelectDropdown
                    value={String(form.fps)}
                    onChange={(v) => setForm({ ...form, fps: Number(v) })}
                    options={options?.fps ?? []}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">Video Codec</label>
                  <SelectDropdown
                    value={form.videoCodec}
                    onChange={(v) => setForm({ ...form, videoCodec: v })}
                    options={options?.videoCodecs ?? []}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">Encoder Preset</label>
                  <SelectDropdown
                    value={form.preset}
                    onChange={(v) => setForm({ ...form, preset: v })}
                    options={options?.presets ?? []}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">Background Music</label>
                  <SelectDropdown
                    value={form.bgmFile}
                    onChange={(v) => setForm({ ...form, bgmFile: v })}
                    options={[{ label: "None", value: "" }, ...bgmFiles.map((b) => ({ label: b.label, value: b.name }))]}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">
                    BGM Volume ({Math.round(form.bgmVolume * 100)}%)
                  </label>
                  <input
                    type="range"
                    min="0"
                    max="2"
                    step="0.1"
                    value={form.bgmVolume}
                    onChange={(e) => setForm({ ...form, bgmVolume: Number(e.target.value) })}
                    className="w-full"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 border-t border-gray-100 pt-4 sm:grid-cols-3 dark:border-gray-800">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={form.loopback}
                    onChange={(e) => setForm({ ...form, loopback: e.target.checked })}
                    className="rounded border-gray-300 text-brand-500"
                  />
                  Local HLS Loopback
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={form.autoRestart}
                    onChange={(e) => setForm({ ...form, autoRestart: e.target.checked })}
                    className="rounded border-gray-300 text-brand-500"
                  />
                  Auto-restart on drop
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={form.muteSourceAudio}
                    onChange={(e) => setForm({ ...form, muteSourceAudio: e.target.checked })}
                    className="rounded border-gray-300 text-brand-500"
                  />
                  Mute source audio
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
                <Button type="submit" disabled={saving}>
                  {saving ? "Saving..." : editing ? "Update Stream" : "Create Stream"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Stream"
        message={deleteTarget ? `Delete stream "${deleteTarget.title}"? Running relays will be stopped.` : ""}
        confirmLabel="Delete"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (!deleteTarget) return;
          const target = deleteTarget;
          setDeleteTarget(null);
          void runAction(() => api.deleteStream(target.id));
        }}
      />
    </div>
  );
}
