/**
 * Device-local choices about what the end of a run offers. Kept out of the
 * synced meta save because it is a feel preference, like the volume sliders.
 */
const NEXT_MAP_KEY = 'survivor616.offerNextMap';
let offerNextMap: boolean | null = null;

/** Pure parser: on unless explicitly "off". */
export function parseOfferNextMap(raw: string | null | undefined): boolean {
  return raw !== 'off';
}

export function getOfferNextMap(): boolean {
  if (offerNextMap === null) {
    try {
      offerNextMap = parseOfferNextMap(window.localStorage.getItem(NEXT_MAP_KEY));
    } catch {
      offerNextMap = true;
    }
  }
  return offerNextMap;
}

export function setOfferNextMap(enabled: boolean): void {
  offerNextMap = enabled;
  try {
    window.localStorage.setItem(NEXT_MAP_KEY, enabled ? 'on' : 'off');
  } catch {
    // Storage unavailable -- lasts until reload.
  }
}
