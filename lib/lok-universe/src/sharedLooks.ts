// VENDORED from Lok-EcoSystsem/universe-sdk -- DO NOT EDIT HERE. Edit the SDK and run sync-sdk.sh.
// Shared Lok looks: one set of colour themes that exists in BOTH Queens N Kings and 616 Survivor under the same ids,
// so a look a player owns can carry across games. Colours only; each game draws its own version (a Wardrobe theme in
// Queens N Kings, a menu theme in 616). Placeholder art, tiers and unlok numbers are PROPOSED.
export type SharedLookTier = "rare" | "epic" | "legendary";
/** How a look's fill moves. Background only, slow (no flashing), and off under reduced motion. */
export type LookTwist = "tide" | "aurora" | "pulse" | "sheen" | "snow";
export interface SharedLook {
  id: string;            // stable across games; each game prefixes it the same way ("lok-" + id)
  name: string;
  blurb: string;
  tier: SharedLookTier;
  bg: string; panel: string; accent: string; accent2: string; accentD: string; btnTop: string; btnBot: string; glow: string;
  /** Three gradient stops for the look's background. Looks without one derive it from their own colours (lookFill). */
  fill?: readonly [string, string, string];
  twist?: LookTwist;
  /** Hand-picked vivid sky, top to bottom, for looks whose colours should not be derived. */
  sky?: readonly [string, string, string];
  /** How tiny souls leave this look's border in Queens N Kings. */
  soul: { color: string; motion: "rise" | "flicker" | "drift" | "orbit" | "spiral" | "zigzag" | "sink" | "slow" | "dart" | "rainbow" };
}

export const SHARED_LOOKS: readonly SharedLook[] = [
  { id: "ember-court", name: "Ember Court", blurb: "A coal-black hall lit by gold and orange embers.", tier: "rare", bg: "#100a07", panel: "#25170f", accent: "#ffb15c", accent2: "#ffe0b8", accentD: "#a35a1c", btnTop: "#5a3317", btnBot: "#341d0e", glow: "#ff8a2e", soul: { color: "#ff9a52", motion: "flicker" } },
  { id: "moss-cathedral", name: "Moss Cathedral", blurb: "Deep green stone with lichen-gold light falling through.", tier: "rare", bg: "#07100a", panel: "#12261a", accent: "#9be08a", accent2: "#e2f7c8", accentD: "#4a8a3a", btnTop: "#254d2c", btnBot: "#152e19", glow: "#d6e87a", soul: { color: "#c8ffe0", motion: "rise" } },
  { id: "tidepool-neon", name: "Tidepool Neon", blurb: "Midnight blue with coral-pink and aqua glowing in the water.", tier: "epic", bg: "#040b1a", panel: "#0b1f3a", accent: "#ff8fb3", accent2: "#d4fbff", accentD: "#b03a68", btnTop: "#1b4a6e", btnBot: "#0e2c46", glow: "#34f0e0", soul: { color: "#5fe0d0", motion: "sink" } },
  { id: "paper-moon", name: "Paper Moon", blurb: "A deep indigo night with a cream paper moon and soft pale-yellow stars.", tier: "epic", bg: "#0b0d24", panel: "#1a1f45", accent: "#f6e7a8", accent2: "#fff8dc", accentD: "#9a8a3c", btnTop: "#363c78", btnBot: "#212650", glow: "#fff3b0", soul: { color: "#f1ead8", motion: "slow" } },
  { id: "copper-rain", name: "Copper Rain", blurb: "Dark teal storm light and bright copper streaks.", tier: "epic", bg: "#05100f", panel: "#0f2826", accent: "#ff9d6b", accent2: "#ffe2d2", accentD: "#a8481c", btnTop: "#1f5a54", btnBot: "#123532", glow: "#4de0cf", soul: { color: "#bfe9ff", motion: "drift" } },
  { id: "berry-static", name: "Berry Static", blurb: "Plum black with raspberry and acid-lime that buzz against each other.", tier: "legendary", bg: "#14041a", panel: "#2c0b36", accent: "#ff6fae", accent2: "#ffd0e6", accentD: "#a31a5a", btnTop: "#5e1a66", btnBot: "#3a0e44", glow: "#c8ff3a", soul: { color: "#ff9ec7", motion: "zigzag" } },
  { id: "salt-flat", name: "Salt Flat", blurb: "Quiet slate, pale sand and a wide cold sky.", tier: "rare", bg: "#0e1218", panel: "#1e2631", accent: "#d9cfae", accent2: "#f6f1de", accentD: "#7d7452", btnTop: "#3b4655", btnBot: "#252d3a", glow: "#aee0ff", soul: { color: "#bfe9ff", motion: "drift" } },
  { id: "sunken-crown", name: "Sunken Crown", blurb: "Black-green water and a tarnished gold crown with sea-glass light.", tier: "legendary", bg: "#03100e", panel: "#082a25", accent: "#e6c35a", accent2: "#fbf0c0", accentD: "#86691a", btnTop: "#14594f", btnBot: "#0a3a33", glow: "#7af0d0", soul: { color: "#ffd86b", motion: "spiral" } },
  { id: "lantern-harbor", name: "Lantern Harbor", blurb: "Night water, wet wood and warm paper lanterns swaying on the pier.", tier: "rare", bg: "#071018", panel: "#10232f", accent: "#ffc27a", accent2: "#fff0d6", accentD: "#a8652a", btnTop: "#24485a", btnBot: "#14303d", glow: "#ffd9a0", soul: { color: "#ffe2b0", motion: "drift" } },
  { id: "petal-dusk", name: "Petal Dusk", blurb: "A plum evening sky with rose and peach petals still falling.", tier: "rare", bg: "#150912", panel: "#2d1426", accent: "#ff9fb8", accent2: "#ffe6ec", accentD: "#a8365a", btnTop: "#5a2a48", btnBot: "#38172d", glow: "#ffc7d6", soul: { color: "#ffd4de", motion: "drift" } },
  { id: "glass-garden", name: "Glass Garden", blurb: "Cold greenhouse blue and bright leaf green behind clear glass.", tier: "epic", bg: "#06141a", panel: "#0f2f38", accent: "#7ee8c4", accent2: "#dffcf2", accentD: "#2f8a70", btnTop: "#1f5a66", btnBot: "#123a44", glow: "#a8f5de", soul: { color: "#c8fff0", motion: "rise" } },
  { id: "kiln-ember", name: "Kiln Ember", blurb: "Fired clay red and glowing orange with a soot-black edge.", tier: "epic", bg: "#150806", panel: "#301410", accent: "#ff7a45", accent2: "#ffe0d2", accentD: "#a8321a", btnTop: "#5e2a1c", btnBot: "#3a1810", glow: "#ffa070", soul: { color: "#ffb690", motion: "flicker" } },
  { id: "lilac-static", name: "Lilac Static", blurb: "Soft lilac and cool grey with a faint electric hum.", tier: "rare", bg: "#0e0c1a", panel: "#221e3c", accent: "#c9b0ff", accent2: "#f1eaff", accentD: "#6c4ab8", btnTop: "#403668", btnBot: "#2a2348", glow: "#dccaff", soul: { color: "#e4d6ff", motion: "dart" } },
  { id: "brass-orchard", name: "Brass Orchard", blurb: "Olive leaf shade and brass-yellow fruit light.", tier: "rare", bg: "#0e1006", panel: "#232a10", accent: "#e8d052", accent2: "#fbf4c8", accentD: "#8a7a1c", btnTop: "#4a5220", btnBot: "#2e3414", glow: "#f2e07a", soul: { color: "#f4e68e", motion: "sink" } },
  { id: "frost-signal", name: "Frost Signal", blurb: "Ice blue and white with a single red warning light.", tier: "epic", bg: "#05101a", panel: "#102a3e", accent: "#8fd8ff", accent2: "#e6f7ff", accentD: "#2f78a8", btnTop: "#244e6c", btnBot: "#143349", glow: "#b6e8ff", soul: { color: "#ff7a7a", motion: "spiral" } },
  { id: "marrow-gold", name: "Marrow Gold", blurb: "Bone white and warm gold on a deep wine floor.", tier: "legendary", bg: "#14070b", panel: "#2e1019", accent: "#f2cf7a", accent2: "#fff3d6", accentD: "#a8781f", btnTop: "#5e2434", btnBot: "#3a1420", glow: "#ffe2a0", soul: { color: "#fff0cc", motion: "orbit" } },
  { id: "solar-tide", name: "Solar Tide", blurb: "A burnt-orange sea that rolls slowly into deep teal.", tier: "rare", bg: "#120a06", panel: "#2a1a10", accent: "#ffb347", accent2: "#fff0d8", accentD: "#a8641a", btnTop: "#5c3418", btnBot: "#36200f", glow: "#ffc861", fill: ["#6a2a08", "#3a1c2c", "#06454a"], twist: "tide", soul: { color: "#ffd08a", motion: "drift" } },
  { id: "prism-reef", name: "Prism Reef", blurb: "Violet, sea blue and reef green trading places like an aurora.", tier: "epic", bg: "#07081a", panel: "#15183a", accent: "#7df0d8", accent2: "#e8fffa", accentD: "#2a8a78", btnTop: "#2c3a72", btnBot: "#1a2248", glow: "#9affe4", fill: ["#3a1470", "#0a3f6e", "#06503e"], twist: "aurora", soul: { color: "#c8fff4", motion: "orbit" } },
  { id: "voltage-vine", name: "Voltage Vine", blurb: "Dark vines that swell with a charged lime light.", tier: "epic", bg: "#070d04", panel: "#16240c", accent: "#c4f53c", accent2: "#f4ffd8", accentD: "#6a8a14", btnTop: "#33501a", btnBot: "#203210", glow: "#d8ff5a", fill: ["#0c1a05", "#2c5208", "#123a26"], twist: "pulse", soul: { color: "#e4ff8a", motion: "zigzag" } },
  { id: "obsidian-foil", name: "Obsidian Foil", blurb: "Black glass with a band of gold foil light crossing it.", tier: "legendary", bg: "#08070a", panel: "#17151d", accent: "#f0cd6a", accent2: "#fff5d4", accentD: "#96741c", btnTop: "#36303e", btnBot: "#221e28", glow: "#ffe39a", fill: ["#0a090d", "#2a2230", "#4a3810"], twist: "sheen", soul: { color: "#fff0b8", motion: "spiral" } },
  { id: "comet-sorbet", name: "Comet Sorbet", blurb: "Raspberry and blue ice sliding past each other.", tier: "rare", bg: "#0d0717", panel: "#221236", accent: "#ff8fc0", accent2: "#ffe8f4", accentD: "#a83a72", btnTop: "#4a2466", btnBot: "#2e1642", glow: "#8fe0ff", fill: ["#58124a", "#2a1a68", "#084868"], twist: "tide", soul: { color: "#bfeaff", motion: "dart" } },
  { id: "rust-nebula", name: "Rust Nebula", blurb: "Clouds of rust and plum turning over a night sky.", tier: "epic", bg: "#10060a", panel: "#28101a", accent: "#ff8a62", accent2: "#ffe6dc", accentD: "#a83c20", btnTop: "#562030", btnBot: "#361420", glow: "#ffa888", fill: ["#5a1a0a", "#46103c", "#16164a"], twist: "aurora", soul: { color: "#ffc0a8", motion: "rise" } },
  { id: "reactor-mint", name: "Reactor Mint", blurb: "A cool mint core breathing inside steel blue.", tier: "rare", bg: "#04100f", panel: "#0c2624", accent: "#6fffd0", accent2: "#e0fff4", accentD: "#1c8a68", btnTop: "#1a4a48", btnBot: "#0f302e", glow: "#8affdc", fill: ["#062a26", "#0a5244", "#102c4a"], twist: "pulse", soul: { color: "#c0ffea", motion: "slow" } },
  { id: "regal-mirage", name: "Regal Mirage", blurb: "Royal purple and deep gold with a slow passing shine.", tier: "legendary", bg: "#0e0618", panel: "#221038", accent: "#ffd45e", accent2: "#fff2c8", accentD: "#a07c14", btnTop: "#46206a", btnBot: "#2c1446", glow: "#ffe488", fill: ["#2e0c5a", "#4e1a58", "#583c06"], twist: "sheen", soul: { color: "#ffe9a0", motion: "rainbow" } },
  { id: "evergreen-eve", name: "Evergreen Eve", blurb: "Christmas night: pine green under a midnight sky, warm gold light and falling snow.", tier: "epic", bg: "#07131a", panel: "#0f2b2a", accent: "#ffd27a", accent2: "#fff6e6", accentD: "#a9741c", btnTop: "#a32638", btnBot: "#6e1426", glow: "#ffe3a3", fill: ["#0c1430", "#10333a", "#15482f"], sky: ["#0b1240", "#0c3f4a", "#12663f"], twist: "snow", soul: { color: "#fff6e6", motion: "sink" } },
];

export const sharedLookById = (id: string): SharedLook | undefined => SHARED_LOOKS.find((l) => l.id === id);

/** Every look has a fill, including the older flat ones. */
export const lookFill = (l: SharedLook): readonly [string, string, string] => l.fill ?? [l.bg, l.panel, l.btnBot];
/** "smooth" blends; "pixel" is hard colour bands that move in steps, for pixel-art apps (Flower Gallery). Same looks, same colours. */
export type LookStyle = "smooth" | "pixel";
/** "vivid" keeps colours clean; "muted" is the earlier earthy look, kept as a choice. */
export type LookTone = "vivid" | "muted";
export const lookGradient = (l: SharedLook, style: LookStyle = "smooth", tone: LookTone = "vivid"): string => {
  const stops: readonly string[] = tone === "vivid" ? vividRamp(l) : lookFill(l);
  return style === "pixel" ? pixelFill(stops) : `linear-gradient(180deg, ${stops.join(", ")})`;
};

// Why vivid is built in OKLCH (a colour space that follows the eye):
// 1. Mixing far-apart colours as screen numbers (or dithering them together) passes through grey-brown.
//    Walking round the colour wheel instead keeps every step a real colour.
// 2. Dark colours with little strength read as mud, so each step gets as much strength as the screen can show.
// 3. Dark yellow reads as olive, so dark yellows lean to amber.
type Lch = [number, number, number];
const linear = (v: number): number => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toLch = (hex: string): Lch => {
  const [r, g, b] = toRgb(hex).map((v) => linear(v / 255)) as [number, number, number];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(A, B), ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360];
};
/** Linear RGB for an OKLCH colour; values outside 0..1 mean a screen cannot show it. */
const fromLch = ([L, C, h]: Lch): number[] => {
  const A = C * Math.cos((h * Math.PI) / 180), B = C * Math.sin((h * Math.PI) / 180);
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3, m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3, s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
};
const lchHex = ([L, C, h]: Lch): string => {
  let c = C;
  while (c > 0 && fromLch([L, c, h]).some((v) => v < -0.0005 || v > 1.0005)) c -= 0.004;
  return "#" + fromLch([L, Math.max(0, c), h]).map((v) => Math.min(1, Math.max(0, v))).map((v) => Math.round((v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055) * 255).toString(16).padStart(2, "0")).join("");
};
const luminance = (hex: string): number => { const [r, g, b] = toRgb(hex).map((v) => linear(v / 255)) as [number, number, number]; return 0.2126 * r + 0.7152 * g + 0.0722 * b; };

/** Dark yellow and orange turn brown, so dark warm colours move to plum and wine. */
const unbrown = (h: number, L: number): number => (h > 35 && h < 120 && L < 0.6 ? 18 : h);
const readable = (ink: number, [L, C, h]: Lch): string => {
  let l = L, hex = lchHex([l, C, h]);
  while (l > 0.1 && (ink + 0.05) / (luminance(hex) + 0.05) < 4.6) { l -= 0.01; hex = lchHex([l, C, h]); }
  return hex;
};
/** The vivid sky: three neighbouring colours that never fight, dark at the top and glowing at the bottom. */
export function vividRamp(look: SharedLook): string[] {
  const ink = luminance(look.accent2), main = toLch(look.accent)[2], warm = main > 20 && main < 120;
  if (look.sky) return look.sky.map((hex) => readable(ink, toLch(hex)));
  const hues = warm ? [320, 355, 35] : [main + 50, main + 25, main];
  return hues.map((h, i) => readable(ink, [[0.24, 0.36, 0.52][i]!, [0.11, 0.15, 0.17][i]!, h % 360]));
}
/** The look as a player sees it. Vivid gives panels and buttons clean colour; muted is the original. */
export function toneLook(look: SharedLook, tone: LookTone = "vivid"): SharedLook {
  if (tone === "muted") return look;
  const ink = luminance(look.accent2);
  const lift = (hex: string, up: number, strength: number): string => {
    const [L, C, h] = toLch(hex);
    return C < 0.02 ? hex : readable(ink, [L + up, Math.max(C * 1.5, strength), unbrown(h, L + up)]);
  };
  return { ...look, bg: lift(look.bg, 0.01, 0.05), panel: lift(look.panel, 0.03, 0.09), btnTop: lift(look.btnTop, 0.07, 0.14), btnBot: lift(look.btnBot, 0.06, 0.12) };
}
const TONE_KEY = "lok.tone.v1";
/** One Vivid or Muted choice for every Lok site: a cookie on gsix.online, plus local storage elsewhere. */
export function readTone(): LookTone {
  try {
    const cookie = /(?:^|; )lok_tone=(vivid|muted)/.exec(globalThis.document?.cookie ?? "")?.[1];
    return (cookie ?? globalThis.localStorage?.getItem(TONE_KEY)) === "muted" ? "muted" : "vivid";
  } catch { return "vivid"; }
}
export function writeTone(tone: LookTone): void {
  try {
    globalThis.localStorage?.setItem(TONE_KEY, tone);
    const shared = /(^|\.)gsix\.online$/.test(globalThis.location?.hostname ?? "") ? "; domain=.gsix.online" : "";
    if (globalThis.document) globalThis.document.cookie = `lok_tone=${tone}; path=/; max-age=31536000; SameSite=Lax${shared}`;
  } catch { /* private browsing: the choice lasts for this visit only */ }
}

/** A thin pixel strip, repeated sideways and stretched top to bottom: one sky, no repeating bands. */
function pixelFill(stops: readonly string[]): string {
  const W = 8, H = 160, paths = stops.map(() => ""), bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const t = (y / (H - 1)) * (stops.length - 1), low = Math.min(stops.length - 2, Math.floor(t));
    // Dither only near the join, so each colour keeps a clean area.
    const mix = Math.min(1, Math.max(0, (t - low - 0.3) / 0.4));
    paths[mix > (bayer[(y % 4) * 4 + (x % 4)]! + 0.5) / 16 ? low + 1 : low] += `M${x} ${y}h1v1h-1z`;
  }
  const body = paths.map((d, i) => `<path fill='${stops[i]}' d='${d}'/>`).join("");
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='32' height='640' viewBox='0 0 ${W} ${H}' preserveAspectRatio='none' shape-rendering='crispEdges'>${body}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg).replace(/'/g, "%27")}")`;
}

const snow = (round: boolean): string => {
  const flakes = [[14, 22, 3], [58, 90, 2], [96, 34, 2], [132, 128, 3], [170, 66, 2], [204, 176, 3], [36, 160, 2], [112, 208, 2], [188, 12, 2], [76, 140, 3]];
  const body = flakes.map(([x, y, r]) => (round ? `<circle cx='${x}' cy='${y}' r='${r! * 0.8}'/>` : `<path d='M${x} ${y}h${r}v${r}h-${r}z'/>`)).join("");
  return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='224' height='224' fill='#ffffff' fill-opacity='.55'>${body}</svg>`).replace(/'/g, "%27")}")`;
};

const SHEEN = "linear-gradient(115deg, transparent 40%, rgba(255,230,160,.16) 50%, transparent 60%)";
/**
 * The moving part of each twist. `at` turns a twist name into a selector, so every app can attach it its own way.
 * Elements need the look's gradient in --lk-fill. Only background position and size move; nothing flashes.
 */
export function lookTwistCss(at: (twist: LookTwist) => string, style: LookStyle = "smooth"): string {
  const css = [
    `${at("tide")} { background-size: 260% 260%; animation: lk-tide 16s ease-in-out infinite alternate; }`,
    `${at("aurora")} { background-size: 240% 240%; animation: lk-aurora 22s linear infinite; }`,
    `${at("pulse")} { background-size: 180% 180%; background-position: 50% 50%; animation: lk-pulse 9s ease-in-out infinite; }`,
    `${at("sheen")} { background-image: ${SHEEN}, var(--lk-fill) !important; background-size: 300% 100%, 100% 100%; animation: lk-sheen 11s linear infinite; }`,
    `${at("snow")} { background-image: ${snow(true)}, var(--lk-fill) !important; background-size: 224px 224px, 100% 100%; animation: lk-snow 14s linear infinite; }`,
    "@keyframes lk-snow { from { background-position: 0 0, 0 0; } to { background-position: 0 224px, 0 0; } }",
    "@keyframes lk-tide { from { background-position: 0% 20%; } to { background-position: 100% 80%; } }",
    "@keyframes lk-aurora { 0%, 100% { background-position: 0% 0%; } 25% { background-position: 100% 10%; } 50% { background-position: 90% 100%; } 75% { background-position: 10% 90%; } }",
    "@keyframes lk-pulse { 0%, 100% { background-size: 180% 180%; } 50% { background-size: 320% 320%; } }",
    "@keyframes lk-sheen { from { background-position: 150% 0, 0 0; } to { background-position: -50% 0, 0 0; } }",
    `@media (prefers-reduced-motion: reduce) { ${(["tide", "aurora", "pulse", "sheen", "snow"] as const).map(at).join(", ")} { animation: none; } }`,
  ].join("\n");
  return style === "pixel" ? pixelTwistCss(at) : css;
}

/** Pixel apps scroll a fixed tile in whole steps, so squares stay the same small size and never blur. */
function pixelTwistCss(at: (twist: LookTwist) => string): string {
  const all = (["tide", "aurora", "pulse", "sheen", "snow"] as const).map(at).join(", ");
  return [
    `${all} { background-size: 32px 100%; }`,
    `${at("tide")} { animation: lk-px-tide 6s steps(8, end) infinite; }`,
    `${at("aurora")} { animation: lk-px-tide 12s steps(8, end) infinite reverse; }`,
    `${at("pulse")} { animation: lk-px-pulse 8s steps(3, jump-none) infinite alternate; }`,
    `${at("sheen")} { background-image: ${SHEEN}, var(--lk-fill) !important; background-size: 300% 100%, 32px 100%; animation: lk-px-sheen 11s steps(48, end) infinite; }`,
    `${at("snow")} { background-image: ${snow(false)}, var(--lk-fill) !important; background-size: 224px 224px, 32px 100%; animation: lk-px-snow 14s steps(56, end) infinite; }`,
    "@keyframes lk-px-tide { to { background-position: 32px 0; } }",
    "@keyframes lk-px-pulse { from { background-size: 32px 100%; } to { background-size: 32px 125%; } }",
    "@keyframes lk-px-sheen { from { background-position: 150% 0, 0 0; } to { background-position: -50% 0, 0 0; } }",
    "@keyframes lk-px-snow { from { background-position: 0 0, 0 0; } to { background-position: 0 224px, 0 0; } }",
    `@media (prefers-reduced-motion: reduce) { ${all} { animation: none; } }`,
  ].join("\n");
}

const toRgb = (hex: string): [number, number, number] => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
/** "H S% L%" in the form 616's CSS variables use, with optional lightness and saturation overrides. */
export function hexToHsl(hex: string, opts: { l?: number; s?: number } = {}): string {
  const [r, g, b] = toRgb(hex).map((v) => v / 255) as [number, number, number];
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; let h = 0;
  if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = Math.round(((h * 60) + 360) % 360);
  const l = (mx + mn) / 2, s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
  return `${h} ${Math.round((opts.s ?? s * 100))}% ${Math.round(opts.l ?? l * 100)}%`;
}

/** The 616 CSS custom properties for a look (the same names the existing menu themes set). */
export function sharedLookCssVars(l: SharedLook): Record<string, string> {
  const bg = hexToHsl(l.bg), fg = hexToHsl(l.accent2, { l: 95 }), prim = hexToHsl(l.accent);
  return {
    "--background": bg, "--foreground": fg, "--card": hexToHsl(l.panel), "--card-foreground": fg, "--primary": prim, "--primary-foreground": bg,
    "--secondary": hexToHsl(l.btnBot), "--secondary-foreground": fg, "--muted": hexToHsl(l.panel, { l: 11 }), "--muted-foreground": hexToHsl(l.accent, { s: 24, l: 68 }),
    "--accent": hexToHsl(l.accentD, { l: 15 }), "--accent-foreground": prim, "--border": hexToHsl(l.btnTop), "--input": hexToHsl(l.btnTop), "--ring": prim,
  };
}

/**
 * Reserve pool (Eric 2026-11-28): for every look made, a new one waits here for giveaways, limited-time events and slow
 * building. Each is a different quality level from the one before it. Not in the catalog until a game releases it.
 */
export const RESERVE_LOOKS: readonly SharedLook[] = [
  { id: "reserve-chalk-hill", name: "Chalk Hill", blurb: "Soft grey-green hills and pale chalk light. Simple and calm.", tier: "rare", bg: "#0d1210", panel: "#1c2824", accent: "#d8e4c8", accent2: "#f4f8ec", accentD: "#6e8460", btnTop: "#33443c", btnBot: "#212e28", glow: "#e6efd6", soul: { color: "#eef6dc", motion: "slow" } },
  { id: "reserve-cinder-bloom", name: "Cinder Bloom", blurb: "Charred violet with a hot magenta flower glowing in the ash.", tier: "epic", bg: "#12061a", panel: "#2a1036", accent: "#ff5fbf", accent2: "#ffd6f0", accentD: "#a31a78", btnTop: "#52225e", btnBot: "#34123e", glow: "#ff8fd6", soul: { color: "#ffb0e4", motion: "flicker" } },
  { id: "reserve-aurora-pane", name: "Aurora Pane", blurb: "A green and violet aurora seen through frosted glass.", tier: "legendary", bg: "#050d1a", panel: "#0c2236", accent: "#9affc8", accent2: "#e4fff2", accentD: "#3a9a78", btnTop: "#2a4a78", btnBot: "#173054", glow: "#c0ffe0", soul: { color: "#d6c8ff", motion: "orbit" } },
  { id: "reserve-saffron-line", name: "Saffron Line", blurb: "Deep brown paper with a single bright saffron ink line.", tier: "rare", bg: "#140d06", panel: "#2c1f10", accent: "#ffbf3a", accent2: "#fff1cc", accentD: "#a8741a", btnTop: "#58401c", btnBot: "#382810", glow: "#ffd470", soul: { color: "#ffe29a", motion: "zigzag" } },
  { id: "reserve-river-glass", name: "River Glass", blurb: "Clear green-blue shallows over pale stones.", tier: "rare", bg: "#06141a", panel: "#12303a", accent: "#a0eede", accent2: "#e6fff8", accentD: "#3a8e80", btnTop: "#27545e", btnBot: "#173840", glow: "#c4f6ec", soul: { color: "#d6fff6", motion: "drift" } },
  { id: "reserve-plum-ember", name: "Plum Ember", blurb: "Dark plum with a slow orange coal glow.", tier: "epic", bg: "#160810", panel: "#34122a", accent: "#ff9a52", accent2: "#ffe4d0", accentD: "#a8481a", btnTop: "#62264a", btnBot: "#3e1630", glow: "#ffb67e", soul: { color: "#ffc896", motion: "rise" } },
  { id: "reserve-ink-and-sun", name: "Ink and Sun", blurb: "Black ink washes with one hard yellow sun.", tier: "legendary", bg: "#07070d", panel: "#14152a", accent: "#ffe03a", accent2: "#fffbd0", accentD: "#a88c10", btnTop: "#2c2f5a", btnBot: "#191b38", glow: "#fff070", soul: { color: "#ffffff", motion: "rainbow" } },
  { id: "reserve-birch-fog", name: "Birch Fog", blurb: "Pale birch bark in grey morning fog.", tier: "rare", bg: "#0f1112", panel: "#252a2c", accent: "#e4e6dc", accent2: "#f8f9f2", accentD: "#7e8470", btnTop: "#434a4c", btnBot: "#2c3234", glow: "#eef0e6", soul: { color: "#f2f4ea", motion: "slow" } },
  { id: "reserve-quarry-dawn", name: "Quarry Dawn", blurb: "Cut stone catching a pink first light.", tier: "rare", bg: "#100d0e", panel: "#282224", accent: "#f4b8a8", accent2: "#ffece6", accentD: "#9a5a4a", btnTop: "#4a3c40", btnBot: "#30282a", glow: "#ffd0c4", fill: ["#2a2224", "#4e3038", "#2c3444"], twist: "tide", soul: { color: "#ffd8cc", motion: "slow" } },
  { id: "reserve-gilded-moth", name: "Gilded Moth", blurb: "Dusty brown wings with a moving gold edge.", tier: "legendary", bg: "#0f0b05", panel: "#261d0d", accent: "#ffcf5c", accent2: "#fff3d0", accentD: "#a57c18", btnTop: "#544018", btnBot: "#362a10", glow: "#ffe296", fill: ["#20180a", "#4a3408", "#2e2440"], twist: "sheen", soul: { color: "#ffeab0", motion: "orbit" } },
  { id: "reserve-deep-signal", name: "Deep Signal", blurb: "A sonar glow pulsing under black water.", tier: "epic", bg: "#030a14", panel: "#0a1c32", accent: "#5ce1ff", accent2: "#dcf6ff", accentD: "#146e96", btnTop: "#163e60", btnBot: "#0e2842", glow: "#7ce8ff", fill: ["#041428", "#06385a", "#0a4440"], twist: "pulse", soul: { color: "#b8efff", motion: "sink" } },
  { id: "reserve-orchid-storm", name: "Orchid Storm", blurb: "Orchid and storm blue churning together.", tier: "epic", bg: "#0e0616", panel: "#241034", accent: "#ee8cff", accent2: "#fbe6ff", accentD: "#8c2aa0", btnTop: "#48205e", btnBot: "#2e143e", glow: "#f2a8ff", fill: ["#480a5c", "#1c1e62", "#0a3c52"], twist: "aurora", soul: { color: "#f6c4ff", motion: "flicker" } },
  { id: "reserve-hearth-wool", name: "Hearth Wool", blurb: "Warm wool red and brown that breathes like a fire.", tier: "rare", bg: "#120807", panel: "#2a1412", accent: "#ff9c7a", accent2: "#ffe6da", accentD: "#a44a30", btnTop: "#522820", btnBot: "#361a14", glow: "#ffb898", fill: ["#3c100c", "#5c2408", "#2a1420"], twist: "pulse", soul: { color: "#ffcab0", motion: "rise" } },
  { id: "reserve-polar-foil", name: "Polar Foil", blurb: "White-blue ice with a silver shine crossing it.", tier: "legendary", bg: "#060c14", panel: "#122234", accent: "#cfeaff", accent2: "#f4fbff", accentD: "#5a86a8", btnTop: "#2a4664", btnBot: "#1a2e44", glow: "#e4f4ff", fill: ["#0c2036", "#24486c", "#30305a"], twist: "sheen", soul: { color: "#ffffff", motion: "drift" } },
  { id: "reserve-jungle-drum", name: "Jungle Drum", blurb: "Heavy leaf greens rolling with an amber beat.", tier: "epic", bg: "#060e07", panel: "#122414", accent: "#ffc83c", accent2: "#fff2c4", accentD: "#a07a10", btnTop: "#26482a", btnBot: "#182e1c", glow: "#ffdc70", fill: ["#0a2e10", "#2c4a06", "#5a3000"], twist: "tide", soul: { color: "#ffe490", motion: "zigzag" } },
  { id: "reserve-starling-field", name: "Starling Field", blurb: "A soft indigo field shifting like a flock.", tier: "rare", bg: "#090a16", panel: "#191c36", accent: "#b8c4ff", accent2: "#eef0ff", accentD: "#5662b0", btnTop: "#323a6a", btnBot: "#202648", glow: "#ccd6ff", fill: ["#161a46", "#30205a", "#0c3450"], twist: "aurora", soul: { color: "#e0e6ff", motion: "dart" } },
  { id: "reserve-cocoa-window", name: "Cocoa Window", blurb: "A frosted window at dusk, berry red and candle cream.", tier: "rare", bg: "#140a12", panel: "#2c1424", accent: "#ffc9a8", accent2: "#fff3ea", accentD: "#a8603c", btnTop: "#7a2a48", btnBot: "#541a32", glow: "#ffd9c0", sky: ["#1c1446", "#4a1c52", "#8a2448"], twist: "snow", soul: { color: "#ffd9c0", motion: "drift" } },
];

/**
 * Playtest switch (Eric 2026-12-21): while true, every shared look is free to use in every app so people can try them all.
 * Flip to false (then re-export the apps) when ownership, prices and Lok Pass access are decided. Nothing else changes.
 */
export const LOOKS_PLAYTEST_FREE = true;
