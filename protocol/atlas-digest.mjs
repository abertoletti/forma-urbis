// Fingerprint a compiled atlas model (protocol/atlas.mjs) so a regression test can check it without
// the legacy files it was first compared with. Node only.
// node protocol/atlas-digest.mjs [--write]: print the Parma digest, or rewrite the test fixture.
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { stateAt } from '../src/time/engine.js';

/** JSON with sorted keys; Maps become sorted [key, value] lists. Distinguishes -0 from 0. */
export function canonical(value) {
  if (value instanceof Map) return canonical([...value].sort(([a], [b]) => (String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0)));
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().filter((k) => value[k] !== undefined).map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join(',')}}`;
  }
  if (Object.is(value, -0)) return '-0';
  return JSON.stringify(value);
}

export const sha = (value) => createHash('sha256').update(canonical(value)).digest('hex');

/** Hash the state of each scene for every year of the window, year 0 included as the engine sees it. */
export function stateDigest(model) {
  const out = {};
  for (const { scene } of model.scenes) {
    const hash = createHash('sha256');
    for (let year = model.window.from; year <= model.window.a; year++) hash.update(canonical(stateAt(scene, year)));
    out[scene.id] = hash.digest('hex');
  }
  return out;
}

export function atlasDigest(model) {
  const { research, context } = model;
  return {
    description: 'Fingerprint of the atlas model compiled from cities/parma. Written by node protocol/atlas-digest.mjs --write; checked by test/parma-package.test.js.',
    counts: {
      scenes: model.scenes.length,
      objects: model.scenes.reduce((n, { scene }) => n + scene.objects.length, 0),
      places: model.scenes.reduce((n, { scene }) => n + scene.places.length, 0),
      events: model.scenes.reduce((n, { scene }) => n + (scene.events?.length ?? 0), 0),
      entries: model.entries.length,
      sources: model.sources.length,
      population: model.population.length,
      claims: research.claims.size,
      evidence: research.evidence.size,
      revisions: research.revisions.size,
    },
    model: {
      city: model.city,
      cityScene: model.cityScene,
      window: model.window,
      initialYear: model.initialYear,
      population: sha(model.population),
      entries: sha(model.entries),
      sources: sha(model.sources),
      scenes: Object.fromEntries(model.scenes.map(({ scene, osm }) => [scene.id, { scene: sha(scene), osm: osm ? sha(osm) : null }])),
      context: Object.fromEntries(['base', 'urbanFabric', 'vegetation', 'tramways', 'landUse', 'layers', 'maps'].map((k) => [k, context[k] ? sha(context[k]) : null])),
      research: sha([...research.claims.values(), ...research.evidence.values(), ...research.revisions.values(), ...research.sources.values()]),
    },
    states: stateDigest(model),
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { readContext, readPackage } = await import('./package.mjs');
  const { compileAtlas } = await import('./atlas.mjs');
  const manifest = fileURLToPath(new URL('../cities/parma/city.json', import.meta.url));
  const cityPackage = await readPackage(manifest);
  const { files } = await readContext(manifest, cityPackage);
  const digest = JSON.stringify(atlasDigest(compileAtlas(cityPackage, files)), null, 1) + '\n';
  if (process.argv.includes('--write')) writeFileSync(new URL('../test/fixtures/parma-atlas-digest.json', import.meta.url), digest);
  else process.stdout.write(digest);
}
