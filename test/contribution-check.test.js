import test from 'node:test';
import assert from 'node:assert/strict';
import { checkCityFile, checkScope, checkShapeModule, classify } from '../tools/check-contribution.mjs';

const json = value => Buffer.from(JSON.stringify(value));
const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');

test('paths belong to a city, the shape kit or the platform', () => {
  assert.deepEqual(classify('cities/modena/research/claims.json'), { area: 'city', city: 'modena' });
  assert.deepEqual(classify('protocol/shapes/trullo.json'), { area: 'kit' });
  assert.deepEqual(classify('src/rendering/shapes/trullo.js'), { area: 'kit' });
  assert.deepEqual(classify('src/rendering/shapes/index.js'), { area: 'kit' });
  assert.deepEqual(classify('src/rendering/viewer.js'), { area: 'platform' });
  assert.deepEqual(classify('cities/README.md'), { area: 'platform' });
});

test('a city contribution stays inside one city', () => {
  assert.deepEqual(checkScope(['cities/modena/city.json', 'cities/modena/scenes.json']), []);
  assert.match(checkScope(['cities/modena/city.json', 'cities/bologna/city.json'])[0], /one pull request per city/);
  assert.match(checkScope(['cities/modena/city.json', 'src/styles.css'])[0], /cannot change the shared platform: src\/styles\.css/);
  assert.match(checkScope(['cities/modena/city.json', 'protocol/shapes/trullo.json'])[0], /its own pull request/);
});

test('a shape contribution stays inside the kit', () => {
  assert.deepEqual(checkScope(['protocol/shapes/trullo.json', 'src/rendering/shapes/trullo.js', 'src/rendering/shapes/index.js', 'docs/shape-kit.md']), []);
  assert.match(checkScope(['src/rendering/shapes/trullo.js', 'src/rendering/viewer.js'])[0], /shape contribution cannot change the shared platform/);
});

test('dependencies, workflows and checks are reserved to maintainers', () => {
  for (const path of ['package.json', 'package-lock.json', '.github/workflows/verify.yml', 'tools/check-contribution.mjs', 'tools/review-pull-request.mjs', 'vite.config.js', 'docs/review.md', 'AGENTS.md', '.claude/settings.json']) {
    assert.match(checkScope([path]).join('\n'), /Only maintainers/, path);
    assert.deepEqual(checkScope([path, 'cities/modena/city.json'], { trusted: true }), []);
  }
  assert.deepEqual(checkScope(['src/rendering/viewer.js', 'docs/method.md']), []);
});

test('a city package accepts records, notes and raster sheets', () => {
  assert.deepEqual(checkCityFile('cities/modena/city.json', json({ name: 'Modena', reference: 'https://example.org/a?b=1' })), []);
  assert.deepEqual(checkCityFile('cities/modena/scenes.json', json([{ note: 'Data: 1099. File: ms. O.II.11, once = twice' }])), []);
  assert.deepEqual(checkCityFile('cities/modena/maps/sheet-1828.png', png), []);
  assert.deepEqual(checkCityFile('cities/modena/README.md', Buffer.from('# Modena\n\n[Scheda](https://example.org)')), []);
  for (const name of ['viewer.js', 'index.html', 'style.css', 'logo.svg', 'data.geojson', 'run.sh', 'Makefile']) {
    assert.match(checkCityFile('cities/modena/' + name, Buffer.from('x')).join('\n'), /accepts only|file names/, name);
  }
});

test('a city package rejects disguised and active content', () => {
  assert.match(checkCityFile('cities/modena/maps/sheet.png', Buffer.from('<html><script>alert(1)</script>'))[0], /not a PNG image/);
  assert.match(checkCityFile('cities/modena/scenes.json', json([{ name: '<script>alert(1)</script>' }]))[0], /markup/);
  assert.match(checkCityFile('cities/modena/scenes.json', json([{ name: '<img src=x onerror=alert(1)>' }]))[0], /markup/);
  assert.match(checkCityFile('cities/modena/research/sources.json', json([{ reference: 'javascript:alert(1)' }]))[0], /non-web address/);
  assert.match(checkCityFile('cities/modena/research/sources.json', json([{ reference: 'data:text/html;base64,PHNjcmlwdD4=' }]))[0], /non-web address/);
  assert.match(checkCityFile('cities/modena/research/sources.json', Buffer.from('{'))[0], /not valid UTF-8 JSON/);
  assert.match(checkCityFile('cities/modena/city.json', json({}), 0o120000)[0], /symbolic links/);
  assert.match(checkCityFile('cities/modena/city.json', json({}), 0o100755)[0], /executable bit/);
  assert.match(checkCityFile('cities/Modena/city.json', json({}))[0], /lowercase/);
  assert.match(checkCityFile('cities/modena/big.json', Buffer.alloc(9 * 1024 * 1024, 0x20))[0], /larger than 8 MB/);
});

test('a shape module is pure geometry', () => {
  const ok = "import * as THREE from 'three';\nimport { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';\nimport { ring } from './polygon.js';\n// fetch is mentioned only in a comment\nexport default part => new THREE.BoxGeometry(1, 1, 1);";
  assert.deepEqual(checkShapeModule('src/rendering/shapes/trullo.js', ok), []);
  assert.match(checkShapeModule('s.js', "import x from '../viewer.js';")[0], /imports “\.\.\/viewer\.js”/);
  assert.match(checkShapeModule('s.js', "import x from 'https://evil.example/x.js';").join('\n'), /imports|https/);
  assert.match(checkShapeModule('s.js', "export default () => fetch('/x');")[0], /uses “fetch”/);
  assert.match(checkShapeModule('s.js', "export default () => import('./x.js');")[0], /uses “import\s*\(”/);
  assert.match(checkShapeModule('s.js', 'export default () => document.cookie;')[0], /uses “document”/);
  assert.match(checkShapeModule('s.js', 'export default () => eval("1");')[0], /uses “eval”/);
});
