import { readFile, realpath, stat } from 'node:fs/promises';
import { dirname, extname, isAbsolute, relative, resolve, sep } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { validateBounds } from './osm.mjs';

const readJson = async file => JSON.parse(await readFile(file, 'utf8'));
const validYear = value => Number.isSafeInteger(value) && value !== 0;
const text = value => typeof value === 'string' && value.trim();
const types = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };

function credit(entry) {
  if (!text(entry.credit) || !text(entry.license)) throw new Error('Layer needs a source credit and license');
  if (entry.url !== undefined && (typeof entry.url !== 'string' || !/^https?:\/\//i.test(entry.url))) {
    throw new Error('Layer source URL must use HTTP or HTTPS');
  }
}

export function checkVegetation(vegetation) {
  if (!Array.isArray(vegetation?.trees) || vegetation.trees.length % 4 ||
      !['lawns', 'woods'].every(kind => Array.isArray(vegetation[kind]))) throw new Error('Invalid vegetation layer');
  for (let i = 0; i < vegetation.trees.length; i += 4) {
    const [x, y, year, size] = vegetation.trees.slice(i, i + 4);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !validYear(year) || !Number.isFinite(size) || size < 0 || size > 1) {
      throw new Error('Invalid tree position, year or size');
    }
  }
  for (const feature of [...vegetation.lawns, ...vegetation.woods]) {
    if (!validYear(feature?.year) || !Array.isArray(feature.a) || feature.a.length < 6 ||
        feature.a.length % 2 || !feature.a.every(Number.isFinite)) throw new Error('Invalid vegetation polygon');
  }
}

export function checkRivers(rivers) {
  if (!Array.isArray(rivers)) throw new Error('Expected a list of watercourses');
  const ids = new Set();
  for (const river of rivers) {
    if (!text(river?.id) || ids.has(river.id) || !text(river.name) || !Number.isFinite(river.width) ||
        river.width <= 0 || river.width > 500 || !Array.isArray(river.points) || river.points.length < 2 ||
        river.points.some((p, i) => !Array.isArray(p) || p.length !== 2 || !p.every(Number.isFinite) ||
          (i && p[0] === river.points[i - 1][0] && p[1] === river.points[i - 1][1]))) {
      throw new Error('Invalid watercourse geometry');
    }
    if ((river.from !== undefined && !validYear(river.from)) || (river.until !== undefined && !validYear(river.until)) ||
        (river.from !== undefined && river.until !== undefined && river.from >= river.until) ||
        (river.speed !== undefined && (!Number.isFinite(river.speed) || river.speed < 0 || river.speed > 15))) {
      throw new Error('Invalid watercourse years or flow speed');
    }
    ids.add(river.id);
  }
}

async function inside(root, file) {
  if (!text(file) || isAbsolute(file) || file.split(/[\\/]/).includes('..')) {
    throw new Error('Layer files must be relative to the catalog directory');
  }
  const path = await realpath(resolve(root, file));
  const rel = relative(root, path);
  if (!rel || isAbsolute(rel) || rel.split(sep)[0] === '..') throw new Error('Layer file leaves the catalog directory');
  return path;
}

export async function readSceneLayers(file, manifest) {
  const resolved = await realpath(file);
  const root = dirname(resolved);
  const catalog = await readJson(resolved);
  if (catalog?.version !== 1 || catalog.city !== manifest.id || !isDeepStrictEqual(catalog.origin, manifest.origin)) {
    throw new Error('Layer catalog must match the city manifest and origin');
  }
  const { maps = [], rivers = [], vegetation } = catalog;
  checkRivers(rivers);
  for (const river of rivers) credit(river);
  if (!Array.isArray(maps)) throw new Error('Expected a list of historical maps');
  const assets = new Map(), entries = [];
  let total = 0;
  for (const map of maps) {
    if (!map || !/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(map.id ?? '') || !text(map.name) || !validYear(map.year)) {
      throw new Error('Invalid historical map ID, name or year');
    }
    credit(map);
    const { west, south, east, north } = map.bounds ?? {};
    validateBounds([south, west, north, east]);
    if ((map.opacity !== undefined && (!Number.isFinite(map.opacity) || map.opacity < 0 || map.opacity > 1)) ||
        (map.ink !== undefined && !/^#[0-9a-f]{6}$/i.test(map.ink))) throw new Error('Invalid historical map appearance');
    const path = await inside(root, map.file);
    const mime = types[extname(path).toLowerCase()];
    const info = await stat(path);
    total += info.size;
    if (!mime || !info.isFile() || !info.size || info.size > 16e6 || total > 64e6) {
      throw new Error('Historical maps must be local PNG, JPEG or WebP images within the preview size limit');
    }
    const asset = '/map-assets/' + map.id;
    if (assets.has(asset)) throw new Error('Duplicate historical map ID ' + map.id);
    assets.set(asset, { mime, data: await readFile(path) });
    entries.push({ id: map.id, name: map.name, year: map.year, bounds: map.bounds, opacity: map.opacity, ink: map.ink,
      credit: map.credit, license: map.license, url: map.url, file: '.' + asset });
  }
  let datedVegetation = null;
  if (vegetation) {
    credit(vegetation);
    const data = await readJson(await inside(root, vegetation.file));
    checkVegetation(data);
    datedVegetation = { trees: data.trees, lawns: data.lawns, woods: data.woods,
      credit: vegetation.credit, license: vegetation.license, url: vegetation.url };
  }
  return { data: { maps: entries, rivers, vegetation: datedVegetation }, assets };
}
