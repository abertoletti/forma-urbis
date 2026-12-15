// The national outline uses absolute M/L/Z rings. Keep the outside edges of
// each horizontal strip so that even a label between two pins stays offshore.
export function coastBands(outline, step = 8) {
  const bands = new Map();
  let first, previous;
  for (const [, command, x, y] of outline.matchAll(/([ML])([\d.]+),([\d.]+)|(Z)/g)) {
    const point = command ? [+x, +y] : first;
    if (command === 'M') first = point;
    else {
      const low = Math.floor(Math.min(previous[1], point[1]) / step);
      const high = Math.floor(Math.max(previous[1], point[1]) / step);
      for (let i = low; i <= high; i++) {
        const band = bands.get(i) ?? { top: i * step, bottom: (i + 1) * step, left: Infinity, right: -Infinity };
        band.left = Math.min(band.left, previous[0], point[0]);
        band.right = Math.max(band.right, previous[0], point[0]);
        bands.set(i, band);
      }
    }
    previous = point;
  }
  return [...bands.values()];
}

// Try both margins, favouring the shortest leader. At high zoom or on small
// screens the legend row below the drawing is the only guaranteed clear area.
export function placeCallout(point, box, stage, obstacles) {
  const gap = 9;
  let best;
  for (const left of [gap, stage.width - box.width - gap]) {
    const right = left + box.width;
    const endX = Math.max(left, Math.min(point.x, right));
    const edges = obstacles.filter(r => left < r.right + gap && right > r.left - gap);
    for (let top = gap; top + box.height <= stage.height - gap; top += 4) {
      const bottom = top + box.height;
      if (edges.some(r => top < r.bottom + gap && bottom > r.top - gap)) continue;
      const endY = Math.max(top, Math.min(point.y, bottom));
      const distance = Math.hypot(endX - point.x, endY - point.y);
      if (!best || distance < best.distance) best = { left, top, endX, endY, distance };
    }
  }
  return best ?? { left: 0, top: stage.height + 4, endX: box.width / 2, endY: stage.height + 4, docked: true };
}
