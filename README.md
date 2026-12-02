# @shortdark/socket

Plot data arrays as an SVG line or range graph, with optional dots.

- No runtime dependencies
- Works in Node and the browser
- Returns a plain SVG string

## Install

```bash
npm install @shortdark/socket
```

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

// Optional dots: a negative volume is drawn in the negative colour (red by default).
const points = [{ date: '2026-10-19', value: 5.0, volume: -300 }];

const svg = drawSvg(lines, points, {
  graphName: 'Temperature',
  legends: { col1: 'Min', col2: 'Max' },
  showLastValueInLegend: true,
  legendPostValue: ' C',
});
```

You can serve the result with `Content-Type: image/svg+xml` or inline it in a page.

Cells can be numbers or numeric strings, so `numeric` columns from Postgres drivers work as they are.
`null`, `undefined` and non-numeric values leave a gap.

There is also a class form:

```ts
import { Socket } from '@shortdark/socket';

const graph = new Socket({ graphName: 'Temperature' });
const svg = graph.drawSvg(lines, points);
```

### Range graphs

Set `filledLines: true` to treat columns in pairs (`col1` + `col2`, `col3` + `col4`, ...) and fill the area
between them. Each pair gets one legend entry, labelled by its second column. If there is an odd number of
columns, the last one is drawn as a normal line.

## Options

All options are optional. Unknown option names throw a `TypeError`, so a typo can't be silently ignored.

| Option | Default | What it does |
|---|---|---|
| `widthOfSvg` | `1400` | Width of the SVG in px |
| `heightOfSvg` | `540` | Height of the SVG in px |
| `iterations` | `10` | Number of intervals on the Y axis |
| `colors` | 10 colours | Line colours, column 1 first. Cycles if there are more columns than colours |
| `strokeWidth` | `1` | Line width in px |
| `fillOpacity` | `0.5` | Opacity of filled ranges |
| `filledLines` | `false` | Draw pairs of columns as filled ranges (see above) |
| `nearestValue` | `false` | Axis limits at the nearest whole number instead of a multiple of 10 |
| `showWeekLines` | `true` | Faint vertical line every Friday |
| `showWeekNumbers` | `false` | ISO week numbers across the top (multiples of 5) |
| `showYearXaxis` | `true` | Year under the months on the X axis |
| `monthFormat` | `'short'` | `'none'`, `'letter'`, `'short'` or `'long'` |
| `showLegendBox` | `true` | Show the legend box |
| `legendBoxWidth` | `200` | Width of the legend box in px |
| `legendOpacity` | `1` | Opacity of the legend box background |
| `graphName` | `'Key'` | Title in the legend box (shown upper-cased), also used as the SVG's `aria-label` |
| `legends` | `{}` | Legend text per column, e.g. `{ col1: 'Temperature' }`. Defaults to `Column N` |
| `showLastValueInLegend` | `false` | Show the latest value after each legend entry |
| `legendPreValue` | `''` | Text before the latest value, e.g. `'$'` |
| `legendPostValue` | `''` | Text after the latest value, e.g. `'%'` |
| `pointColor` | `'black'` | Colour of dots |
| `negativePointColor` | `'red'` | Colour of dots with a negative `volume` |
| `fontFamily` | `'sans-serif'` | Font for all text |
| `id` | `'graph'` | SVG element id. Set it when inlining several graphs in one page |
| `brandingText` | `''` | Optional branding link text (needs `brandingUrl` too) |
| `brandingUrl` | `''` | Branding link. Only `http(s)://`, `mailto:`, relative and `#fragment` links are used |
| `brandXFromRight` | `120` | Branding position from the right edge, in px |
| `brandYFromBottom` | `15` | Branding position from the bottom edge, in px |
| `animate` | `false` | Pen effect: lines are drawn left to right, ranges wipe in from the left, dots appear as the pen reaches them. Turned off for users with `prefers-reduced-motion` |
| `animationDuration` | `1.6` | Seconds for the pen to cross the whole graph |
| `tooltips` | `false` | Hover tooltips on every plotted value |

`animate` and `tooltips` need the SVG inlined in the page (or opened on its own).
Browsers don't run them inside an `<img>` tag.

## Y axis

The axis limits are worked out from all the line values and dots:

- Small positive data (everything between 0 and 3) uses multiples of 0.2.
- Otherwise the limits are whole numbers, widened to multiples of 10 unless `nearestValue` is set.

## Output

- A standalone, valid SVG with a `viewBox`, so it can be scaled with CSS.
- `role="img"` and an `aria-label` are set for screen readers.
- Legend, title and branding text are XML-escaped.

## Errors

`drawSvg` throws a `RangeError` if there are fewer than two rows, no `colN` columns, no numeric values,
or `iterations` is less than 1.

## Development

```bash
npm install
npm test            # unit tests
npm run samples     # writes example SVGs to examples/out/
```

## Licence

LGPL-3.0-or-later