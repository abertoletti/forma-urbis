// Report service: turns an error report sent from the site into a public GitHub issue,
// so that a visitor never needs a GitHub account. It runs as a Cloudflare Worker.
//
// Settings: GITHUB_TOKEN (secret, fine-grained, one repository, "Issues: read and write" only),
// REPOSITORY ("owner/name"), ALLOWED_ORIGINS (comma-separated site origins),
// and optionally a rate-limit binding named LIMITER.
import { body, clean, title } from '../../src/landing/report-text.js';

const MAX_BYTES = 16_000;

/** Reports are quoted text: they ping nobody, embed nothing and cannot close the quote. */
export function quote(text) {
  return text
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<\/?[a-zA-Z][^>]*>/g, '')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/@(?=[A-Za-z0-9])/g, '@​')
    .replace(/#(?=\d)/g, '#​');
}

export async function handle(request, env, send = fetch) {
  const origin = request.headers.get('Origin') ?? '';
  const allowed = (env.ALLOWED_ORIGINS ?? '').split(',').map(item => item.trim()).includes(origin);
  const cors = { 'Access-Control-Allow-Origin': allowed ? origin : 'null', 'Access-Control-Allow-Headers': 'Content-Type', Vary: 'Origin' };
  const answer = (status, value) => new Response(JSON.stringify(value), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (request.method !== 'POST') return answer(405, { error: 'method' });
  if (!allowed) return answer(403, { error: 'origin' });

  const text = await request.text();
  if (text.length > MAX_BYTES) return answer(413, { error: 'size' });
  let fields;
  try { fields = JSON.parse(text); } catch { return answer(400, { error: 'format' }); }
  if (!fields || typeof fields !== 'object') return answer(400, { error: 'format' });
  // A filled trap field is a bot: it gets a success and nothing is created.
  if (fields.website) return answer(200, { ok: true });
  const report = clean(fields);
  if (!report) return answer(400, { error: 'missing' });

  if (env.LIMITER) {
    const { success } = await env.LIMITER.limit({ key: request.headers.get('CF-Connecting-IP') ?? 'unknown' });
    if (!success) return answer(429, { error: 'rate' });
  }

  const response = await send(`https://api.github.com/repos/${env.REPOSITORY}/issues`, {
    method: 'POST',
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: 'Bearer ' + env.GITHUB_TOKEN,
      'Content-Type': 'application/json',
      'User-Agent': 'forma-urbis-report',
      'X-GitHub-Api-Version': '2022-11-28',
    },
    body: JSON.stringify({ title: quote(title(report)).slice(0, 200), body: quote(body(report)), labels: ['correction'] }),
  });
  if (!response.ok) return answer(502, { error: 'github' });
  return answer(200, { ok: true, url: (await response.json()).html_url });
}

export default { fetch: (request, env) => handle(request, env) };
