import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { marked } from 'marked';
import { defineConfig } from 'vite';
import { atlasSite } from './tools/site.mjs';

const example = 'examples/parma-baptistery';
const documents = new Set([
  'AGENTS.md', 'AGENT_GUIDE.md', 'GET_STARTED.md', 'docs/city-protocol.md', 'docs/urban-context.md', 'docs/shape-kit.md', 'docs/review.md', 'protocol/schema.json', 'protocol/results.schema.json',
  ...[example, example + '/research'].flatMap(dir =>
    readdirSync(new URL('./' + dir, import.meta.url)).filter(name => name.endsWith('.json')).map(name => dir + '/' + name)),
]);

function source(file) {
  return readFileSync(new URL('./' + file, import.meta.url));
}

// One viewer for every city: city.html is the template of cities/<id>/, filled and published for
// each package in cities/ by tools/site.mjs.
export default defineConfig({
  base: './',
  server: { port: 5173 },
  build: {
    // The atlas and the home page load their data with top-level await.
    target: 'es2022',
    rollupOptions: {
      input: {
        home: fileURLToPath(new URL('./index.html', import.meta.url)),
        city: fileURLToPath(new URL('./city.html', import.meta.url)),
        contribute: fileURLToPath(new URL('./contribuire.html', import.meta.url)),
        method: fileURLToPath(new URL('./metodo.html', import.meta.url)),
        report: fileURLToPath(new URL('./segnala.html', import.meta.url)),
        protocol: fileURLToPath(new URL('./docs/city-protocol.html', import.meta.url)),
      },
    },
  },
  plugins: [atlasSite(), {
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
});
