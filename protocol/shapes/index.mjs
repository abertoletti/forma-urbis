// Parameter contracts of the central shape kit. Each <id>.json describes one shape that
// src/rendering/shapes/<id>.js builds; see docs/shape-kit.md.
import Ajv from 'ajv';
import { readdirSync, readFileSync } from 'node:fs';

const folder = new URL('./', import.meta.url);
const definitions = readdirSync(folder)
  .filter((name) => name.endsWith('.json'))
  .sort()
  .map((name) => JSON.parse(readFileSync(new URL(name, folder), 'utf8')));

/** Shape definitions keyed by id: { id, title, description, params, example }. */
export const shapes = new Map(definitions.map((definition) => [definition.id, definition]));
export const shapeIds = [...shapes.keys()].sort();

const ajv = new Ajv({ allErrors: true });
const validators = new Map(definitions.map((definition) => [definition.id, ajv.compile(definition.params)]));

function describe(id, { instancePath, keyword, message, params }) {
  const where = `${id}${instancePath}`;
  if (keyword === 'additionalProperties') {
    const allowed = Object.keys(shapes.get(id).params.properties).join(', ');
    return `${where}: unknown parameter "${params.additionalProperty}" (allowed: ${allowed})`;
  }
  if (keyword === 'required') return `${where}: missing parameter "${params.missingProperty}"`;
  if (keyword === 'enum') return `${where}: ${message} (${params.allowedValues.join(', ')})`;
  if (keyword === 'const') return `${where}: ${message} ${JSON.stringify(params.allowedValue)}`;
  return `${where}: ${message}`;
}

/** Check one geometry part against its shape contract; returns human-readable issues, empty when valid. */
export function validatePart(part) {
  if (!part || typeof part !== 'object' || Array.isArray(part)) return ['part: expected an object with a "shape" field'];
  if (typeof part.shape !== 'string') return ['part: missing "shape"'];
  const validate = validators.get(part.shape);
  if (!validate) {
    return [`part: unknown shape "${part.shape}"; available shapes: ${shapeIds.join(', ')}. New shapes must be added to the central shape kit (docs/shape-kit.md).`];
  }
  if (validate(part)) return [];
  // Drop the generic "must match exactly one schema" summary when a more specific error explains it.
  const errors = validate.errors.length > 1 ? validate.errors.filter((e) => e.keyword !== 'oneOf') : validate.errors;
  return [...new Set(errors.map((e) => describe(part.shape, e)))];
}
