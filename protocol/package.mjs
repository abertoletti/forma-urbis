import { attributeBases } from './attributes.mjs';
import { readFile, realpath } from 'node:fs/promises';
import path from 'node:path';
import { validateManifest } from "./validate.mjs";
import { contextFiles } from './atlas.mjs';

import { importV1 } from './import-v1.mjs';

const legacyNames = { sources: 'fonti', evidence: 'evidenze', claims: 'affermazioni', revisions: 'revisioni', scenes: 'scene' };
export const collections = ["sources", "evidence", "claims", "revisions", "scenes"];
// Optional 2.1 collections, read only when the manifest declares them.
export const optionalCollections = ["population"];

async function readJson(file) {
  try {
    return JSON.parse((await readFile(file, 'utf8')).replace(/^\uFEFF/, ''));
  } catch (failure) {
    throw new Error(`${file}: ${failure.message}`);
  }
}

async function packageFile(root, ref, where) {
  if (typeof ref !== 'string' || !ref.endsWith('.json') || /[:\\]/.test(ref) ||
      ref.split('/').some((part) => !part || part === '.' || part === '..')) {
    throw new Error(`${where}: expected a relative JSON file path inside the package`);
  }
  const destination = await realpath(path.join(root, ref)).catch(() => {
    throw new Error(`${where}: ${ref} does not exist; the path is relative to the manifest`);
  });
  const relative = path.relative(root, destination);
  if (relative.split(path.sep)[0] === '..' || path.isAbsolute(relative)) {
    throw new Error(`${where}: file outside the package`);
  }
  return destination;
}

/**
 * Read the context files a 2.1 manifest declares (and the dated vegetation its layer catalogue
 * names) into { files: { path: data }, issues }. Unreadable files become issues, not exceptions.
 */
export async function readContext(manifestPath, cityPackage) {
  const root = path.dirname(await realpath(manifestPath));
  const files = {};
  const issues = [];
  const attempted = new Set();
  for (;;) {
    const pending = contextFiles(cityPackage, files).filter(({ path: file }) => !attempted.has(file));
    if (!pending.length) break;
    for (const { path: file, role } of pending) {
      attempted.add(file);
      try {
        files[file] = await readJson(await packageFile(root, file, role));
      } catch (failure) {
        issues.push(failure.message.startsWith(role) ? failure.message : `${role}: ${failure.message}`);
      }
    }
  }
  return { files, issues };
}

export async function readPackage(manifestPath) {
  const file = await realpath(manifestPath);
  const root = path.dirname(file);
  const content = await readJson(file);
  if (content?.manifesto?.protocollo === '1.0') return importV1(content);
  if (content && Object.hasOwn(content, "manifest")) return content;
  const legacy = content?.protocollo === '1.0';
  const manifest = legacy ? importV1({ manifesto: content }).manifest : content;
  const issues = validateManifest(manifest);
  if (issues.length) throw new Error(issues.join('\n'));
  const cityPackage = legacy ? { manifesto: content } : { manifest };
  for (const name of [...collections, ...optionalCollections]) {
    const ref = manifest.collections?.[name];
    if (ref === undefined && optionalCollections.includes(name)) continue;
    const destination = await packageFile(root, ref, `manifest.collections.${name}`);
    cityPackage[legacy ? legacyNames[name] : name] = await readJson(destination);
  }
  return legacy ? importV1(cityPackage) : cityPackage;
}

// Include scene fields using an earlier decision on the same claim.
// This keeps impact analysis available while references are being updated.
export function impact(p, type, id) {
  const types = ["sources", "evidence", "claims", "revisions"];
  if (!types.includes(type) || !p[type].some((r) => r.id === id)) {
    throw new Error(`Unknown record: ${type}/${id}`);
  }
  const evidence = new Set(p.evidence.filter((e) =>
    (type === "sources" && (e.source === id || e.witness === id)) ||
    (type === "evidence" && e.id === id)).map((e) => e.id));
  const claims = new Set(p.claims.filter((a) =>
    (type === "claims" && a.id === id) ||
    [...a.evidence, ...a.opposing].some((e) => evidence.has(e))).map((a) => a.id));
  for (const r of p.revisions) {
    if ((type === "revisions" && r.id === id) || r.evidence.some((e) => evidence.has(e))) {
      claims.add(r.claim);
    }
  }
  const revisions = p.revisions.filter((r) => claims.has(r.claim));
  const ids = new Set(revisions.map((r) => r.id));
  const uses = [];
  for (const scene of p.scenes) {
    for (const o of scene.objects) {
      if (type === 'sources' && o.survey?.source === id)
        uses.push({ scene:scene.id, object:o.id, field:'survey/source', revision:null });
      const bases = [...attributeBases(o), ...Object.entries(o.bases), ...o.phases.map((f) => ["phases/" + f.id, f.base])];
      for (const note of o.historicalNotes ?? []) bases.push(["historicalNotes/" + note.revision, note]);
      for (const configuration of o.configurations ?? []) {
        const field = "configurations/" + configuration.id;
        bases.push([field, configuration.base]);
        for (const [name, base] of Object.entries(configuration.bases)) bases.push([field + '/' + name, base]);
      }
      for (const [i, caption] of (o.effect?.captions ?? []).entries()) bases.push(["effect/captions/" + i, caption.base]);
      for (const [field, base] of bases) {
        if (ids.has(base.revision)) uses.push({ scene: scene.id, object: o.id, field, revision: base.revision });
      }
    }
    for (const e of scene.events ?? []) {
      if (ids.has(e.base.revision)) uses.push({ scene: scene.id, object: null, field: "events/" + e.id, revision: e.base.revision });
    }
  }
  for (const [i, item] of (p.population ?? []).entries()) {
    if (ids.has(item.base.revision)) uses.push({ scene: null, object: null, field: "population/" + i, revision: item.base.revision });
  }
  return { claims: [...claims], revisions: revisions.map((r) => r.id), uses };
}
