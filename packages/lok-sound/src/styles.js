// World styles: the sonic identity of a game's world, like a colour theme.
// A soundscape names a style; the style decides how "made of data" its
// creatures and nature sound, and which signature accents belong to it.

export const WORLD_STYLES = Object.freeze({
  /** Survivor 616: the world turned digital, few people left, creatures rebuilt from data. */
  'digital-dystopia': Object.freeze({
    id: 'digital-dystopia',
    digitize: 0.45,
    creatureDigitize: 0.55,
    humanDigitize: 0.2,
    /** Accents that only make sense in this world. */
    signature: Object.freeze(['drone', 'broadcast', 'arc', 'glitch', 'gridPulse']),
    pulseWithMusic: true,
  }),
  /** Loks Queens N Kings: a living medieval realm. Clean, warm, organic. */
  'medieval-realm': Object.freeze({
    id: 'medieval-realm',
    digitize: 0,
    creatureDigitize: 0,
    humanDigitize: 0,
    signature: Object.freeze(['bell', 'crackle', 'bird', 'gust']),
    pulseWithMusic: false,
  }),
  /** Neutral starting point for a new game before it has an identity. */
  neutral: Object.freeze({
    id: 'neutral',
    digitize: 0,
    creatureDigitize: 0,
    humanDigitize: 0,
    signature: Object.freeze([]),
    pulseWithMusic: false,
  }),
});
