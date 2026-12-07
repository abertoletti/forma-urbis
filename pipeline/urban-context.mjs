import { readFile, writeFile } from 'node:fs/promises';
import { isDeepStrictEqual } from 'node:util';
import { resolve, dirname } from 'node:path';
import { fetchOsm, normalizeOsm, projector, OSM_CREDIT, OSM_LICENSE, validateBounds } from './osm.mjs';
import { generateDatedFabric, generateModernFabric } from './urban-fabric.mjs';
import { generateVegetation, insideRing } from './vegetation.mjs';
import { checkRivers, checkVegetation } from './scene-layers.mjs';

const readJson = async path => JSON.parse(await readFile(path, 'utf8'));
const validYear = value => Number.isSafeInteger(value) && value !== 0;
const validDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;

function flatPath(value, minimum) {
  return Array.isArray(value) && value.length >= minimum * 2 && value.length % 2 === 0 && value.every(Number.isFinite);
}

function checkLayer(layer, year) {
  if (!Array.isArray(layer?.buildings) || !Array.isArray(layer.roads)) throw new Error('Invalid urban context layer');
  if (layer.vegetation !== undefined) checkVegetation(layer.vegetation);
  if (layer.rivers !== undefined) checkRivers(layer.rivers);
  const ids = new Set();
  for (const e of layer.buildings) {
    if (!Number.isSafeInteger(e?.id) || ids.has(e.id) || !flatPath(e.a, 4) || !Number.isFinite(e.h) || e.h <= 0 ||
        !validYear(e.year) || (year != null && e.year !== year)) throw new Error('Invalid urban context building');
    ids.add(e.id);
  }
  if (year != null && (!Array.isArray(layer.surfaces) || layer.surfaces.some(s =>
    !Number.isSafeInteger(s?.id) || !['park', 'square', 'water'].includes(s.kind) || !flatPath(s.a, 4)))) {
    throw new Error('Invalid urban context surface');
  }
  for (const r of layer.roads) {
    if (!Number.isInteger(r?.c) || r.c < 1 || r.c > 5 || !flatPath(r.a, 2) ||
        !validYear(r.year) || (year != null && r.year !== year)) throw new Error('Invalid urban context road');
  }
}

export function validateUrbanContext(data, manifest) {
  if (data?.version !== 1 || data.city !== manifest.id || !isDeepStrictEqual(data.origin, manifest.origin)) {
    throw new Error('Urban context must match the city manifest and origin');
  }
  validateBounds(data.bounds);
  if (!isDeepStrictEqual(localExtent(data.bounds, manifest.origin), data.extent)) {
    throw new Error('Urban context has an invalid projected extent');
  }
  if (!validDate(data.snapshotDate) || (data.dataDate !== undefined && !validDate(data.dataDate))) {
    throw new Error('Urban context requires a valid snapshot date');
  }
  checkLayer(data.modern, Number(data.snapshotDate.slice(0, 4)));
  if (data.historical !== undefined) {
    checkLayer(data.historical);
    if (!Array.isArray(data.historical.sources) || !data.historical.sources.length ||
        !data.historical.sources.every(source => typeof source === 'string' && source.trim())) {
      throw new Error('Historical urban context requires source credits');
    }
  }
}

function localExtent(bounds, origin) {
  const [south, west, north, east] = bounds;
  const project = projector(origin);
  return [project([west, south]), project([east, north])];
}

async function generateHistory(path, base) {
  const { landUse, enclosures, census, settings } = await readJson(path);
  const local = file => readJson(resolve(dirname(path), file));
  if (!landUse || !validYear(settings?.surveyYear) || !Array.isArray(settings.center) ||
      settings.center.length !== 2 || !settings.center.every(Number.isFinite)) {
    throw new Error('History recipe requires landUse, settings.surveyYear and settings.center');
  }
  const [use, walls, istat] = await Promise.all([local(landUse), enclosures && local(enclosures), census && local(census)]);
  if (!use.editions?.some(edition => edition.year === settings.surveyYear)) {
    throw new Error('Reference survey year is missing from land-use editions');
  }
  if (typeof use.source !== 'string' || !use.source.trim()) throw new Error('Land-use surveys require a source credit');
  const fabric = generateDatedFabric(base, { ...settings, use, walls: walls || undefined, istat });
  const zones = settings.vegetationZones ?? [];
  if (!Array.isArray(zones) || zones.some(z => !validYear(z?.year) || !flatPath(z.ring, 3) || typeof z.credit !== 'string' || !z.credit.trim())) {
    throw new Error('Vegetation zones need a flat ring, an evidence year and a source credit');
  }
  if (zones.length) {
    fabric.vegetation = generateVegetation(base.vegetationFeatures ?? [], (x, y) => zones.find(z => insideRing(x, y, z.ring))?.year);
  }
  return { ...fabric, sources: [...zones.map(z => z.credit), OSM_CREDIT + ' (' + OSM_LICENSE + ')', use.source, walls?.source, istat?.source].filter(Boolean) };
}

export async function writeUrbanContext(manifest, bounds, output, options) {
  validateBounds(bounds);
  const { origin, id } = manifest;
  const raw = options.snapshot ? await readJson(options.snapshot) : await fetchOsm(bounds);
  if (raw?.bounds) {
    const { minlat, minlon, maxlat, maxlon } = raw.bounds;
    if ([minlat, minlon, maxlat, maxlon].some((value, i) => !Number.isFinite(value) || Math.abs(value - bounds[i]) > 1e-7)) {
      throw new Error('OSM snapshot bounds do not match the requested bounds');
    }
  }
  let normalized;
  if (Array.isArray(raw.elements)) {
    normalized = normalizeOsm(raw, origin);
  } else {
    if (!isDeepStrictEqual([raw.origin_wgs84?.lon, raw.origin_wgs84?.lat], origin) ||
        !isDeepStrictEqual(raw.bbox_wgs84, bounds) ||
        !Array.isArray(raw.buildings) || !Array.isArray(raw.roads)) {
      throw new Error('Normalized OSM snapshot must match the manifest origin and requested bounds');
    }
    normalized = raw;
  }
  const dataDate = raw.osm3s?.timestamp_osm_base?.slice(0, 10);
  const snapshotDate = options.date ?? raw.extraction_date ?? dataDate ??
    (options.snapshot ? undefined : new Date().toISOString().slice(0, 10));
  if (!validDate(snapshotDate)) throw new Error('Provide --date YYYY-MM-DD for a snapshot without an extraction date');
  const historical = options.dated ? await readJson(options.dated) :
    options.history ? await generateHistory(options.history, normalized) : undefined;
  const modernYear = Number(snapshotDate.slice(0, 4));
  const modern = generateModernFabric(normalized, modernYear);
  modern.rivers = normalized.rivers ?? [];
  modern.vegetation = generateVegetation(normalized.vegetationFeatures ?? [], () => modernYear);
  const context = {
    version: 1, city: id, origin, bounds, extent: localExtent(bounds, origin), snapshotDate, dataDate,
    source: { credit: OSM_CREDIT, license: OSM_LICENSE, url: 'https://www.openstreetmap.org/copyright' },
    modern,
    historical,
  };
  validateUrbanContext(context, manifest);
  await writeFile(output, JSON.stringify(context) + '\n', { flag: 'wx' });
  return { city: id, snapshotDate, buildings: context.modern.buildings.length, roads: context.modern.roads.length, surfaces: modern.surfaces.length, trees: modern.vegetation.trees.length / 4, rivers: modern.rivers.length, historical: Boolean(historical) };
}
