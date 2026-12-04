import { useEffect, useRef, useState } from "react";
import Hls from "hls.js";
import { Button } from "@/components/ui/Button";

interface HlsPlayerProps {
  src: string;
  autoPlay?: boolean;
  className?: string;
}

export function HlsPlayer({ src, autoPlay = true, className = "" }: HlsPlayerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [status, setStatus] = useState<"loading" | "playing" | "error">("loading");
  const [errorMsg, setErrorMsg] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !src) return;

    setStatus("loading");
    setErrorMsg("");

    let hls: Hls | null = null;
    let retryTimer: number | null = null;

    if (Hls.isSupported()) {
      hls = new Hls({
        enableWorker: true,
        lowLatencyMode: true,
        liveSyncDurationCount: 2,
        liveMaxLatencyDurationCount: 5,
        manifestLoadingMaxRetry: 15,
        manifestLoadingRetryDelay: 1000,
      });
      hls.loadSource(src);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        setStatus("playing");
        if (autoPlay) {
          void video.play().catch(() => {
            // Autoplay with audio may be blocked by browser policy.
          });
        }
      });
      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (!data.fatal) return;
        if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
          setStatus("loading");
          retryTimer = window.setTimeout(() => hls?.startLoad(), 1500);
        } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
          hls?.recoverMediaError();
        } else {
          setStatus("error");
          setErrorMsg(data.details || "Playback failed");
        }
      });
    } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
      video.src = src;
      video.onloadedmetadata = () => {
        setStatus("playing");
        if (autoPlay) void video.play().catch(() => {});
      };
      video.onerror = () => {
        setStatus("error");
        setErrorMsg("Native HLS playback error");
      };
    } else {
      setStatus("error");
      setErrorMsg("HLS playback is not supported in this browser");
    }

    return () => {
      if (retryTimer) window.clearTimeout(retryTimer);
      if (hls) hls.destroy();
    };
  }, [src, autoPlay, reloadKey]);

  return (
    <div className={`relative overflow-hidden rounded-xl border border-gray-200 bg-black dark:border-gray-800 ${className}`}>
      <video ref={videoRef} controls muted playsInline className="aspect-video w-full bg-black" />
      {status === "loading" && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/60 text-sm text-white">
          Waiting for local HLS segments...
        </div>
      )}
      {status === "error" && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/80 p-4 text-center text-white">
          <p className="text-sm font-medium">{errorMsg}</p>
          <Button size="sm" variant="primary" onClick={() => setReloadKey((k) => k + 1)}>
            Retry Player
          </Button>
        </div>
      )}
    </div>
  );
}
