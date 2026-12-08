import test from 'node:test';
import assert from 'node:assert/strict';
import { body, clean, title } from '../src/landing/report-text.js';
import { handle, quote } from '../services/report/worker.js';

const env = { REPOSITORY: 'o/r', GITHUB_TOKEN: 't', ALLOWED_ORIGINS: 'https://site.example' };
const post = (fields, origin = 'https://site.example') => new Request('https://service.example/', {
  method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: typeof fields === 'string' ? fields : JSON.stringify(fields),
});

test('a report needs a city and a problem, and every field is capped', () => {
  assert.equal(clean({ city: 'Parma' }), null);
  assert.equal(clean({ problem: 'x' }), null);
  const report = clean({ city: ' Parma ', place: 'Battistero', problem: 'x'.repeat(5000), extra: 'ignored' });
  assert.equal(report.city, 'Parma');
  assert.equal(report.problem.length, 3000);
  assert.equal('extra' in report, false);
  assert.equal(title(report), 'Parma: Battistero');
  assert.match(body(report), /\*\*Che cosa non torna\*\*/);
  assert.match(title(clean({ city: 'Parma', problem: 'Il cantiere apre nel 1196\nnon nel 1197' })), /^Parma: Il cantiere apre nel 1196$/);
});

test('the service opens one labelled issue for a report from the site', async () => {
  const calls = [];
  const send = async (url, init) => { calls.push([url, JSON.parse(init.body), init.headers]); return Response.json({ html_url: 'https://github.com/o/r/issues/7' }); };
  const response = await handle(post({ city: 'Parma', problem: 'Ask @someone, see #12 <img src=x onerror=alert(1)>', name: 'Ada' }), env, send);
  assert.deepEqual(await response.json(), { ok: true, url: 'https://github.com/o/r/issues/7' });
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), 'https://site.example');
  const [url, issue, headers] = calls[0];
  assert.equal(url, 'https://api.github.com/repos/o/r/issues');
  assert.deepEqual(issue.labels, ['correction']);
  assert.doesNotMatch(issue.body, /@someone|#12|<img/);
  assert.match(issue.body, /Segnalato da Ada/);
  assert.equal(headers.Authorization, 'Bearer t');
});

test('the service refuses everything else without calling GitHub', async () => {
  const never = async () => { throw new Error('called'); };
  assert.equal((await handle(post({ city: 'Parma', problem: 'x' }, 'https://evil.example'), env, never)).status, 403);
  assert.equal((await handle(post({ city: 'Parma' }), env, never)).status, 400);
  assert.equal((await handle(post('{'), env, never)).status, 400);
  assert.equal((await handle(post({ city: 'Parma', problem: 'x'.repeat(20_000) }), env, never)).status, 413);
  assert.equal((await handle(new Request('https://service.example/', { headers: { Origin: 'https://site.example' } }), env, never)).status, 405);
  const bot = await handle(post({ city: 'Parma', problem: 'x', website: 'https://spam.example' }), env, never);
  assert.deepEqual(await bot.json(), { ok: true });
  const limited = await handle(post({ city: 'Parma', problem: 'x' }), { ...env, LIMITER: { limit: async () => ({ success: false }) } }, never);
  assert.equal(limited.status, 429);
  assert.equal((await handle(post({ city: 'Parma', problem: 'x' }), env, async () => new Response('', { status: 500 }))).status, 502);
});

test('quoted text cannot ping, embed or hide anything', () => {
  assert.equal(quote('a <!-- hidden --> b ![p](https://e.example/p.png) <b>c</b>'), 'a  b p c');
});
