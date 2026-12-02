/**
 * Translation quality gate. Pure: give it the English strings and one language's strings, get a list of
 * problems back. Errors fail the build; warnings are for a person to look at.
 *
 * Catches what a machine translator quietly gets wrong: a dropped {{variable}}, a leftover masking token,
 * an empty result, a glossary name that got translated, a banned word that appeared in translation, text so
 * much longer than English that a button will overflow, and strings still identical to English.
 */

import { samePlaceholders } from './core.js';

/**
 * @typedef {{ key: string, level: 'error' | 'warning', code: string, message: string }} LintIssue
 * @typedef {{
 *   glossary?: string[],
 *   banned?: string[] | Record<string, string[]>,
 *   keep?: string[],
 *   maxRatio?: number,
 *   minLengthForRatio?: number,
 * }} LintOptions
 */

/** Arrows, dingbats, music notes, emoji: symbols a machine translator sometimes invents from "*" or "-". */
const SYMBOLS = /[\u2190-\u21FF\u2300-\u23FF\u2600-\u27BF\u2B00-\u2BFF\u266A\u266B\u{1F000}-\u{1FAFF}]/u;
const LEFTOVER = /ZQ(?:SEP)?\d*ZQ|ZQSEPZQ/;
/** Short strings legitimately grow a lot in other languages ("OK" -> "D'accord"), so ratios need length. */
const DEFAULT_RATIO = 2.4;
const DEFAULT_MIN_RATIO_LENGTH = 14;
/** Languages written without spaces or with dense characters are far shorter than English; skip the ratio. */
const DENSE = new Set(['ja', 'ko', 'zh', 'zh-CN', 'zh-TW']);

/**
 * @param {{ source: Record<string, string>, target: Record<string, string>, locale: string, options?: LintOptions }} args
 * @returns {LintIssue[]}
 */
export function lintLocale({ source, target, locale, options = {} }) {
  /** @type {LintIssue[]} */
  const issues = [];
  const glossary = options.glossary ?? [];
  const banned = Array.isArray(options.banned) ? options.banned : [...(options.banned?.['*'] ?? []), ...(options.banned?.[locale] ?? [])];
  const bannedRes = banned.map((word) => new RegExp(word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'));
  const maxRatio = options.maxRatio ?? DEFAULT_RATIO;
  const minLen = options.minLengthForRatio ?? DEFAULT_MIN_RATIO_LENGTH;
  const dense = DENSE.has(locale);

  for (const [key, text] of Object.entries(target)) {
    const en = source[key];
    if (en === undefined) continue;
    const add = (/** @type {'error' | 'warning'} */ level, /** @type {string} */ code, /** @type {string} */ message) => issues.push({ key, level, code, message });

    if (!text.trim()) { add('error', 'empty', 'translation is empty'); continue; }
    if (SYMBOLS.test(text) && !SYMBOLS.test(en)) add('error', 'invented-symbol', 'translation added a symbol or emoji that English does not have');
    if (LEFTOVER.test(text)) add('error', 'leftover-token', 'a masking token leaked into the text');
    if (!samePlaceholders(en, text)) add('error', 'placeholders', 'placeholders do not match English');
    for (const re of bannedRes) if (re.test(text)) { add('error', 'banned', `contains a banned word (${re.source})`); break; }
    for (const term of glossary) {
      if (en.includes(term) && !text.includes(term)) { add('error', 'glossary', `"${term}" must stay as written`); break; }
    }
    if (!dense && en.length >= minLen && text.length > en.length * maxRatio) {
      add('warning', 'too-long', `${text.length} characters against ${en.length} in English; may overflow a button`);
    }
    if (text === en && /[A-Za-z]{4,}/.test(en) && !glossary.some((g) => en === g)) {
      add('warning', 'untranslated', 'identical to English');
    }
  }
  return issues;
}

/** One line per language: errors, warnings. Returns the issues grouped for printing. */
export function summarize(/** @type {LintIssue[]} */ issues) {
  const errors = issues.filter((i) => i.level === 'error');
  return { errors, warnings: issues.filter((i) => i.level === 'warning') };
}
