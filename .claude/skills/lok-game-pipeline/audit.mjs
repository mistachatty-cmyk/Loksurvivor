#!/usr/bin/env node
// Heuristic audit of a web game against the architect and craft gates. Usage: node audit.mjs <repo-dir>
// Prints places to look. A hit or a miss is not proof; read the code.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = process.argv[2] ?? '.';
const SKIP = /^(node_modules|dist|build|\.git|\.claude|\.agents|docs|vendor|coverage|public|previews|screenshots|attached_assets|exports)$/;
const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? (SKIP.test(e.name) ? [] : walk(join(d, e.name))) : /\.(ts|tsx|js|jsx|mjs|html|css)$/.test(e.name) && !/\.(test|spec)\.|\.min\./.test(e.name) ? [join(d, e.name)] : []);
const files = walk(root).map((p) => ({ p: relative(root, p), t: readFileSync(p, 'utf8') }));
const hits = (re, only = () => true) => files.filter((f) => only(f.p) && re.test(f.t)).map((f) => f.p);
const sim = (p) => /(^|\/)(engine|sim)\//.test(p);
const rows = [
  ['Reduced motion handled', 'want', hits(/prefers-reduced-motion|reducedMotion|reduceMotion/i)],
  ['Pixel ratio capped', 'want', hits(/Math\.min\([^;\n]*devicePixelRatio|devicePixelRatio[^;\n]*Math\.min/)],
  ['Pixel ratio used', 'info', hits(/devicePixelRatio/)],
  ['Image smoothing off (pixel art)', 'info', hits(/imageSmoothingEnabled\s*=\s*false|image-rendering:\s*pixelated/)],
  ['Fixed timestep', 'want', hits(/FIXED_STEP|fixedStep|FIXED_DT|accumulator|accum\w*\s*>=\s*(DT|STEP)/i)],
  ['Audio clock used', 'info', hits(/\.currentTime/)],
  ['Math.random in engine or sim (seed it)', 'avoid', hits(/Math\.random\(/, sim)],
  ['DOM use in engine or sim', 'avoid', hits(/\b(document|window)\./, sim)],
  ['Source maps switched on', 'avoid', hits(/sourcemap:\s*(true|'inline'|"inline")/i)],
];
console.log(`${files.length} source files scanned`);
for (const [label, kind, list] of rows) {
  const flag = kind === 'want' ? (list.length ? 'found' : 'LOOK') : kind === 'avoid' ? (list.length ? 'LOOK' : 'clear') : 'info';
  console.log(`| ${label} | ${flag} | ${list.length} | ${list.slice(0, 3).join('<br>')} |`);
}
