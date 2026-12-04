import { PageBreadcrumb } from "@/components/common/PageBreadcrumb";
import { ComponentCard } from "@/components/common/ComponentCard";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";

const rows = [
  { name: "Main Studio A", role: "YouTube Live", avatar: "/images/user/user-17.jpg", status: "Active", bitrate: "4000k" },
  { name: "Backup Feed B", role: "Facebook Live", avatar: "/images/user/user-18.jpg", status: "Pending", bitrate: "2500k" },
  { name: "Mobile Vertical", role: "TikTok Live", avatar: "/images/user/user-19.jpg", status: "Active", bitrate: "2500k" },
  { name: "SRT Ingest Relay", role: "Custom SRT", avatar: "/images/user/user-20.jpg", status: "Offline", bitrate: "6000k" },
];

export function BasicTablesPage() {
  return (
    <div className="space-y-6">
      <PageBreadcrumb title="Basic Tables" />
      <ComponentCard title="Basic Table 1">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-gray-100 text-xs font-medium text-gray-500 uppercase dark:border-gray-800">
                <th className="py-3 pr-4">Channel</th>
                <th className="px-4 py-3">Destination</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Bitrate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
              {rows.map((r) => (
                <tr key={r.name}>
                  <td className="py-3 pr-4">
                    <div className="flex items-center gap-3">
                      <Avatar src={r.avatar} alt={r.name} size="medium" />
                      <span className="font-medium text-gray-800 dark:text-white/90">{r.name}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-gray-600 dark:text-gray-300">{r.role}</td>
                  <td className="px-4 py-3">
                    <Badge
                      color={r.status === "Active" ? "success" : r.status === "Pending" ? "warning" : "gray"}
                      size="sm"
                    >
                      {r.status}
                    </Badge>
                  </td>
                  <td className="px-4 py-3">{r.bitrate}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </ComponentCard>
    </div>
  );
}
