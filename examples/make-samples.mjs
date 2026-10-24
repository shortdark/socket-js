// Generates a few sample graphs into examples/out/. Run with: npm run samples
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { drawSvg } from '../dist/index.js';

const out = join(dirname(fileURLToPath(import.meta.url)), 'out');
mkdirSync(out, { recursive: true });

// Newest first, like the PHP version.
function days(n, end = Date.UTC(2026, 9, 20)) {
  return Array.from({ length: n }, (_, i) => new Date(end - i * 86_400_000).toISOString().slice(0, 10));
}

// Daily min / max temperature for ~10 months, with a few missing readings.
const dates = days(300);
const temps = dates.map((date, i) => {
  const season = Math.cos(((300 - i) / 365) * 2 * Math.PI + 2.6);
  const base = 9 + season * -9;
  const noise = Math.sin(i * 1.7) * 2.2;
  const row = { date, col1: Number((base - 4 + noise).toFixed(1)), col2: Number((base + 5 + noise).toFixed(1)) };
  if (i % 41 === 40) {
    row.col1 = null;
    row.col2 = null;
  }
  return row;
});

writeFileSync(
  join(out, 'temperature-lines.svg'),
  drawSvg(temps, [], {
    graphName: 'Temperature',
    legends: { col1: 'Min', col2: 'Max' },
    showLastValueInLegend: true,
    legendPostValue: ' C',
    brandingText: 'Shortdark',
    brandingUrl: 'https://shortdark.co.uk',
  }),
);

writeFileSync(
  join(out, 'temperature-range.svg'),
  drawSvg(temps, [], {
    filledLines: true,
    fillOpacity: 0.35,
    graphName: 'Temperature range',
    legends: { col2: 'Min to max' },
    colors: ['#1d6fb8', '#1d6fb8'],
  }),
);

// Price line with buy/sell dots (negative volume = sell = red).
const priceDates = days(180);
const prices = priceDates.map((date, i) => ({
  date,
  col1: Number((100 + Math.sin(i / 11) * 18 + (180 - i) * 0.15).toFixed(2)),
}));
const dots = priceDates
  .map((date, i) => ({ date, i }))
  .filter(({ i }) => i % 17 === 3)
  .map(({ date, i }, n) => ({ date, value: prices[i].col1, volume: n % 2 ? -500 : 800 }));

writeFileSync(
  join(out, 'price-with-points.svg'),
  drawSvg(prices, dots, { graphName: 'Price', legends: { col1: 'Close' }, showLastValueInLegend: true, legendPreValue: '$' }),
);

// The "flashy" version: animation + hover tooltips (open in a browser, inline or on its own).
writeFileSync(
  join(out, 'temperature-animated.svg'),
  drawSvg(temps, [], {
    animate: true,
    tooltips: true,
    strokeWidth: 2,
    graphName: 'Temperature',
    legends: { col1: 'Min', col2: 'Max' },
    colors: ['#2a7de1', '#e8590c'],
  }),
);

console.log('wrote', out);
