import { useCallback, useEffect, useState } from "react";
import { api, type AuditEntry, type User } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { useI18n } from "@/context/I18nContext";
import { formatTimestamp, statusColor } from "@/lib/format";
import { PageBreadcrumb } from "@/components/common/PageBreadcrumb";
import { ComponentCard } from "@/components/common/ComponentCard";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { SelectDropdown } from "@/components/ui/SelectDropdown";

export function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const { t } = useI18n();
  const [users, setUsers] = useState<User[]>([]);
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"user" | "admin">("user");
  const [deleteTarget, setDeleteTarget] = useState<User | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const [uRes, aRes] = await Promise.all([api.listUsers(), api.auditLog(80)]);
      setUsers(uRes.users || []);
      setAudit(aRes.entries || []);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load admin data");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const onCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      await api.createUser(username, password, role);
      setUsername("");
      setPassword("");
      setRole("user");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create user");
    }
  };

  const toggleStatus = async (u: User) => {
    setError("");
    try {
      await api.patchUser(u.id, { status: u.status === "active" ? "disabled" : "active" });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed");
    }
  };

  const toggleRole = async (u: User) => {
    setError("");
    try {
      await api.patchUser(u.id, { role: u.role === "admin" ? "user" : "admin" });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed");
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const u = deleteTarget;
    setDeleteTarget(null);
    setError("");
    try {
      await api.deleteUser(u.id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    }
  };

  return (
    <div className="space-y-6">
      <PageBreadcrumb title={t("admin.title")} />

      {error && <Alert variant="error" title="Admin Error" message={error} />}

      <ComponentCard title={t("admin.createUser")}>
        <form onSubmit={onCreate} className="grid grid-cols-1 gap-4 md:grid-cols-12">
          <div className="md:col-span-4">
            <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">{t("auth.username")}</label>
            <input
              required
              minLength={3}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="h-10 w-full rounded-[10px] border border-gray-300 bg-transparent px-3 text-sm dark:border-gray-700"
            />
          </div>
          <div className="md:col-span-4">
            <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">{t("auth.password")}</label>
            <input
              type="password"
              required
              minLength={10}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-10 w-full rounded-[10px] border border-gray-300 bg-transparent px-3 text-sm dark:border-gray-700"
            />
          </div>
          <div className="md:col-span-2">
            <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">{t("admin.role")}</label>
            <SelectDropdown
              value={role}
              onChange={(v) => setRole(v as "user" | "admin")}
              options={[
                { label: "User", value: "user" },
                { label: "Admin", value: "admin" },
              ]}
            />
          </div>
          <div className="flex items-end md:col-span-2">
            <Button type="submit" className="w-full">{t("admin.addUser")}</Button>
          </div>
        </form>
      </ComponentCard>

      <ComponentCard title="Registered Accounts">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-gray-100 text-xs font-medium text-gray-500 uppercase dark:border-gray-800">
                <th className="py-3 pr-4">Username</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Created</th>
                <th className="py-3 pl-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
              {users.map((u) => {
                const self = u.id === currentUser?.id;
                return (
                  <tr key={u.id}>
                    <td className="py-3 pr-4 font-medium">{u.username}</td>
                    <td className="px-4 py-3"><Badge color={u.role === "admin" ? "primary" : "gray"} size="sm">{u.role}</Badge></td>
                    <td className="px-4 py-3"><Badge color={statusColor(u.status)} size="sm">{u.status}</Badge></td>
                    <td className="px-4 py-3 text-xs text-gray-500">{formatTimestamp(u.createdAt)}</td>
                    <td className="py-3 pl-4 text-right">
                      <div className="flex justify-end gap-1.5">
                        <Button size="sm" variant="outline" disabled={self} onClick={() => void toggleRole(u)}>
                          {u.role === "admin" ? "Make User" : "Make Admin"}
                        </Button>
                        <Button size="sm" variant="outline" disabled={self} onClick={() => void toggleStatus(u)}>
                          {u.status === "active" ? "Disable" : "Enable"}
                        </Button>
                        <Button size="sm" variant="ghost" className="text-error-600" disabled={self} onClick={() => setDeleteTarget(u)}>
                          Delete
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </ComponentCard>

      <ComponentCard title="Security Audit Log">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-gray-100 text-xs font-medium text-gray-500 uppercase dark:border-gray-800">
                <th className="py-3 pr-4">Timestamp</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Target</th>
                <th className="px-4 py-3">IP Address</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
              {audit.map((a) => (
                <tr key={a.id}>
                  <td className="py-2.5 pr-4 text-xs text-gray-500">{formatTimestamp(a.ts)}</td>
                  <td className="px-4 py-2.5 font-mono text-xs">{a.action}</td>
                  <td className="px-4 py-2.5 text-xs">{a.target || "-"}</td>
                  <td className="px-4 py-2.5 font-mono text-xs text-gray-500">{a.ip}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </ComponentCard>
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete User"
        message={deleteTarget ? `Delete user "${deleteTarget.username}" and all of their streams?` : ""}
        confirmLabel="Delete User"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
}
