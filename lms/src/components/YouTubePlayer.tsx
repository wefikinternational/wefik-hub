'use client';
import { useEffect, useRef } from 'react';

declare global {
  interface Window {
    YT?: any;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let apiPromise: Promise<any> | null = null;
function loadYouTubeApi(): Promise<any> {
  if (typeof window === 'undefined') return Promise.reject();
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (!apiPromise) {
    apiPromise = new Promise((resolve) => {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        prev?.();
        resolve(window.YT);
      };
      const s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      s.async = true;
      document.head.appendChild(s);
    });
  }
  return apiPromise;
}

export type WatchReport = { segments: number[][]; positionSec: number; durationSec: number };

/**
 * YouTube player that reports the ranges actually played. A jump (seek) closes
 * the current range instead of extending it, so skipping to the end adds nothing.
 * Reports every ~10 s while playing, and on pause / end / unmount.
 */
export default function YouTubePlayer({
  videoId,
  startAt,
  onReport,
}: {
  videoId: string;
  startAt: number;
  onReport: (r: WatchReport) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const reportRef = useRef(onReport);
  reportRef.current = onReport;

  useEffect(() => {
    let player: any;
    let timer: any;
    let disposed = false;
    let segStart: number | null = null;
    let last: number | null = null;
    let pending: number[][] = [];
    let ticks = 0;

    const closeSegment = () => {
      if (segStart != null && last != null && last > segStart) pending.push([segStart, last]);
      segStart = null;
    };
    const flush = () => {
      if (!player?.getCurrentTime) return;
      closeSegment();
      const t = player.getCurrentTime() || 0;
      const d = player.getDuration?.() || 0;
      const segments = pending;
      pending = [];
      if (player.getPlayerState?.() === 1) {
        segStart = t; // keep tracking from here
        last = t;
      }
      if (segments.length || d) reportRef.current({ segments, positionSec: t, durationSec: d });
    };
    const sample = () => {
      if (!player?.getCurrentTime) return;
      const playing = player.getPlayerState?.() === 1;
      const t = player.getCurrentTime() || 0;
      if (playing) {
        if (segStart == null || last == null) {
          segStart = t;
        } else {
          const dt = t - last;
          // Normal playback (up to 2x speed) extends; anything else is a seek.
          if (dt < 0 || dt > 2.5) {
            closeSegment();
            segStart = t;
          }
        }
        last = t;
        if (++ticks % 10 === 0) flush();
      }
    };

    loadYouTubeApi().then((YT) => {
      if (disposed || !host.current) return;
      player = new YT.Player(host.current, {
        videoId,
        host: 'https://www.youtube-nocookie.com',
        playerVars: { rel: 0, modestbranding: 1, playsinline: 1, start: Math.max(0, Math.floor(startAt || 0)) },
        events: {
          onStateChange: (e: any) => {
            // 2 = paused, 0 = ended
            if (e.data === 2 || e.data === 0) flush();
          },
        },
      });
      timer = setInterval(sample, 1000);
    });

    const onHide = () => document.visibilityState === 'hidden' && flush();
    document.addEventListener('visibilitychange', onHide);
    return () => {
      disposed = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onHide);
      try {
        flush();
        player?.destroy?.();
      } catch {
        /* ignore */
      }
    };
  }, [videoId, startAt]);

  return (
    <div className="relative w-full aspect-video bg-black rounded-xl overflow-hidden">
      <div ref={host} className="absolute inset-0 w-full h-full [&>iframe]:w-full [&>iframe]:h-full" />
    </div>
  );
}
