// Shared by the compiler, the validator, impact analysis and authoring tools.
export function* components(parts, prefix = 'geometry', depth = 0) {
  if (!Array.isArray(parts) || depth > 8) return;
  for (const [i, part] of parts.entries()) {
    if (part?.shape !== 'component') continue;
    const field = prefix + '/parts/' + i;
    yield { part, field };
    yield* components(part.parts, field, depth + 1);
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
  return (item.validFrom == null || year >= item.validFrom) && (item.validUntil == null || year <= item.validUntil);
}
