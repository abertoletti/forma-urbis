const hash = n => {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
};

export function insideRing(x, y, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const [xi, yi, xj, yj] = [ring[i], ring[i + 1], ring[j], ring[j + 1]];
    if (yi > y !== yj > y && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function bounds(a) {
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < a.length; i += 2) {
    box[0] = Math.min(box[0], a[i]); box[2] = Math.max(box[2], a[i]);
    box[1] = Math.min(box[1], a[i + 1]); box[3] = Math.max(box[3], a[i + 1]);
  }
  return box;
}

const snap = x => Math.round(x * 2) / 2;

export function generateVegetation(features, yearOf) {
  const trees = [], lawns = [], woods = [];
  function tree(x, y, seed) {
    const year = yearOf(x, y, seed);
    if (year == null) return;
    const large = year < 1950 ? .35 : 0;
    trees.push(x, y, year, Math.round((large + hash(seed + 1) * (1 - large)) * 100) / 100);
  }
  for (const feature of features) {
    const { id, kind, a } = feature;
    if (kind === 'tree') tree(...a, id);
    if (kind !== 'row') continue;
    for (let i = 0; i + 3 < a.length; i += 2) {
      const [ax, ay, bx, by] = a.slice(i, i + 4);
      const length = Math.hypot(bx - ax, by - ay);
      for (let d = 0; d < length; d += 9) {
        tree(snap(ax + (bx - ax) * d / length), snap(ay + (by - ay) * d / length), id * 31 + i / 2 * 7 + d);
      }
    }
  }
  for (const { id, kind, a, park } of features) {
    if (kind !== 'wood' && kind !== 'lawn') continue;
    const [west, south, east, north] = bounds(a);
    const area = (east - west) * (north - south);
    if (area < 40) continue;
    const year = yearOf((west + east) / 2, (south + north) / 2, id);
    if (year == null) continue;
    (kind === 'wood' ? woods : lawns).push({ a, year });
    if (kind !== 'wood' && (!park || area <= 4000)) continue;
    const step = kind === 'wood' ? 11 : 16;
    for (let x = west + step / 2; x < east; x += step) {
      for (let y = south + step / 2; y < north; y += step) {
        const seed = id + x * 13 + y * 7;
        const jx = x + (hash(seed) - .5) * step * .8;
        const jy = y + (hash(seed + 2) - .5) * step * .8;
        if (hash(seed + 3) < (kind === 'wood' ? .15 : .45) || !insideRing(jx, jy, a)) continue;
        const treeYear = yearOf(jx, jy, seed + 4);
        if (treeYear != null) trees.push(snap(jx), snap(jy), Math.max(year, treeYear), Math.round(hash(seed + 5) * 100) / 100);
      }
    }
  }
  return { trees, lawns, woods };
}
