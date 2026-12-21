/**
 * Central shape kit: the only parametric forms a city package can use for monuments.
 *
 * Each module in this folder describes one shape and must match its contract in
 * `protocol/shapes/<id>.json` (see docs/shape-kit.md). A module exports:
 * - `id`: the shape id used as `shape` in a part;
 * - `build(part)`: an array of THREE.BufferGeometry in the scene frame (x = u, y = h, z = −v);
 * - `plan(part)` (optional): the outer plan ring as [[u, v], …], used to orient facades and centre domes;
 * - `summit(part, top)` (optional): `{ u, v, top }`, a point that sets the height of nearby scaffolding;
 * - `scaffold(part, top)` (optional): a scaffolding footprint `{ points, closed, … }` for ground-level parts;
 * - `locate(part, { planPoints })` (optional): the part with relative anchors resolved against the object's plan;
 * - `surface` (optional): `'roof'` to draw the part with the object's roofing material and without edges.
 */
import * as component from './component.js';
import * as mesh from './mesh.js';
import * as profile from './profile.js';
import * as arcade from './arcade.js';
import * as apse from './apse.js';
import * as band from './band.js';
import * as colonnade from './colonnade.js';
import * as column from './column.js';
import * as cuboid from './cuboid.js';
import * as dome from './dome.js';
import * as gable from './gable.js';
import * as grandstand from './grandstand.js';
import * as horseshoe from './horseshoe.js';
import * as pinnacles from './pinnacles.js';
import * as polygon from './polygon.js';
import * as prism from './prism.js';
import * as pyramid from './pyramid.js';
import * as ribbon from './ribbon.js';

const modules = [component, mesh, profile, arcade, apse, band, colonnade, column, cuboid, dome, gable, grandstand, horseshoe, pinnacles, polygon, prism, pyramid, ribbon];

/** Shape modules keyed by shape id. */
export const builders = Object.freeze(Object.fromEntries(modules.map((m) => [m.id, m])));
export const shapeIds = Object.keys(builders).sort();

/** Return the kit module for a part, failing clearly when the shape is not in the kit. */
export function shapeOf(part) {
  const shape = Object.hasOwn(builders, part?.shape) ? builders[part.shape] : null;
  if (!shape) {
    throw new Error(`Unknown shape "${part?.shape}": parts can only use shapes from the central shape kit (${shapeIds.join(', ')}). Shapes live in src/rendering/shapes/ with contracts in protocol/shapes/; see docs/shape-kit.md to propose a new one.`);
  }
  return shape;
}

export function buildPart(part) {
  const shape = shapeOf(part);
  return shape === component ? shape.build(part, {buildPart, locateParts}) : shape.build(part);
}

/** Outer plan ring of a kit part, or null for parts without a plan outline or outside the kit. */
export function planRing(part) {
  return (Object.hasOwn(builders, part.shape) && builders[part.shape].plan?.(part)) || null;
}

export function usesRoofMaterial(part) {
  return Object.hasOwn(builders, part.shape) && builders[part.shape].surface === 'roof';
}

/** Resolve relative anchors (such as a dome at the `"centroid"`) against the plan of the whole object. */
export function locateParts(parts) {
  const planPoints = parts.flatMap((p) => planRing(p) ?? []);
  return parts.map((p) => (Object.hasOwn(builders, p.shape) && builders[p.shape].locate?.(p, { planPoints })) || p);
}

/** Extract footprint perimeters for scaffolding. */
export function scaffoldFootprints(parts, hMin) {
  const footprints = [];
  const summit = [];
  for (const p of parts ?? []) {
    if (!p.h || !Object.hasOwn(builders, p.shape)) continue;
    const shape = builders[p.shape];
    const top = p.h[p.h.length - 1];
    const s = shape.summit?.(p, top);
    if (s) summit.push(s);
    if (Math.abs(p.h[0] - hMin) > 0.01) continue;
    const f = shape.scaffold?.(p, top);
    if (f) footprints.push(f);
  }
  // Use the tallest adjoining volume to set each scaffold height.
  for (const imp of footprints) {
    if (imp.top != null) continue;
    const us = imp.points.map((q) => q[0]);
    const vs = imp.points.map((q) => q[1]);
    const inside = summit.filter((q) => q.u >= Math.min(...us) - 0.1 && q.u <= Math.max(...us) + 0.1 && q.v >= Math.min(...vs) - 0.1 && q.v <= Math.max(...vs) + 0.1);
    imp.top = inside.length ? Math.max(...inside.map((q) => q.top)) : 10;
  }
  return footprints;
}
