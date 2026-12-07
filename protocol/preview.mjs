import { packagePage } from './viewer/page.mjs';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

// Serve the validated package and the explicit list of viewer modules.
const files = new Map(Object.entries({
  '/': "../parma.html", "/viewer.js": "./viewer/viewer.js", "/map.js": "./viewer/map.js", "/styles.css": "./viewer/styles.css",
  "/staging.js": "./viewer/staging.js",
  "/src/rendering/atlas-scene.js": "../src/rendering/atlas-scene.js",
  "/src/styles.css": "../src/styles.css",
  "/src/time/slider.js": "../src/time/slider.js",
  "/src/rendering/camera-mode.js": "../src/rendering/camera-mode.js",
  "/protocol/engine.mjs": "./engine.mjs", "/protocol/viewer/staging.js": "./viewer/staging.js",
  "/engine.mjs": "./engine.mjs", "/src/time/engine.js": "../src/time/engine.js",
  "/src/rendering/construction.js": "../src/rendering/construction.js",
  "/src/rendering/water.js": "../src/rendering/water.js",
  "/src/rendering/map-sheets.js": "../src/rendering/map-sheets.js",
  "/src/rendering/vegetation.js": "../src/rendering/vegetation.js",
  "/src/rendering/urban-surfaces.js": "../src/rendering/urban-surfaces.js",
  "/src/rendering/urban-fabric.js": "../src/rendering/urban-fabric.js",
  "/src/rendering/paths.js": "../src/rendering/paths.js",
  "/src/rendering/facades.js": "../src/rendering/facades.js",
  '/addons/utils/BufferGeometryUtils.js': '../node_modules/three/examples/jsm/utils/BufferGeometryUtils.js',
  '/three/three.module.js': '../node_modules/three/build/three.module.js',
  '/addons/controls/OrbitControls.js': '../node_modules/three/examples/jsm/controls/OrbitControls.js',
}));

// Emit the same allowlisted assets used by the local preview under a Pages subdirectory.
export async function* staticDraftFiles(city, context, atlasLink) {
  for (const [path, file] of files) {
    const source = await readFile(new URL(file, import.meta.url));
    if (path === '/') {
      yield ['index.html', packagePage(source.toString(), city.manifest, atlasLink, true)];
    } else {
      yield [path.slice(1), source];
    }
  }
  yield ['city-package.json', JSON.stringify(city)];
  yield ['urban-context.json', JSON.stringify(context)];
  yield ['scene-layers.json', 'null'];
}

export function previewHandler(cityPackage, context = null, layers = {}, atlasLink) {
  const data = JSON.stringify(cityPackage);
  const urban = JSON.stringify(context);
  const catalog = JSON.stringify(layers.data ?? null);
  return async (req, res) => {
    const path = req.url.split('?')[0];
    if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405, { Allow: 'GET, HEAD' }).end();
    if (path === "/city-package.json") {
      return res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' }).end(data);
    }
    if (path === "/urban-context.json") {
      return res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' }).end(urban);
    }
    if (path === "/scene-layers.json") {
      return res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' }).end(catalog);
    }
    const asset = layers.assets?.get(path);
    if (asset) {
      return res.writeHead(200, { 'Content-Type': asset.mime, 'X-Content-Type-Options': 'nosniff' }).end(asset.data);
    }
    if (!files.has(path)) return res.writeHead(404).end();
    try {
      const file = files.get(path);
      const type = file.endsWith('.html') ? 'text/html' : file.endsWith('.css') ? 'text/css' : 'text/javascript';
      let body = await readFile(new URL(file, import.meta.url));
      if (path === "/") body = packagePage(body.toString(), cityPackage.manifest, atlasLink);
      res.writeHead(200, { 'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-store' }).end(body);
    } catch (e) {
      res.writeHead(500).end('Could not load viewer module.');
    }
  };
}

export function createPreviewServer(cityPackage, context, layers) {
  return createServer(previewHandler(cityPackage, context, layers));
}
