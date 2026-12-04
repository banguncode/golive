import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useAuth } from "@/context/AuthContext";
import type { LogLine, Telemetry } from "@/lib/api";

interface EventsContextValue {
  connected: boolean;
  telemetryByStream: Record<string, Telemetry>;
  recentLogs: LogLine[];
  clearRecentLogs: () => void;
}

const EventsContext = createContext<EventsContextValue | null>(null);

export function EventsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [connected, setConnected] = useState(false);
  const [telemetryByStream, setTelemetryByStream] = useState<Record<string, Telemetry>>({});
  const [recentLogs, setRecentLogs] = useState<LogLine[]>([]);

  useEffect(() => {
    if (!user) {
      setConnected(false);
      setTelemetryByStream({});
      setRecentLogs([]);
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
