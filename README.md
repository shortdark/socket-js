# @shortdark/socket

Plot data arrays as an SVG line or range graph, with optional dots.
A TypeScript port of [shortdark/socket](https://github.com/shortdark/socket/) (PHP, v0.3.10).
No runtime dependencies. Works in Node and the browser, and returns a plain SVG string.

> The package name and version are placeholders. Rename as you like in `package.json`.

## Usage

```ts
import { drawSvg } from '@shortdark/socket';

// Newest row first. `date` is "YYYY-MM-DD"; columns are col1, col2, ...
const lines = [
  { date: '2026-10-20', col1: 4.2, col2: 13.2 },
  { date: '2026-10-19', col1: 5.1, col2: 12.4 },
  { date: '2026-10-18', col1: null, col2: 11.8 }, // null = gap in the line
  // ...
];

// Optional dots: a negative volume is drawn in the negative colour (red).
const points = [{ date: '2026-10-19', value: 5.0, volume: -300 }];

const svg = drawSvg(lines, points, {
  graphName: 'Temperature',
  legends: { col1: 'Min', col2: 'Max' },
  showLastValueInLegend: true,
  legendPostValue: ' C',
});
```

Return it from a NestJS controller with `Content-Type: image/svg+xml`, or inline it in a page.
Cells can be numbers or numeric strings (so `numeric` columns from Postgres drivers work as they are).

There is also a class form, `new Socket(options).drawSvg(lines, points)`.

## Options

Every PHP property maps mechanically from `snake_case` to `camelCase`
(`show_year_xaxis` becomes `showYearXaxis`), and the defaults are the same.
Unknown option names throw, so a typo can't be silently ignored.

`widthOfSvg`, `heightOfSvg`, `iterations`, `colors` (now an array), `fillOpacity`, `showWeekNumbers`,
`showWeekLines`, `showYearXaxis`, `monthFormat`, `showLegendBox`, `legendBoxWidth`, `graphName`, `legends`,
`showLastValueInLegend`, `legendPreValue`, `legendPostValue`, `brandingText`, `brandingUrl`,
`brandXFromRight`, `brandYFromBottom`, `filledLines`, `nearestValue`

Additions (all off or equal to the PHP behaviour by default):

| Option | Default | What it does |
|---|---|---|
| `id` | `'graph'` | SVG element id (set it when inlining several graphs in one page) |
| `strokeWidth` | `1` | Line width |
| `fontFamily` | `'sans-serif'` | Font for all text |
| `pointColor` / `negativePointColor` | `'black'` / `'red'` | Dot colours |
| `legendOpacity` | `1` | Legend box background opacity |
| `animate` | `false` | Pen effect: lines are drawn left to right (oldest first), ranges wipe in from the left, dots appear as the pen reaches them. Disabled for `prefers-reduced-motion` |
| `animationDuration` | `1.6` | Seconds for the pen to cross the whole graph |
| `tooltips` | `false` | Hover tooltips (`<title>`) on every plotted value |

`animate` and `tooltips` need the SVG inlined in the page (or opened on its own).
Browsers don't run them inside an `<img>` tag.

## Differences from the PHP version

The output is the same graph. A comparison against the original PHP on 19 datasets
(`npm run parity`) matches element for element, apart from these deliberate fixes:

- **Legend duplication.** The PHP legend code appended the whole graph so far to itself for each column,
  so 4 columns produced 16 copies of the legend box. The port draws it once (and at full opacity, which is
  what the stacked copies looked like).
- **Axis start on small values.** For data under 3, the PHP gave axes starting at 0.1 or 1.1 in about 2% of
  random datasets because `0.3 - 0.1` is `0.19999999999999998` in floating point. The port works in whole
  tenths and always lands on multiples of 0.2, as the code comments describe.
- **Odd number of columns in range mode.** The PHP emitted a broken point list for the last unpaired column.
  The port draws it as a normal line.
- **Last value in the legend** is shown for a value of 0 (PHP's `empty()` hid it) and the trailing space is gone.
- **Valid standalone SVG.** The `xlink` namespace is declared (branding links broke when the SVG was opened as a
  file), a `viewBox` is added so it can be scaled with CSS, and `role`/`aria-label` are set.
- **Escaping.** Legend, title and branding text are XML-escaped; branding links with unsafe schemes are dropped.
- **No crashes** on flat data (all values equal) or when the newest value is missing. Fewer than two rows throws a `RangeError`.

## Development

```bash
npm install
npm test            # unit tests
npm run parity      # compares against the original PHP (needs php on the PATH)
node parity/axis-fuzz.mjs 600   # random datasets, axis limits only
npm run samples     # writes example SVGs to examples/out/
```

`parity/php-original/` holds the original PHP classes, unmodified, used only for the comparison.

## Licence

The PHP library was published under the GNU Lesser General Public License; `package.json` says
`LGPL-3.0-or-later` to match. It's your code, so change it if you'd prefer something else.
