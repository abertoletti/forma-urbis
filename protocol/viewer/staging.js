import { createConstruction } from "../../src/rendering/construction.js";

/** Limit scaffolding on large footprints to keep the selected volume usable on integrated GPUs. */
export function stageVolume(geometry, era, reducedMotion) {
  const { ring, height } = geometry;
  let bays = 0;
  for (const [i, [x, y]] of ring.entries()) {
    const [x1, y1] = ring[(i + 1) % ring.length];
    const length = Math.hypot(x1 - x, y1 - y);
    if (length >= .5) bays += Math.max(1, Math.round(length / 3.2));
  }
  const levels = Math.ceil(height / 2.2) + 2;
  if (!bays || bays * levels > 40000) return null;
  return createConstruction({
    footprints: [{ points: ring, closed: true, top: height }],
    hMin: 0,
    hMax: height,
    config: { era },
    reducedMotion,
  });
}
