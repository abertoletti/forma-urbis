// Shared by the compiler, the validator, impact analysis and authoring tools.
export function* components(parts, prefix = 'geometry', depth = 0, start = -Infinity, end = Infinity) {
  if (!Array.isArray(parts) || depth > 8) return;
  for (const [i, part] of parts.entries()) {
    if (part?.shape !== 'component') continue;
    const field = prefix + '/parts/' + i;
    const from = Math.max(start, part.from ?? -Infinity);
    const until = Math.min(end, part.until ?? Infinity);
    yield { part, field, from, until };
    yield* components(part.parts, field, depth + 1, from, until);
  }
}

export function* attributeBases(object) {
  for (const [i, item] of (object.attributes ?? []).entries()) yield ['attributes/' + i, item.basis];
  for (const form of [object, ...object.configurations ?? []]) {
    const prefix = form === object ? 'geometry' : 'configurations/' + form.id + '/geometry';
    for (const { part, field } of components(form.geometry.parts, prefix)) {
      if (part.basis?.revision) yield [field, part.basis];
    }
  }
}

export function validAt(item, year) {
  if (item.observedYear != null && item.validFrom == null && item.validUntil == null) return year === item.observedYear;
  return (item.validFrom == null || year >= item.validFrom) && (item.validUntil == null || year <= item.validUntil);
}

// The compiler expands configurations into separate objects. Only evaluate parts
// of the current form, with all enclosing component date limits applied.
export function activeAttributes(object, year) {
  if (year < object.geometry_from || year >= object.geometry_until) return [];
  const items = object.attributes ?? [];
  if (!items.some(a => a.part)) return items;
  const names = new Set();
  for (const {part,from,until} of components(object.geometry))
    if (from <= year && year <= until) names.add(part.name);
  return items.filter(a => !a.part || names.has(a.part));
}

export function extrapolations(object, year) {
  const items = activeAttributes(object, year);
  return items.filter(a => !items.some(b =>
    b.property === a.property && b.part === a.part && validAt(b, year)));
}

export function testimoniesOf(object, index = year => year) {
  const records = object.phases.filter(f => f.testimony).map(f => ({
    year:index(f.year), event:f.id, revision:f.base.revision, ...f.testimony,
  }));
  return records.length ? { testimonies: records } : {};
}
