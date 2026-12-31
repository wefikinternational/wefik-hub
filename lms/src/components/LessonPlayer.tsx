'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, Loader2, Maximize, Minimize, Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { BrandMark } from '@/components/Brand';
import { cn } from '@/lib/format';
import { WatchGate } from '@/lib/watch-gate';

declare global {
  interface Window {
    YT?: any;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let apiPromise: Promise<any> | null = null;
function loadYouTubeApi(): Promise<any> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  apiPromise ??= new Promise((resolve, reject) => {
    const before = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { before?.(); resolve(window.YT); };
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.async = true;
    s.onerror = () => { apiPromise = null; reject(new Error('YouTube could not be reached. Check your connection and try again.')); };
    document.head.appendChild(s);
  });
  return apiPromise;
}

const ERRORS: Record<number, string> = {
  100: 'This video was removed. Please tell your trainer.',
  101: 'This video can no longer be played here. Please tell your trainer.',
  150: 'This video can no longer be played here. Please tell your trainer.',
};

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export type WatchReport = { segments: number[][]; positionSec: number; durationSec: number };
/** What the server has on record after a report. */
export type WatchResult = { completed: boolean; watchedToSec: number } | null;

const round = 'grid h-11 w-11 shrink-0 place-items-center rounded-full text-[#fbf8f3] transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a3e635]';

/**
 * WEFIK's lesson player. YouTube only delivers the picture; the controls are ours.
 * The learner can go back but not ahead, at normal speed, and it pauses when they leave the tab.
 * The server decides when the lesson is finished, from the ranges reported here.
 */
export default function LessonPlayer({ videoId, title, credit, watchedTo, done, nextHref, nextLabel, onReport }: {
  videoId: string;
  title: string;
  credit?: string | null;
  /** Seconds watched without a gap, as the server has it. */
  watchedTo: number;
  done: boolean;
  nextHref?: string | null;
  nextLabel?: string;
  onReport: (r: WatchReport) => Promise<WatchResult>;
}) {
  const shell = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const player = useRef<any>(null);
  const gate = useRef<WatchGate | null>(null);
  const reportRef = useRef(onReport);
  reportRef.current = onReport;
  const doneRef = useRef(done);
  doneRef.current = done;
  const busy = useRef(false);

  const [phase, setPhase] = useState<'start' | 'loading' | 'on' | 'ended'>('start');
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState({ at: 0, of: 0, seen: 0 });
  const [volume, setVolume] = useState(100);
  const [note, setNote] = useState<{ text: string; warn?: boolean } | null>(null);
  const [full, setFull] = useState(false);

  const report = useCallback(async () => {
    const p = player.current;
    if (!p?.getCurrentTime || !gate.current) return null;
    const segments = gate.current.takeSegments();
    return reportRef.current({ segments, positionSec: p.getCurrentTime() || 0, durationSec: p.getDuration() || 0 });
  }, []);

  const close = useCallback(() => {
    try { player.current?.destroy?.(); } catch { /* already gone */ }
    player.current = null;
  }, []);

  /** At the end: ask the server. If a part never reached it, go back to that part. */
  const finish = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    const result = await report();
    busy.current = false;
    if (!player.current) return;
    if (result && !result.completed && !doneRef.current) {
      gate.current = new WatchGate(result.watchedToSec);
      player.current.seekTo(result.watchedToSec, true);
      player.current.playVideo();
      setNote({ text: 'A part of the video was not saved, perhaps because of the connection. Please watch it again from here.', warn: true });
      return;
    }
    if (document.fullscreenElement) void document.exitFullscreen();
    close();
    setPlaying(false);
    setPhase('ended');
    setNote(result || doneRef.current ? null : { text: 'We could not reach the server. Check your connection, then watch the end again.', warn: true });
  }, [close, report]);

  const begin = useCallback(async () => {
    setPhase('loading');
    setNote(null);
    try {
      const YT = await loadYouTubeApi();
      if (!host.current) return;
      const spot = document.createElement('div');
      host.current.replaceChildren(spot);
      const p: any = await new Promise((ok, fail) => {
        const made = new YT.Player(spot, {
          videoId, host: 'https://www.youtube-nocookie.com', width: '100%', height: '100%',
          playerVars: { controls: 0, disablekb: 1, fs: 0, rel: 0, playsinline: 1, iv_load_policy: 3, cc_load_policy: 1, cc_lang_pref: 'en' },
          events: { onReady: () => ok(made), onError: (e: any) => fail(new Error(ERRORS[e.data] ?? 'The video could not be played. Try again.')) },
        });
      });
      player.current = p;
      const from = doneRef.current ? 0 : watchedTo;
      gate.current = new WatchGate(doneRef.current ? Infinity : from);
      if (from > 3) p.seekTo(from, true);
      p.playVideo();
      setPhase('on');
    } catch (err) {
      host.current?.replaceChildren();
      setPhase('start');
      setNote({ text: (err as Error).message, warn: true });
    }
  }, [videoId, watchedTo]);

  useEffect(() => {
    if (phase !== 'on') return;
    let last = performance.now();
    let was = false;
    const timer = setInterval(() => {
      const p = player.current;
      if (!p?.getCurrentTime || busy.current) return;
      if (p.getPlaybackRate?.() !== 1) p.setPlaybackRate?.(1);
      const state = p.getPlayerState();
      const now = performance.now();
      const at = p.getCurrentTime() || 0;
      const of = p.getDuration() || 0;
      const isOn = state === 1;
      const back = gate.current!.tick(at, isOn, now);
      if (back !== null && Number.isFinite(back)) {
        p.seekTo(back, true);
        setNote({ text: 'Skipping ahead is off. You are back where you stopped.', warn: true });
        return;
      }
      setPlaying(isOn);
      setTime({ at, of, seen: Math.min(gate.current!.furthest, of) });
      if ((isOn && now - last > 10_000) || (was && !isOn && state === 2)) { last = now; void report(); }
      was = isOn;
      if (state === 0 || (of > 0 && at >= of - 0.35)) void finish();
    }, 250);
    const hide = () => {
      if (!document.hidden || !player.current) return;
      if (player.current.getPlayerState?.() === 1) { player.current.pauseVideo(); setNote({ text: 'Paused, because you left this page.' }); }
      void report();
    };
    document.addEventListener('visibilitychange', hide);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', hide); };
  }, [phase, finish, report]);

  // Save the last seconds when the learner goes to another page.
  useEffect(() => () => { void report(); close(); }, [report, close]);
  useEffect(() => {
    const change = () => setFull(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', change);
    return () => document.removeEventListener('fullscreenchange', change);
  }, []);

  const toggle = () => {
    if (phase !== 'on') return;
    if (playing) player.current?.pauseVideo(); else { setNote(null); player.current?.playVideo(); }
  };
  const back = () => player.current?.seekTo(Math.max(0, (player.current.getCurrentTime() || 0) - 10), true);
  const loud = (v: number) => { setVolume(v); if (v) player.current?.unMute(); player.current?.setVolume(v); };
  const mute = () => loud(volume ? 0 : 100);
  const screen = () => (document.fullscreenElement ? document.exitFullscreen() : shell.current?.requestFullscreen?.());
  const jump = (e: React.MouseEvent<HTMLDivElement>) => {
    if (phase !== 'on' || !time.of) return;
    const box = e.currentTarget.getBoundingClientRect();
    const to = ((e.clientX - box.left) / box.width) * time.of;
    if (to > gate.current!.furthest) return setNote({ text: 'You can go back, but not ahead. Watch this part first.', warn: true });
    player.current.seekTo(Math.max(0, to), true);
  };
  const keys = (e: React.KeyboardEvent) => {
    if (phase !== 'on' || (e.target as HTMLElement).closest('input')) return;
    const run: Record<string, () => void> = { ArrowLeft: back, m: mute, f: () => void screen(), ...((e.target as HTMLElement).tagName === 'BUTTON' ? {} : { ' ': toggle }) };
    if (run[e.key]) { e.preventDefault(); run[e.key](); }
  };

  const pct = (n: number) => `${time.of ? Math.min(100, (n / time.of) * 100) : 0}%`;
  const poster = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

  return (
    <div>
      <div ref={shell} role="region" aria-label={`Video lesson: ${title}`} tabIndex={-1} onKeyDown={keys}
        className={cn('flex flex-col overflow-hidden bg-[#151413] text-[#fbf8f3] outline-none', full ? 'h-full justify-center' : 'rounded-2xl ring-1 ring-black/20 dark:ring-white/10')}>
        <div className={cn('relative w-full overflow-hidden bg-black', full ? 'min-h-0 flex-1' : 'aspect-video')}>
          <div ref={host} className="pointer-events-none absolute inset-0 [&_iframe]:h-full [&_iframe]:w-full" />

          {(phase === 'start' || phase === 'loading') && (
            <button type="button" onClick={begin} disabled={phase === 'loading'} aria-label={`Play: ${title}`}
              className="group absolute inset-0 flex flex-col justify-between bg-cover bg-center p-5 text-left sm:p-8" style={{ backgroundImage: `linear-gradient(180deg, rgb(21 20 19 / .82), rgb(21 20 19 / .35) 45%, rgb(21 20 19 / .92)), url(${poster})` }}>
              <span className="flex items-center gap-2.5"><BrandMark className="h-5" /><span className="text-[13px] font-medium tracking-wide text-white/80">Learning</span></span>
              <span className="mx-auto grid h-20 w-20 place-items-center rounded-full bg-[#a3e635] text-[#191817] transition-transform group-hover:scale-105 sm:h-24 sm:w-24">
                {phase === 'loading' ? <Loader2 className="h-9 w-9 animate-spin" /> : <Play className="ml-1 h-9 w-9 fill-current" />}
              </span>
              <span className="block">
                <span className="block text-[20px] font-medium leading-tight tracking-[-0.02em] sm:text-[28px]">{title}</span>
                <span className="mt-1.5 block text-[13px] text-white/70">{done ? 'Finished. You can watch it again.' : watchedTo > 3 ? `Continue from ${clock(watchedTo)}` : 'Watch to the end to open the questions'}</span>
              </span>
            </button>
          )}

          {phase === 'on' && (
            <button type="button" tabIndex={-1} onClick={toggle} aria-hidden className={cn('absolute inset-0 grid place-items-center transition-colors', playing ? 'bg-transparent' : 'bg-[#151413]/55')}>
              {!playing && <span className="grid h-20 w-20 place-items-center rounded-full bg-[#a3e635] text-[#191817]"><Play className="ml-1 h-8 w-8 fill-current" /></span>}
            </button>
          )}

          {phase === 'ended' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-5 bg-[#151413] p-6 text-center" role="status">
              <CheckCircle2 className="h-12 w-12 text-[#a3e635]" aria-hidden />
              <p className="text-[24px] font-medium tracking-[-0.02em] sm:text-[30px]">Video finished</p>
              <div className="flex flex-wrap justify-center gap-3">
                {nextHref && <Link href={nextHref} className="inline-flex h-12 items-center gap-2 rounded-full bg-[#a3e635] px-6 text-[15px] font-semibold text-[#191817] hover:bg-[#b8f04f]">{nextLabel ?? 'Next'} <ArrowRight className="h-4 w-4" /></Link>}
                <button type="button" onClick={begin} className="inline-flex h-12 items-center gap-2 rounded-full border border-white/25 px-6 text-[15px] hover:bg-white/10"><RotateCcw className="h-4 w-4" /> Watch again</button>
              </div>
            </div>
          )}
        </div>

        {phase === 'on' && (
          <div className="bg-[#151413] px-3 pb-3 pt-1 sm:px-4">
            <div className="flex h-6 cursor-pointer items-center" onClick={jump}>
              <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-white/15" role="progressbar" aria-label="Position in the video" aria-valuemin={0} aria-valuemax={Math.round(time.of)} aria-valuenow={Math.round(time.at)}>
                <div className="absolute inset-y-0 left-0 bg-white/30" style={{ width: pct(time.seen) }} />
                <div className="absolute inset-y-0 left-0 bg-[#a3e635]" style={{ width: pct(time.at) }} />
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button type="button" onClick={toggle} aria-label={playing ? 'Pause' : 'Play'} className={cn(round, 'bg-[#a3e635] text-[#191817] hover:bg-[#b8f04f]')}>
                {playing ? <Pause className="h-5 w-5 fill-current" /> : <Play className="ml-0.5 h-5 w-5 fill-current" />}
              </button>
              <button type="button" onClick={back} aria-label="Go back 10 seconds" className={cn(round, 'relative')}>
                <RotateCcw className="h-[22px] w-[22px]" /><span className="absolute text-[8px] font-bold" aria-hidden>10</span>
              </button>
              <span className="px-2 text-[13px] tabular-nums text-white/75">{clock(time.at)} / {clock(time.of)}</span>
              <span className="flex-1" />
              <button type="button" onClick={mute} aria-label={volume ? 'Mute' : 'Turn sound on'} className={round}>{volume ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}</button>
              <input type="range" min={0} max={100} value={volume} onChange={(e) => loud(Number(e.target.value))} aria-label="Volume" className="hidden w-20 accent-[#a3e635] sm:block" />
              <button type="button" onClick={() => void screen()} aria-label={full ? 'Leave full screen' : 'Full screen'} className={round}>{full ? <Minimize className="h-5 w-5" /> : <Maximize className="h-5 w-5" />}</button>
            </div>
          </div>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-1 text-[13px]">
        <p role="status" className={cn('flex-1 basis-64', note?.warn ? 'text-red-600' : 'text-fg-muted')}>{note?.text ?? (phase === 'on' && !done ? 'You can go back, but not ahead.' : '')}</p>
        {credit && <p className="text-fg-muted">Video by <a className="underline" href={`https://www.youtube.com/watch?v=${videoId}`} target="_blank" rel="noopener noreferrer">{credit}</a> on YouTube</p>}
      </div>
    </div>
  );
}
