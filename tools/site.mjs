// Build and serve the city pages of the atlas from the packages in cities/. Every directory with a
// city.json becomes cities/<id>/ with the generic page (city.html) and the package files next to it;
// the viewer fetches them at runtime. The same plugin serves one package of any location for
// `npm run city -- preview`.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { contextAssets, contextFiles } from '../protocol/atlas.mjs';
import { readPackage, collections, optionalCollections } from '../protocol/package.mjs';
import { validateContext, validatePackage, validateStructure } from '../protocol/validate.mjs';
import { validateUrbanContext } from '../pipeline/urban-context.mjs';
import { readSceneLayers } from '../pipeline/scene-layers.mjs';
import { checkCities } from './check-cities.mjs';

const repository = fileURLToPath(new URL('..', import.meta.url));
// Root pages that a city id must not replace with its redirect.
const RESERVED = new Set(['index', 'city', 'contribuire', 'metodo', 'segnala']);
const TYPES = { '.json': 'application/json; charset=utf-8', '.md': 'text/markdown; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.html': 'text/html; charset=utf-8' };
export const contentType = (file) => TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream';

const escape = (value) => String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const formatYear = (year) => (year < 0 ? `${-year} a.C.` : String(year));

/** The municipality of an ISTAT code, as the national map names it. */
function municipality(istat) {
  const list = JSON.parse(readFileSync(path.join(repository, 'src/landing/cities.json'), 'utf8'));
  return list.find((city) => city.id === istat) ?? null;
}

/**
 * Validate every package in root/cities. A package with issues is an error in a build (strict) and
 * is left out with a warning while developing. Returns the reports of the cities to publish.
 */
export async function discoverCities(root = repository, { strict = false, warn = console.warn } = {}) {
  const reports = await checkCities(root);
  const broken = reports.filter((report) => report.issues.length);
  const message = broken.map((r) => `${r.manifest}\n` + r.issues.map((issue) => '  ' + issue).join('\n')).join('\n');
  if (broken.length && strict) throw new Error(`City packages with issues:\n${message}`);
  if (broken.length) warn(`Skipping city packages with issues:\n${message}`);
  return reports.filter((report) => !report.issues.length);
}

/** Claims whose latest decision is an acceptance: the part of a city someone has checked. */
function verifiedClaims(city) {
  const earlier = new Set(city.revisions.map((revision) => revision.previous));
  return new Set(city.revisions.filter((revision) => !earlier.has(revision.id) && revision.state === 'accepted').map((revision) => revision.claim)).size;
}

/** One entry of cities/index.json: what the national map needs to list and link a city. */
export function entryOf({ city, published }) {
  const m = city.manifest;
  return {
    id: m.id,
    name: m.name,
    istat: m.istat ?? null,
    description: m.description ?? `Esplora ${m.name} dal ${formatYear(m.years[0])} al ${formatYear(m.years[1])}.`,
    published,
    href: `./cities/${m.id}/`,
    years: m.years,
    claims: city.claims.length,
    verified: verifiedClaims(city),
    scenes: city.scenes.map((scene) => scene.id),
    places: city.scenes.flatMap((scene) => (scene.places ?? []).map((place) => place.id)),
  };
}

/** Read the integration date of each package in one pass, independent of checkout mtimes. */
export function cityUpdates(root) {
  const updates = new Map();
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 32 * 1024 * 1024 });
  try {
    // A shallow boundary would make unchanged files appear newly added.
    if (git('rev-parse', '--is-shallow-repository').trim() !== 'false') return updates;
    const log = git('log', '--first-parent', '--no-renames', '--format=@%ct', '--name-only', '--', 'cities/');
    let timestamp;
    for (const line of log.split('\n')) {
      if (/^@\d+$/.test(line)) timestamp = new Date(Number(line.slice(1)) * 1000).toISOString();
      const match = /^cities\/([^/]+)\/.+\.(?:json|png|jpe?g|webp)$/.exec(line);
      if (match && timestamp && !updates.has(match[1])) updates.set(match[1], timestamp);
    }
  } catch {
    // Source archives and standalone previews have no reliable update dates.
    return new Map();
  }
  return updates;
}

/** Keep the default order for legacy bookmarks independently of the home page sort. */
export function cityIndex(reports, updates = new Map()) {
  const cities = reports.map(entryOf).sort((a, b) => b.claims - a.claims || a.id.localeCompare(b.id));
  for (const city of cities) if (updates.has(city.id)) city.updatedAt = updates.get(city.id);
  return { cities };
}

/**
 * Fill the atlas:* slots of the page template for one city. `depth` is the number of directories
 * between the page and the site root (cities/<id>/ is 2).
 */
export function cityPage(template, manifest, { depth = 2 } = {}) {
  const up = '../'.repeat(depth);
  const title = `${manifest.name} · Forma Urbis`;
  const [from, to] = manifest.years;
  // A timeline reaching this century runs to the present.
  const span = `dal ${formatYear(from)} ${to >= 2000 ? 'a oggi' : `al ${formatYear(to)}`}`;
  const description = manifest.description ?? `Esplora ${manifest.name} ${span} trascinando il cursore del tempo.`;
  const place = (manifest.istat && municipality(manifest.istat)?.name) ?? manifest.name;
  const slots = {
    metadata: `<title>${escape(title)}</title>\n    <meta name="description" content="${escape(description)}" />`,
    loading: `<h2 class="loading-title">${escape(title)}</h2>\n        <p class="loading-subtitle">${escape(span)}</p>`,
    badge: `<a class="city-brand" href="${up}"><h1>${escape(title)}</h1></a>` +
      `\n        <a class="contributor-link" href="${up}?city=${encodeURIComponent(place)}#mappa">Tutte le città</a>` +
      `\n        <a class="contributor-link" href="${up}metodo.html">Metodo</a>` +
      `\n        <a class="contributor-link" href="${up}contribuire.html?city=${encodeURIComponent(place)}">Partecipa</a>` +
      `\n        <a class="contributor-link" href="${up}segnala.html?city=${encodeURIComponent(manifest.name)}">Segnala un errore</a>`,
  };
  const missing = Object.keys(slots).filter((key) => !template.includes(`<!-- atlas:${key} -->`));
  if (missing.length) throw new Error(`The city page template has no slot for: ${missing.join(', ')}`);
  return template
    .replace(/<!-- atlas:(\w+) -->[\s\S]*?<!-- \/atlas -->/g, (all, key) => (key in slots ? slots[key] : all))
    .replace(/(src|href)="\.\/assets\//g, `$1="${up}assets/`);
}

/** Pages that send earlier addresses to the city page: <id>.html and bozze/<istat>/. */
export function legacyRedirects(entries) {
  const out = [];
  for (const city of entries) {
    if (!RESERVED.has(city.id)) out.push({ file: `${city.id}.html`, target: `./cities/${city.id}/`, name: city.name });
    if (city.istat) out.push({ file: `bozze/${city.istat}/index.html`, target: `../../cities/${city.id}/`, name: city.name });
  }
  return out;
}

/** A static redirect that keeps the query and the hash (the view of the atlas lives in the hash). */
export function redirectPage(target, name) {
  const href = escape(target);
  return `<!doctype html>
<html lang="it">
  <head>
    <meta charset="utf-8" />
    <title>${escape(name)} · Forma Urbis</title>
    <script>location.replace(${JSON.stringify(target)} + location.search + location.hash);</script>
    <meta http-equiv="refresh" content="0; url=${href}" />
    <link rel="canonical" href="${href}" />
  </head>
  <body>
    <p>La pagina si è spostata: <a href="${href}">${escape(name)} · Forma Urbis</a>.</p>
  </body>
</html>
`;
}

function inside(directory, file) {
  const relative = path.relative(directory, file);
  return relative && !relative.startsWith('..') && !path.isAbsolute(relative);
}

/**
 * The files of one package as served next to its page: { manifest, published, snapshot, files },
 * where files maps a page-relative path to a file on disk. A split 2.x package is served as it is.
 * A snapshot, a v1 package or a preview with --context/--layers is served as one city.json
 * snapshot whose manifest.context points to preview/… paths.
 */
export async function cityFiles(manifestPath, { context, layers } = {}) {
  const file = realpathSync(manifestPath);
  const directory = path.dirname(file);
  const raw = JSON.parse(readFileSync(file, 'utf8').replace(/^﻿/, ''));
  const city = await readPackage(file);
  const issues = validatePackage(city);
  if (issues.length) throw new Error(issues.join('\n'));
  const split = !Object.hasOwn(raw, 'manifest') && raw.protocollo !== '1.0' && !raw.manifesto;
  const files = new Map();
  const roots = new Map(); // page-relative prefix → directory on disk
  let snapshot = null;
  if (split && !context && !layers) {
    files.set('city.json', file);
    for (const name of [...collections, ...optionalCollections]) {
      const ref = city.manifest.collections?.[name];
      if (ref) files.set(ref, path.join(directory, ref));
    }
  } else {
    const manifest = { ...city.manifest, context: { ...(city.manifest.context ?? {}) } };
    delete manifest.collections;
    if (context) {
      const urban = JSON.parse(await readFile(context, 'utf8'));
      validateUrbanContext(urban, city.manifest);
      manifest.context.urban = 'preview/urban-context.json';
      files.set(manifest.context.urban, path.resolve(context));
    }
    if (layers) {
      await readSceneLayers(layers, city.manifest);
      manifest.context.layers = `preview/layers/${path.basename(layers)}`;
      roots.set('preview/layers/', path.dirname(path.resolve(layers)));
    }
    if (!Object.keys(manifest.context).length) delete manifest.context;
    snapshot = JSON.stringify({ ...city, manifest });
    city.manifest = manifest;
  }
  const locate = (ref) => {
    for (const [prefix, base] of roots) if (ref.startsWith(prefix)) return path.join(base, ref.slice(prefix.length));
    return files.get(ref) ?? path.join(directory, ref);
  };
  // Context files and the map images of the layer catalogue, as the viewer will request them.
  const loaded = {};
  for (;;) {
    const pending = contextFiles(city, loaded).filter(({ path: ref }) => !(ref in loaded));
    if (!pending.length) break;
    for (const { path: ref, role } of pending) {
      const disk = locate(ref);
      if (!existsSync(disk)) throw new Error(`${role}: ${ref} does not exist`);
      loaded[ref] = JSON.parse(readFileSync(disk, 'utf8'));
      files.set(ref, disk);
    }
  }
  const contextIssues = validateStructure(city).length ? [] : validateContext(city, loaded);
  if (contextIssues.length) throw new Error(contextIssues.join('\n'));
  for (const { path: ref } of contextAssets(city, loaded)) files.set(ref, locate(ref));
  // Package files stay inside their package; preview overrides inside the directory they name.
  for (const [ref, disk] of files) {
    const base = [...roots].find(([prefix]) => ref.startsWith(prefix))?.[1] ?? (ref === 'preview/urban-context.json' ? path.dirname(disk) : directory);
    if (ref !== 'preview/urban-context.json' && !inside(base, path.resolve(disk))) throw new Error(`${ref}: file outside the package`);
    if (!existsSync(disk) || !statSync(disk).isFile()) throw new Error(`${ref} does not exist`);
  }
  const published = !validatePackage(city, { publication: true }).length;
  return { manifest: city.manifest, city, published, snapshot, files };
}

function send(response, type, body) {
  response.setHeader('Content-Type', type);
  response.setHeader('Cache-Control', 'no-store');
  response.end(body);
}

/**
 * Vite plugin. Without `preview` it serves and publishes every package in root/cities; with
 * `preview: { manifest, context, layers }` it serves only that package, which may live anywhere.
 */
export function atlasSite({ root = repository, preview = null } = {}) {
  const template = path.join(root, 'city.html');
  let sites = null; // Promise of [{ id, entry, page data }]
  const load = (strict) => {
    sites ??= (async () => {
      if (preview) {
        const served = await cityFiles(preview.manifest, preview);
        const entry = entryOf({ city: served.city, published: served.published });
        return [{ ...served, entry }];
      }
      const reports = await discoverCities(root, { strict });
      const out = [];
      for (const report of reports) {
        const served = await cityFiles(path.join(root, report.manifest));
        out.push({ ...served, published: report.published, entry: entryOf(report) });
      }
      return out;
    })();
    sites.catch(() => (sites = null));
    return sites;
  };
  const index = (list) => cityIndex(list, preview ? undefined : cityUpdates(root));
  return {
    name: 'atlas-site',
    enforce: 'post',
    configureServer(server) {
      const reset = (file) => {
        if (!preview && path.resolve(file).startsWith(path.join(root, 'cities') + path.sep)) sites = null;
        if (preview) sites = null;
      };
      server.watcher.on('change', reset);
      server.watcher.on('add', reset);
      server.watcher.on('unlink', reset);
      if (preview) for (const file of [preview.manifest, preview.context, preview.layers].filter(Boolean)) server.watcher.add(path.dirname(path.resolve(file)));
      server.middlewares.use(async (request, response, next) => {
        try {
          const url = new URL(request.url, 'http://localhost');
          const pathname = decodeURIComponent(url.pathname);
          const list = await load(false);
          if (preview && pathname === '/') {
            response.writeHead(302, { Location: `/cities/${list[0].entry.id}/${url.search}` });
            return response.end();
          }
          if (pathname === '/cities/index.json') return send(response, TYPES['.json'], JSON.stringify(index(list)));
          const redirect = legacyRedirects(list.map((site) => site.entry)).find((r) => pathname === `/${r.file}` || pathname === `/${r.file.replace(/index\.html$/, '')}`);
          if (redirect) return send(response, TYPES['.html'], redirectPage(redirect.target, redirect.name));
          const match = /^\/cities\/([^/]+)(\/.*)?$/.exec(pathname);
          const site = match && list.find((s) => s.entry.id === match[1]);
          // A preview serves one package: other cities of the repository are not part of it.
          if (!site && match && preview) {
            response.statusCode = 404;
            return send(response, 'text/plain; charset=utf-8', 'Not part of this preview');
          }
          if (!site) return next();
          const rest = match[2] ?? '';
          if (!rest) {
            response.writeHead(301, { Location: `${url.pathname}/${url.search}` });
            return response.end();
          }
          const ref = rest.slice(1);
          if (ref === '' || ref === 'index.html') {
            const page = cityPage(readFileSync(template, 'utf8'), site.manifest);
            return send(response, TYPES['.html'], await server.transformIndexHtml(url.pathname, page));
          }
          if (ref === 'city.json' && site.snapshot) return send(response, TYPES['.json'], site.snapshot);
          const file = site.files.get(ref);
          if (!file) return next();
          return send(response, contentType(file), await readFile(file));
        } catch (failure) {
          server.config.logger.error(failure.message);
          response.statusCode = 500;
          response.end(failure.message);
        }
      });
    },
    async generateBundle(_, bundle) {
      const list = await load(true);
      const page = bundle['city.html'];
      if (!page) throw new Error('city.html is missing from the bundle');
      delete bundle['city.html'];
      for (const site of list) {
        const base = `cities/${site.entry.id}/`;
        this.emitFile({ type: 'asset', fileName: base + 'index.html', source: cityPage(String(page.source), site.manifest) });
        if (site.snapshot) this.emitFile({ type: 'asset', fileName: base + 'city.json', source: site.snapshot });
        for (const [ref, file] of site.files) this.emitFile({ type: 'asset', fileName: base + ref, source: readFileSync(file) });
      }
      this.emitFile({ type: 'asset', fileName: 'cities/index.json', source: JSON.stringify(index(list), null, 1) + '\n' });
      for (const r of legacyRedirects(list.map((site) => site.entry))) this.emitFile({ type: 'asset', fileName: r.file, source: redirectPage(r.target, r.name) });
    },
  };
}

/** Serve the unified atlas for one manifest with Vite (npm run city -- preview). */
export async function startPreview(manifest, { port = 0, host = '127.0.0.1', context, layers } = {}) {
  const preview = { manifest: path.resolve(manifest), context: context && path.resolve(context), layers: layers && path.resolve(layers) };
  // Fail before starting the server when the package cannot be served.
  await cityFiles(preview.manifest, preview);
  const { createServer } = await import('vite');
  const { default: config } = await import('../vite.config.js');
  const resolved = typeof config === 'function' ? await config({ command: 'serve', mode: 'development' }) : config;
  const server = await createServer({
    ...resolved,
    configFile: false,
    root: repository,
    logLevel: 'warn',
    server: { port, host, strictPort: port !== 0, fs: { allow: [repository, ...[preview.manifest, preview.context, preview.layers].filter(Boolean).map((f) => path.dirname(f))] } },
    plugins: [...resolved.plugins.filter((p) => p?.name !== 'atlas-site'), atlasSite({ preview })],
  });
  await server.listen();
  const address = server.httpServer.address();
  // Let the dependency scan finish before closing, so a short preview (a test) closes cleanly.
  const close = async () => {
    await server.environments?.client?.depsOptimizer?.scanProcessing;
    await server.close();
  };
  return { server, close, url: `http://${host}:${address.port}/cities/${(await readPackage(preview.manifest)).manifest.id}/` };
}
