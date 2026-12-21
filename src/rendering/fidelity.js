import { extrapolations } from '../../protocol/attributes.mjs';

export const finishes = {
  stone: '#cfbfa8', marble: '#e5c4ba', plaster: '#e4d8bf', wood: '#805638',
  metal: '#686963', brick: '#b56546', tile: '#a44e34',
};

export function renderingStatus(o, state, year) {
  const r = o.rendering ?? {};
  const affected = new Set(extrapolations(o,year).map(a => a.part));
  const expired = affected.size > 0;
  const inferred = Boolean(state.estimated || state.phase?.illustrative || o.illustrative_geometry ||
    ['estimated','hypothetical','schematic'].includes(r.position) ||
    ['hypothetical','estimated'].includes(r.height) || ['schematic','hypothetical'].includes(r.shape));
  const uncertain = inferred || expired;
  const documented = !uncertain && state.visible && state.condition === 'present' && state.phase?.precision === 'documented';
  return { expired, affected, inferred, uncertain, documented };
}

export function highlightPart(status, component, mode) {
  if (mode !== 'documentary') return null;
  if (status.affected.has(undefined) || component?.names?.some(name => status.affected.has(name))) return 'outside';
  return status.inferred || component?.illustrative ? 'inferred' : null;
}

export function hasEvidence(state, year) {
  if (state.testimonies?.length) return true;
  const phase = state.phase;
  return !!phase && (state.visible || ['construction_unknown','under_construction'].includes(state.condition))
    && ((Number.isFinite(phase.evidence_year) && year >= phase.evidence_year) ||
      (phase.precision === 'documented' && !phase.illustrative));
}

export function detailLevel(distance) {
  return distance < 95 ? 3 : distance < 280 ? 2 : distance < 750 ? 1 : 0;
}

// Keep large architectural features legible at the next scale. Allow a small
// retreat before dropping a visible detail to avoid flicker during orbit.
export function showDetail(level, distance, pixels, previous = false) {
  const margin = previous ? 1.12 : 1;
  return level <= detailLevel(distance / margin) || pixels * margin >= [0,6,11,26][level];
}

export function minimumDetail(geometry, component, shape) {
  if (component?.detail) return ['city','district','square','close'].indexOf(component.detail);
  if (shape === 'band' || shape === 'pinnacles') return 1;
  if (!component) return 0;
  const {min, max} = geometry.boundingBox;
  const size = Math.max(max.x-min.x, max.y-min.y, max.z-min.z);
  return size < 1 ? 3 : size < 3 ? 2 : size < 6 ? 1 : 0;
}
