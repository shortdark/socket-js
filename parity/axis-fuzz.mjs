// Differential test of the Y-axis limit logic: random datasets, PHP original vs the port.
// Compares the first and last Y-axis labels. Prints every disagreement.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { drawSvg } from '../dist/index.js';

const here = dirname(fileURLToPath(import.meta.url));
let s = 12345;
const rand = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);

const dates = ['2026-10-20', '2026-10-19', '2026-10-18', '2026-10-17'];
function axisLabels(svg) {
  const l = [...svg.matchAll(/<text x="1" y="[^"]*"[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);
  return [l[0], l.at(-1)];
}

const N = Number(process.argv[2] ?? 400);
let diffs = 0;
for (let i = 0; i < N; i++) {
  const kind = i % 4;
  // kinds: tiny (<3), small mixed, large, negative-crossing
  const scale = [3, 12, 400, 200][kind];
  const offset = [0, 0, 0, -0.4][kind];
  const decimals = [2, 1, 0, 1][kind];
  const vals = dates.map(() => Number(((rand() + offset) * scale).toFixed(decimals)));
  if (kind === 0 && vals.some((v) => v <= 0)) continue; // keep the 0..3 case strictly positive
  const lines = dates.map((d, k) => ({ date: d, col1: vals[k] }));
  const php = spawnSync('php', [join(here, 'generate.php')], {
    input: JSON.stringify({ options: {}, lines, points: [] }),
    encoding: 'utf8',
  });
  const a = axisLabels(php.stdout);
  const b = axisLabels(drawSvg(lines));
  if (a[0] !== b[0] || a[1] !== b[1]) {
    diffs++;
    console.log(`values ${JSON.stringify(vals)}  PHP ${a.join('..')}  TS ${b.join('..')}`);
  }
}
console.log(`${N} random datasets, ${diffs} differing axis range(s)`);
