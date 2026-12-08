// Load the city package published next to the page (city.json, its collections and context files)
// and compile it into the atlas model. A preview may serve the whole package as one snapshot.
import { compileAtlas, contextFiles } from '../protocol/atlas.mjs';

const COLLECTIONS = ['sources', 'evidence', 'claims', 'revisions', 'scenes', 'population'];

export async function loadAtlas(base, step = () => {}) {
  const get = async (path) => {
    const response = await fetch(new URL(path, base));
    if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
    return response.json();
  };
  const head = await get('city.json');
  let cityPackage = head;
  if (!Object.hasOwn(head, 'manifest')) {
    cityPackage = { manifest: head };
    const names = COLLECTIONS.filter((name) => head.collections?.[name]);
    const data = await Promise.all(names.map((name) => get(head.collections[name])));
    names.forEach((name, i) => (cityPackage[name] = data[i]));
  }
  // The layer catalogue names further files, so load until the list stops growing.
  const files = {};
  for (;;) {
    const pending = contextFiles(cityPackage, files).filter((f) => !(f.path in files));
    if (!pending.length) break;
    step('Carico il contesto urbano…');
    const data = await Promise.all(pending.map((f) => get(f.path)));
    pending.forEach((f, i) => (files[f.path] = data[i]));
  }
  return compileAtlas(cityPackage, files, { resolveFile: (path) => new URL(path, base).href });
}
