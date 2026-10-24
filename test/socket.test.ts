import { describe, expect, it } from 'vitest';
import { DOMParser } from '@xmldom/xmldom';
import { Socket, drawSvg, isoWeek, type LineRow } from '../src/index.js';

/** Newest-first rows ending on 2026-10-20. */
function rows(values: Array<Array<number | string | null>>): LineRow[] {
  const end = Date.UTC(2026, 9, 20);
  return values.map((cols, i) => {
    const row: Record<string, unknown> = { date: new Date(end - i * 86_400_000).toISOString().slice(0, 10) };
    cols.forEach((v, c) => {
      row[`col${c + 1}`] = v;
    });
    return row as LineRow;
  });
}

function parse(svg: string): Document {
  const errors: string[] = [];
  const doc = new DOMParser({
    onError: (level, msg) => {
      if (level !== 'warning') errors.push(msg);
    },
  }).parseFromString(svg, 'image/svg+xml');
  if (errors.length) throw new Error(`Not well-formed XML: ${errors.join('; ')}`);
  return doc as unknown as Document;
}

const count = (svg: string, needle: string): number => svg.split(needle).length - 1;

describe('output', () => {
  it('is well-formed standalone XML (xlink namespace declared)', () => {
    const svg = drawSvg(rows([[1], [2], [3], [2]]), [], { brandingText: 'Me', brandingUrl: 'https://example.com' });
    const doc = parse(svg);
    expect(doc.documentElement.nodeName).toBe('svg');
    expect(svg).toContain('viewBox="0 0 1400 540"');
  });

  it('draws the legend once per entry, not once per cumulative copy', () => {
    const svg = drawSvg(rows([[1, 2, 3, 4], [2, 3, 4, 5], [3, 4, 5, 6]]));
    // The PHP version doubled the legend for every column: 4 columns gave 16 copies.
    expect(count(svg, '<path fill-opacity="1"')).toBe(1);
    expect(count(svg, '>Column 1<')).toBe(1);
    expect(drawSvg(rows([[1], [2]]), [], { legendOpacity: 0.9 })).toContain('<path fill-opacity="0.9"');
    expect(count(svg, '>Column 4<')).toBe(1);
  });

  it('class and function APIs give the same result', () => {
    const data = rows([[5, 7], [6, 8], [7, 9]]);
    expect(new Socket({ graphName: 'X' }).drawSvg(data)).toBe(drawSvg(data, [], { graphName: 'X' }));
  });
});

describe('data handling', () => {
  it('accepts numeric strings (as returned by DB drivers)', () => {
    const a = drawSvg(rows([[10], [20], [15]]));
    const b = drawSvg(rows([['10'], ['20.0'], ['15']]));
    expect(b).toBe(a);
  });

  it('breaks a line at gaps and keeps working when the newest value is missing', () => {
    const svg = drawSvg(rows([[null], [5], [6], [null], [8], [9]]), [], { showLegendBox: false });
    const linePaths = svg.match(/<path d="M[^"]*" stroke-linejoin/g) ?? [];
    expect(linePaths).toHaveLength(2);
  });

  it('does not crash on perfectly flat data', () => {
    expect(() => drawSvg(rows([[5], [5], [5]]))).not.toThrow();
  });

  it('rejects data it cannot plot', () => {
    expect(() => drawSvg(rows([[1]]))).toThrow(RangeError);
    expect(() => drawSvg(rows([[null], [null]]))).toThrow(RangeError);
    expect(() => drawSvg([{ date: '2026-01-01' } as LineRow, { date: '2026-01-02' } as LineRow])).toThrow(RangeError);
  });

  it('rejects unknown option names instead of ignoring them', () => {
    // @ts-expect-error deliberately wrong
    expect(() => new Socket({ showYearAxis: false })).toThrow(/unknown option/);
  });
});

describe('axis', () => {
  const labels = (svg: string): number[] =>
    [...svg.matchAll(/<text x="1" y="[^"]*"[^>]*>([^<]*)<\/text>/g)].map((m) => Number(m[1]));

  it('widens to multiples of 10', () => {
    const l = labels(drawSvg(rows([[12], [87], [40]])));
    expect(l[0]).toBe(10);
    expect(l.at(-1)).toBe(90);
  });

  it('uses multiples of 0.2 for small positive data and shows no floating point noise', () => {
    const l = labels(drawSvg(rows([[0.31], [0.78], [0.5]])));
    expect(l[0]).toBe(0.2);
    expect(l.at(-1)).toBe(0.8);
    for (const v of l) expect(String(v).length).toBeLessThan(8);
  });

  it('keeps small-value axes on multiples of 0.2 (the PHP version drifted to 0.1 here)', () => {
    // 0.26 -> 0.3 -> 0.2. In PHP, 0.3 - 0.1 = 0.19999999999999998 is judged "odd" and lowered again to 0.1.
    const l = labels(drawSvg(rows([[2.49], [0.26], [1.42], [1.72]])));
    expect(l[0]).toBe(0.2);
    expect(l.at(-1)).toBe(2.6);
  });

  it('nearestValue keeps whole-number limits', () => {
    const l = labels(drawSvg(rows([[47.3], [52.9]]), [], { nearestValue: true }));
    expect(l[0]).toBe(47);
    expect(l.at(-1)).toBe(53);
  });

  it('draws a heavier zero line when the data crosses zero', () => {
    const crossing = drawSvg(rows([[-5], [8], [3]]));
    const positive = drawSvg(rows([[5], [8], [3]]));
    expect(count(crossing, 'stroke-width="0.4" d="M10 ')).toBe(count(positive, 'stroke-width="0.4" d="M10 ') + 1);
  });
});

describe('range (filled) mode', () => {
  it('makes one polygon per pair and leaves no stray text for an odd column count', () => {
    const svg = drawSvg(rows([[1, 3, 5], [2, 4, 6], [3, 5, 7]]), [], { filledLines: true });
    expect(count(svg, '<polygon')).toBe(1);
    parse(svg); // the PHP version emitted unterminated point lists here
    // the unpaired column 3 becomes a plain line
    expect(svg).toMatch(/<path d="M[^"]*" stroke-linejoin="round" stroke="#FF4500"/);
  });
});

describe('dates', () => {
  it('matches known ISO week numbers', () => {
    expect(isoWeek({ y: 2020, m: 12, d: 31 })).toBe(53);
    expect(isoWeek({ y: 2021, m: 1, d: 3 })).toBe(53);
    expect(isoWeek({ y: 2021, m: 1, d: 4 })).toBe(1);
    expect(isoWeek({ y: 2024, m: 12, d: 30 })).toBe(1);
    expect(isoWeek({ y: 2026, m: 1, d: 1 })).toBe(1);
    expect(isoWeek({ y: 2026, m: 10, d: 23 })).toBe(43);
  });

  it('labels months and years once each', () => {
    const data = Array.from({ length: 120 }, (_, i) => [i % 10]);
    const svg = drawSvg(rows(data), [], { monthFormat: 'short' });
    expect(count(svg, '>2026<')).toBe(1);
    expect(count(svg, '>Oct<')).toBe(1);
  });
});

describe('safety', () => {
  it('escapes text coming from options', () => {
    const svg = drawSvg(rows([[1], [2]]), [], {
      graphName: '<script>alert(1)</script>',
      legends: { col1: 'a & b "c"' },
      brandingText: '<b>x</b>',
      brandingUrl: 'https://example.com/?a=1&b=2',
    });
    parse(svg);
    expect(svg).not.toContain('<script>');
    expect(svg).toContain('&lt;SCRIPT&gt;');
    expect(svg).toContain('a &amp; b &quot;c&quot;');
  });

  it('drops branding links with unsafe schemes', () => {
    const svg = drawSvg(rows([[1], [2]]), [], { brandingText: 'x', brandingUrl: 'javascript:alert(1)' });
    expect(svg).not.toContain('javascript:');
    expect(svg).not.toContain('<a ');
  });
});

describe('opt-in extras', () => {
  const data = rows([[5, 9], [6, 8], [7, 7], [6, 8]]);

  it('adds nothing when switched off', () => {
    const svg = drawSvg(data);
    expect(svg).not.toContain('<style>');
    expect(svg).not.toContain('sk-');
    expect(svg).not.toContain('<title>');
  });

  it('animate adds reduced-motion-safe CSS and classes, and stays well-formed', () => {
    const svg = drawSvg(data, [{ date: data[1]!.date, value: 6 }], { animate: true });
    parse(svg);
    expect(svg).toContain('prefers-reduced-motion:no-preference');
    expect(svg).toContain('class="sk-line" pathLength="1"');
    expect(svg).toContain('class="sk-pt"');
  });

  it('animate draws like a pen: paths start at the left, later segments start later', () => {
    const gappy = rows([[5], [6], [null], [8], [9], [7]]);
    const svg = drawSvg(gappy, [], { animate: true, showLegendBox: false, animationDuration: 2 });
    const paths = [...svg.matchAll(/<path d="M([\d.-]+) [^"]*" class="sk-line"[^>]*animation-delay:([\d.]+)s/g)];
    expect(paths).toHaveLength(2);
    // Document order is newest segment first; the oldest (leftmost) must start at x=10 with no delay.
    const left = paths.find((p) => Number(p[1]) === 10)!;
    expect(Number(left[2])).toBe(0);
    const right = paths.find((p) => Number(p[1]) !== 10)!;
    expect(Number(right[2])).toBeGreaterThan(0);
    expect(Number(right[2])).toBeLessThanOrEqual(2);
  });

  it('tooltips add a title to every plotted value', () => {
    const svg = drawSvg(data, [], { tooltips: true, legends: { col1: 'Low', col2: 'High' } });
    parse(svg);
    expect(count(svg, '<title>')).toBe(8);
    expect(svg).toContain('Low: 5');
    expect(svg).toContain('High: 9');
  });

  it('several graphs on one page can use different ids', () => {
    expect(drawSvg(data, [], { id: 'temp' })).toContain('<svg id="temp"');
  });
});
