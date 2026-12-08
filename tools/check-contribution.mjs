// Guard the boundaries of a contribution: a city is data, the shape kit is
// sandboxed geometry code, and everything else is the shared platform.
import { execFileSync } from 'node:child_process';
import { lstatSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const CITY_ROOT = 'cities/';
const CITY_ID = /^[a-z0-9][a-z0-9-]*$/;
const CITY_PATH = /^[a-z0-9][a-z0-9._-]*$/;
const CITY_FILES = { json: 8, md: 1, png: 6, jpg: 6, jpeg: 6, webp: 6 };
const KIT_FILES = [
  /^protocol\/shapes\/[a-z0-9_-]+\.json$/,
  /^src\/rendering\/shapes\/[a-z0-9_-]+\.js$/,
  /^test\/shape-kit\.test\.js$/,
  /^docs\/shape-kit\.md$/,
];
const SHAPE_MODULE = /^src\/rendering\/shapes\/[a-z0-9_-]+\.js$/;
const SHAPE_IMPORTS = [/^three$/, /^three\/addons\/[\w./-]+\.js$/, /^\.\/[a-z0-9_-]+\.js$/];
const SHAPE_FORBIDDEN = /\b(fetch|XMLHttpRequest|WebSocket|EventSource|eval|Function|document|window|globalThis|self|localStorage|sessionStorage|indexedDB|navigator|location|importScripts|Worker|process|require)\b|\bimport\s*\(|https?:\/\//;
// Italian prose contains “Data:”, so data, file and blob count only where an address starts.
const ACTIVE_CONTENT = /<\s*(script|iframe|object|embed|svg|style|link|meta|form|img|a)\b|\bon(error|load|click|mouse[a-z]+|focus)\s*=|\b(javascript|vbscript)\s*:|(^|\()\s*(data|file|blob):\S/i;

/** Sort a repository path into the contribution area it belongs to. */
export function classify(path) {
  if (path.startsWith(CITY_ROOT)) {
    const [id, ...rest] = path.slice(CITY_ROOT.length).split('/');
    return rest.length ? { area: 'city', city: id } : { area: 'platform' };
  }
  return KIT_FILES.some(pattern => pattern.test(path)) ? { area: 'kit' } : { area: 'platform' };
}

/** A contribution from outside the maintainers stays within one area. */
export function checkScope(paths, { trusted = false } = {}) {
  if (trusted) return [];
  const areas = paths.map(path => ({ path, ...classify(path) }));
  const cities = [...new Set(areas.filter(a => a.area === 'city').map(a => a.city))];
  const platform = areas.filter(a => a.area === 'platform').map(a => a.path);
  const kit = areas.some(a => a.area === 'kit');
  const issues = [];
  if (cities.length > 1) issues.push(`A city contribution changes one city. This one changes ${cities.join(', ')}. Open one pull request per city.`);
  if (cities.length && kit) issues.push('Propose a new shape for the shared kit in its own pull request, then use it from the city package.');
  if (platform.length && (cities.length || kit)) {
    issues.push(`A ${cities.length ? 'city' : 'shape'} contribution cannot change the shared platform: ${platform.join(', ')}. ` +
      (cities.length ? `Keep the change inside ${CITY_ROOT}${cities[0]}/` : 'Keep the change inside the shape kit') + ' and open an issue for what the platform is missing.');
  }
  // The review rules and agent instructions decide how other contributions are judged.
  const reserved = platform.filter(path => /^(\.github\/|\.claude\/|package(-lock)?\.json$|vite\.config\.js$|tools\/(check|review)-|docs\/review\.md$|AGENTS\.md$)/.test(path));
  if (reserved.length) issues.push(`Only maintainers change dependencies, workflows, contribution checks and review rules: ${reserved.join(', ')}.`);
  return issues;
}

function isImage(extension, bytes) {
  const hex = bytes.subarray(0, 12).toString('hex');
  if (extension === 'png') return hex.startsWith('89504e470d0a1a0a');
  if (extension === 'webp') return hex.startsWith('52494646') && hex.slice(16) === '57454250';
  return hex.startsWith('ffd8ff');
}

function scanStrings(value, visit) {
  if (typeof value === 'string') visit(value);
  else if (value && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) {
      visit(key);
      scanStrings(item, visit);
    }
  }
}

/** A city package holds JSON records, Markdown notes and raster map sheets. */
export function checkCityFile(path, bytes, mode = 0o100644) {
  const issues = [];
  const [id, ...rest] = path.slice(CITY_ROOT.length).split('/');
  if (!CITY_ID.test(id)) issues.push(`${path}: the city directory uses lowercase letters, digits and hyphens.`);
  if (rest.some(part => part !== 'README.md' && !CITY_PATH.test(part))) issues.push(`${path}: use lowercase letters, digits, dots, hyphens and underscores in file names.`);
  if (mode === 0o120000) return [...issues, `${path}: symbolic links are not accepted.`];
  if (mode === 0o160000) return [...issues, `${path}: submodules are not accepted.`];
  if (mode === 0o100755) issues.push(`${path}: remove the executable bit.`);
  const extension = path.includes('.') ? path.slice(path.lastIndexOf('.') + 1) : '';
  const megabytes = CITY_FILES[extension];
  if (!megabytes) return [...issues, `${path}: a city package accepts only ${Object.keys(CITY_FILES).map(e => '.' + e).join(', ')} files. Rendering code, pages and styles belong to the shared platform.`];
  if (bytes.length > megabytes * 1024 * 1024) issues.push(`${path}: larger than ${megabytes} MB.`);
  if (extension === 'json') {
    let data;
    try {
      data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    } catch (error) {
      return [...issues, `${path}: not valid UTF-8 JSON (${error.message}).`];
    }
    let found;
    scanStrings(data, text => { found ??= text.match(ACTIVE_CONTENT)?.[0]; });
    if (found) issues.push(`${path}: contains markup or a non-web address (“${found.trim()}”). Records hold plain text and http(s) links.`);
  } else if (extension === 'md') {
    const found = bytes.toString('utf8').match(ACTIVE_CONTENT)?.[0];
    if (found) issues.push(`${path}: contains markup or a non-web address (“${found.trim()}”). Use plain Markdown.`);
  } else if (!isImage(extension, bytes)) {
    issues.push(`${path}: the content is not a ${extension.toUpperCase()} image.`);
  }
  return issues;
}

/** A shape builds geometry from its parameters and reaches nothing else. */
export function checkShapeModule(path, source) {
  const issues = [];
  const code = source.replace(/\/\*[\s\S]*?\*\/|(^|[^:'"`])\/\/.*$/gm, '$1');
  for (const [, specifier] of code.matchAll(/\b(?:import|export)\b[^'"`;]*?\bfrom\s*['"]([^'"]+)['"]|\bimport\s*['"]([^'"]+)['"]/g)) {
    if (specifier && !SHAPE_IMPORTS.some(pattern => pattern.test(specifier))) {
      issues.push(`${path}: imports “${specifier}”. A shape imports only three, three/addons and sibling shape modules.`);
    }
  }
  const forbidden = code.match(SHAPE_FORBIDDEN)?.[0];
  if (forbidden) issues.push(`${path}: uses “${forbidden.trim()}”. A shape is a pure function of its parameters, with no page, network or runtime access.`);
  return issues;
}

function walk(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const path = directory + '/' + entry.name;
    return entry.isDirectory() ? walk(path) : [path];
  });
}

function mode(path) {
  const stat = lstatSync(path);
  return stat.isSymbolicLink() ? 0o120000 : stat.mode & 0o111 ? 0o100755 : 0o100644;
}

/** Check file contents. Without a list, check every city and every shape in the tree. */
export function checkFiles(root, paths) {
  const list = paths ?? ['cities', 'src/rendering/shapes'].flatMap(directory => {
    try { return walk(root + '/' + directory).map(path => path.slice(root.length + 1)); } catch { return []; }
  });
  const issues = [];
  for (const path of list) {
    const area = classify(path).area;
    if (area === 'city') issues.push(...checkCityFile(path, mode(root + '/' + path) === 0o120000 ? Buffer.alloc(0) : readFileSync(root + '/' + path), mode(root + '/' + path)));
    else if (SHAPE_MODULE.test(path)) issues.push(...checkShapeModule(path, readFileSync(root + '/' + path, 'utf8')));
  }
  return issues;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const base = args.includes('--base') ? args[args.indexOf('--base') + 1] : null;
  const trusted = args.includes('--trusted');
  // A trusted workflow runs this file from the base branch against a separate checkout of the proposal.
  const root = args.includes('--root') ? args[args.indexOf('--root') + 1].replace(/\/$/, '') : fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
  const issues = [];
  if (base) {
    const raw = execFileSync('git', ['diff', '--name-status', '--no-renames', '-z', base + '...HEAD'], { cwd: root, encoding: 'utf8' }).split('\0');
    const changed = [], present = [];
    for (let i = 0; i + 1 < raw.length; i += 2) {
      changed.push(raw[i + 1]);
      if (raw[i] !== 'D') present.push(raw[i + 1]);
    }
    issues.push(...checkScope(changed, { trusted }), ...checkFiles(root, present));
  }
  issues.push(...checkFiles(root).filter(issue => !issues.includes(issue)));
  if (issues.length) {
    console.error(issues.join('\n'));
    process.exit(1);
  }
  console.log(base ? 'The contribution stays within its area.' : 'Cities and shapes contain only accepted files.');
}
