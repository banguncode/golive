import { useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { useI18n } from "@/context/I18nContext";
import { PageBreadcrumb } from "@/components/common/PageBreadcrumb";
import { ComponentCard } from "@/components/common/ComponentCard";
import { Alert } from "@/components/ui/Alert";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";

export function ProfileSettingsPage() {
  const { user, setUser } = useAuth();
  const { t } = useI18n();
  const [username, setUsername] = useState(user?.username || "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const onSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setMessage("");
    setBusy(true);
    try {
      const res = await api.updateProfile(username);
      setUser(res.user);
      setMessage("Profile updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update profile");
    } finally {
      setBusy(false);
    }
  };

  const onAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    setMessage("");
    try {
      const res = await api.uploadAvatar(file);
      setUser(res.user);
      setMessage("Avatar updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Avatar upload failed");
    } finally {
      e.target.value = "";
    }
  };

  const onPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setMessage("");
    if (newPassword !== confirmPassword) {
      setError("New passwords do not match");
      return;
    }
    setBusy(true);
    try {
      await api.changePassword(currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setMessage("Password changed. Other sessions have been signed out.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Password change failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageBreadcrumb title={t("profile.title")} />

      {error && <Alert variant="error" title="Error" message={error} />}
      {message && <Alert variant="success" title="Saved" message={message} />}

      <div className="rounded-2xl border border-gray-200 bg-white p-6 dark:border-gray-800 dark:bg-white/[0.03]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Avatar src={user?.avatarUrl} alt={user?.username || "User"} size="xxlarge" status="online" />
            <div>
              <h3 className="text-lg font-semibold text-gray-800 dark:text-white/90">{user?.username}</h3>
              <div className="mt-1 flex items-center gap-2">
                <Badge color="primary" size="sm">{user?.role}</Badge>
                <Badge color="success" size="sm">{user?.status}</Badge>
              </div>
            </div>
          </div>
          <label className="inline-flex cursor-pointer items-center rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-white/[0.04]">
            {t("profile.uploadAvatar")}
            <input type="file" accept="image/png,image/jpeg,image/gif,image/webp" onChange={onAvatar} className="hidden" />
          </label>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <ComponentCard title={t("profile.personalInfo")}>
          <form onSubmit={onSaveProfile} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">{t("auth.username")}</label>
              <input
                required
                minLength={3}
                maxLength={32}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="h-10 w-full rounded-[10px] border border-gray-300 bg-transparent px-3 text-sm dark:border-gray-700"
              />
            </div>
            <Button type="submit" disabled={busy}>{t("profile.saveUsername")}</Button>
          </form>
        </ComponentCard>

        <ComponentCard title={t("profile.security")}>
          <form onSubmit={onPassword} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">{t("profile.currentPassword")}</label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="h-10 w-full rounded-[10px] border border-gray-300 bg-transparent px-3 text-sm dark:border-gray-700"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">{t("profile.newPassword")}</label>
              <input
                type="password"
                required
                minLength={10}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="h-10 w-full rounded-[10px] border border-gray-300 bg-transparent px-3 text-sm dark:border-gray-700"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">{t("profile.confirmNewPassword")}</label>
              <input
                type="password"
                required
                minLength={10}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="h-10 w-full rounded-[10px] border border-gray-300 bg-transparent px-3 text-sm dark:border-gray-700"
              />
            </div>
            <Button type="submit" disabled={busy}>{t("profile.changePassword")}</Button>
          </form>
        </ComponentCard>
      </div>
    </div>
  );
}
