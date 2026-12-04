import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useAuth } from "@/context/AuthContext";
import type { LogLine, Telemetry } from "@/lib/api";

export interface RelayNotification {
  id: string;
  streamId: string;
  level: "info" | "warn" | "error";
  title: string;
  message: string;
  ts: string;
}

interface EventsContextValue {
  connected: boolean;
  telemetryByStream: Record<string, Telemetry>;
  recentLogs: LogLine[];
  notifications: RelayNotification[];
  unreadCount: number;
  markAllRead: () => void;
  clearNotifications: () => void;
  clearRecentLogs: () => void;
}

const EventsContext = createContext<EventsContextValue | null>(null);

function toNotification(streamId: string, entry: LogLine): RelayNotification | null {
  if (entry.source !== "relay") return null;
  const msg = entry.message || "";
  const lower = msg.toLowerCase();

  if (entry.level === "error" || lower.includes("giving up") || lower.includes("(failed)")) {
    return {
      id: `${entry.ts}-${Math.random().toString(36).slice(2, 7)}`,
      streamId,
      level: "error",
      title: "Relay Failed",
      message: msg,
      ts: entry.ts,
    };
  }
  if (entry.level === "warn" || lower.includes("restarting")) {
    return {
      id: `${entry.ts}-${Math.random().toString(36).slice(2, 7)}`,
      streamId,
      level: "warn",
      title: "Relay Retrying",
      message: msg,
      ts: entry.ts,
    };
  }
  if (lower.includes("relay is live")) {
    return {
      id: `${entry.ts}-${Math.random().toString(36).slice(2, 7)}`,
      streamId,
      level: "info",
      title: "Relay Live",
      message: msg,
      ts: entry.ts,
    };
  }
  return null;
}

export function EventsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [connected, setConnected] = useState(false);
  const [telemetryByStream, setTelemetryByStream] = useState<Record<string, Telemetry>>({});
  const [recentLogs, setRecentLogs] = useState<LogLine[]>([]);
  const [notifications, setNotifications] = useState<RelayNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (!user) {
      setConnected(false);
      setTelemetryByStream({});
      setRecentLogs([]);
      setNotifications([]);
      setUnreadCount(0);
      return;
    }
    const es = new EventSource("/api/events");
    es.onopen = () => setConnected(true);
    es.onerror = () => setConnected(false);

    const onTelemetry = (ev: MessageEvent<string>) => {
      try {
        const parsed = JSON.parse(ev.data) as { streamId: string; data: Telemetry };
        setTelemetryByStream((prev) => ({ ...prev, [parsed.streamId]: parsed.data }));
      } catch {
        // Ignore malformed event payloads.
      }
    };

    const onLog = (ev: MessageEvent<string>) => {
      try {
        const parsed = JSON.parse(ev.data) as { streamId: string; data: LogLine };
        const entry: LogLine = { ...parsed.data, streamId: parsed.streamId };
        setRecentLogs((prev) => [entry, ...prev].slice(0, 150));

        const notif = toNotification(parsed.streamId, entry);
        if (notif) {
          setNotifications((prev) => [notif, ...prev].slice(0, 30));
          setUnreadCount((c) => c + 1);
        }
      } catch {
        // Ignore malformed event payloads.
      }
    };

    es.addEventListener("telemetry", onTelemetry);
    es.addEventListener("log", onLog);
    return () => {
      es.removeEventListener("telemetry", onTelemetry);
      es.removeEventListener("log", onLog);
      es.close();
      setConnected(false);
    };
  }, [user]);

  return (
    <EventsContext.Provider
      value={{
        connected,
        telemetryByStream,
        recentLogs,
        notifications,
        unreadCount,
        markAllRead: () => setUnreadCount(0),
        clearNotifications: () => {
          setNotifications([]);
          setUnreadCount(0);
        },
        clearRecentLogs: () => setRecentLogs([]),
      }}
    >
      {children}
    </EventsContext.Provider>
  );
}

export function useEvents(): EventsContextValue {
  const ctx = useContext(EventsContext);
  if (!ctx) throw new Error("useEvents must be used inside EventsProvider");
  return ctx;
}
