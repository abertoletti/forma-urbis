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
    return t.p0 + ((year - t.from) / (t.a - t.from)) * (t.p1 - t.p0);
  }

  /** Map a fractional slider position to the nearest integer year. */
  function year(pos) {
    const p = Math.min(1, Math.max(0, pos));
    const t = axisSections.find((x) => p >= x.p0 && p <= x.p1) ?? axisSections.at(-1);
    return Math.round(t.from + ((p - t.p0) / (t.p1 - t.p0)) * (t.a - t.from));
  }

  return { axisSections, from, a, position, year };
}

/** Format a historical year using the local BCE convention. */
export function formatYear(year) {
  return year < 0 ? `${-year} a.C.` : String(year);
}

const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX', 'XXI'];
export function century(year) {
  if (year <= 0) return '';
  return `${ROMAN[Math.ceil(year / 100)] ?? ''} secolo`;
}
