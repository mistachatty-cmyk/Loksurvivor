import type { CosmeticTier, PaletteEffectKind, SpritePalette, ThemedPaletteDef } from '@/game/types';

/**
 * Palette passes I, II and III plus the fill-out round. Every palette is a hand-picked row (hue, harmony, saturation,
 * effect) expanded by one shared builder, so the seven color slots always read as a set: ink and body share the hue,
 * the accent sits on the harmony, and the glow is the vivid one.
 *
 * Each pass raises the build quality, not just the tier: ink gets darker, the bright accent lighter, the glow hotter
 * and the body more saturated, so a Pass III palette has more punch than a Pass I palette at the same hue.
 */
type Scheme = 'mono' | 'comp' | 'triad' | 'split' | 'analog';
type Quality = 1 | 2 | 3;

const wrap = (h: number) => ((h % 360) + 360) % 360;
function hsl(h: number, s: number, l: number): string {
  const sat = Math.max(0, Math.min(100, s)) / 100; const lig = Math.max(0, Math.min(100, l)) / 100;
  const k = (n: number) => (n + wrap(h) / 30) % 12;
  const a = sat * Math.min(lig, 1 - lig);
  const f = (n: number) => lig - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return `#${[f(0), f(8), f(4)].map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')}`;
}

const ACCENT_OFFSET: Record<Scheme, number> = { mono: 0, comp: 180, triad: 120, split: 150, analog: 30 };
const GLOW_OFFSET: Record<Scheme, number> = { mono: 20, comp: 180, triad: 240, split: 210, analog: 60 };

export function buildPalette(hue: number, scheme: Scheme, sat: number, quality: Quality): SpritePalette {
  const ha = hue + ACCENT_OFFSET[scheme];
  const hg = hue + GLOW_OFFSET[scheme];
  const q = quality;
  return {
    ink: hsl(hue, sat * 0.5, 9 - q * 1.5),
    bodyDark: hsl(hue, sat * 0.6 + q * 3, 14 + q),
    body: hsl(hue, sat * 0.55 + q * 4, 28 + q * 2),
    accent: hsl(ha, 70 + q * 8, 54 + q * 2),
    accentBright: hsl(ha, 70 + q * 10, 76 + q * 4),
    skin: hsl(28 + wrap(hue) * 0.1, 36, 66),
    glow: hsl(hg, 90 + q * 3, 54 + q * 3),
  };
}

const EFFECT_BASE: Record<CosmeticTier, [number, number]> = {
  standard: [0.5, 0.45], uncommon: [0.6, 0.55], rare: [0.7, 0.65], epic: [0.85, 0.75], legendary: [0.95, 0.85], mythic: [1.05, 0.95],
};
const KIND_SPEED_SCALE: Partial<Record<PaletteEffectKind, number>> = { flicker: 2.2, neon: 0.8, aurora: 0.6, molten: 0.7, bloom: 0.7, constellation: 0.6, pulse: 1.3, rain: 1.2 };
const COST: Record<CosmeticTier, number> = { standard: 1, uncommon: 2, rare: 3, epic: 4, legendary: 5, mythic: 8 };

type Row = [id: string, name: string, description: string, tier: CosmeticTier, hue: number, scheme: Scheme, sat: number, effect: [PaletteEffectKind, string] | null];

function make(pass: string, quality: Quality, rows: Row[]): ThemedPaletteDef[] {
  return rows.map(([id, name, description, tier, hue, scheme, sat, effect]) => {
    const [speed, intensity] = EFFECT_BASE[tier];
    return {
      id,
      name,
      description,
      cost: COST[tier],
      tier,
      family: pass.toLowerCase().replace(/\s+/g, '-'),
      familyLabel: pass,
      ...(effect ? { effect: { kind: effect[0], label: effect[1], speed: +(speed * (KIND_SPEED_SCALE[effect[0]] ?? 1)).toFixed(2), intensity } } : {}),
      palette: buildPalette(hue, scheme, sat, quality),
    };
  });
}

/** Pass I: foundations. Everyday colors, standard through rare. */
export const PASS_ONE_PALETTES = make('Pass I', 1, [
  ['brick-dust', 'Brick Dust', 'Fired-clay red with a dusty cream trim.', 'standard', 14, 'mono', 38, null],
  ['harbor-haze', 'Harbor Haze', 'Cold gray-blue with a pale shimmer, like a harbor at six a.m.', 'standard', 200, 'analog', 30, ['glow', 'Fog bank']],
  ['corner-store-green', 'Corner Store Green', 'Fridge-case green and a pink sale sticker.', 'standard', 140, 'comp', 40, ['pulse', 'Fridge hum']],
  ['butter-knife', 'Butter Knife', 'Soft yellow steel with a warm rose edge.', 'standard', 48, 'split', 55, null],
  ['slate-and-saffron', 'Slate and Saffron', 'Roofing slate with a spice-yellow accent that drifts.', 'uncommon', 215, 'comp', 45, ['wave', 'Saffron drift']],
  ['bus-stop-teal', 'Bus Stop Teal', 'Shelter-glass teal and a warm waiting-light glow.', 'uncommon', 175, 'triad', 50, ['glow', 'Shelter light']],
  ['rust-belt-rose', 'Rust Belt Rose', 'Oxidized iron with a rose-gold flare and loose sparks.', 'uncommon', 8, 'analog', 55, ['ember', 'Oxide sparks']],
  ['plum-asphalt', 'Plum Asphalt', 'Violet-black pavement and one stuttering lamp.', 'uncommon', 285, 'split', 40, ['flicker', 'Lamp stutter']],
  ['thrift-store-mint', 'Thrift Store Mint', 'Hanger-rack mint with a shimmer of coral price tags.', 'rare', 160, 'comp', 60, ['bloom', 'Hanger shimmer']],
  ['pocket-lightning', 'Pocket Lightning', 'Dark yellow cloth with a bright arc jumping along the edges.', 'rare', 55, 'triad', 80, ['neon', 'Pocket arc']],
  ['harbor-copper', 'Harbor Copper', 'Weathered copper with a buoy light sweeping across it.', 'rare', 25, 'split', 65, ['cycle', 'Buoy sweep']],
  ['night-shift-orange', 'Night Shift Orange', 'Safety orange against a cold break-room blue.', 'rare', 32, 'comp', 70, ['pulse', 'Break-room clock']],
  ['snowplow-blue', 'Snowplow Blue', 'Plow-blade blue with flurries blowing off the shoulders.', 'rare', 205, 'analog', 70, ['rain', 'Flurry']],
  ['jukebox-cherry', 'Jukebox Cherry', 'Cherry glass and a chrome-bright halo.', 'rare', 350, 'triad', 70, ['glow', 'Chrome halo']],
  ['counter-gold', 'Counter Gold', 'Brass and amber, with a coin spinning around the wearer.', 'rare', 44, 'mono', 75, ['orbit', 'Coin spin']],
  ['cellar-door', 'Cellar Door', 'Deep violet with a green gleam and a ghost that follows.', 'rare', 270, 'comp', 55, ['echo', 'Door creak']],
]);

/** Pass II: refined. Cleaner contrast, richer glow, rare through legendary. */
export const PASS_TWO_PALETTES = make('Pass II', 2, [
  ['glasshouse-lime', 'Glasshouse Lime', 'Conservatory green and acid lime, with a curtain of light behind it.', 'epic', 100, 'split', 75, ['aurora', 'Pane shimmer']],
  ['velvet-rope', 'Velvet Rope', 'Dark crimson velvet lit by a thin rope of neon.', 'epic', 335, 'mono', 65, ['neon', 'Rope light']],
  ['foundry-dawn', 'Foundry Dawn', 'Cooling iron and a pour of molten orange across the body.', 'epic', 18, 'analog', 80, ['molten', 'Pour glow']],
  ['tidal-chrome', 'Tidal Chrome', 'Blue-silver plating with a long swell rolling through.', 'epic', 190, 'comp', 70, ['wave', 'Chrome swell']],
  ['bruise-bloom', 'Bruise Bloom', 'Plum and yellow-green, blooming slowly like a good bruise.', 'epic', 300, 'triad', 65, ['bloom', 'Slow bruise']],
  ['kerosene-kiss', 'Kerosene Kiss', 'Burnt orange cloth over a cold blue flame.', 'epic', 28, 'comp', 85, ['ember', 'Lantern sparks']],
  ['deep-freeze-aisle', 'Deep Freeze Aisle', 'Frost-case blues with a white edge that never stops glowing.', 'epic', 195, 'mono', 60, ['glow', 'Frost case']],
  ['midnight-ledger', 'Midnight Ledger', 'Ink-blue pages with gold stars where the numbers should be.', 'epic', 235, 'split', 60, ['constellation', 'Ink stars']],
  ['solar-sewer', 'Solar Sewer', 'Toxic chartreuse with a violet vent-bloom pulsing from below.', 'legendary', 70, 'triad', 85, ['pulse', 'Vent bloom']],
  ['opal-overpass', 'Opal Overpass', 'Milky teal under a curtain of opal color.', 'legendary', 170, 'split', 80, ['aurora', 'Opal drift']],
  ['carmine-cathedral', 'Carmine Cathedral', 'Blood-red glass with a hot window fire behind it.', 'legendary', 355, 'analog', 80, ['neon', 'Window fire']],
  ['stormglass-garden', 'Stormglass Garden', 'Rain-green leaves and a pink bloom behind wet glass.', 'legendary', 150, 'comp', 75, ['rain', 'Glass rain']],
  ['harvest-moon-motel', 'Harvest Moon Motel', 'Motel-sign amber, with a vacancy light sweeping across.', 'legendary', 40, 'triad', 80, ['cycle', 'Vacancy sweep']],
  ['cobalt-confetti', 'Cobalt Confetti', 'Deep blue with every color of the party thrown across it.', 'legendary', 225, 'triad', 90, ['prism', 'Confetti shift']],
  ['ghost-orchid', 'Ghost Orchid', 'Pale violet petals leaving a faint trail behind each step.', 'legendary', 310, 'split', 70, ['echo', 'Petal trail']],
  ['mercury-sunrise', 'Mercury Sunrise', 'Liquid silver with a red-gold sunrise poured through it.', 'legendary', 12, 'split', 85, ['molten', 'Mercury pour']],
]);

/** Pass III: apex. The highest build quality: darkest ink, hottest glow, epic through mythic. */
export const PASS_THREE_PALETTES = make('Pass III', 3, [
  ['ironwood-ember', 'Ironwood Ember', 'Charred timber with orange veins that keep running.', 'epic', 22, 'mono', 70, ['molten', 'Ironwood pour']],
  ['lantern-fish-lot', 'Lantern Fish Lot', 'Teal-black water and a lure of cold light.', 'epic', 185, 'triad', 85, ['neon', 'Lure glow']],
  ['thunderhead-lilac', 'Thunderhead Lilac', 'Lilac cloud with a yellow flash behind it.', 'epic', 265, 'comp', 70, ['flicker', 'Heat lightning']],
  ['sodium-oasis', 'Sodium Oasis', 'Parking-lot sodium orange around a deep teal pool.', 'legendary', 52, 'comp', 90, ['glow', 'Sodium bloom']],
  ['reactor-lilac', 'Reactor Lilac', 'Violet armor with a pulsing green core.', 'legendary', 285, 'triad', 95, ['pulse', 'Core pulse']],
  ['phoenix-pawn', 'Phoenix Pawn', 'Ash-red cloth and gold sparks rising off it.', 'legendary', 8, 'split', 95, ['ember', 'Rebirth sparks']],
  ['glass-comet-line', 'Glass Comet Line', 'Cold blue glass and a comet line drawn through it.', 'legendary', 200, 'split', 90, ['constellation', 'Comet line']],
  ['abyss-ballroom', 'Abyss Ballroom', 'Indigo dance floor and a gold chandelier curtain.', 'legendary', 245, 'comp', 85, ['aurora', 'Ballroom drift']],
  ['cathode-eden', 'Cathode Eden', 'Green phosphor and magenta bloom, with a full light curtain around the body.', 'mythic', 128, 'split', 100, ['aurora', 'Eden curtain']],
  ['white-gold-eclipse', 'White-Gold Eclipse', 'A black body with a white-gold corona burning around the edge.', 'mythic', 46, 'comp', 100, ['neon', 'Eclipse corona']],
  ['sovereign-violet', 'Sovereign Violet', 'Royal violet shifting through every color of the crown.', 'mythic', 275, 'triad', 100, ['prism', 'Crown refraction']],
  ['magma-seraph', 'Magma Seraph', 'Red-black wings of cooled stone, with magma running through the cracks.', 'mythic', 10, 'split', 100, ['molten', 'Seraph pour']],
  ['tidal-halo', 'Tidal Halo', 'Deep sea blue with lights circling the wearer like a tide.', 'mythic', 188, 'triad', 100, ['orbit', 'Tide halo']],
  ['nova-orchard', 'Nova Orchard', 'Dark orchard pink flaring into slow starbursts.', 'mythic', 330, 'split', 100, ['bloom', 'Orchard flare']],
]);

/** Fill-out round: two more at every tier so no shelf is thin. */
export const FILL_OUT_PALETTES = make('Fill-out', 2, [
  ['paper-bag', 'Paper Bag', 'Brown kraft paper and nothing else. Honest.', 'standard', 35, 'mono', 25, null],
  ['dishwater-sky', 'Dishwater Sky', 'A flat gray sky with a pale window haze.', 'standard', 210, 'mono', 22, ['glow', 'Window haze']],
  ['porch-lime', 'Porch Lime', 'Porch-light yellow-green with a bulb that hums.', 'uncommon', 90, 'analog', 50, ['pulse', 'Porch bulb']],
  ['train-yard-blue', 'Train Yard Blue', 'Rail steel blue with a shimmer running down the line.', 'uncommon', 220, 'mono', 55, ['wave', 'Rail shimmer']],
  ['firecracker-fern', 'Firecracker Fern', 'Deep fern green with a red fuse spitting sparks.', 'rare', 135, 'comp', 75, ['ember', 'Fuse sparks']],
  ['laundromat-lilac', 'Laundromat Lilac', 'Dryer-warm lilac with a soft glow from the windows.', 'rare', 280, 'analog', 55, ['bloom', 'Dryer warmth']],
  ['river-ice-prism', 'River Ice Prism', 'Frozen-river blue that splits into every color along the cracks.', 'epic', 180, 'split', 80, ['prism', 'Ice crack']],
  ['brass-band-ember', 'Brass Band Ember', 'Polished brass with a valve-spin of orange light.', 'epic', 38, 'triad', 80, ['orbit', 'Valve spin']],
  ['pulse-cathedral', 'Pulse Cathedral', 'Rose-window magenta and a steady neon heartbeat.', 'legendary', 320, 'comp', 90, ['neon', 'Rose window']],
  ['deep-field-diner', 'Deep Field Diner', 'Counter-top stars on a booth-vinyl night.', 'legendary', 255, 'split', 85, ['constellation', 'Counter stars']],
  ['titanium-sunrise', 'Titanium Sunrise', 'Pale titanium catching a molten gold dawn.', 'mythic', 60, 'triad', 100, ['molten', 'Titanium pour']],
  ['starling-throne', 'Starling Throne', 'A deep-blue seat with a whole flock of light moving across it.', 'mythic', 215, 'split', 100, ['aurora', 'Murmuration']],
]);

export const PASS_PALETTES: ThemedPaletteDef[] = [...PASS_ONE_PALETTES, ...PASS_TWO_PALETTES, ...PASS_THREE_PALETTES, ...FILL_OUT_PALETTES];
