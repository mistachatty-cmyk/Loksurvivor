// Lok studio intros (Lok Services, then GSIX) in front of a game's own title screen.
// One hosted copy lives in LokDemo packages/lok-launch; games copy only this file. If it cannot load, the game just opens.
// Source of truth: LokDemo packages/lok-launch/loader.ts.

const HOSTED = 'https://lokdemos.gsix.online/packages/lok-launch/';

type Labels = Record<string, string>;
interface LokLaunchApi {
  play(options: { ready?: Promise<unknown>; labels?: Labels; base?: string }): Promise<void>;
  settings(host: HTMLElement, options: { labels?: Labels }): { refresh(): void };
  surface?(el: HTMLElement, options?: { shake?: HTMLElement }): { destroy(): void };
}

let loading: Promise<LokLaunchApi | null> | undefined;

function stored(key: string): string | null {
  try { return window.localStorage.getItem(key); } catch { return null; }
}

/** Fetches the shared script once. Resolves null (quietly) when offline, not published yet or refused. */
export function loadStudioIntro(): Promise<LokLaunchApi | null> {
  loading ??= (async () => {
    const win = window as Window & { LokLaunch?: LokLaunchApi };
    if (win.LokLaunch) return win.LokLaunch;
    // Local testing only: point at a local copy of the package.
    const local = ['localhost', '127.0.0.1'].includes(location.hostname) ? stored('lok-launch-base') : null;
    const src = `${local ?? HOSTED}lok-launch.js`;
    try {
      const probe = await fetch(src, { signal: AbortSignal.timeout(2500) });   // a missing file never reaches the error reporter
      if (!probe.ok) return null;
    } catch { return null; }
    return new Promise<LokLaunchApi | null>((done) => {
      const script = document.createElement('script');
      script.src = src;
      script.onload = () => done(win.LokLaunch ?? null);
      script.onerror = () => done(null);
      document.head.appendChild(script);
    });
  })();
  return loading;
}

let finish: () => void = () => {};
/** Resolves when the intro has ended, or was skipped or unavailable. Screens that follow it wait for this. */
export const introFinished = new Promise<void>((done) => { finish = done; });

/** Gives a game screen the same touch effects as the intro. Returns the cleanup. */
export function addTouchEffects(el: HTMLElement): () => void {
  let live = true;
  let surface: { destroy(): void } | undefined;
  void loadStudioIntro().then((api) => { if (live) surface = api?.surface?.(el); });
  return () => { live = false; surface?.destroy(); };
}

/**
 * Call once at boot. Plays over the game while it loads. Skipped for deep links (invites, challenges),
 * for automated browsers and on a reload in the same visit.
 */
export async function playStudioIntro(options: { ready?: Promise<unknown>; labels?: () => Labels } = {}): Promise<void> {
  try { await present(options); } finally { finish(); }
}

async function present(options: { ready?: Promise<unknown>; labels?: () => Labels }): Promise<void> {
  const testing = stored('lok-launch-base') !== null;
  // The Lok bar, the arcade and theme links add harmless words to the address; only a real deep link skips.
  const deep = Array.from(new URLSearchParams(location.search).keys()).some((k) => !/^(lsw|lsl|arcade|ref|from|source|via|v|quality|fbclid|gclid|lok_theme|lok_palette|lok_finish|lok_try|utm_\w+)$/.test(k));
  if (deep || (navigator.webdriver && !testing)) return;
  try {
    if (window.sessionStorage.getItem('lok-launch-played')) return;
  } catch { /* storage unavailable: play anyway */ }
  // Cover the game at once so its title screen does not flash before the intro.
  const cover = document.createElement('div');
  cover.style.cssText = 'position:fixed;inset:0;background:#14171a;z-index:2147482999';
  document.body.appendChild(cover);
  const lift = () => cover.remove();
  const giveUp = window.setTimeout(lift, 6000);
  let late = false;
  window.setTimeout(() => { late = true; }, 6000);
  try {
    const api = await loadStudioIntro();
    if (!api || late) return;                       // never interrupt a player who is already in the game
    // Marked only once it really plays, so a slow or failed try gets another chance on reload.
    try { window.sessionStorage.setItem('lok-launch-played', '1'); } catch { /* storage unavailable */ }
    const done = api.play({ ready: options.ready, labels: options.labels?.() });
    window.clearTimeout(giveUp);
    lift();
    await done;
  } catch (error) {
    console.warn('studio intro skipped', error);
  } finally {
    lift();
  }
}
