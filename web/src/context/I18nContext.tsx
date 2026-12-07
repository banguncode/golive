import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type Lang = "en" | "id";

const dictionaries = {
  en: {
    "nav.broadcast": "Broadcast",
    "nav.dashboard": "Dashboard",
    "nav.streams": "Streams",
    "nav.platforms": "Connected Channels",
    "nav.telemetry": "Encoder Telemetry",
    "nav.signalTest": "Signal Test",
    "nav.diagnostics": "Logs & Diagnostics",
    "nav.history": "History",
    "nav.bgm": "BGM Library",
    "nav.usersAudit": "Users & Audit",
    "nav.profile": "Profile",
    "nav.signOut": "Sign Out",
    "nav.engineTitle": "GoLive Relay Engine",
    "nav.engineDesc": "HLS, HTTP-FLV, RTMP, and SRT multi-destination relay with local HLS preview.",

    "header.searchPlaceholder": "Search streams or jump to page...",
    "header.sseLive": "SSE Live",
    "header.sseOffline": "SSE Offline",
    "header.liveEvents": "Live Events",
    "header.clear": "Clear",
    "header.noEvents": "No recent relay events.",
    "header.openLogs": "Open Logs & Diagnostics",
    "header.account": "account",
    "header.language": "Language",

    "common.refresh": "Refresh",
    "common.cancel": "Cancel",
    "common.save": "Save",
    "common.delete": "Delete",
    "common.edit": "Edit",
    "common.copy": "Copy",
    "common.start": "Start",
    "common.stop": "Stop",
    "common.close": "Close",
    "common.filter": "Filter",
    "common.previous": "Previous",
    "common.next": "Next",
    "common.actions": "Actions",
    "common.status": "Status",
    "common.loading": "Loading...",
    "common.selectOption": "Select option",
    "common.extractUrl": "Extract URL",
    "common.extracting": "Extracting...",

    "auth.signInTitle": "Sign In",
    "auth.signInDesc": "Enter your username and password to access the GoLive console.",
    "auth.username": "Username",
    "auth.password": "Password",
    "auth.confirmPassword": "Confirm Password",
    "auth.show": "Show",
    "auth.hide": "Hide",
    "auth.signingIn": "Signing in...",
    "auth.setupTitle": "Initial Administrator Setup",
    "auth.setupDesc": "Create the first administrator account. Password requires at least 10 characters with uppercase, lowercase, and a digit.",
    "auth.creating": "Creating account...",
    "auth.createAdmin": "Create Administrator Account",
    "auth.heroDesc": "Multi-user live stream relay platform for HLS, HTTP-FLV, RTMP, and SRT sources with real-time encoder telemetry, signal testing, and local HLS preview.",

    "dashboard.title": "Broadcast Overview",
    "dashboard.subtitle": "Real-time relay capacity, aggregate output bitrate, and active encoder telemetry.",
    "dashboard.manageStreams": "Manage Streams",
    "dashboard.configuredStreams": "Configured Streams",
    "dashboard.aggregateBitrate": "Aggregate Output Bitrate",
    "dashboard.completedSessions": "Completed Sessions",
    "dashboard.totalTime": "Total Broadcast Time",
    "dashboard.relayCapacity": "Relay Capacity",
    "dashboard.activeRelays": "Active Relays",
    "dashboard.recentSessions": "Recent Sessions",
    "dashboard.viewAllHistory": "View All History",
    "dashboard.fullTelemetry": "Full Telemetry",
    "dashboard.noActive": "No active relays right now. Start a stream from the Streams page.",
    "dashboard.noHistory": "No completed sessions yet.",

    "streams.title": "Streams",
    "streams.cardTitle": "Relay Channels",
    "streams.cardDesc": "Configure HLS (.m3u8), HTTP-FLV (.flv), RTMP, or SRT sources and push to RTMP, HLS PUT, or SRT destinations.",
    "streams.newStream": "New Stream",
    "streams.filterPlaceholder": "Filter by title, platform, or protocol...",
    "streams.allStatuses": "All Statuses",
    "streams.empty": "No streams found. Create your first relay channel.",
    "streams.createTitle": "Create Stream",
    "streams.editTitle": "Edit Stream",
    "streams.updateStream": "Update Stream",
    "streams.deleteTitle": "Delete Stream",

    "signal.title": "Signal Test & Preview",
    "signal.cardTitle": "Source Signal Probe & Local HLS Preview",
    "signal.cardDesc": "Inspect reachability, latency, codecs, and throughput with ffprobe, or start a local HLS loopback preview to watch video and audio before going live.",
    "signal.sourceUrl": "Source URL",
    "signal.protocol": "Protocol",
    "signal.sampleSec": "Sample (sec)",
    "signal.runProbe": "Run Probe",
    "signal.probing": "Probing...",
    "signal.startPreview": "Local Preview",
    "signal.stopPreview": "Stop Preview",
    "signal.previewTitle": "Local HLS Loopback Preview",
    "signal.previewTelemetry": "Preview Telemetry",
    "signal.elementaryStreams": "Elementary Streams",
    "signal.throughputSample": "Decode Throughput Sample",

    "telemetry.title": "Encoder Telemetry",
    "telemetry.channel": "Channel",
    "telemetry.startRelay": "Start Relay",
    "telemetry.stopRelay": "Stop Relay",
    "telemetry.bitrateHistory": "Output Bitrate History",
    "telemetry.fpsHistory": "Frame Rate & Realtime Speed",
    "telemetry.processLog": "Encoder Process Log",

    "diagnostics.title": "Logs & Diagnostics",
    "diagnostics.healthChecks": "System Health Checks",
    "diagnostics.runtimeCaps": "Runtime & Encoder Capabilities",
    "diagnostics.eventLogs": "Event Logs",
    "diagnostics.allLevels": "All Levels",
    "diagnostics.checkUpdates": "Check Updates",
    "diagnostics.checkingUpdates": "Checking...",
    "diagnostics.upToDate": "Up to date",
    "diagnostics.updateAvailable": "Update available",
    "diagnostics.updateNow": "Update",
    "diagnostics.updating": "Updating...",
    "diagnostics.copied": "Copied",

    "history.title": "Stream History",
    "history.cardTitle": "Session History",
    "history.empty": "No streaming sessions recorded yet.",

    "bgm.title": "BGM Library",
    "bgm.cardTitle": "Background Music Tracks",
    "bgm.cardDesc": "Upload MP3, WAV, M4A, AAC, OGG, or FLAC tracks validated by ffprobe. Assign them to any relay stream to loop or mix with source audio.",
    "bgm.upload": "Upload Audio",
    "bgm.uploading": "Uploading...",
    "bgm.empty": "No audio tracks uploaded yet.",

    "profile.title": "Profile",
    "profile.uploadAvatar": "Upload Avatar",
    "profile.personalInfo": "Personal Information",
    "profile.saveUsername": "Save Username",
    "profile.security": "Security & Password",
    "profile.currentPassword": "Current Password",
    "profile.newPassword": "New Password",
    "profile.confirmNewPassword": "Confirm New Password",
    "profile.changePassword": "Change Password",

    "admin.title": "Users & Audit Log",
    "admin.createUser": "Create User",
    "admin.addUser": "Add User",
    "admin.role": "Role",
    "admin.accounts": "Registered Accounts",
    "admin.auditLog": "Security Audit Log",
    "admin.deleteTitle": "Delete User",
  },
  id: {
    "nav.broadcast": "Siaran",
    "nav.dashboard": "Dasbor",
    "nav.streams": "Saluran Stream",
    "nav.platforms": "Channel Terhubung",
    "nav.telemetry": "Telemetri Encoder",
    "nav.signalTest": "Uji Sinyal",
    "nav.diagnostics": "Log & Diagnostik",
    "nav.history": "Riwayat",
    "nav.bgm": "Pustaka BGM",
    "nav.usersAudit": "Pengguna & Audit",
    "nav.profile": "Profil",
    "nav.signOut": "Keluar",
    "nav.engineTitle": "Mesin Relay GoLive",
    "nav.engineDesc": "Relay multi-tujuan untuk sumber HLS, HTTP-FLV, RTMP, dan SRT dengan pratinjau HLS lokal.",

    "header.searchPlaceholder": "Cari stream atau lompat ke halaman...",
    "header.sseLive": "SSE Aktif",
    "header.sseOffline": "SSE Terputus",
    "header.liveEvents": "Aktivitas Langsung",
    "header.clear": "Bersihkan",
    "header.noEvents": "Belum ada aktivitas relay terbaru.",
    "header.openLogs": "Buka Log & Diagnostik",
    "header.account": "akun",
    "header.language": "Bahasa",

    "common.refresh": "Muat Ulang",
    "common.cancel": "Batal",
    "common.save": "Simpan",
    "common.delete": "Hapus",
    "common.edit": "Ubah",
    "common.copy": "Duplikat",
    "common.start": "Mulai",
    "common.stop": "Hentikan",
    "common.close": "Tutup",
    "common.filter": "Filter",
    "common.previous": "Sebelumnya",
    "common.next": "Berikutnya",
    "common.actions": "Aksi",
    "common.status": "Status",
    "common.loading": "Memuat...",
    "common.selectOption": "Pilih opsi",
    "common.extractUrl": "Ambil URL",
    "common.extracting": "Mengambil...",

    "auth.signInTitle": "Masuk",
    "auth.signInDesc": "Masukkan nama pengguna dan kata sandi untuk mengakses konsol GoLive.",
    "auth.username": "Nama Pengguna",
    "auth.password": "Kata Sandi",
    "auth.confirmPassword": "Konfirmasi Kata Sandi",
    "auth.show": "Lihat",
    "auth.hide": "Sembunyikan",
    "auth.signingIn": "Memproses...",
    "auth.setupTitle": "Pengaturan Administrator Awal",
    "auth.setupDesc": "Buat akun administrator pertama. Kata sandi minimal 10 karakter dengan huruf besar, huruf kecil, dan angka.",
    "auth.creating": "Membuat akun...",
    "auth.createAdmin": "Buat Akun Administrator",
    "auth.heroDesc": "Platform relay siaran langsung multi-pengguna untuk sumber HLS, HTTP-FLV, RTMP, dan SRT dengan telemetri encoder, uji sinyal, dan pratinjau HLS lokal.",

    "dashboard.title": "Ringkasan Siaran",
    "dashboard.subtitle": "Kapasitas relay, total bitrate keluaran, dan telemetri encoder secara real-time.",
    "dashboard.manageStreams": "Kelola Stream",
    "dashboard.configuredStreams": "Stream Terdaftar",
    "dashboard.aggregateBitrate": "Total Bitrate Keluaran",
    "dashboard.completedSessions": "Sesi Selesai",
    "dashboard.totalTime": "Total Durasi Siaran",
    "dashboard.relayCapacity": "Kapasitas Relay",
    "dashboard.activeRelays": "Relay Aktif",
    "dashboard.recentSessions": "Sesi Terbaru",
    "dashboard.viewAllHistory": "Lihat Semua Riwayat",
    "dashboard.fullTelemetry": "Telemetri Lengkap",
    "dashboard.noActive": "Belum ada relay aktif saat ini. Mulai stream dari halaman Saluran Stream.",
    "dashboard.noHistory": "Belum ada riwayat sesi.",

    "streams.title": "Saluran Stream",
    "streams.cardTitle": "Daftar Saluran Relay",
    "streams.cardDesc": "Atur sumber HLS (.m3u8), HTTP-FLV (.flv), RTMP, atau SRT dan kirim ke tujuan RTMP, HLS PUT, atau SRT.",
    "streams.newStream": "Stream Baru",
    "streams.filterPlaceholder": "Cari judul, platform, atau protokol...",
    "streams.allStatuses": "Semua Status",
    "streams.empty": "Belum ada stream. Buat saluran relay pertama Anda.",
    "streams.createTitle": "Buat Stream",
    "streams.editTitle": "Ubah Stream",
    "streams.updateStream": "Simpan Perubahan",
    "streams.deleteTitle": "Hapus Stream",

    "signal.title": "Uji Sinyal & Pratinjau",
    "signal.cardTitle": "Probe Sinyal Sumber & Pratinjau HLS Lokal",
    "signal.cardDesc": "Periksa konektivitas, latensi, codec, dan throughput dengan ffprobe, atau jalankan pratinjau HLS lokal untuk mengecek video dan audio sebelum siaran.",
    "signal.sourceUrl": "URL Sumber",
    "signal.protocol": "Protokol",
    "signal.sampleSec": "Sampel (detik)",
    "signal.runProbe": "Uji Sinyal",
    "signal.probing": "Memeriksa...",
    "signal.startPreview": "Pratinjau Lokal",
    "signal.stopPreview": "Hentikan Pratinjau",
    "signal.previewTitle": "Pratinjau Loopback HLS Lokal",
    "signal.previewTelemetry": "Telemetri Pratinjau",
    "signal.elementaryStreams": "Track Video & Audio",
    "signal.throughputSample": "Sampel Throughput Decode",

    "telemetry.title": "Telemetri Encoder",
    "telemetry.channel": "Saluran",
    "telemetry.startRelay": "Mulai Relay",
    "telemetry.stopRelay": "Hentikan Relay",
    "telemetry.bitrateHistory": "Riwayat Bitrate Keluaran",
    "telemetry.fpsHistory": "Frame Rate & Kecepatan Realtime",
    "telemetry.processLog": "Log Proses Encoder",

    "diagnostics.title": "Log & Diagnostik",
    "diagnostics.healthChecks": "Pemeriksaan Kesehatan Sistem",
    "diagnostics.runtimeCaps": "Runtime & Kemampuan Encoder",
    "diagnostics.eventLogs": "Log Aktivitas",
    "diagnostics.allLevels": "Semua Level",
    "diagnostics.checkUpdates": "Cek Pembaruan",
    "diagnostics.checkingUpdates": "Memeriksa...",
    "diagnostics.upToDate": "Terbaru",
    "diagnostics.updateAvailable": "Pembaruan tersedia",
    "diagnostics.updateNow": "Perbarui",
    "diagnostics.updating": "Memperbarui...",
    "diagnostics.copied": "Tersalin",

    "history.title": "Riwayat Siaran",
    "history.cardTitle": "Riwayat Sesi",
    "history.empty": "Belum ada sesi siaran tercatat.",

    "bgm.title": "Pustaka BGM",
    "bgm.cardTitle": "Trek Musik Latar",
    "bgm.cardDesc": "Unggah audio MP3, WAV, M4A, AAC, OGG, atau FLAC yang divalidasi ffprobe untuk diputar ulang atau dicampur dengan audio sumber.",
    "bgm.upload": "Unggah Audio",
    "bgm.uploading": "Mengunggah...",
    "bgm.empty": "Belum ada trek audio yang diunggah.",

    "profile.title": "Profil",
    "profile.uploadAvatar": "Unggah Foto",
    "profile.personalInfo": "Informasi Pribadi",
    "profile.saveUsername": "Simpan Nama Pengguna",
    "profile.security": "Keamanan & Kata Sandi",
    "profile.currentPassword": "Kata Sandi Saat Ini",
    "profile.newPassword": "Kata Sandi Baru",
    "profile.confirmNewPassword": "Konfirmasi Kata Sandi Baru",
    "profile.changePassword": "Ubah Kata Sandi",

    "admin.title": "Pengguna & Audit Log",
    "admin.createUser": "Buat Pengguna",
    "admin.addUser": "Tambah Pengguna",
    "admin.role": "Peran",
    "admin.accounts": "Akun Terdaftar",
    "admin.auditLog": "Log Audit Keamanan",
    "admin.deleteTitle": "Hapus Pengguna",
  },
} as const;

export type MessageKey = keyof typeof dictionaries.en;

interface I18nContextValue {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (key: MessageKey) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => {
    try {
      const saved = localStorage.getItem("golive_lang");
      return saved === "id" ? "id" : "en";
    } catch {
      return "en";
    }
  });

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      localStorage.setItem("golive_lang", lang);
    } catch {
      // Ignore storage quota issues.
    }
  }, [lang]);

  const t = (key: MessageKey): string => dictionaries[lang][key] ?? dictionaries.en[key] ?? key;

  return <I18nContext.Provider value={{ lang, setLang: setLangState, t }}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used inside I18nProvider");
  return ctx;
}
