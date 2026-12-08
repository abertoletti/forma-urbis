// Validate every city package in the tree and report which ones are ready for publication.
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readContext, readPackage } from '../protocol/package.mjs';
import { validateContext, validatePackage, validateStructure } from '../protocol/validate.mjs';

/**
 * Return one report per directory in `cities/`, with the package that was read. A city is published
 * once every basis it uses is accepted; until then the atlas shows it as a draft. Two packages cannot
 * claim the same ISTAT municipality code.
 */
export async function checkCities(root) {
  let ids = [];
  try {
    ids = readdirSync(path.join(root, 'cities'), { withFileTypes: true }).filter(entry => entry.isDirectory()).map(entry => entry.name).sort();
  } catch { /* A tree without cities has nothing to validate. */ }
  const reports = [];
  for (const id of ids) {
    const manifest = path.join('cities', id, 'city.json');
    const report = { id, manifest, issues: [], published: false, city: null };
    reports.push(report);
    try {
      const city = await readPackage(path.join(root, manifest));
      report.city = city;
      if (city.manifest.id !== id) report.issues.push(`manifest.id is “${city.manifest.id}”. It must match the directory name “${id}”.`);
      report.issues.push(...validatePackage(city));
      if (!validateStructure(city).length && (city.manifest.context || city.scenes.some(scene => scene.osm))) {
        const context = await readContext(path.join(root, manifest), city);
        report.issues.push(...context.issues, ...validateContext(city, context.files));
      }
      report.published = !report.issues.length && !validatePackage(city, { publication: true }).length;
    } catch (failure) {
      report.issues.push(failure.message);
    }
  }
  const byCode = new Map();
  for (const report of reports) {
    const code = report.city?.manifest.istat;
    if (code) byCode.set(code, [...(byCode.get(code) ?? []), report]);
  }
  for (const [code, claimants] of byCode) {
    if (claimants.length < 2) continue;
    for (const report of claimants) {
      const others = claimants.filter(other => other !== report).map(other => other.manifest).join(', ');
      report.issues.push(`manifest.istat ${code} is also claimed by ${others}. One package per municipality.`);
      report.published = false;
    }
  }
  return reports;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const root = args.includes('--root') ? args[args.indexOf('--root') + 1] : fileURLToPath(new URL('..', import.meta.url));
  const reports = await checkCities(root);
  for (const { id, manifest, issues, published } of reports) {
    if (issues.length) console.error(`${manifest}\n` + issues.map(issue => '  ' + issue).join('\n'));
    else console.log(`${id}: valid, ${published ? 'every decision accepted' : 'explorable, with claims still to verify'}`);
  }
  if (reports.some(report => report.issues.length)) process.exit(1);
}
