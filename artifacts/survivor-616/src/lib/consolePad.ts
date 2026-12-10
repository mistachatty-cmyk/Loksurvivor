/**
 * Controller support for browsers on consoles (and any pad on desktop).
 *
 * Input comes from the one shared Lok poller (lokPad). Screens that play with the
 * pad claim it through setPadGameplay; everything else is menu navigation here.
 *
 * Xbox Edge starts in "mouse mode": the left stick drags a cursor and A clicks,
 * which our touch joystick reads as a drag that can stick. We opt out where the
 * browser allows it, and drive menus from the pad ourselves.
 *
 * Self-contained so other Lok games can copy this file as is.
 */

import { isXboxBrowser, lokPad, useRealGamepadInput, pickNeighbor, type PadFrame } from '../../../../lib/lok-universe/src/gamepad';

export const isConsoleBrowser = typeof navigator !== 'undefined' && (isXboxBrowser() || /PlayStation|Nintendo/i.test(navigator.userAgent));

let release: (() => void) | null = null;
/** While true the game reads the pad itself and menu navigation stays out of the way. */
export function setPadGameplay(active: boolean): void {
  if (active) release ??= lokPad.claim('survivor616');
  else { release?.(); release = null; }
}
/** True while a run or a minigame is being played (other features use it to stay out of the way). */
export function padGameplayActive(): boolean { return lokPad.claimedBy !== null; }

/** The connected pad to read: a standard-mapped one wins, then the most recently used. */
export function activePad(): Gamepad | null {
  let available: (Gamepad | null)[];
  try { available = Array.from(navigator.getGamepads?.() ?? []); } catch { return null; }
  const pads = available.filter((p): p is Gamepad => Boolean(p?.connected));
  pads.sort((a, b) => Number(b.mapping === 'standard') - Number(a.mapping === 'standard') || b.timestamp - a.timestamp);
  return pads[0] ?? null;
}

export type Direction = 'up' | 'down' | 'left' | 'right';
export interface Box { x: number; y: number }

/** Index of the nearest centre in a direction, or -1. Sideways offset counts double. */
export function nextInDirection(from: Box, to: readonly Box[], dir: Direction): number {
  let best = -1;
  let bestScore = Infinity;
  to.forEach((box, i) => {
    const dx = box.x - from.x;
    const dy = box.y - from.y;
    const ahead = dir === 'left' ? -dx : dir === 'right' ? dx : dir === 'up' ? -dy : dy;
    if (ahead <= 4) return;
    const score = ahead + 2 * Math.abs(dir === 'left' || dir === 'right' ? dy : dx);
    if (score < bestScore) { bestScore = score; best = i; }
  });
  return best;
}

const FOCUSABLE = 'button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[role="button"],[tabindex]:not([tabindex="-1"])';

function visible(el: HTMLElement): boolean {
  if (el.closest('[inert],[aria-hidden="true"],[hidden]') || el.matches(':disabled,[aria-disabled="true"]')) return false;
  const style = getComputedStyle(el);
  const r = el.getBoundingClientRect();
  return style.visibility === 'visible' && style.display !== 'none' && r.width > 0 && r.height > 0;
}

function scope(): ParentNode {
  const scopes = Array.from(document.querySelectorAll<HTMLElement>('[aria-modal="true"],[data-pad-scope]')).filter(visible);
  // Portal dialogs always win over inline gameplay panels.
  return scopes.filter(el => el.matches('[aria-modal="true"]')).at(-1) ?? scopes.at(-1) ?? document;
}

function targets(): HTMLElement[] {
  return Array.from(scope().querySelectorAll<HTMLElement>(FOCUSABLE)).filter(el => {
    if (!visible(el) || el.tabIndex < 0) return false;
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    if (x < 0 || y < 0 || x >= window.innerWidth || y >= window.innerHeight) return true;
    const hit = document.elementFromPoint(x, y);
    if (!hit || el.contains(hit) || hit.contains(el)) return true;
    // A card inside a scrollable strip may be clipped but still reachable by focus.
    for (let parent = el.parentElement; parent; parent = parent.parentElement) {
      const pr = parent.getBoundingClientRect();
      const css = getComputedStyle(parent);
      if ((/auto|scroll/.test(css.overflowX) && (x < pr.left || x > pr.right)) ||
          (/auto|scroll/.test(css.overflowY) && (y < pr.top || y > pr.bottom))) return true;
    }
    return false;
  });
}

const rect = (el: Element) => {
  const r = el.getBoundingClientRect();
  return { x: r.left, y: r.top, w: r.width, h: r.height };
};

/** Xbox virtual controller keys, used only when no native pad is available. */
export function consoleKeyAction(code: number): Direction | 'a' | 'b' | 'start' | 'lb' | 'rb' | undefined {
  const actions: Partial<Record<number, Direction | 'a' | 'b' | 'start' | 'lb' | 'rb'>> = {195:'a',196:'b',199:'rb',200:'lb',203:'up',204:'down',205:'left',206:'right',207:'start'};
  return actions[code];
}

function focusOn(el: HTMLElement): void {
  document.documentElement.dataset.padNav = 'on';
  el.focus({ preventScroll: true });
  el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

/** Where focus starts: the biggest control on screen, which is the screen's main action. */
function primary(items: HTMLElement[]): HTMLElement {
  const area = (el: Element) => { const r = el.getBoundingClientRect(); return r.width * r.height; };
  const marked = items.find(el => el.hasAttribute('data-pad-primary'));
  if (marked) return marked;
  const onScreen = items.filter(el => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; });
  return (onScreen.length ? onScreen : items).reduce((a, b) => (area(b) > area(a) ? b : a));
}

/** Left/right changes a select without relying on a native popup. */
export function nextEnabledOption(index: number, enabled: readonly boolean[], direction: -1 | 1): number {
  for (let i = index + direction; i >= 0 && i < enabled.length; i += direction) if (enabled[i]) return i;
  return index;
}

function move(dir: Direction): void {
  const items = targets();
  if (items.length === 0) return;
  const current = document.activeElement as HTMLElement | null;
  if (!current || !items.includes(current)) { focusOn(primary(items)); return; }
  if (current instanceof HTMLInputElement && current.type === 'range' && (dir === 'left' || dir === 'right')) {
    const before = current.value;
    if (dir === 'right') current.stepUp(); else current.stepDown();
    if (current.value !== before) {
      // React listens through the native setter, so write through it.
      const next = current.value;
      current.value = before;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(current, next);
      current.dispatchEvent(new Event('input', { bubbles: true }));
    }
    return;
  }
  if (current instanceof HTMLSelectElement && !current.multiple && (dir === 'left' || dir === 'right')) {
    const next = nextEnabledOption(current.selectedIndex, Array.from(current.options, o => !o.disabled && !o.closest('optgroup[disabled]')), dir === 'right' ? 1 : -1);
    if (next !== current.selectedIndex) {
      current.selectedIndex = next;
      current.dispatchEvent(new Event('change', { bubbles: true }));
    }
    return;
  }
  const others = items.filter((el) => el !== current);
  const index = pickNeighbor(rect(current), others.map(rect), dir);
  if (index >= 0) focusOn(others[index]!);
  else if (dir === 'up' || dir === 'down') scroll(dir === 'up' ? -120 : 120);
}

/** Jump between marked navigation groups, e.g. level filters and map cards. */
function jumpGroup(direction: -1 | 1): void {
  const items = targets();
  const groups = [...new Set(items.map(el => el.closest('[data-pad-group]')).filter((el): el is Element => !!el))];
  if (!groups.length) return;
  const current = document.activeElement?.closest('[data-pad-group]');
  const index = groups.indexOf(current!);
  const group = groups[index < 0 ? (direction > 0 ? 0 : groups.length - 1) : (index + direction + groups.length) % groups.length];
  const choices = items.filter(el => el.closest('[data-pad-group]') === group);
  const selected = choices.find(el => el.matches('[aria-pressed=true],[aria-selected=true],[aria-current=true]'));
  if (choices.length) focusOn(selected ?? choices[0]!);
}

function press(): void {
  const current = document.activeElement as HTMLElement | null;
  const items = targets();
  if (current && items.includes(current)) {
    document.documentElement.dataset.padNav = 'on';
    if (!current.matches('[data-pad-readonly],select')) current.click();
  }
  else if (items[0]) focusOn(primary(items));
}

/** Back or close buttons, for screens that do not listen for Escape. */
const BACK = '[data-pad-back],[data-testid="button-back"],[data-testid$="-back"],[data-testid^="button-close"],[data-testid$="-close"]';

function back(): void {
  const items = targets();
  const button = items.find(el => el.hasAttribute('data-pad-back')) ?? items.find(el => el.matches(BACK));
  if (button) { button.click(); return; }
  escape();
}

function escape(): void {
  const el = document.activeElement ?? document.body;
  el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  el.dispatchEvent(new KeyboardEvent('keyup', { key: 'Escape', bubbles: true }));
}

/** Right stick scrolls whatever holds the focused control, or the page. */
function scroll(amount: number): void {
  const activeScope = scope();
  let el = document.activeElement as HTMLElement | null;
  if (activeScope instanceof HTMLElement && (!el || !activeScope.contains(el))) el = activeScope;
  while (el && !(el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY))) el = el.parentElement;
  if (el) el.scrollTop += amount;
  else window.scrollBy(0, amount);
}

/** Reconnected pads must release held inputs before carrying out menu actions. */
export function padIsNeutral(frame: Pick<PadFrame, 'down' | 'lx' | 'ly' | 'rx' | 'ry'>): boolean {
  return frame.down.size === 0 && Math.max(Math.abs(frame.lx), Math.abs(frame.ly), Math.abs(frame.rx), Math.abs(frame.ry)) < .2;
}

const REPEAT_FIRST_MS = 380;
const REPEAT_MS = 130;

export function installConsolePad(enabled: () => boolean): void {
  useRealGamepadInput();
  // Console browsers also send VK_GAMEPAD_* key events; stop them scrolling the page.
  window.addEventListener('keydown', (e) => {
    if (e.keyCode < 195 || e.keyCode > 218) return;
    e.preventDefault();
    if (!isConsoleBrowser || lokPad.frame.connected || activePad() || padGameplayActive() || !enabled()) return;
    const action = consoleKeyAction(e.keyCode);
    if (!action) return;
    if (action === 'a' || action === 'b' || action === 'start' || action === 'lb' || action === 'rb') {
      if (e.repeat) return;
      if (action === 'a') {
        const active = document.activeElement;
        if (!active || !scope().contains(active) || !active.matches('[data-pad-world],[data-pad-walk]')) press();
      }
      else if (action === 'lb' || action === 'rb') jumpGroup(action === 'lb' ? -1 : 1);
      else back();
    } else move(action);
  }, true);
  window.addEventListener('pointerdown', () => { delete document.documentElement.dataset.padNav; }, true);

  const style = document.createElement('style');
  style.textContent = 'html[data-pad-nav] :focus{outline:3px solid #67e8f9!important;outline-offset:2px;scroll-margin:16px} html[data-pad-nav] button:focus{box-shadow:inset 0 0 0 2px #67e8f9!important}';
  document.head.appendChild(style);

  const held = new Map<string, number>(); // input name -> time it may fire again
  let wasConnected = false;
  let waitForNeutral = false;
  lokPad.start();
  lokPad.subscribe((frame: PadFrame) => {
    if (!frame.connected) {
      held.clear();
      if (wasConnected) { delete document.documentElement.dataset.padNav; waitForNeutral = true; }
      wasConnected = false;
      return;
    }
    wasConnected = true;
    if (waitForNeutral) {
      if (padIsNeutral(frame)) waitForNeutral = false;
      return;
    }
    const time = performance.now();
    const has = (b: Parameters<PadFrame['down']['has']>[0]) => frame.down.has(b);
    const busy = padGameplayActive();
    const focused = document.activeElement;
    // Never scan menu scopes on idle or gameplay frames. Only a relevant scene-focused input needs it.
    const sceneFocused = focused?.matches('[data-pad-world],[data-pad-walk]') ?? false;
    const sceneInput = has('a') || has('up') || has('down') || has('left') || has('right') || Math.abs(frame.lx) > .55 || Math.abs(frame.ly) > .55;
    const inScope = !busy && sceneInput && sceneFocused && !!focused && scope().contains(focused);
    const world = !!inScope && focused.hasAttribute('data-pad-world');
    const dpadWorld = world && focused.hasAttribute('data-pad-dpad');
    const walking = world || (!!inScope && focused.hasAttribute('data-pad-walk'));
    if (!busy && enabled() && Math.abs(frame.ry) > 0.2) scroll(frame.ry * 18);
    const vertical = Math.abs(frame.ly) >= Math.abs(frame.lx);
    const inputs: [string, boolean, () => void, boolean][] = [
      ['up', (!dpadWorld && has('up')) || (!world && vertical && frame.ly < -0.55), () => move('up'), true],
      ['down', (!dpadWorld && has('down')) || (!world && vertical && frame.ly > 0.55), () => move('down'), true],
      ['left', (!dpadWorld && has('left')) || (!walking && !vertical && frame.lx < -0.55), () => move('left'), true],
      ['right', (!dpadWorld && has('right')) || (!walking && !vertical && frame.lx > 0.55), () => move('right'), true],
      ['a', has('a'), () => { if (!walking) press(); }, false],
      ['lb', has('lb'), () => jumpGroup(-1), false],
      ['rb', has('rb'), () => jumpGroup(1), false],
      ['b', has('b'), back, false],
      ['start', has('menu'), back, false],
    ];
    for (const [name, on, run, repeats] of inputs) {
      if (!on) { held.delete(name); continue; }
      const due = held.get(name);
      if (due !== undefined && (!repeats || time < due)) continue;
      held.set(name, time + (due === undefined ? REPEAT_FIRST_MS : REPEAT_MS));
      // Held state is tracked during play too, so a button held into a menu does not fire there.
      if (!busy && enabled()) run();
    }
  });
}
