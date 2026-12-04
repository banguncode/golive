import { useCallback, useEffect, useState } from "react";
import { api, type BgmItem } from "@/lib/api";
import { formatBytes } from "@/lib/format";
import { PageBreadcrumb } from "@/components/common/PageBreadcrumb";
import { ComponentCard } from "@/components/common/ComponentCard";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";

export function BgmLibraryPage() {
  const [files, setFiles] = useState<BgmItem[]>([]);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await api.listBgm();
      setFiles(res.files || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load audio files");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const onUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    setNotice("");
    setUploading(true);
    try {
      const uploaded = await api.uploadBgm(file);
      setNotice(`Uploaded "${uploaded.label}"`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const remove = async (name: string) => {
    setError("");
    try {
      await api.deleteBgm(name);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    }
  };

  return (
    <div className="space-y-6">
      <PageBreadcrumb title="BGM Library" />

      {error && <Alert variant="error" title="Upload Error" message={error} />}
      {notice && <Alert variant="success" title="Audio Uploaded" message={notice} />}

      <ComponentCard
        title="Background Music Tracks"
        description="Upload MP3, WAV, M4A, AAC, OGG, or FLAC tracks validated by ffprobe. Assign them to any relay stream to loop or mix with source audio."
        action={
          <label className="inline-flex cursor-pointer items-center justify-center rounded-lg bg-brand-500 px-4 py-2 text-xs font-medium text-white hover:bg-brand-600">
            {uploading ? "Uploading..." : "Upload Audio"}
            <input
              type="file"
              accept=".mp3,.wav,.m4a,.aac,.ogg,.flac"
              disabled={uploading}
              onChange={onUpload}
              className="hidden"
            />
          </label>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-gray-100 text-xs font-medium text-gray-500 uppercase dark:border-gray-800">
                <th className="py-3 pr-4">Track Name</th>
                <th className="px-4 py-3">Stored ID</th>
                <th className="px-4 py-3">Size</th>
                <th className="py-3 pl-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
              {files.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-gray-500 dark:text-gray-400">
                    No audio tracks uploaded yet.
                  </td>
                </tr>
              ) : (
                files.map((f) => (
                  <tr key={f.name}>
                    <td className="py-3 pr-4 font-medium text-gray-800 dark:text-white/90">{f.label}</td>
                    <td className="px-4 py-3 font-mono text-xs text-gray-500">{f.name}</td>
                    <td className="px-4 py-3">{formatBytes(f.size)}</td>
                    <td className="py-3 pl-4 text-right">
                      <Button size="sm" variant="ghost" className="text-error-600" onClick={() => void remove(f.name)}>
                        Delete
                      </Button>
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
