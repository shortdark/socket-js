/**
 * Socket - takes data arrays and plots them as an SVG line or range graph,
 * with optional data points represented as dots.
 *
 * TypeScript port of the PHP library shortdark/socket v0.3.10.
 * The data shape is the same as the PHP version: newest row first, each row
 * has a `date` ("YYYY-MM-DD") and numbered columns `col1`, `col2`, ...
 *
 * @link https://github.com/shortdark/socket/
 * @author Neil Ludlow (shortdark) <neil@shortdark.net>
 * @copyright 2022 Neil Ludlow
 * @license LGPL-3.0-or-later
 * @note This program is distributed in the hope that it will be useful - WITHOUT
 * ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
 * FITNESS FOR A PARTICULAR PURPOSE.
 */

export type ColumnKey = `col${number}`;

/** A cell may be a number, a numeric string (as returned by many DB drivers), or null for a gap. */
export type CellValue = number | string | null | undefined;

/** One row of line data. Rows are ordered NEWEST FIRST, as in the PHP version. */
export type LineRow = { date: string } & Record<ColumnKey, CellValue>;

/** A dot to plot on a given date. A negative `volume` is drawn in the negative colour. */
export interface PointRow {
  date: string;
  value: number | string;
  volume?: number | string | null;
}

export type MonthFormat = 'none' | 'letter' | 'short' | 'long';

export interface SocketOptions {
  /** Width of the SVG in px. Default 1400. */
  widthOfSvg?: number;
  /** Height of the SVG in px. Default 540. */
  heightOfSvg?: number;
  /** Number of intervals on the Y axis. Default 10. */
  iterations?: number;
  /** Line colours, column 1 first. Cycles if there are more columns than colours. */
  colors?: string[];
  /** Opacity of filled ranges. Default 0.5. */
  fillOpacity?: number;
  /** Show ISO week numbers across the top (multiples of 5). Default false. */
  showWeekNumbers?: boolean;
  /** Show a faint vertical line every Friday. Default true. */
  showWeekLines?: boolean;
  /** Show the year under the months on the X axis. Default true. */
  showYearXaxis?: boolean;
  /** 'none' | 'letter' | 'short' | 'long'. Default 'short'. */
  monthFormat?: MonthFormat;
  /** Show the legend box. Default true. */
  showLegendBox?: boolean;
  /** Width of the legend box in px. Default 200. */
  legendBoxWidth?: number;
  /**
   * Opacity of the legend box background, 0-1. Default 1.
   * (The PHP version intended 0.9 but, because of a bug, drew the box 2^n times,
   * which stacked up to look solid. 1 keeps the look people are used to.)
   */
  legendOpacity?: number;
  /** Title in the legend box (upper-cased). Default 'Key'. */
  graphName?: string;
  /** Legend text per column, e.g. { col1: 'Temperature' }. Default 'Column N'. */
  legends?: Partial<Record<ColumnKey, string>>;
  /** Show the latest value after each legend entry. Default false. */
  showLastValueInLegend?: boolean;
  /** Text before the latest value in the legend, e.g. '$'. */
  legendPreValue?: string;
  /** Text after the latest value in the legend, e.g. '%'. */
  legendPostValue?: string;
  /** Optional branding text (needs brandingUrl too). */
  brandingText?: string;
  /** Optional branding link. Only http(s), mailto:, relative and #fragment links are emitted. */
  brandingUrl?: string;
  brandXFromRight?: number;
  brandYFromBottom?: number;
  /** Treat columns in pairs (1+2, 3+4, ...) as ranges and fill between them. Default false. */
  filledLines?: boolean;
  /** Axis limits at the nearest whole number instead of a multiple of 10. Default false. */
  nearestValue?: boolean;

  // ---- additions over the PHP version (all default to the PHP behaviour) ----

  /** The SVG element id. Default 'graph'. Set it if you inline several graphs in one page. */
  id?: string;
  /** Line width in px. Default 1. */
  strokeWidth?: number;
  /** Font family for all text. Default 'sans-serif'. */
  fontFamily?: string;
  /** Colour of data points. Default 'black'. */
  pointColor?: string;
  /** Colour of data points with a negative volume. Default 'red'. */
  negativePointColor?: string;
  /** Lines draw themselves in, areas and dots fade in. Respects prefers-reduced-motion. Default false. */
  animate?: boolean;
  /** Seconds for the pen to cross the whole graph when `animate` is on. Default 1.6. */
  animationDuration?: number;
  /** Add hover tooltips (SVG <title>) to every plotted value. Needs inline SVG, not <img>. Default false. */
  tooltips?: boolean;
}

const DEFAULTS: Required<SocketOptions> = {
  widthOfSvg: 1400,
  heightOfSvg: 540,
  iterations: 10,
  colors: [
    '#006400', // dark green
    '#0000CD', // medium blue
    '#FF4500', // orange red
    '#FFA500', // orange
    '#00FA9A', // medium spring green
    '#663399', // rebecca purple
    '#98FB98', // pale green
    '#000080', // navy
    '#800000', // maroon
    '#6A5ACD', // slate blue
  ],
  fillOpacity: 0.5,
  showWeekNumbers: false,
  showWeekLines: true,
  showYearXaxis: true,
  monthFormat: 'short',
  showLegendBox: true,
  legendBoxWidth: 200,
  legendOpacity: 1,
  graphName: 'Key',
  legends: {},
  showLastValueInLegend: false,
  legendPreValue: '',
  legendPostValue: '',
  brandingText: '',
  brandingUrl: '',
  brandXFromRight: 120,
  brandYFromBottom: 15,
  filledLines: false,
  nearestValue: false,
  id: 'graph',
  strokeWidth: 1,
  fontFamily: 'sans-serif',
  pointColor: 'black',
  negativePointColor: 'red',
  animate: false,
  animationDuration: 1.6,
  tooltips: false,
};

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

/** Format a number like PHP does when it echoes a float (14 significant digits, no float noise). */
function num(n: number): string {
  return String(Number(n.toPrecision(14)));
}

/** Escape text for use in XML text nodes and attribute values. */
function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Numbers and numeric strings become numbers; everything else is a gap. */
function toNum(v: CellValue): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function safeUrl(url: string): string {
  return /^(https?:\/\/|mailto:|\/|#)/i.test(url.trim()) ? esc(url.trim()) : '';
}

interface Ymd {
  y: number;
  m: number;
  d: number;
}

/** Reads "YYYY-MM-DD" (any separator, anything after the day is ignored). */
function parseYmd(s: string): Ymd | null {
  const m = /^(\d{4})\D(\d{2})\D(\d{2})/.exec(s);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return { y, m: mo, d };
}

/** 0 = Sunday ... 6 = Saturday (same as PHP date('w')). */
function dayOfWeek({ y, m, d }: Ymd): number {
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** ISO-8601 week number (same as PHP date('W')). */
export function isoWeek({ y, m, d }: Ymd): number {
  const target = new Date(Date.UTC(y, m - 1, d));
  const dayNr = (target.getUTCDay() + 6) % 7; // Monday = 0
  target.setUTCDate(target.getUTCDate() - dayNr + 3); // the Thursday of this week
  const thursday = target.valueOf();
  target.setUTCMonth(0, 1);
  if (target.getUTCDay() !== 4) {
    target.setUTCMonth(0, 1 + ((4 - target.getUTCDay() + 7) % 7));
  }
  return 1 + Math.ceil((thursday - target.valueOf()) / 604_800_000);
}

function countColumns(lines: LineRow[]): number {
  let max = 0;
  for (const row of lines) {
    for (const key of Object.keys(row)) {
      const m = /^col(\d+)$/.exec(key);
      if (m) max = Math.max(max, Number(m[1]));
    }
  }
  return max;
}

/**
 * Works out the Y-axis limits using the same rules as the PHP version:
 *  - small positive data (max < 3): multiples of 0.2
 *  - otherwise whole numbers, widened to multiples of 10 unless `nearestValue`
 */
function axisLimits(
  lines: LineRow[],
  points: PointRow[],
  colCount: number,
  o: Required<SocketOptions>,
): { min: number; max: number } {
  let lo = Infinity;
  let hi = -Infinity;
  const see = (v: number | null): void => {
    if (v === null) return;
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  };
  for (const row of lines) {
    for (let n = 1; n <= colCount; n++) see(toNum(row[`col${n}` as ColumnKey]));
  }
  for (const p of points) see(toNum(p.value));
  if (lo === Infinity) throw new RangeError('Socket found no numeric values to plot');

  let min: number;
  let max: number;
  if (hi < 3 && lo > 0) {
    // Work in whole tenths so we don't pick up floating point noise (0.7 + 0.1 = 0.7999...)
    const tenths = (x: number): number => Math.round(Number((x * 10).toPrecision(12)));
    let maxT = tenths(hi);
    let minT = tenths(lo);
    if (hi > maxT / 10) maxT += 1; // make sure max isn't rounded down
    if (lo < minT / 10) minT -= 1; // make sure min isn't rounded up
    if (maxT % 2 !== 0) maxT += 1; // multiples of 0.2
    if (minT % 2 !== 0) minT -= 1;
    max = maxT / 10;
    min = minT / 10;
  } else {
    max = Math.ceil(hi);
    if (!o.nearestValue && max > 8) max = Math.ceil(max / 10) * 10;
    min = Math.floor(lo);
    if (!o.nearestValue && (min > 10 || max > 10)) min = Math.floor(min / 10) * 10;
  }
  if (max <= min) max = min + 1; // completely flat data would otherwise divide by zero
  return { min, max };
}

/**
 * The "pen" animation. Lines are drawn left to right (paths are written oldest-first when animating),
 * each segment starting when the pen reaches it; ranges are wiped in left to right; dots pop in as the
 * pen passes them. The hidden start state lives in the keyframes, so a renderer that ignores
 * animation still shows the finished graph.
 */
const animationCss = (secs: number): string =>
  '@media (prefers-reduced-motion:no-preference){' +
  `.sk-line{animation:sk-draw ${num(secs)}s linear both}` +
  `.sk-area{animation:sk-wipe ${num(secs)}s linear both}` +
  '.sk-pt{animation:sk-fade .25s ease-out both}' +
  '@keyframes sk-draw{from{stroke-dasharray:1;stroke-dashoffset:1}to{stroke-dasharray:1;stroke-dashoffset:0}}' +
  '@keyframes sk-wipe{from{clip-path:inset(0 100% 0 0)}to{clip-path:inset(0 0 0 0)}}' +
  '@keyframes sk-fade{from{opacity:0}}' +
  '}';

const TOOLTIP_CSS = '.sk-hit{cursor:pointer}.sk-hit:hover{fill-opacity:.35}';

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

function render(lines: LineRow[], points: PointRow[], o: Required<SocketOptions>): string {
  if (!Array.isArray(lines) || lines.length < 2) {
    throw new RangeError('Socket needs at least two rows of line data');
  }
  const colCount = countColumns(lines);
  if (colCount < 1) throw new RangeError('Socket needs at least one "colN" column');
  if (!(o.iterations >= 1)) throw new RangeError('iterations must be at least 1');

  const nDays = lines.length;
  const endX = o.widthOfSvg - 30;
  const endY = o.heightOfSvg - 30;
  const widthG = o.widthOfSvg - 40;
  const heightG = o.heightOfSvg - 40;
  const { min, max } = axisLimits(lines, points, colCount, o);
  const ppuX = widthG / (nDays - 1);
  const ppuY = heightG / (max - min);

  // Row 0 is the newest and sits on the right-hand edge.
  const xAt = (i: number): number => endX - i * ppuX;
  const yAt = (v: number): number => endY - (v - min) * ppuY;
  const colorOf = (n: number): string => o.colors[(n - 1) % o.colors.length] ?? 'black';
  const legendOf = (n: number): string => o.legends[`col${n}` as ColumnKey] || `Column ${n}`;
  const cell = (row: LineRow, n: number): number | null => toNum(row[`col${n}` as ColumnKey]);
  const font = esc(o.fontFamily);
  const text = (x: number, y: number, size: number, body: string, extra = ''): string =>
    `<text x="${num(x)}" y="${num(y)}" font-family="${font}" font-size="${size}px" fill="black"${extra}>${body}</text>`;
  const sw = o.strokeWidth !== 1 ? ` stroke-width="${num(o.strokeWidth)}"` : '';

  const out: string[] = [];

  // --- SVG root and frame -------------------------------------------------
  const label = o.graphName && o.graphName !== 'Key' ? o.graphName : 'Graph';
  out.push(
    `<svg id="${esc(o.id)}" width="${o.widthOfSvg}px" height="${o.heightOfSvg}px" ` +
      `viewBox="0 0 ${o.widthOfSvg} ${o.heightOfSvg}" version="1.1" ` +
      `xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" ` +
      `role="img" aria-label="${esc(label)}">`,
  );
  const css = (o.animate ? animationCss(o.animationDuration) : '') + (o.tooltips ? TOOLTIP_CSS : '');
  if (css) out.push(`<style>${css}</style>`);
  out.push(`<path stroke="black" stroke-width="0.4" d="M10 10 v ${heightG}"/>`);
  out.push(`<path stroke="black" stroke-width="0.4" d="M${endX} 10 v ${heightG}"/>`);
  out.push(`<path stroke="black" stroke-width="0.4" d="M10 ${endY} h ${widthG}"/>`);

  // --- Y axis ---------------------------------------------------------------
  const step = (max - min) / o.iterations;
  for (let i = 0; i <= o.iterations; i++) {
    const y = endY - (i * heightG) / o.iterations;
    const label = num(min + i * step);
    out.push(text(1, y, 12, label));
    out.push(text(widthG, y, 12, label));
    out.push(`<path stroke="black" stroke-width="0.2" d="M10 ${num(y)} h ${widthG}"/>`);
  }
  if (min < 0 && max > 0) {
    // The PHP version always draws this heavier zero line when the data crosses zero.
    out.push(`<path stroke="black" stroke-width="0.4" d="M10 ${num(endY + min * ppuY)} h ${widthG}"/>`);
  }

  // --- Lines or filled ranges -----------------------------------------------
  const linePaths = (n: number): void => {
    const color = colorOf(n);
    // Row 0 (newest) is on the right, so g counts right to left.
    const segments: Array<{ pts: string[]; xRight: number; xLeft: number }> = [];
    let current: { pts: string[]; xRight: number; xLeft: number } | null = null;
    for (let g = 0; g < nDays; g++) {
      const v = cell(lines[g]!, n);
      if (v === null) {
        current = null; // a gap breaks the line
        continue;
      }
      const x = xAt(g);
      if (!current) {
        current = { pts: [], xRight: x, xLeft: x };
        segments.push(current);
      }
      current.pts.push(`${num(x)} ${num(yAt(v))}`);
      current.xLeft = x;
    }
    for (const seg of segments) {
      // When animating, write the path oldest-first so it is drawn from the left like a pen.
      const pts = o.animate ? [...seg.pts].reverse() : seg.pts;
      const anim = o.animate
        ? ` class="sk-line" pathLength="1" style="animation-delay:${num((o.animationDuration * (seg.xLeft - 10)) / widthG)}s;` +
          `animation-duration:${num(Math.max((o.animationDuration * (seg.xRight - seg.xLeft)) / widthG, 0.001))}s"`
        : '';
      out.push(
        `<path d="M${pts.join(' L')}"${anim} stroke-linejoin="round" stroke="${esc(color)}"${sw} fill="none"/>`,
      );
    }
  };

  if (!o.filledLines) {
    for (let n = 1; n <= colCount; n++) linePaths(n);
  } else {
    for (let n = 1; n <= colCount; n += 2) {
      if (n + 1 > colCount) {
        linePaths(n); // an unpaired last column is drawn as a plain line
        continue;
      }
      // Forward along column n, back along column n+1, so the polygon closes around the range.
      const pts: string[] = [];
      for (let g = 0; g < nDays; g++) {
        const v = cell(lines[g]!, n);
        if (v !== null) pts.push(`${num(xAt(g))},${num(yAt(v))}`);
      }
      for (let g = nDays - 1; g >= 0; g--) {
        const v = cell(lines[g]!, n + 1);
        if (v !== null) pts.push(`${num(xAt(g))},${num(yAt(v))}`);
      }
      if (pts.length === 0) continue;
      const color = esc(colorOf(n + 1));
      const anim = o.animate ? ' class="sk-area"' : '';
      out.push(
        `<polygon points="${pts.join(' ')}"${anim} fill="${color}" stroke="${color}" opacity="${num(o.fillOpacity)}" />`,
      );
    }
  }

  // --- Data points ------------------------------------------------------------
  if (points.length > 0) {
    const byDate = new Map<string, PointRow[]>();
    for (const p of points) {
      const list = byDate.get(String(p.date));
      if (list) list.push(p);
      else byDate.set(String(p.date), [p]);
    }
    for (let d = nDays - 1; d >= 0; d--) {
      const list = byDate.get(String(lines[d]!.date));
      if (!list) continue;
      const x = xAt(d);
      for (const p of list) {
        const v = toNum(p.value);
        if (v === null) continue;
        const vol = toNum(p.volume);
        const color = vol !== null && vol < 0 ? o.negativePointColor : o.pointColor;
        const anim = o.animate
          ? ` class="sk-pt" style="animation-delay:${num((o.animationDuration * (x - 10)) / widthG)}s"`
          : '';
        const tip = o.tooltips ? `<title>${esc(String(p.date))}: ${num(v)}</title>` : '';
        out.push(
          `<circle cx="${num(x)}" cy="${num(yAt(v))}" r="3"${anim} fill="${esc(color)}">${tip}</circle>`,
        );
      }
    }
  }

  // --- Week lines, month lines and labels, years -------------------------------
  if (lines[nDays - 1]!.date) {
    if (o.showWeekNumbers && o.showWeekLines) {
      out.push(text(widthG / 2 - 20, 30, 12, 'Week Numbers'));
    }
    let currentMonth = 0;
    let currentYear = 0;
    const monthFormat = o.monthFormat.toLowerCase();
    for (let d = nDays - 1; d >= 0; d--) {
      const ymd = parseYmd(String(lines[d]!.date));
      if (!ymd) continue;
      const x = xAt(d);

      if (o.showWeekLines && dayOfWeek(ymd) === 5) {
        out.push(`<path stroke="green" stroke-width="0.2" d="M${num(x)} 10 v ${heightG}"/>`);
        const week = isoWeek(ymd);
        if (week % 5 === 0 && o.showWeekNumbers) out.push(text(x, 50, 12, String(week)));
      }

      if (currentMonth !== ymd.m) {
        let words = '';
        if (monthFormat !== 'none') {
          words = MONTHS[ymd.m - 1]!;
          if (monthFormat === 'letter') words = words.charAt(0);
          else if (monthFormat === 'short') words = words.slice(0, 3);
        }
        if (d !== nDays - 1) {
          out.push(`<path stroke="black" stroke-width="0.4" d="M${num(x)} 10 v ${heightG}"/>`);
        }
        out.push(text(x, heightG + 20, 12, words));
        currentMonth = ymd.m;
      }

      if (currentYear !== ymd.y) {
        if (o.showYearXaxis) out.push(text(x, heightG + 35, 12, String(ymd.y)));
        currentYear = ymd.y;
      }
    }
  }

  // --- Hover targets ------------------------------------------------------------
  if (o.tooltips) {
    for (let n = 1; n <= colCount; n++) {
      const color = esc(colorOf(n));
      for (let g = 0; g < nDays; g++) {
        const v = cell(lines[g]!, n);
        if (v === null) continue;
        out.push(
          `<circle cx="${num(xAt(g))}" cy="${num(yAt(v))}" r="6" class="sk-hit" fill="${color}" fill-opacity="0">` +
            `<title>${esc(String(lines[g]!.date))} - ${esc(legendOf(n))}: ${num(v)}</title></circle>`,
        );
      }
    }
  }

  // --- Legend box -----------------------------------------------------------------
  if (o.showLegendBox) {
    // In range mode each pair of columns is one entry, labelled by the second column.
    const entries: number[] = [];
    if (!o.filledLines) {
      for (let n = 1; n <= colCount; n++) entries.push(n);
    } else {
      for (let n = 1; n <= colCount; n += 2) entries.push(n + 1 <= colCount ? n + 1 : n);
    }
    const vertical = 45 + 30 * entries.length;
    const w = o.legendBoxWidth;
    out.push(
      `<path fill-opacity="${num(o.legendOpacity)}" d="M20 12 v${vertical} h${w} v-${vertical} h-${w}" fill="white"></path>`,
    );
    out.push(text(50, 40, 16, esc(o.graphName.toUpperCase()), ' text-decoration="underline"'));
    entries.forEach((n, idx) => {
      const p = idx + 1;
      let lastValue = '';
      const raw = lines[0]![`col${n}` as ColumnKey];
      if (o.showLastValueInLegend && toNum(raw) !== null) {
        const shown = typeof raw === 'number' ? num(raw) : String(raw);
        lastValue = `${o.legendPreValue}${shown}${o.legendPostValue}`;
      }
      out.push(
        `<path d="M30 ${25 + 30 * p} L40 ${45 + 30 * p}" stroke-linejoin="round" stroke="${esc(colorOf(n))}" fill="none"/>`,
      );
      out.push(text(50, 40 + 30 * p, 16, esc(`${legendOf(n)} ${lastValue}`.trim())));
    });
  }

  // --- Branding ---------------------------------------------------------------------
  const url = safeUrl(o.brandingUrl);
  if (o.brandingText !== '' && url !== '') {
    const t = esc(o.brandingText);
    out.push(
      `<a href="${url}" xlink:href="${url}" xlink:title="${t}">` +
        `<text x="${num(endX - o.brandXFromRight)}" y="${num(endY - o.brandYFromBottom)}" ` +
        `font-family="${font}" font-size="16px" fill="black">${t}</text></a>`,
    );
  }

  out.push('</svg>');
  return out.join('');
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export class Socket {
  readonly options: Required<SocketOptions>;

  constructor(options: SocketOptions = {}) {
    for (const key of Object.keys(options)) {
      if (!(key in DEFAULTS)) throw new TypeError(`Socket: unknown option "${key}"`);
    }
    const defined = Object.fromEntries(
      Object.entries(options).filter(([, v]) => v !== undefined),
    ) as SocketOptions;
    this.options = { ...DEFAULTS, ...defined };
  }

  /** Returns the graph as an SVG string. */
  drawSvg(lines: LineRow[], points: PointRow[] = []): string {
    return render(lines, points, this.options);
  }
}

/** Shortcut: `drawSvg(lines, points, options)`. */
export function drawSvg(
  lines: LineRow[],
  points: PointRow[] = [],
  options: SocketOptions = {},
): string {
  return new Socket(options).drawSvg(lines, points);
}
