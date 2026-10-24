// Runs the original PHP class and the TypeScript port on the same fixtures and
// compares the drawn elements (paths, text, circles, polygons) as sets.
//
// Known, intentional differences are normalised away:
//  - the PHP legend duplicates itself (a bug), so elements are compared as sets
//  - the root <svg> tag, <style>, <a> wrapper and aria attributes are not compared
//  - attribute order, quote style and number noise beyond 3 decimals
//  - legend text is trimmed (PHP leaves a trailing space)
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { drawSvg } from '../dist/index.js';

const here = dirname(fileURLToPath(import.meta.url));

// ---- deterministic data ------------------------------------------------------
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

function dates(n, end = Date.UTC(2026, 9, 20)) {
  const out = [];
  for (let i = 0; i < n; i++) {
    out.push(new Date(end - i * 86_400_000).toISOString().slice(0, 10));
  }
  return out; // newest first
}

function series(n, seed, { base, amp, drift = 0, decimals = 2, cols = 1, gaps = 0, spread = 0 }) {
  const r = rng(seed);
  const ds = dates(n);
  const rows = [];
  for (let i = 0; i < n; i++) {
    const row = { date: ds[i] };
    for (let c = 1; c <= cols; c++) {
      const v = base + c * spread + Math.sin((i + c * 7) / 9) * amp + (r() - 0.5) * amp * 0.4 + drift * (n - i);
      row[`col${c}`] = Number(v.toFixed(decimals));
      if (gaps && c > 0 && i > 0 && i < n - 1 && r() < gaps) row[`col${c}`] = null;
    }
    rows.push(row);
  }
  return rows;
}

function pointsFrom(lines, every, seed) {
  const r = rng(seed);
  const pts = [];
  for (let i = 0; i < lines.length; i += every) {
    const v = lines[i].col1;
    if (v === null) continue;
    pts.push({ date: lines[i].date, value: v + (r() - 0.5) * 2, volume: r() < 0.5 ? -100 : 250 });
  }
  return pts;
}

const cases = [
  { name: 'default 3 lines, 0-100', lines: series(120, 1, { base: 50, amp: 30, cols: 3, spread: 4, decimals: 0 }) },
  { name: 'small values (0.3-0.8)', lines: series(90, 2, { base: 0.55, amp: 0.2, cols: 2, decimals: 3 }) },
  { name: 'values 1.2-2.7', lines: series(60, 3, { base: 1.9, amp: 0.7, cols: 1, decimals: 2 }) },
  { name: 'tiny values 0.04-0.3', lines: series(60, 4, { base: 0.15, amp: 0.1, cols: 2, decimals: 3 }) },
  { name: 'negative to positive', lines: series(150, 5, { base: 10, amp: 45, cols: 2, decimals: 1 }) },
  { name: 'all negative', lines: series(80, 6, { base: -40, amp: 12, cols: 2, decimals: 1 }) },
  { name: 'gaps in the middle', lines: series(100, 7, { base: 60, amp: 25, cols: 3, gaps: 0.15, decimals: 1 }) },
  {
    name: 'filled range + points',
    lines: series(140, 8, { base: 40, amp: 15, cols: 2, spread: 12, decimals: 1 }),
    withPoints: 6,
    options: { filled_lines: true },
  },
  {
    name: 'filled, two ranges',
    lines: series(70, 9, { base: 30, amp: 10, cols: 4, spread: 9, decimals: 1 }),
    options: { filled_lines: true, fill_opacity: 0.3 },
  },
  {
    name: 'legends, last value, branding, week numbers',
    lines: series(200, 10, { base: 120, amp: 40, cols: 2, spread: 15, decimals: 2 }),
    options: {
      show_week_numbers: true,
      show_last_value_in_legend: true,
      legend_pre_value: '$',
      legend_post_value: ' USD',
      graph_name: 'Prices',
      legends: { col1: 'Open', col2: 'Close' },
      branding_text: 'Shortdark',
      branding_url: 'https://shortdark.co.uk',
    },
  },
  {
    name: 'month formats: letter',
    lines: series(400, 11, { base: 70, amp: 20, cols: 1, decimals: 0 }),
    options: { month_format: 'letter' },
  },
  {
    name: 'month formats: long, no year',
    lines: series(400, 12, { base: 70, amp: 20, cols: 1, decimals: 0 }),
    options: { month_format: 'long', show_year_xaxis: false },
  },
  {
    name: 'month formats: none, no week lines',
    lines: series(300, 13, { base: 70, amp: 20, cols: 1, decimals: 0 }),
    options: { month_format: 'none', show_week_lines: false },
  },
  {
    name: 'nearest_value',
    lines: series(100, 14, { base: 47.3, amp: 8, cols: 2, decimals: 1 }),
    options: { nearest_value: true },
  },
  {
    name: 'multi-year, 5 columns, no legend box',
    lines: series(800, 15, { base: 500, amp: 200, cols: 5, spread: 20, decimals: 0 }),
    options: { show_legend_box: false },
  },
  {
    name: 'custom size and iterations',
    lines: series(90, 16, { base: 25, amp: 10, cols: 2, decimals: 1 }),
    options: { width_of_svg: 900, height_of_svg: 400, iterations: 8 },
  },
  { name: 'rounding edge 0.35/0.25', lines: [{ date: '2026-10-20', col1: 0.35 }, { date: '2026-10-19', col1: 0.25 }, { date: '2026-10-18', col1: 0.3 }] },
  { name: 'integers around 8-10', lines: series(50, 17, { base: 8.5, amp: 0.4, cols: 1, decimals: 1 }) },
  {
    name: 'points only outside lines range',
    lines: series(60, 18, { base: 20, amp: 5, cols: 1, decimals: 1 }),
    withPoints: 5,
  },
];
for (const c of cases) {
  if (c.withPoints) c.points = pointsFrom(c.lines, c.withPoints, 99);
}

// ---- running both implementations ----------------------------------------------
const camel = (s) => s.replace(/_([a-z])/g, (_, ch) => ch.toUpperCase());
function phpSvg(c) {
  const input = JSON.stringify({ options: c.options ?? {}, lines: c.lines, points: c.points ?? [] });
  const res = spawnSync('php', [join(here, 'generate.php')], { input, encoding: 'utf8', maxBuffer: 1 << 28 });
  if (res.status !== 0) throw new Error(`php failed: ${res.stderr}`);
  return res.stdout;
}
function tsSvg(c) {
  const options = {};
  for (const [k, v] of Object.entries(c.options ?? {})) options[camel(k)] = v;
  return drawSvg(c.lines, c.points ?? [], options);
}

// ---- canonical form of the drawn elements ------------------------------------------
const roundNums = (s) =>
  s.replace(/-?\d+(?:\.\d+)?(?:e-?\d+)?/gi, (m) => String(Number(parseFloat(m).toFixed(3))));

function elements(svg) {
  const set = new Set();
  const re = /<(path|text|circle|polygon)\b([^>]*?)(\/?)>/g;
  let m;
  while ((m = re.exec(svg))) {
    const [, tag, attrText, selfClose] = m;
    const attrs = {};
    for (const a of attrText.matchAll(/([\w:-]+)=(?:"([^"]*)"|'([^']*)')/g)) {
      const key = a[1];
      if (key === 'class' || key === 'pathLength') continue;
      // Legend box opacity differs on purpose: PHP stacked 2^n copies of a 0.9 box (looks solid); the port draws one at 1.
      if (key === 'fill-opacity' && /fill=["']white["']/.test(attrText)) continue;
      let val = a[2] ?? a[3];
      if (key === 'points') val = val.trim().split(/\s+/).join(' ');
      attrs[key] = roundNums(val);
    }
    let inner = '';
    if (!selfClose) {
      const end = svg.indexOf(`</${tag}>`, re.lastIndex);
      inner = roundNums(svg.slice(re.lastIndex, end).replace(/<[^>]+>/g, '').trim());
    }
    const sorted = Object.keys(attrs).sort().map((k) => `${k}=${attrs[k]}`).join(' ');
    set.add(`${tag} ${sorted} | ${inner}`);
  }
  return set;
}

let failed = 0;
for (const c of cases) {
  const a = elements(phpSvg(c));
  const b = elements(tsSvg(c));
  const missing = [...a].filter((x) => !b.has(x));
  const extra = [...b].filter((x) => !a.has(x));
  const ok = missing.length === 0 && extra.length === 0;
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${c.name}  (${a.size} distinct elements)`);
  if (!ok) {
    for (const x of missing.slice(0, 5)) console.log(`   only in PHP: ${x.slice(0, 200)}`);
    for (const x of extra.slice(0, 5)) console.log(`   only in TS:  ${x.slice(0, 200)}`);
    if (missing.length > 5 || extra.length > 5) console.log(`   ... ${missing.length} / ${extra.length} differences in total`);
  }
}
console.log(failed === 0 ? '\nAll cases match.' : `\n${failed} case(s) differ.`);
process.exit(failed === 0 ? 0 : 1);
