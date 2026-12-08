// The text of an error report, shared by the form and by the report service.
export const LIMITS = { city: 80, place: 120, problem: 3000, sources: 3000, name: 80 };

/** Trim every field to its limit. Returns null when the two required fields are missing. */
export function clean(fields) {
  const report = {};
  for (const [name, limit] of Object.entries(LIMITS)) report[name] = String(fields[name] ?? '').trim().slice(0, limit);
  return report.city && report.problem ? report : null;
}

export function title(report) {
  return `${report.city}: ${report.place || report.problem.split('\n')[0].slice(0, 70)}`;
}

export function body(report) {
  return [
    `**Città e luogo**\n${report.city}${report.place ? ' · ' + report.place : ''}`,
    `**Che cosa non torna**\n${report.problem}`,
    report.sources ? `**Che cosa dicono le fonti**\n${report.sources}` : null,
    report.name ? `Segnalato da ${report.name} dal sito di Forma Urbis.` : 'Segnalato dal sito di Forma Urbis.',
  ].filter(Boolean).join('\n\n');
}
