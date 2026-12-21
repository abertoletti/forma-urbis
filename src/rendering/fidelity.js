import { validAt } from '../../protocol/attributes.mjs';

export const finishes = {
  stone: '#cfbfa8', marble: '#e5c4ba', plaster: '#e4d8bf', wood: '#805638',
  metal: '#686963', brick: '#b56546', tile: '#a44e34',
};

export function renderingStatus(o, state, year) {
  const r = o.rendering ?? {};
  const expired = o.attributes?.some(a => !validAt(a, year) &&
    !o.attributes.some(b => b.property === a.property && b.part === a.part && validAt(b, year)));
  const uncertain = state.estimated || state.phase?.illustrative || expired || o.illustrative_geometry ||
    ['estimated','hypothetical','schematic'].includes(r.position) ||
    ['hypothetical','estimated'].includes(r.height) || ['schematic','hypothetical'].includes(r.shape);
  return { expired, uncertain:Boolean(uncertain), documented: Boolean(!uncertain && state.phase?.precision === 'documented') };
}

export function hasEvidence(state, year) {
  const phase = state.phase;
  return !!phase && (state.visible || ['construction_unknown','under_construction'].includes(state.condition))
    && ((Number.isFinite(phase.evidence_year) && year >= phase.evidence_year) ||
      (phase.precision === 'documented' && !phase.illustrative));
}

export function detailLevel(distance) {
  return distance < 95 ? 3 : distance < 280 ? 2 : distance < 750 ? 1 : 0;
}
export function minimumDetail(geometry, component, shape) {
  if (component?.detail) return ['city','district','square','close'].indexOf(component.detail);
  if (shape === 'band' || shape === 'pinnacles') return 1;
  if (!component) return 0;
  const {min, max} = geometry.boundingBox;
  const size = Math.max(max.x-min.x, max.y-min.y, max.z-min.z);
  return size < 1 ? 3 : size < 3 ? 2 : size < 6 ? 1 : 0;
}
