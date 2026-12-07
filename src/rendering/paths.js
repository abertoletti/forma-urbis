export function ringInPoints(flat) {
  const points = [];
  for (let i = 0; i < flat.length; i += 2) points.push([flat[i], flat[i + 1]]);
  return points;
}

/** Simplify a polyline with Douglas–Peucker tolerance in metres. */
export function simplifyLine(points, tolerance) {
  if (points.length < 3) return points;
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const pier = [[0, points.length - 1]];
  while (pier.length) {
    const [i, j] = pier.pop();
    const [a, b] = [points[i], points[j]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    let max = -1;
    let index = -1;
    for (let k = i + 1; k < j; k++) {
      const d = Math.abs((b[0] - a[0]) * (a[1] - points[k][1]) - (a[0] - points[k][0]) * (b[1] - a[1])) / l;
      if (d > max) [max, index] = [d, k];
    }
    if (max > tolerance) {
      keep[index] = 1;
      pier.push([i, index], [index, j]);
    }
  }
  return points.filter((_, k) => keep[k]);
}

/** Return the distance from a point to a polyline. */
export function distancePolyline(x, y, line) {
  let d = Infinity;
  for (let i = 0; i + 1 < line.length; i++) {
    const [ax, ay] = line[i];
    const [bx, by] = line[i + 1];
    const l2 = (bx - ax) ** 2 + (by - ay) ** 2 || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / l2));
    d = Math.min(d, Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)));
  }
  return d;
}

/** Resample a polyline at equal intervals and interpolate optional values. */
export function resample(line, n, values = null) {
  const lengths = [0];
  for (let i = 1; i < line.length; i++) lengths.push(lengths[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  const total = lengths.at(-1);
  const out = [];
  let j = 1;
  for (let k = 0; k < n; k++) {
    const d = (total * k) / (n - 1);
    while (j < line.length - 1 && lengths[j] < d) j++;
    const t = (d - lengths[j - 1]) / (lengths[j] - lengths[j - 1] || 1);
    const p = [line[j - 1][0] + (line[j][0] - line[j - 1][0]) * t, line[j - 1][1] + (line[j][1] - line[j - 1][1]) * t];
    if (values) for (let q = 0; q < values[0].length; q++) p.push(values[j - 1][q] + (values[j][q] - values[j - 1][q]) * t);
    out.push(p);
  }
  return out;
}
