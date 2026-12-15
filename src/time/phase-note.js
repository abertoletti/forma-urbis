import { formatYear } from './axis.js';

/** The granularity of a date (e.g. an interval) says nothing about its certainty. */
export function phaseNote(state, year, claim, entry) {
  const phase = state.phase;
  const span = `${formatYear(phase.from)}–${formatYear(phase.a)}`;
  const precision = [phase.precision, claim?.precision];
  const alteration = phase.type === 'construction' && phase.start_value != null && phase.start_value === phase.end_value;
  const documented = phase.precision === 'documented' && (!claim || claim.precision === 'documented');
  let dating;
  if (precision.includes('conventional')) {
    const source = entry?.time.label ? `La datazione indicata è «${entry.time.label}». ` : '';
    dating = `${source}Gli estremi ${span} sono convenzionali e servono alla navigazione.`;
  } else if (documented) {
    dating = `Lavori documentati nel periodo ${span}.`;
  } else {
    dating = `Il periodo ${span} è indicativo per questa fase.`;
  }
  let illustration;
  if (state.condition === 'in_transition') {
    illustration = 'La dissolvenza confronta due stati e non indica la durata reale del cambiamento.';
  } else if (alteration) {
    illustration = 'I ponteggi indicano i lavori su un edificio esistente. Il volume conserva la sagoma attuale.';
  } else {
    illustration = `Nel ${formatYear(year)} l’avanzamento del ${Math.round(state.value * 100)}% è una stima grafica lineare.`;
  }
  return [dating, illustration, phase.note].filter(Boolean).join(' ');
}
