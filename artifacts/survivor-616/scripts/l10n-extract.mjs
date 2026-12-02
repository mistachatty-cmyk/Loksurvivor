#!/usr/bin/env node
/**
 * Moves simple hard-coded English in one .tsx file into en.json and replaces it with t('key') calls.
 *
 *   node scripts/l10n-extract.mjs src/ui/SettingsPanel.tsx settings
 *
 * Handles text props (title, label, description, placeholder, aria-label, alt, hint, subtitle) written as
 * plain "quoted" strings and plain JSX text between tags on one line. It never touches expressions, template
 * strings or anything with braces. After running, `pnpm exec tsc --noEmit -p .` lists components that still
 * need `const t = useT();`; `--fix-scope` (second run) adds it. Review the diff: this is a heuristic.
 */
import fs from 'node:fs';
import { execSync } from 'node:child_process';

const args = process.argv.slice(2);
const fixScope = args.includes('--fix-scope');
const [file, prefix] = args.filter((a) => !a.startsWith('--'));
const EN = 'src/locales/en.json';

function prose(t) {
  const v = t.replace(/\s+/g, ' ').trim();
  if (v.length < 3 || !/[A-Za-z]{2}/.test(v)) return false;
  if (/^[\w./:#@-]+$/.test(v) && !/\s/.test(v) && !/^[A-Z][a-z]{3,}$/.test(v)) return false;
  if (/[=(){}[\]<>;`$\\]|&[a-z#]/.test(v) || /^(?:=>|[,.;:|&?!])/.test(v)) return false;
  if (/^(?:true|false|null|undefined|px|rem|em|vh|vw)$/.test(v)) return false;
  return true;
}

if (fixScope) {
  // Add `const t = useT();` to each component that now uses t() without it.
  for (let round = 0; round < 40; round += 1) {
    let out = '';
    try { execSync('pnpm exec tsc --noEmit -p .', { encoding: 'utf8', stdio: 'pipe' }); } catch (e) { out = (e.stdout || '') + (e.stderr || ''); }
    const m = [...out.matchAll(new RegExp(`${file.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}\\((\\d+),\\d+\\): error TS2304: Cannot find name 't'`, 'g'))];
    if (!m.length) { console.log(out.includes('error TS') ? out.split('\n').filter((l) => l.includes('error TS')).slice(0, 8).join('\n') : 'typecheck clean'); break; }
    const lines = fs.readFileSync(file, 'utf8').split('\n');
    const L = Number(m[0][1]) - 1;
    let i = L;
    while (i >= 0 && !/^(?:export\s+(?:default\s+)?)?(?:function\s+[A-Z]\w*|const\s+[A-Z]\w*\s*[:=])/.test(lines[i])) i -= 1;
    if (i < 0) { console.log(`no component found above line ${L + 1}`); break; }
    let j = i;
    while (j < lines.length && !/\{\s*$/.test(lines[j])) j += 1;
    lines.splice(j + 1, 0, `  const t = useT();`);
    fs.writeFileSync(file, lines.join('\n'));
    console.log(`added useT at line ${j + 2}`);
  }
  process.exit(0);
}

const en = JSON.parse(fs.readFileSync(EN, 'utf8'));
const byText = new Map(Object.entries(en).map(([k, v]) => [v, k]));
const used = new Set(Object.keys(en));
let added = 0;

function keyFor(text) {
  const norm = text.replace(/\s+/g, ' ').trim();
  if (byText.has(norm) && byText.get(norm).startsWith(`${prefix}.`)) return byText.get(norm);
  const slug = norm.toLowerCase().replace(/[^a-z0-9 ]/g, '').split(' ').filter(Boolean).slice(0, 5).map((w, i) => (i ? w[0].toUpperCase() + w.slice(1) : w)).join('') || 'text';
  let key = `${prefix}.${slug}`;
  for (let n = 2; used.has(key); n += 1) key = `${prefix}.${slug}${n}`;
  used.add(key); en[key] = norm; byText.set(norm, key); added += 1;
  return key;
}

let src = fs.readFileSync(file, 'utf8');
src = src.replace(/(\b(?:title|label|placeholder|aria-label|alt|description|subtitle|hint)=)"([^"{}\n]*)"/g, (all, a, text) => (prose(text) ? `${a}{t('${keyFor(text)}')}` : all));
src = src.replace(/([\w"')}\]/])>([ \t]*)([^<>{}=;\n&]*?[A-Za-z]{2}[^<>{}=;\n&]*?)([ \t]*)</g, (all, pre, a, text, b) => (/^\s*$/.test(text) || !prose(text) ? all : `${pre}>${a}{t('${keyFor(text)}')}${b}<`));
if (!/import\s*\{[^}]*\buseT\b[^}]*\}\s*from\s*'@\/lib\/i18n'/.test(src)) {
  src = src.replace(/^(import [^\n]*\n)/m, `$1import { useT } from '@/lib/i18n';\n`);
}
fs.writeFileSync(file, src);
fs.writeFileSync(EN, JSON.stringify(en, null, 2) + '\n');
console.log(`${file}: ${added} new keys`);
