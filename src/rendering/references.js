/**
 * Geometry references: legacy parts that point to external data instead of describing a form.
 * They are resolved before the shape kit (src/rendering/shapes/) builds anything:
 * - `footprint_osm` becomes one kit `polygon` per OSM ring;
 * - `outline_osm` becomes a dashed outline overlay (not a mesh);
 * - `land_use` and `mapSheet` are flat ground layers built from survey data or a map image.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { geometryMapSheet } from './map-sheets.js';

const REFERENCES = {
  footprint_osm: {
    resolve: (p, { ringsOsm }) => ringsOsm(p.osm).filter((ring) => ring.length >= 3).map((ring) => ({ ...p, shape: 'polygon', points: ring })),
  },
  outline_osm: {
    resolve: (p, { ringsOsm }) => [{ overlay: 'outline', rings: ringsOsm(p.osm), elevation: p.elevation }],
  },
  land_use: { layer: (p, { landUse }) => [landUseGeometry(landUse, p)] },
  mapSheet: { layer: (p, { origin }) => [geometryMapSheet(p, origin)] },
};

export const referenceIds = Object.keys(REFERENCES).sort();

export function isReference(part) {
  return Object.hasOwn(REFERENCES, part.shape);
}

/** Replace OSM references with kit parts or overlays; other parts pass through unchanged. */
export function resolveReferences(geometry, context) {
  return geometry.flatMap((p) => (isReference(p) && REFERENCES[p.shape].resolve ? REFERENCES[p.shape].resolve(p, context) : [p]));
}

export function isLayerReference(part) {
  return isReference(part) && Boolean(REFERENCES[part.shape].layer);
}

export function buildLayer(part, context) {
  return REFERENCES[part.shape].layer(part, context);
}

const LAND_USE_COLORS = {
  residential: new THREE.Color(0xe0a27a),
  industrial: new THREE.Color(0x9fb0c2),
  sites: new THREE.Color(0xd5b26a),
  urban_vegetation: new THREE.Color(0xa9c08a),
  urbanized: new THREE.Color(0xd39a74),
  waterways: new THREE.Color(0x7fa9bd),
};

/** Batch one land-use survey into a flat geometry coloured by class. */
function landUseGeometry(data, prim) {
  const edition = data.editions.find((e) => e.year === prim.edition);
  const geos = [];
  for (const [category, polygons] of Object.entries(edition?.classes ?? {})) {
    const color = LAND_USE_COLORS[category] ?? LAND_USE_COLORS.urbanized;
    for (const rings of polygons) {
      const points = (flat) => {
        const out = [];
        for (let i = 0; i < flat.length; i += 2) out.push(new THREE.Vector2(flat[i], flat[i + 1]));
        return out;
      };
      const shape = new THREE.Shape(points(rings[0]));
      for (const opening of rings.slice(1)) shape.holes.push(new THREE.Path(points(opening)));
      const g = new THREE.ShapeGeometry(shape).toNonIndexed();
      g.deleteAttribute('uv');
      const n = g.attributes.position.count;
      const c = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) color.toArray(c, i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(c, 3));
      geos.push(g);
    }
  }
  const g = geos.length ? mergeGeometries(geos) : new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0], 3));
  g.rotateX(-Math.PI / 2);
  g.translate(0, prim.elevation ?? 0.12, 0);
  g.computeVertexNormals();
  return g;
}
