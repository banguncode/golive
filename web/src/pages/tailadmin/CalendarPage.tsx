import { useState } from "react";
import { PageBreadcrumb } from "@/components/common/PageBreadcrumb";
import { ComponentCard } from "@/components/common/ComponentCard";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";

interface CalendarEvent {
  id: string;
  title: string;
  date: string;
  level: "primary" | "success" | "warning" | "error";
}

const initialEvents: CalendarEvent[] = [
  { id: "1", title: "Weekly Townhall Relay", date: "2026-12-06", level: "primary" },
  { id: "2", title: "YouTube Primary Failover Drill", date: "2026-12-10", level: "warning" },
  { id: "3", title: "Product Launch Multistream", date: "2026-12-15", level: "success" },
];

export function CalendarPage() {
  const [events, setEvents] = useState<CalendarEvent[]>(initialEvents);
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("2026-12-12");
  const [level, setLevel] = useState<CalendarEvent["level"]>("primary");

  const addEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setEvents((prev) => [...prev, { id: String(Date.now()), title: title.trim(), date, level }]);
    setTitle("");
  };

  return (
    <div className="space-y-6">
      <PageBreadcrumb title="Calendar" />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="xl:col-span-4">
          <ComponentCard title="Add Schedule Event">
            <form onSubmit={addEvent} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">Event Title</label>
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Broadcast Event"
                  className="h-10 w-full rounded-lg border border-gray-300 bg-transparent px-3 text-sm dark:border-gray-700"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">Date</label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="h-10 w-full rounded-lg border border-gray-300 bg-transparent px-3 text-sm dark:border-gray-700"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">Category</label>
                <select
                  value={level}
                  onChange={(e) => setLevel(e.target.value as CalendarEvent["level"])}
                  className="h-10 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-900"
                >
                  <option value="primary">Primary</option>
                  <option value="success">Success</option>
                  <option value="warning">Warning</option>
                  <option value="error">Danger</option>
                </select>
              </div>
              <Button type="submit" className="w-full">Add Event</Button>
            </form>
          </ComponentCard>
        </div>

        <div className="xl:col-span-8">
          <ComponentCard title="Scheduled Broadcasts">
            <div className="space-y-3">
              {events.map((ev) => (
                <div
                  key={ev.id}
                  className="flex items-center justify-between rounded-xl border border-gray-100 p-4 dark:border-gray-800"
                >
                  <div>
                    <p className="font-medium text-gray-800 dark:text-white/90">{ev.title}</p>
                    <p className="text-xs text-gray-500">{ev.date}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge color={ev.level} size="sm">{ev.level}</Badge>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-error-600"
                      onClick={() => setEvents((prev) => prev.filter((x) => x.id !== ev.id))}
                    >
                      Remove
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </ComponentCard>
        </div>
      </div>
    </div>
  );
}
