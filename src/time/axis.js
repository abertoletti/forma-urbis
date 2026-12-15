import { yearFromIndex, yearIndex } from '../../protocol/engine.mjs';

/** Parse a bookmark without letting invalid numbers reach the renderer. */
export function parseYear(input, fallback, { from, a }) {
  const year = /^-?\d+$/.test(String(input)) ? Number(input) : NaN;
  if (!Number.isSafeInteger(year) || year === 0) return fallback;
  return Math.max(from, Math.min(a, year));
}

export function shiftYear(year, step) {
  return yearFromIndex(yearIndex(year) + step);
}

// Playback also projects fractional years between stops.
const continuousIndex = year => year < 0 ? year + 1 : year;

// Each segment occupies a weighted fraction of the timeline so a period can be expanded without dropping other years.

export function createAxis(segments) {
  const total = segments.reduce((s, x) => s + x.weight, 0);
  let cursor = 0;
  const axisSections = segments.map((s) => {
    const t = { ...s, p0: cursor / total, p1: (cursor + s.weight) / total };
    cursor += s.weight;
    return t;
  });
  const from = axisSections[0].from;
  const a = axisSections.at(-1).a;

  /** Map a year to its fractional slider position. */
  function position(year) {
    if (year <= from) return 0;
    if (year >= a) return 1;
    const t = axisSections.find((x) => year >= x.from && year <= x.a);
    if (!t) return 0;
    const start = yearIndex(t.from);
    const span = yearIndex(t.a) - start;
    return t.p0 + (continuousIndex(year) - start) / (span || 1) * (t.p1 - t.p0);
  }

  /** Map a fractional slider position to the nearest integer year. */
  function year(pos) {
    const p = Math.min(1, Math.max(0, pos));
    const t = axisSections.find((x) => p >= x.p0 && p <= x.p1) ?? axisSections.at(-1);
    const start = yearIndex(t.from);
    return yearFromIndex(Math.round(start + ((p - t.p0) / (t.p1 - t.p0)) * (yearIndex(t.a) - start)));
  }

  return { axisSections, from, a, position, year };
}

/** Format a historical year using the local BCE convention. */
export function formatYear(year) {
  return year < 0 ? `${-year} a.C.` : String(year);
}

const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX', 'XXI'];
export function century(year) {
  const number = Math.ceil(Math.abs(year) / 100);
  return number ? `${ROMAN[number] ?? number} secolo${year < 0 ? ' a.C.' : ''}` : '';
}
