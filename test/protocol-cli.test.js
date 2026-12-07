import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { once } from 'node:events';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import Ajv from 'ajv';
import { createPreviewServer } from "../protocol/preview.mjs";
import { readPackage } from "../protocol/package.mjs";

const run = promisify(execFile);
const tool = fileURLToPath(new URL("../tools/city.mjs", import.meta.url));
const example = fileURLToPath(new URL("../examples/parma-baptistery/", import.meta.url));

async function cli(command, manifest, ...args) {
  const { stdout } = await run(process.execPath, [tool, command, manifest, ...args], { cwd: tmpdir() });
  return JSON.parse(stdout);
}

test('An external package can be validated, exported and queried through the CLI', async (t) => {
  const external = await mkdtemp(path.join(tmpdir(), 'prova citta '));
  t.after(() => rm(external, { recursive: true, force: true }));
  await cp(example, external, { recursive: true });
  const manifest = path.join(external, "city.json");
  const check = await cli("validate", manifest, "--publication");
  assert.equal(check.profile, "publication");
  assert.match(check.sha256, /^[0-9a-f]{64}$/);
  const bundle = await cli("export", manifest);
  assert.deepEqual(bundle, await readPackage(manifest));
  const snapshot = path.join(external, 'versione.json');
  await run(process.execPath, [tool, "export", manifest, '--output', snapshot]);
  assert.deepEqual(await cli("validate", snapshot, "--publication"), check);
  assert.deepEqual(await cli("state", snapshot, '1196'), await cli("state", manifest, '1196'));
  for (const [year, events] of [[1195, []], [1196, ["inizio"]], [1197, []]]) {
    const state = await cli("state", manifest, String(year));
    assert.deepEqual(state.scenes[0].objects[0].events, events);
  }
  const impact = await cli("impact", manifest, "sources", 'fabbriceria');
  assert.deepEqual(impact.uses.map(u => u.field), ["phases/inizio"]);
  assert.deepEqual(await cli("impact", manifest, "sources", 'iscrizione-nord'), impact);
  const base = path.join(example, "city.json");
  assert.equal((await cli("history", manifest, base)).historyStatus, "preserved");
  const decisions = path.join(external, "research", "revisions.json");
  const rs = JSON.parse(await readFile(decisions));
  rs[0].author = 'attribution riscritta';
  await writeFile(decisions, JSON.stringify(rs));
  await assert.rejects(cli("history", manifest, base), { code: 1 });
});

test('The local preview exposes the package and required viewer assets', async t => {
  const p = await readPackage(path.join(example, "city.json"));
  const server = createPreviewServer(p);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); return new Promise(resolve => server.close(resolve)); });
  const url = 'http://127.0.0.1:' + server.address().port;
  assert.deepEqual(await (await fetch(url + "/city-package.json")).json(), p);
  const html = await (await fetch(url)).text();
  const parma = await readFile(new URL('../parma.html', import.meta.url), 'utf8');
  for (const id of ['scene', 'axis', 'dock', 'path', 'state-list', 'details', 'btn-legend', 'levels', 'btn-play']) {
    const tag = parma.match(new RegExp('<[^<>]+ id="' + id + '"[^<>]*>'))[0];
    assert.ok(html.includes(tag), 'Shared atlas element: ' + id);
  }
  assert.ok(html.includes('./viewer.js'));
  assert.ok(!html.includes('/src/main.js'));
  for (const asset of ['/', '/src/styles.css', '/src/time/slider.js', '/src/rendering/camera-mode.js', "/viewer.js", "/map.js", "/staging.js", "/styles.css", "/engine.mjs", "/src/time/engine.js",
    "/src/rendering/construction.js", '/addons/controls/OrbitControls.js', '/addons/utils/BufferGeometryUtils.js', '/three/three.module.js']) {
    const response = await fetch(url + asset, { method: 'HEAD' });
    assert.equal(response.status, 200, asset);
  }
  assert.equal((await fetch(url + '/package.json')).status, 404);
});

test('External readers can validate responses and resolve geometry through an alias', async () => {
  const root = new URL('../', import.meta.url);
  const manifest = fileURLToPath(new URL("trials/bologna/city.json", root));
  const schema = JSON.parse(await readFile(new URL("protocol/schema.json", root)));
  const responses = JSON.parse(await readFile(new URL("protocol/results.schema.json", root)));
  const ajv = new Ajv().addSchema(schema, 'schema.json').addSchema(responses, "results.schema.json");
  for (const [command, args] of [
    ["state", ['1355']], ["impact", ["sources", 'art-bonus']], ["details", ['1355', 'garisenda-dopo']],
  ]) {
    const data = await cli(command, manifest, ...args);
    const validate = ajv.compile({ $ref: "results.schema.json#/definitions/" + command });
    assert(validate(data), JSON.stringify(validate.errors));
    if (command === "details") {
      assert.equal(data.object, 'garisenda-prima');
      assert.equal(data.geometry.height, 47);
      assert.equal(data.state.configuration, 'abbassamento');
      assert.equal(data.historicalNotes[0].revision, 'pendenza-dante-r2');
    }
  }
  assert.equal((await cli("details", manifest, '1354', 'garisenda-dopo')).geometry.height, 60);
});
