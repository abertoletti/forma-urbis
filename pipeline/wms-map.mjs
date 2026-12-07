import { validateBounds } from './osm.mjs';

export function mapRequest({ endpoint, layer, bounds, width = 1536, height, format = 'image/png' }) {
  const { west, south, east, north } = bounds ?? {};
  validateBounds([south, west, north, east]);
  const url = new URL(endpoint);
  if (url.protocol !== 'https:' || typeof layer !== 'string' || !layer.trim() ||
      !['image/png', 'image/jpeg'].includes(format)) throw new Error('Expected an HTTPS WMS layer and PNG or JPEG format');
  const lat = (south + north) / 2;
  const aspect = (north - south) * 110540 / ((east - west) * 111320 * Math.cos(lat * Math.PI / 180));
  const rows = height ?? Math.max(1, Math.round(width * aspect));
  if (![width, rows].every(n => Number.isInteger(n) && n > 0 && n <= 4096)) throw new Error('WMS image dimensions must be 1–4096 pixels');
  const params = {
    SERVICE: 'WMS', VERSION: '1.3.0', REQUEST: 'GetMap', LAYERS: layer, STYLES: '',
    CRS: 'CRS:84', BBOX: [west, south, east, north].join(','), WIDTH: width, HEIGHT: rows,
    FORMAT: format, ...(format === 'image/png' ? { TRANSPARENT: 'TRUE' } : {}),
  };
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  return { url, width, height: rows, format };
}

export async function fetchMapRaster(spec) {
  const request = mapRequest(spec);
  const response = await fetch(request.url, { signal: AbortSignal.timeout(60000), headers: { 'User-Agent': 'city-history/0.1' } });
  if (!response.ok || response.headers.get('content-type')?.split(';')[0].trim() !== request.format) {
    throw new Error('WMS did not return the requested image (HTTP ' + response.status + ')');
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  return { bytes, width: request.width, height: request.height, format: request.format };
}
