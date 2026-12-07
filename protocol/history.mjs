import { isDeepStrictEqual } from 'node:util';
import { validatePackage } from "./validate.mjs";

/** Compare publications while preserving the record of evidence and decisions. */
export function checkHistory(before, after) {
  const issues = [];
  for (const [name, cityPackage] of [["before", before], ["after", after]]) {
    for (const failure of validatePackage(cityPackage)) issues.push(`${name}: ${failure}`);
  }
  if (issues.length) return issues;
  if (before.manifest.id !== after.manifest.id) {
    return [`Cannot compare different cities: ${before.manifest.id} and ${after.manifest.id}`];
  }

  const successorObjects = new Map();
  for (const scene of after.scenes) {
    for (const o of scene.objects) {
      for (const id of [o.id, ...(o.aliases ?? [])]) successorObjects.set(id, o.id);
    }
  }
  for (const scene of before.scenes) {
    for (const o of scene.objects) {
      const names = [o.id, ...(o.aliases ?? [])];
      const successors = new Set(names.map((id) => successorObjects.get(id)));
      // All names for an object must retire together or resolve to the same successor.
      if (successors.size > 1) {
        issues.push(`object ${o.id}: historical IDs and aliases must resolve to one object or retire together (${names.join(', ')})`);
      }
    }
  }

  const reviewedClaims = new Set(before.revisions.map((r) => r.claim));
  const usedEvidence = new Set(before.revisions.flatMap((r) => r.evidence));
  for (const a of before.claims) {
    for (const id of [...a.evidence, ...a.opposing]) usedEvidence.add(id);
  }
  const citedSources = new Set(before.evidence.flatMap((e) => [e.source, e.witness]));
  const protectedRecords = {
    revisions: new Set(before.revisions.map((r) => r.id)),
    claims: reviewedClaims,
    evidence: usedEvidence,
  };
  for (const collection of ["sources", "evidence", "claims", "revisions"]) {
    const subsequent = new Map(after[collection].map((r) => [r.id, r]));
    for (const original of before[collection]) {
      const current = subsequent.get(original.id);
      const context = `${collection}/${original.id}`;
      if (!current) {
        issues.push(`${context}: historical record removed`);
      } else if (protectedRecords[collection]?.has(original.id) && !isDeepStrictEqual(original, current)) {
        issues.push(`${context}: historical record changed. Keep the original and append a record`);
      } else if (collection === "sources" && citedSources.has(original.id) && current.version !== original.version) {
        issues.push(`${context}: edition already cited. Register the new edition as a separate source`);
      }
    }
  }
  return issues;
}
