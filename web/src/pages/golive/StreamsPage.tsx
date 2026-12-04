import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  api,
  type BgmItem,
  type OptionsCatalog,
  type StreamInput,
  type StreamRecord,
} from "@/lib/api";
import { useEvents } from "@/context/EventsContext";
import { formatBitrate, statusColor } from "@/lib/format";
import { PageBreadcrumb } from "@/components/common/PageBreadcrumb";
import { ComponentCard } from "@/components/common/ComponentCard";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";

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
  const [params] = useSearchParams();
  const [streams, setStreams] = useState<StreamRecord[]>([]);
  const [options, setOptions] = useState<OptionsCatalog | null>(null);
  const [bgmFiles, setBgmFiles] = useState<BgmItem[]>([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState(params.get("q") || "");
  const [error, setError] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<StreamRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StreamRecord | null>(null);
  const [form, setForm] = useState<StreamInput>(emptyForm);
  const [saving, setSaving] = useState(false);
  const { telemetryByStream } = useEvents();

  const load = useCallback(async () => {
    try {
      const [sRes, oRes, bRes] = await Promise.all([api.listStreams(statusFilter), api.options(), api.listBgm()]);
      setStreams(sRes.streams || []);
      setOptions(oRes);
      setBgmFiles(bRes.files || []);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load streams");
    }
  }, [statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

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
    setModalOpen(true);
  };

  const openEdit = (s: StreamRecord) => {
    setEditing(s);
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

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      if (editing) {
        await api.updateStream(editing.id, form);
      } else {
        await api.createStream(form);
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save stream");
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
      <PageBreadcrumb title="Streams" />

      {error && <Alert variant="error" title="Stream Error" message={error} className="mb-5" />}

      <ComponentCard
        title="Relay Channels"
        description="Configure HLS (.m3u8), HTTP-FLV (.flv), RTMP, or SRT sources and push to RTMP, HLS PUT, or SRT destinations."
        action={
          <Button variant="primary" size="sm" onClick={openCreate}>
            New Stream
          </Button>
        }
      >
        <div className="mb-5 flex flex-wrap items-center gap-3">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by title, platform, or protocol..."
            className="h-10 w-full max-w-xs rounded-lg border border-gray-300 bg-transparent px-3.5 text-sm dark:border-gray-700"
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-10 rounded-lg border border-gray-300 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-900"
          >
            <option value="">All Statuses</option>
            <option value="streaming">Streaming</option>
            <option value="offline">Offline</option>
            <option value="error">Error</option>
          </select>
          <Button variant="outline" size="sm" onClick={() => void load()}>
            Refresh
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
                        {s.lastError && <div className="mt-0.5 max-w-xs truncate text-xs text-error-500">{s.lastError}</div>}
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
                          <Link to={`/telemetry?stream=${encodeURIComponent(s.id)}`}>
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
                            className="text-error-600"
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
                    Source URL (HLS .m3u8, HTTP-FLV .flv, RTMP, or SRT)
                  </label>
                  <input
                    required
                    value={form.sourceUrl}
                    onChange={(e) => setForm({ ...form, sourceUrl: e.target.value })}
                    placeholder="https://example.com/live/index.m3u8"
                    className="h-10 w-full rounded-lg border border-gray-300 bg-transparent px-3 font-mono text-sm dark:border-gray-700"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">
                    Source Type Hint (optional)
                  </label>
                  <select
                    value={form.sourceType}
                    onChange={(e) => setForm({ ...form, sourceType: e.target.value })}
                    className="h-10 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-900"
                  >
                    <option value="">Auto-detect from URL</option>
                    <option value="hls">HLS (.m3u8)</option>
                    <option value="flv">HTTP-FLV (.flv)</option>
                    <option value="rtmp">RTMP</option>
                    <option value="srt">SRT</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">Platform</label>
                  <select
                    value={form.platform}
                    onChange={(e) => {
                      const p = options?.platforms.find((x) => x.id === e.target.value);
                      setForm({ ...form, platform: e.target.value, outputProtocol: p?.outputProtocol || "rtmp" });
                    }}
                    className="h-10 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-900"
                  >
                    {(options?.platforms ?? []).map((p) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                </div>

                {selectedPlatform?.editable && (
                  <>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">Output Protocol</label>
                      <select
                        value={form.outputProtocol}
                        onChange={(e) => setForm({ ...form, outputProtocol: e.target.value })}
                        className="h-10 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-900"
                      >
                        <option value="rtmp">RTMP</option>
                        <option value="hls">HLS HTTP PUT</option>
                        <option value="srt">SRT</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">Destination URL</label>
                      <input
                        required
                        value={form.destinationUrl}
                        onChange={(e) => setForm({ ...form, destinationUrl: e.target.value })}
                        placeholder="rtmp://ingest.example.com/live/"
                        className="h-10 w-full rounded-lg border border-gray-300 bg-transparent px-3 font-mono text-sm dark:border-gray-700"
                      />
                    </div>
                  </>
                )}

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">
                    Stream Key {editing?.hasKey ? `(saved: ${editing.keyHint}, leave blank to keep)` : ""}
                  </label>
                  <input
                    type="password"
                    value={form.streamKey}
                    onChange={(e) => setForm({ ...form, streamKey: e.target.value })}
                    placeholder="Enter platform stream key"
                    className="h-10 w-full rounded-lg border border-gray-300 bg-transparent px-3 font-mono text-sm dark:border-gray-700"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">Resolution</label>
                  <select
                    value={form.resolution}
                    onChange={(e) => setForm({ ...form, resolution: e.target.value })}
                    className="h-10 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-900"
                  >
                    {(options?.resolutions ?? []).map((r) => (
                      <option key={r.value} value={r.value}>{r.label}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">Orientation</label>
                  <select
                    value={form.orientation}
                    onChange={(e) => setForm({ ...form, orientation: e.target.value })}
                    className="h-10 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-900"
                  >
                    <option value="landscape">Landscape</option>
                    <option value="portrait">Portrait</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">Video Bitrate</label>
                  <select
                    value={form.videoBitrate}
                    onChange={(e) => setForm({ ...form, videoBitrate: e.target.value })}
                    className="h-10 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-900"
                  >
                    {(options?.bitrates ?? []).map((b) => (
                      <option key={b.value} value={b.value}>{b.label}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">Frame Rate</label>
                  <select
                    value={form.fps}
                    onChange={(e) => setForm({ ...form, fps: Number(e.target.value) })}
                    className="h-10 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-900"
                  >
                    {(options?.fps ?? []).map((f) => (
                      <option key={f.value} value={Number(f.value)}>{f.label}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">Video Codec</label>
                  <select
                    value={form.videoCodec}
                    onChange={(e) => setForm({ ...form, videoCodec: e.target.value })}
                    className="h-10 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-900"
                  >
                    {(options?.videoCodecs ?? []).map((c) => (
                      <option key={c.value} value={c.value}>{c.label}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">Encoder Preset</label>
                  <select
                    value={form.preset}
                    onChange={(e) => setForm({ ...form, preset: e.target.value })}
                    className="h-10 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-900"
                  >
                    {(options?.presets ?? []).map((p) => (
                      <option key={p.value} value={p.value}>{p.label}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">Background Music</label>
                  <select
                    value={form.bgmFile}
                    onChange={(e) => setForm({ ...form, bgmFile: e.target.value })}
                    className="h-10 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-900"
                  >
                    <option value="">None</option>
                    {bgmFiles.map((b) => (
                      <option key={b.name} value={b.name}>{b.label}</option>
                    ))}
                  </select>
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
