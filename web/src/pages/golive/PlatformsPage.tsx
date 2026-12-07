import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, type PlatformAccount, type PlatformAccountInput } from "@/lib/api";
import { PageBreadcrumb } from "@/components/common/PageBreadcrumb";
import { ComponentCard } from "@/components/common/ComponentCard";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { SelectDropdown } from "@/components/ui/SelectDropdown";

const platformOptions = [
  { label: "TikTok Live", value: "tiktok" },
  { label: "Shopee Live", value: "shopee" },
];

const emptyForm: PlatformAccountInput = {
  platform: "tiktok",
  label: "",
  rtmpUrl: "",
  streamKey: "",
};

function buildBookmarklet(origin: string): string {
  const code = `(function(){var h=location.hostname.toLowerCase();var p=h.indexOf("shopee")>=0?"shopee":"tiktok";var vals=[];document.querySelectorAll("input,textarea").forEach(function(el){if(el.value&&el.value.trim())vals.push(el.value.trim());});document.querySelectorAll("code,pre,span,div,p").forEach(function(el){if(el.children.length===0&&el.textContent){var t=el.textContent.trim();if(t.length>=8&&t.length<=300)vals.push(t);}});var rtmp="",key="";for(var i=0;i<vals.length;i++){var m=vals[i].match(/rtmps?:\\/\\/[^\\s"'<>]+/i);if(m){rtmp=m[0];break;}}if(rtmp){var u=rtmp.replace(/\\/+$/,"");var parts=u.split("/");if(parts.length>=5){key=parts.pop();rtmp=parts.join("/")+"/";}}if(!key){for(var j=0;j<vals.length;j++){var v=vals[j];if((/^stream[-_]|^id-live-|^live_|^[A-Za-z0-9_\\-?=&]{16,}$/).test(v)&&!/^https?:/i.test(v)&&!/^rtmps?:/i.test(v)&&v.indexOf(" ")<0){key=v;break;}}}if(!rtmp&&!key){alert("GoLive: RTMP Server URL or Stream Key not found on this page. Open the Go Live / RTMP setup screen first.");return;}var q="platform="+encodeURIComponent(p)+"&rtmp="+encodeURIComponent(rtmp)+"&key="+encodeURIComponent(key)+"&label="+encodeURIComponent((p==="shopee"?"Shopee Live":"TikTok Live"));window.open(${JSON.stringify(origin)}+"/platforms#import="+q,"_blank");})();`;
  return `javascript:${encodeURIComponent(code)}`;
}

function splitCombinedRtmp(raw: string): { rtmpUrl: string; streamKey: string } | null {
  const text = raw.trim();
  if (!text) return null;

  const rtmpMatch = text.match(/rtmps?:\/\/[^\s"'<>]+/i);
  if (!rtmpMatch) return null;

  let rtmpUrl = rtmpMatch[0];
  let streamKey = "";

  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length >= 2) {
    for (const line of lines) {
      if (line.includes(rtmpUrl)) continue;
      const cleaned = line.replace(/^(stream\s*key|key|kunci\s*stream)\s*[:=]\s*/i, "").trim();
      if (cleaned && !/^rtmps?:\/\//i.test(cleaned)) {
        streamKey = cleaned;
        break;
      }
    }
  }

  if (!streamKey) {
    const trimmed = rtmpUrl.replace(/\/+$/, "");
    const parts = trimmed.split("/");
    if (parts.length >= 5) {
      streamKey = parts.pop() || "";
      rtmpUrl = `${parts.join("/")}/`;
    }
  }

  return { rtmpUrl, streamKey };
}

export function PlatformsPage() {
  const navigate = useNavigate();
  const [accounts, setAccounts] = useState<PlatformAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [copiedBookmarklet, setCopiedBookmarklet] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PlatformAccount | null>(null);
  const [form, setForm] = useState<PlatformAccountInput>(emptyForm);
  const [smartPaste, setSmartPaste] = useState("");
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState<PlatformAccount | null>(null);

  const bookmarkletLinkRef = useRef<HTMLAnchorElement | null>(null);
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const bookmarkletHref = useMemo(() => buildBookmarklet(origin), [origin]);

  useEffect(() => {
    if (bookmarkletLinkRef.current) {
      bookmarkletLinkRef.current.setAttribute("href", bookmarkletHref);
    }
  }, [bookmarkletHref]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.listPlatforms();
      setAccounts(res.accounts || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load platform accounts");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const hash = window.location.hash || "";
    if (!hash.startsWith("#import=")) return;
    const params = new URLSearchParams(hash.slice("#import=".length));
    const plat = params.get("platform") === "shopee" ? "shopee" : "tiktok";
    const rtmp = params.get("rtmp") || "";
    const key = params.get("key") || "";
    const label = params.get("label") || (plat === "shopee" ? "Shopee Live" : "TikTok Live");
    window.history.replaceState(null, "", "/platforms");
    setEditing(null);
    setModalError("");
    setSmartPaste("");
    setForm({ platform: plat, label, rtmpUrl: rtmp, streamKey: key });
    setModalOpen(true);
    setNotice("RTMP credentials imported from browser. Review and click Save to store encrypted.");
  }, []);

  const openCreate = (platform: "tiktok" | "shopee" = "tiktok") => {
    setEditing(null);
    setModalError("");
    setSmartPaste("");
    setForm({
      platform,
      label: platform === "shopee" ? "Shopee Live" : "TikTok Live",
      rtmpUrl: platform === "tiktok" ? "rtmp://live.tiktok.com/live/" : "",
      streamKey: "",
    });
    setModalOpen(true);
  };

  const openEdit = (acct: PlatformAccount) => {
    setEditing(acct);
    setModalError("");
    setSmartPaste("");
    setForm({
      platform: acct.platform,
      label: acct.label,
      rtmpUrl: acct.rtmpUrl,
      streamKey: "",
    });
    setModalOpen(true);
  };

  const applySmartPaste = (value: string) => {
    setSmartPaste(value);
    const parsed = splitCombinedRtmp(value);
    if (!parsed) return;
    setForm((prev) => ({
      ...prev,
      rtmpUrl: parsed.rtmpUrl || prev.rtmpUrl,
      streamKey: parsed.streamKey || prev.streamKey,
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError("");
    setSaving(true);
    try {
      if (editing) {
        await api.updatePlatform(editing.id, form);
        setNotice(`Updated ${form.label}.`);
      } else {
        await api.createPlatform(form);
        setNotice(`Saved ${form.label}.`);
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : "Failed to save platform account");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (acct: PlatformAccount) => {
    setError("");
    try {
      await api.deletePlatform(acct.id);
      setNotice(`Removed ${acct.label}.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete platform account");
    } finally {
      setConfirmDelete(null);
    }
  };

  const copyBookmarklet = async () => {
    try {
      await navigator.clipboard.writeText(bookmarkletHref);
      setCopiedBookmarklet(true);
      setTimeout(() => setCopiedBookmarklet(false), 2000);
    } catch {
      setError("Failed to copy bookmarklet to clipboard");
    }
  };

  return (
    <div className="space-y-6">
      <PageBreadcrumb title="Connected Channels" />

      {error && <Alert variant="error" title="Error" message={error} />}
      {notice && <Alert variant="success" title="Platform Account" message={notice} />}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-gray-200 bg-white p-6 dark:border-gray-800 dark:bg-white/[0.03]">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-semibold text-gray-800 dark:text-white/90">TikTok Live</h3>
                <Badge color="primary" size="sm">RTMP</Badge>
              </div>
              <p className="mt-1.5 text-sm text-gray-500 dark:text-gray-400">
                Sign in to TikTok LIVE Center in your browser to generate your session Server URL and Stream Key, then capture them with one click.
              </p>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <a
              href="https://livecenter.tiktok.com/"
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-9 items-center justify-center rounded-lg bg-brand-500 px-3.5 text-sm font-medium text-white shadow-theme-xs transition hover:bg-brand-600"
            >
              Open TikTok LIVE Center
            </a>
            <Button size="sm" variant="outline" onClick={() => openCreate("tiktok")}>
              Add TikTok Key
            </Button>
          </div>
        </div>

        <div className="rounded-2xl border border-gray-200 bg-white p-6 dark:border-gray-800 dark:bg-white/[0.03]">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-semibold text-gray-800 dark:text-white/90">Shopee Live</h3>
                <Badge color="warning" size="sm">RTMP</Badge>
              </div>
              <p className="mt-1.5 text-sm text-gray-500 dark:text-gray-400">
                Sign in to Shopee Live PC in your browser to start a session and reveal the RTMP Server URL and Stream Key, then import directly to GoLive.
              </p>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <a
              href="https://live.shopee.co.id/pc/setup"
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-9 items-center justify-center rounded-lg bg-brand-500 px-3.5 text-sm font-medium text-white shadow-theme-xs transition hover:bg-brand-600"
            >
              Open Shopee Live PC
            </a>
            <Button size="sm" variant="outline" onClick={() => openCreate("shopee")}>
              Add Shopee Key
            </Button>
          </div>
        </div>
      </div>

      <ComponentCard
        title="One-Click Browser Capture (Bookmarklet)"
        description="TikTok and Shopee require interactive login (QR/OTP/CAPTCHA) in your own browser. Drag this button to your bookmarks bar to capture RTMP Server URL and Stream Key automatically."
      >
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <ol className="list-decimal space-y-1 pl-5 text-sm text-gray-600 dark:text-gray-300">
            <li>Drag the <strong>Send RTMP to GoLive</strong> button below to your browser bookmarks bar.</li>
            <li>Open TikTok LIVE Center or Shopee Live PC, sign in, and open the RTMP setup screen.</li>
            <li>Click the bookmark. GoLive will open with the RTMP URL and Stream Key pre-filled.</li>
          </ol>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <a
              ref={bookmarkletLinkRef}
              href="#bookmarklet"
              onClick={(e) => {
                e.preventDefault();
                setNotice("Drag this button onto your browser bookmarks bar, then click it while on TikTok LIVE Center or Shopee Live PC.");
              }}
              className="inline-flex h-10 cursor-grab items-center justify-center rounded-lg border-2 border-dashed border-brand-400 bg-brand-50 px-4 text-sm font-semibold text-brand-700 hover:bg-brand-100 dark:border-brand-500/60 dark:bg-brand-500/15 dark:text-brand-300"
            >
              Send RTMP to GoLive
            </a>
            <Button size="sm" variant="outline" onClick={copyBookmarklet}>
              {copiedBookmarklet ? "Copied" : "Copy Script"}
            </Button>
          </div>
        </div>
      </ComponentCard>

      <ComponentCard
        title="Saved Platform Accounts"
        description="Stream keys are encrypted with AES-256-GCM at rest. Select any saved account when creating or editing a stream."
        action={
          <Button size="sm" onClick={() => openCreate("tiktok")}>
            Add Account
          </Button>
        }
      >
        {loading ? (
          <p className="text-sm text-gray-500 dark:text-gray-400">Loading saved accounts...</p>
        ) : accounts.length === 0 ? (
          <p className="text-sm text-gray-500 dark:text-gray-400">
            No TikTok or Shopee accounts saved yet. Use the quick links above or click Add Account.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-800">
              <thead>
                <tr className="text-left text-xs font-medium uppercase tracking-wider text-gray-500 dark:text-gray-400">
                  <th className="py-3 pr-4">Platform</th>
                  <th className="px-4 py-3">Label</th>
                  <th className="px-4 py-3">RTMP Server URL</th>
                  <th className="px-4 py-3">Stream Key</th>
                  <th className="py-3 pl-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-sm dark:divide-gray-800/80">
                {accounts.map((a) => (
                  <tr key={a.id}>
                    <td className="py-3 pr-4">
                      <Badge color={a.platform === "shopee" ? "warning" : "primary"} size="sm">
                        {a.platform === "shopee" ? "Shopee Live" : "TikTok Live"}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 font-medium text-gray-800 dark:text-white/90">{a.label}</td>
                    <td className="max-w-xs truncate px-4 py-3 font-mono text-xs text-gray-600 dark:text-gray-300" title={a.rtmpUrl}>
                      {a.rtmpUrl}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-gray-500 dark:text-gray-400">
                      {a.hasKey ? a.keyHint || "Saved" : "Missing"}
                    </td>
                    <td className="py-3 pl-4 text-right">
                      <div className="inline-flex items-center gap-2">
                        <Button size="sm" onClick={() => navigate(`/streams?account=${encodeURIComponent(a.id)}`)}>
                          Use in Stream
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => openEdit(a)}>
                          Edit
                        </Button>
                        <Button size="sm" variant="danger" onClick={() => setConfirmDelete(a)}>
                          Delete
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </ComponentCard>

      {modalOpen && (
        <div className="fixed inset-0 z-99999 flex items-center justify-center bg-gray-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-gray-200 bg-white p-6 shadow-theme-xl dark:border-gray-800 dark:bg-gray-900">
            <div className="flex items-center justify-between border-b border-gray-100 pb-4 dark:border-gray-800">
              <h3 className="text-lg font-semibold text-gray-800 dark:text-white/90">
                {editing ? "Edit Platform Account" : "Save Platform Account"}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-sm text-gray-400 hover:text-gray-700 dark:hover:text-gray-200"
              >
                Close
              </button>
            </div>

            {modalError && (
              <div className="mt-4">
                <Alert variant="error" title="Validation Error" message={modalError} />
              </div>
            )}

            <form onSubmit={handleSave} className="mt-4 space-y-4">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Smart Paste (Optional)
                </label>
                <textarea
                  rows={2}
                  value={smartPaste}
                  onChange={(e) => applySmartPaste(e.target.value)}
                  placeholder="Paste combined rtmp://host/app/stream_key or 2 lines (Server URL + Stream Key) to auto-split"
                  className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 text-xs text-gray-800 placeholder:text-gray-400 focus:border-brand-300 focus:outline-hidden dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">Platform</label>
                  <SelectDropdown
                    value={form.platform}
                    onChange={(v) => setForm({ ...form, platform: v === "shopee" ? "shopee" : "tiktok" })}
                    options={platformOptions}
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">Account Label</label>
                  <input
                    required
                    maxLength={100}
                    value={form.label}
                    onChange={(e) => setForm({ ...form, label: e.target.value })}
                    placeholder="e.g. Shopee Store A"
                    className="h-10 w-full rounded-lg border border-gray-300 bg-transparent px-3 text-sm text-gray-800 focus:border-brand-300 focus:outline-hidden dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">RTMP Server URL</label>
                <input
                  required
                  value={form.rtmpUrl}
                  onChange={(e) => setForm({ ...form, rtmpUrl: e.target.value })}
                  placeholder="rtmp://push-rtmp-f5-tt01.tiktokcdn.com/stage/"
                  className="h-10 w-full rounded-lg border border-gray-300 bg-transparent px-3 font-mono text-sm text-gray-800 focus:border-brand-300 focus:outline-hidden dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Stream Key {editing ? "(leave empty to keep existing)" : ""}
                </label>
                <input
                  type="password"
                  required={!editing}
                  value={form.streamKey || ""}
                  onChange={(e) => setForm({ ...form, streamKey: e.target.value })}
                  placeholder={editing ? editing.keyHint || "Existing key stored" : "stream-..."}
                  className="h-10 w-full rounded-lg border border-gray-300 bg-transparent px-3 font-mono text-sm text-gray-800 focus:border-brand-300 focus:outline-hidden dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
                />
              </div>

              <div className="flex justify-end gap-3 border-t border-gray-100 pt-4 dark:border-gray-800">
                <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={saving}>
                  {saving ? "Saving..." : editing ? "Update Account" : "Save Account"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title="Delete Platform Account"
        message={confirmDelete ? `Delete saved credentials for "${confirmDelete.label}"? Existing streams already created will not be affected.` : ""}
        confirmLabel="Delete"
        onCancel={() => setConfirmDelete(null)}
        onConfirm={() => {
          if (confirmDelete) void handleDelete(confirmDelete);
        }}
      />
    </div>
  );
}
