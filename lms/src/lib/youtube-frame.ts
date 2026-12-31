/**
 * Plays a YouTube video by talking to its embed page directly, with the same messages YouTube's own
 * script (youtube.com/iframe_api) sends. That script is not used: ad blockers, privacy browsers and
 * office networks often block it, while the video itself is allowed.
 */
const HOSTS = ['https://www.youtube-nocookie.com', 'https://www.youtube.com'];
const WAIT_MS = 12_000;

const ERRORS: Record<number, string> = {
  100: 'This video was removed. Please tell your trainer.',
  101: 'This video can no longer be played here. Please tell your trainer.',
  150: 'This video can no longer be played here. Please tell your trainer.',
};
const BLOCKED = 'The video is blocked on this device or network. Turn off your ad blocker for this site, or try another browser or network.';

export const UNSTARTED = -1, ENDED = 0, PLAYING = 1, PAUSED = 2;

class PlayerError extends Error {}

export class YouTubeFrame {
  private info = { currentTime: 0, duration: 0, playerState: UNSTARTED, playbackRate: 1 };
  /** When `currentTime` arrived, to fill the gaps between two reports. */
  private at = 0;
  private stop = () => {};

  private constructor(private frame: HTMLIFrameElement, private host: string) {}

  /** Puts the video in `box`. Resolves when it can be played, rejects with a message for the learner. */
  static async open(box: HTMLElement, videoId: string, title: string): Promise<YouTubeFrame> {
    for (const host of HOSTS) {
      try {
        return await YouTubeFrame.connect(box, host, videoId, title);
      } catch (err) {
        box.replaceChildren();
        if (err instanceof PlayerError) throw err;
      }
    }
    throw new Error(BLOCKED);
  }

  private static connect(box: HTMLElement, host: string, videoId: string, title: string): Promise<YouTubeFrame> {
    const q = new URLSearchParams({
      enablejsapi: '1', origin: location.origin, widgetid: '1', controls: '0', disablekb: '1', fs: '0', rel: '0',
      playsinline: '1', iv_load_policy: '3', cc_load_policy: '1', cc_lang_pref: 'en',
    });
    const frame = document.createElement('iframe');
    frame.title = title;
    frame.allow = 'autoplay; encrypted-media; fullscreen';
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    frame.src = `${host}/embed/${encodeURIComponent(videoId)}?${q}`;
    const it = new YouTubeFrame(frame, host);

    return new Promise((resolve, reject) => {
      // The embed page answers only after it has heard from us, so keep saying hello until it does.
      const hello = setInterval(() => it.post({ event: 'listening' }), 250);
      const timer = setTimeout(() => { it.destroy(); reject(new Error('no answer')); }, WAIT_MS);
      const settled = () => { clearInterval(hello); clearTimeout(timer); };
      const hear = (e: MessageEvent) => {
        if (e.source !== frame.contentWindow || e.origin !== host) return;
        let m: any;
        try { m = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch { return; }
        if (m?.info && typeof m.info === 'object') it.update(m.info);
        if (m?.event === 'onReady') {
          settled();
          it.send('addEventListener', 'onStateChange');
          it.send('addEventListener', 'onError');
          resolve(it);
        } else if (m?.event === 'onStateChange' && typeof m.info === 'number') {
          it.update({ playerState: m.info });
        } else if (m?.event === 'onError') {
          const text = ERRORS[Number(m.info)] ?? 'The video could not be played. Try again.';
          it.onError?.(text);
          settled();
          reject(new PlayerError(text));
        }
      };
      it.stop = () => { settled(); window.removeEventListener('message', hear); };
      window.addEventListener('message', hear);
      box.replaceChildren(frame);
    });
  }

  /** Called when the video fails after it was opened. */
  onError?: (message: string) => void;

  private update(info: Partial<typeof this.info>) {
    if (typeof info.currentTime === 'number') this.at = performance.now();
    else if (info.playerState !== undefined && info.playerState !== this.info.playerState) {
      this.info.currentTime = this.getCurrentTime();
      this.at = performance.now();
    }
    for (const k of ['currentTime', 'duration', 'playerState', 'playbackRate'] as const) if (typeof info[k] === 'number') this.info[k] = info[k]!;
  }
  private post(m: object) {
    this.frame.contentWindow?.postMessage(JSON.stringify({ ...m, id: 1, channel: 'widget' }), this.host);
  }
  private send(func: string, ...args: unknown[]) {
    this.post({ event: 'command', func, args });
  }

  getCurrentTime() {
    const { currentTime, duration, playerState } = this.info;
    // Reports come a few times a second; in between, count on, but never by more than a second.
    const since = playerState === PLAYING ? Math.min(1, (performance.now() - this.at) / 1000) : 0;
    return duration ? Math.min(duration, currentTime + since) : currentTime;
  }
  getDuration() { return this.info.duration; }
  getPlayerState() { return this.info.playerState; }
  getPlaybackRate() { return this.info.playbackRate; }
  playVideo() { this.send('playVideo'); }
  pauseVideo() { this.send('pauseVideo'); }
  seekTo(s: number) {
    this.info.currentTime = s;
    this.at = performance.now();
    this.send('seekTo', s, true);
  }
  setPlaybackRate(r: number) { this.send('setPlaybackRate', r); }
  setVolume(v: number) { this.send('setVolume', v); }
  mute() { this.send('mute'); }
  unMute() { this.send('unMute'); }
  destroy() { this.stop(); this.frame.remove(); }
}
