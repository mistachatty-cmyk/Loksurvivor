/**
 * Understanding that forgives: repair typos, fold synonyms into the words the rules know, and notice
 * negation. Pure and deterministic; it only changes the text the engine *matches* on, never what is shown
 * or saved (a reply still never echoes what the player typed). Switched by the `understanding` feature.
 */

/** Words (4+ letters) found in a set of rule patterns: what a typo can be repaired toward. */
export function extractVocabulary(patterns: ReadonlyArray<RegExp | undefined>): Set<string> {
  const words = new Set<string>();
  for (const pattern of patterns) {
    if (!pattern) continue;
    // Drop escapes like \w and \b first so their letters are not read as words.
    const source = pattern.source.replace(/\\[a-zA-Z]/g, ' ');
    for (const match of source.matchAll(/[a-z]{4,}/g)) words.add(match[0]);
  }
  return words;
}

/** True when `a` and `b` differ by one substitution, insertion, deletion or adjacent swap. */
export function withinOneEdit(a: string, b: string): boolean {
  if (a === b) return true;
  const la = a.length; const lb = b.length;
  if (Math.abs(la - lb) > 1) return false;
  if (la === lb) {
    let first = -1;
    for (let i = 0; i < la; i += 1) {
      if (a[i] === b[i]) continue;
      if (first < 0) { first = i; continue; }
      // A second difference is fine only as an adjacent swap.
      return first === i - 1 && a[first] === b[i] && a[i] === b[first] && a.slice(i + 1) === b.slice(i + 1);
    }
    return first >= 0;
  }
  const [long, short] = la > lb ? [a, b] : [b, a];
  let i = 0;
  while (i < short.length && long[i] === short[i]) i += 1;
  return long.slice(i + 1) === short.slice(i);
}

/** True when `a` is `b` with two neighbouring letters swapped ("joek" for "joke"). */
function isSwap(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length - 1; i += 1) if (a[i] !== b[i]) return a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2);
  return false;
}

/**
 * Replace words that are one edit from a known word. Swapped neighbouring letters are repaired from 4 letters ("joek");
 * a wrong letter from 5; missing or extra letters from 6, so "heart" is never turned into "heat". A word that is itself known is left
 * alone, and a word with two possible repairs is left alone.
 */
export function correctTypos(flat: string, vocabulary: ReadonlySet<string>): string {
  if (vocabulary.size === 0) return flat;
  return flat.split(' ').map((word) => {
    if (word.length < 4 || !/^[a-z]+$/.test(word) || vocabulary.has(word)) return word;
    let found: string | undefined;
    for (const known of vocabulary) {
      if (known[0] !== word[0] && known.slice(-3) !== word.slice(-3)) continue;
      const repairable = word.length === 4
        ? isSwap(word, known)
        : !(Math.abs(known.length - word.length) === 1 && Math.max(known.length, word.length) < 6) && withinOneEdit(word, known);
      if (!repairable) continue;
      if (found && found !== known) return word;
      found = known;
    }
    return found ?? word;
  }).join(' ');
}

/** Fold each alternative phrase into its canonical word: `{ tired: ['exhausted', 'wiped out'] }`. */
export function applySynonyms(flat: string, synonyms: Readonly<Record<string, readonly string[]>> | undefined): string {
  if (!synonyms) return flat;
  let out = flat;
  for (const [canonical, alternatives] of Object.entries(synonyms)) {
    for (const phrase of alternatives) out = out.replace(new RegExp(`\\b${phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'g'), canonical);
  }
  return out;
}

const NEGATORS = new Set(['not', 'no', 'never', 'dont', "don't", 'hardly', 'isnt', "isn't", 'arent', "aren't", 'wasnt', "wasn't", 'im not', 'nobody']);

/** Is the word starting at `index` of `flat` negated by a negator within the two words before it? */
export function negatedBefore(flat: string, index: number): boolean {
  const before = flat.slice(0, index).trim().split(' ').filter(Boolean).slice(-2);
  return before.some((word) => NEGATORS.has(word));
}
