/**
 * Typed HTTP client for the GoLive REST API.
 */

export interface User {
  id: string;
  username: string;
  avatarPath: string;
  avatarUrl: string;
  role: "admin" | "user";
  status: "active" | "disabled";
  createdAt: string;
  updatedAt: string;
}

export interface Telemetry {
  streamId: string;
  status: string;
  mode: string;
  startedAt: number;
  uptimeSec: number;
  frame: number;
  fps: number;
  bitrateKbps: number;
  speed: number;
  dropped: number;
  duplicated: number;
  outBytes: number;
  restarts: number;
  lastError: string;
  health: string;
  updatedAt: number;
}

export interface TelemetrySample {
  t: number;
  bitrate: number;
  fps: number;
  speed: number;
}

export interface LogLine {
  id?: number;
  streamId?: string;
  ts: string;
  level: "info" | "warn" | "error" | string;
  source: string;
  message: string;
}

export interface StreamRecord {
  id: string;
  userId: string;
  title: string;
  sourceUrl: string;
  sourceType: "hls" | "flv" | "rtmp" | "srt";
  platform: string;
  destinationUrl: string;
  outputProtocol: "rtmp" | "hls" | "srt";
  orientation: "landscape" | "portrait";
  resolution: string;
  fps: number;
  videoBitrate: string;
  audioBitrate: string;
  videoCodec: string;
  audioCodec: string;
  preset: string;
  bgmFile: string;
  bgmVolume: number;
  muteSourceAudio: boolean;
  loopback: boolean;
  autoRestart: boolean;
  maxRestarts: number;
  status: string;
  lastError: string;
  startedAt: string | null;
  endedAt: string | null;
  createdAt: string;
  updatedAt: string;
  hasKey: boolean;
  keyHint: string;
  live?: Telemetry;
}

export interface StreamInput {
  title: string;
  sourceUrl: string;
  sourceType: string;
  platform: string;
  platformAccountId?: string;
  destinationUrl: string;
  outputProtocol: string;
  streamKey: string;
  orientation: string;
  resolution: string;
  fps: number;
  videoBitrate: string;
  audioBitrate: string;
  videoCodec: string;
  audioCodec: string;
  preset: string;
  bgmFile: string;
  bgmVolume: number;
  muteSourceAudio: boolean;
  loopback: boolean;
  autoRestart: boolean;
  maxRestarts: number;
}

export interface PlatformPreset {
  id: string;
  name: string;
  ingestUrl: string;
  outputProtocol: string;
  description: string;
  editable: boolean;
}

export interface SelectOption {
  label: string;
  value: string;
}

export interface OptionsCatalog {
  platforms: PlatformPreset[];
  resolutions: SelectOption[];
  bitrates: SelectOption[];
  fps: SelectOption[];
  videoCodecs: SelectOption[];
  audioCodecs: SelectOption[];
  presets: SelectOption[];
}

export interface HistoryRecord {
  id: string;
  streamId: string | null;
  userId: string;
  title: string;
  platform: string;
  sourceUrl: string;
  resolution: string;
  fps: number;
  videoBitrate: string;
  startedAt: string;
  endedAt: string;
  durationSec: number;
  restarts: number;
  exitReason: string;
}

export interface DashboardData {
  totalStreams: number;
  counts: Record<string, number>;
  active: Telemetry[];
  activeCount: number;
  capacity: number;
  totalSessions: number;
  totalSeconds: number;
  totalBitrateKbps: number;
  recent: HistoryRecord[];
}

export interface ProbeStreamInfo {
  index: number;
  type: string;
  codec: string;
  profile?: string;
  width?: number;
  height?: number;
  fps?: number;
  bitrateKbps?: number;
  sampleRate?: number;
  channels?: number;
}

export interface ProbeResult {
  reachable: boolean;
  latencyMs: number;
  format: string;
  bitrateKbps: number;
  streams: ProbeStreamInfo[];
  warnings: string[];
  error?: string;
  sample?: {
    seconds: number;
    frames: number;
    avgFps: number;
    bitrateKbps: number;
    speed: number;
    dropped: number;
    duplicated: number;
  };
}

export interface DiagnosticsData {
  healthy: boolean;
  checks: { name: string; ok: boolean; detail: string }[];
  runtime: {
    version: string;
    goVersion: string;
    os: string;
    arch: string;
    cpus: number;
    goroutines: number;
    heapAllocMb: number;
    sysMb: number;
    gcCycles: number;
    uptimeSec: number;
  };
  encoders: Record<string, boolean>;
  relay: { running: number; capacity: number };
  config: {
    env: string;
    secureCookies: boolean;
    allowPrivateSources: boolean;
    trustProxy: boolean;
    logRetentionDays: number;
    sessionHours: number;
  };
}

export interface UpdateComponent {
  current: string;
  latest: string;
  upToDate: boolean;
  url: string;
  error?: string;
}

export interface UpdatesResult {
  checkedAt: string;
  golive: UpdateComponent;
  ffmpeg: UpdateComponent;
}

export interface BgmItem {
  name: string;
  label: string;
  size: number;
}

export interface PlatformAccount {
  id: string;
  userId: string;
  platform: "tiktok" | "shopee";
  label: string;
  rtmpUrl: string;
  hasKey: boolean;
  keyHint: string;
  createdAt: string;
  updatedAt: string;
}

export interface PlatformAccountInput {
  platform: "tiktok" | "shopee";
  label: string;
  rtmpUrl: string;
  streamKey?: string;
}

export interface AuditEntry {
  id: number;
  userId: string;
  action: string;
  target: string;
  ip: string;
  ts: string;
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

let csrfToken = "";

export function setCsrfToken(token: string) {
  csrfToken = token;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  const method = (init.method || "GET").toUpperCase();
  if (method !== "GET" && method !== "HEAD" && method !== "OPTIONS" && csrfToken) {
    headers.set("X-CSRF-Token", csrfToken);
  }
  if (init.body && !(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const resp = await fetch(path, { ...init, headers, credentials: "same-origin" });
  const text = await resp.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { error: text };
    }
  }
  if (!resp.ok) {
    const msg =
      typeof data === "object" && data !== null && "error" in data && typeof (data as { error: unknown }).error === "string"
        ? (data as { error: string }).error
        : `Request failed (${resp.status})`;
    throw new ApiError(resp.status, msg);
  }
  return data as T;
}

export const api = {
  setupStatus: () => request<{ needsSetup: boolean }>("/api/setup/status"),
  setup: (username: string, password: string) =>
    request<{ user: User; csrfToken: string }>("/api/setup", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    }),
  login: (username: string, password: string) =>
    request<{ user: User; csrfToken: string }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    }),
  logout: () => request<{ ok: boolean }>("/api/auth/logout", { method: "POST" }),
  me: () => request<{ user: User; csrfToken: string }>("/api/auth/me"),

  updateProfile: (username: string) =>
    request<{ user: User }>("/api/profile", { method: "PUT", body: JSON.stringify({ username }) }),
  changePassword: (currentPassword: string, newPassword: string) =>
    request<{ ok: boolean }>("/api/profile/password", {
      method: "POST",
      body: JSON.stringify({ currentPassword, newPassword }),
    }),
  uploadAvatar: (file: File) => {
    const fd = new FormData();
    fd.append("avatar", file);
    return request<{ user: User }>("/api/profile/avatar", { method: "POST", body: fd });
  },

  options: () => request<OptionsCatalog>("/api/options"),
  dashboard: () => request<DashboardData>("/api/dashboard"),

  listStreams: (status = "") =>
    request<{ streams: StreamRecord[] }>(status ? `/api/streams?status=${encodeURIComponent(status)}` : "/api/streams"),
  getStream: (id: string) => request<StreamRecord>(`/api/streams/${encodeURIComponent(id)}`),
  createStream: (input: StreamInput) =>
    request<StreamRecord>("/api/streams", { method: "POST", body: JSON.stringify(input) }),
  updateStream: (id: string, input: StreamInput) =>
    request<StreamRecord>(`/api/streams/${encodeURIComponent(id)}`, { method: "PUT", body: JSON.stringify(input) }),
  deleteStream: (id: string) =>
    request<{ ok: boolean }>(`/api/streams/${encodeURIComponent(id)}`, { method: "DELETE" }),
  duplicateStream: (id: string) =>
    request<StreamRecord>(`/api/streams/${encodeURIComponent(id)}/duplicate`, { method: "POST" }),
  startStream: (id: string) =>
    request<{ status: string }>(`/api/streams/${encodeURIComponent(id)}/start`, { method: "POST" }),
  stopStream: (id: string) =>
    request<{ status: string }>(`/api/streams/${encodeURIComponent(id)}/stop`, { method: "POST" }),
  telemetry: (id: string) =>
    request<{ telemetry: Telemetry; samples: TelemetrySample[]; running: boolean }>(
      `/api/streams/${encodeURIComponent(id)}/telemetry`,
    ),
  streamLogs: (id: string) =>
    request<{ logs: LogLine[]; live: boolean }>(`/api/streams/${encodeURIComponent(id)}/logs`),

  listPlatforms: () => request<{ accounts: PlatformAccount[] }>("/api/platforms"),
  createPlatform: (input: PlatformAccountInput) =>
    request<{ account: PlatformAccount }>("/api/platforms", { method: "POST", body: JSON.stringify(input) }),
  updatePlatform: (id: string, input: PlatformAccountInput) =>
    request<{ account: PlatformAccount }>(`/api/platforms/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: JSON.stringify(input),
    }),
  deletePlatform: (id: string) =>
    request<{ ok: boolean }>(`/api/platforms/${encodeURIComponent(id)}`, { method: "DELETE" }),

  extract: (url: string) =>
    request<{ url: string; sourceType: string }>("/api/tools/extract", {
      method: "POST",
      body: JSON.stringify({ url }),
    }),
  probe: (url: string, type = "", sampleSeconds = 0) =>
    request<{ sourceType: string; result: ProbeResult }>("/api/tools/probe", {
      method: "POST",
      body: JSON.stringify({ url, type, sampleSeconds }),
    }),
  startLoopback: (url: string, type = "") =>
    request<{ id: string; playlist: string }>("/api/tools/loopback", {
      method: "POST",
      body: JSON.stringify({ url, type }),
    }),
  stopLoopback: (id: string) =>
    request<{ ok: boolean }>(`/api/tools/loopback/${encodeURIComponent(id)}`, { method: "DELETE" }),

  history: (limit = 20, offset = 0) =>
    request<{ history: HistoryRecord[]; total: number; limit: number; offset: number }>(
      `/api/history?limit=${limit}&offset=${offset}`,
    ),
  deleteHistory: (id: string) =>
    request<{ ok: boolean }>(`/api/history/${encodeURIComponent(id)}`, { method: "DELETE" }),

  logs: (params: { stream?: string; level?: string; limit?: number } = {}) => {
    const q = new URLSearchParams();
    if (params.stream) q.set("stream", params.stream);
    if (params.level) q.set("level", params.level);
    if (params.limit) q.set("limit", String(params.limit));
    const qs = q.toString();
    return request<{ logs: LogLine[] }>(qs ? `/api/logs?${qs}` : "/api/logs");
  },
  diagnostics: () => request<DiagnosticsData>("/api/diagnostics"),
  checkUpdates: () => request<UpdatesResult>("/api/diagnostics/updates"),
  updateFFmpeg: () => request<{ version: string; path: string }>("/api/admin/updates/ffmpeg", { method: "POST" }),

  listBgm: () => request<{ files: BgmItem[] }>("/api/bgm"),
  uploadBgm: (file: File) => {
    const fd = new FormData();
    fd.append("audio", file);
    return request<BgmItem>("/api/bgm", { method: "POST", body: fd });
  },
  deleteBgm: (name: string) =>
    request<{ ok: boolean }>(`/api/bgm/${encodeURIComponent(name)}`, { method: "DELETE" }),

  listUsers: () => request<{ users: User[] }>("/api/admin/users"),
  createUser: (username: string, password: string, role: string) =>
    request<User>("/api/admin/users", { method: "POST", body: JSON.stringify({ username, password, role }) }),
  patchUser: (id: string, body: { role?: string; status?: string }) =>
    request<User>(`/api/admin/users/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(body) }),
  deleteUser: (id: string) =>
    request<{ ok: boolean }>(`/api/admin/users/${encodeURIComponent(id)}`, { method: "DELETE" }),
  auditLog: (limit = 100) => request<{ entries: AuditEntry[] }>(`/api/admin/audit?limit=${limit}`),
};
