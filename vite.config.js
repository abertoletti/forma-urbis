import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { marked } from 'marked';
import { defineConfig } from 'vite';
import { readPackage } from './protocol/package.mjs';
import { validatePackage } from './protocol/validate.mjs';
import { previewHandler, staticDraftFiles } from './protocol/preview.mjs';
import { validateUrbanContext } from './pipeline/urban-context.mjs';

const example = 'examples/parma-baptistery';
const documents = new Set([
  'AGENTS.md', 'AGENT_GUIDE.md', 'GET_STARTED.md', 'docs/city-protocol.md', 'docs/urban-context.md', 'protocol/schema.json', 'protocol/results.schema.json',
  ...[example, example + '/research'].flatMap(dir =>
    readdirSync(new URL('./' + dir, import.meta.url)).filter(name => name.endsWith('.json')).map(name => dir + '/' + name)),
]);

function source(file) {
  return readFileSync(new URL('./' + file, import.meta.url));
}

async function cityPreview({ istat, manifest, context, year }, isPublic) {
  const capital = JSON.parse(source('src/landing/cities.json')).find(city => city.id === istat);
  if (!capital || typeof manifest !== 'string') throw new Error('Preview requires a known ISTAT city code and a manifest path');
  const city = await readPackage(manifest);
  const issues = validatePackage(city);
  if (issues.length) throw new Error(issues.join('\n'));
  const urban = context ? JSON.parse(readFileSync(context, 'utf8')) : null;
  if (urban) validateUrbanContext(urban, city.manifest);
  if (year != null && (!Number.isSafeInteger(year) || year === 0 || year < city.manifest.years[0] || year > city.manifest.years[1])) {
    throw new Error('Preview year must be within the city timeline');
  }
  const route = (isPublic ? 'bozze/' : 'city-preview/') + capital.id + '/';
  const address = new URLSearchParams();
  if (year != null) address.set('year', year);
  if (urban) address.set('layer', 'modern');
  const entry = {
    id: capital.id,
    href: './' + route + (address.size ? '#' + address : ''),
    description: 'Bozza in revisione · Esplora la prima scena e le sue fonti.',
  };
  const atlasLink = '../../?city=' + encodeURIComponent(capital.name) + '#mappa';
  const handler = previewHandler(city, urban, undefined, atlasLink);
  return {
    entry,
    plugin: {
      name: 'local-city-preview',
      async generateBundle() {
        if (!isPublic) return;
        for await (const [name, source] of staticDraftFiles(city, urban, atlasLink)) {
          this.emitFile({ type: 'asset', fileName: route + name, source });
        }
      },
      configureServer(server) {
        server.middlewares.use('/' + route, handler);
      },
    },
  };
}

export default defineConfig(async ({ command, isPreview }) => {
  const localConfig = command === 'serve' && !isPreview && process.env.CITY_PREVIEW_CONFIG;
  const config = localConfig ? JSON.parse(readFileSync(localConfig, 'utf8')) : {
    istat: '036023', manifest: 'trials/modena/city.json', context: 'trials/modena/urban-context.json', year: 1099,
  };
  const draft = await cityPreview(config, !localConfig);
  return {
  base: './',
  define: { __CITY_DRAFT__: JSON.stringify(draft?.entry ?? null) },
  server: { port: 5173 },
  build: {
    rollupOptions: {
      input: {
        home: fileURLToPath(new URL('./index.html', import.meta.url)),
        parma: fileURLToPath(new URL('./parma.html', import.meta.url)),
        contribute: fileURLToPath(new URL('./contribuire.html', import.meta.url)),
        protocol: fileURLToPath(new URL('./docs/city-protocol.html', import.meta.url)),
      },
    },
  },
  plugins: [draft?.plugin, {
    name: 'contributor-documents',
    transformIndexHtml(html, { path }) {
      if (path !== '/docs/city-protocol.html') return html;
      const markdown = source('docs/city-protocol.md').toString().replace(/^# .+\r?\n/, '');
      return html.replace('<!-- contributor-document -->', () => marked.parse(markdown));
    },
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const file = request.url.split('?')[0].slice(1);
        if (!documents.has(file)) return next();
        response.setHeader('Content-Type', file.endsWith('.md') ? 'text/markdown; charset=utf-8' : 'application/json');
        response.end(source(file));
      });
    },
    generateBundle() {
      for (const file of documents) this.emitFile({ type: 'asset', fileName: file, source: source(file) });
    },
  }],
  };
});
