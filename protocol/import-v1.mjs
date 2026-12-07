// Import boundary for the Italian 1.0 wire format. IDs, evidence and archival
// references are opaque, including keys in the map of evidence roles.
const fields = {
  'manifesto': 'manifest',
  'protocollo': 'protocol',
  'raccolte': 'collections',
  'nome': 'name',
  'origine': 'origin',
  'anni': 'years',
  'fonti': 'sources',
  'evidenze': 'evidence',
  'affermazioni': 'claims',
  'revisioni': 'revisions',
  'scene': 'scenes',
  'fonte': 'source',
  'titolo': 'title',
  'autore': 'author',
  'riferimento': 'reference',
  'versione': 'version',
  'riuso': 'reuse',
  'localizzatore': 'locator',
  'testimonianza': 'witness',
  'osservazione': 'observation',
  'limiti': 'limits',
  'affermazione': 'claim',
  'soggetto': 'subject',
  'proprieta': 'property',
  'valore': 'value',
  'precisione': 'precision',
  'contrarie': 'opposing',
  'motivazione': 'rationale',
  'incertezza': 'uncertainty',
  'revisione': 'revision',
  'precedente': 'previous',
  'ruoli': 'roles',
  'stato': 'state',
  'sostituitaDa': 'replacedBy',
  'oggetti': 'objects',
  'geometria': 'geometry',
  'tipo': 'type',
  'posizione': 'position',
  'anello': 'ring',
  'altezza': 'height',
  'punti': 'points',
  'larghezza': 'width',
  'illustrativa': 'illustrative',
  'basi': 'bases',
  'fasi': 'phases',
  'assetti': 'configurations',
  'noteStoriche': 'historicalNotes',
  'anno': 'year',
  'da': 'from',
  'allestimento': 'staging',
  'nota': 'note',
  'a': 'to',
  'data': 'date',
  'alias': 'aliases',
};
const terms = {
  'trasformazione': 'transformation',
  'punto': 'point',
  'linea': 'line',
  'evento': 'event',
  'comparsa': 'appearance',
  'cantiere': 'construction',
  'demolizione': 'demolition',
  'scomparsa': 'disappearance',
  'medievale': 'medieval',
  'moderna': 'earlyModern',
  'novecento': 'twentiethCentury',
  'inizio-lavori': 'work-start',
  'inizio-presenza': 'presence-start',
  'fine-presenza': 'presence-end',
  'attestazione': 'attestation',
  'presenza': 'presence',
  'costruzione': 'constructionPeriod',
  'accolta': 'accepted',
  'proposta': 'proposed',
  'respinta': 'rejected',
  'sostituita': 'superseded',
  'contestata': 'contested',
  'favorevole': 'supporting',
  'contraria': 'opposing',
  'contesto': 'context',
  'documentata': 'documented',
  'stimata': 'estimated',
  'convenzionale': 'conventional',
  'geometria': 'geometry',
  'altezza': 'height',
  'posizione': 'position',
  'punti': 'points',
  'anello': 'ring',
  'larghezza': 'width',
  'tipo': 'type',
};
const translate = (table, key) => Object.hasOwn(table, key) ? table[key] : key;

function convert(record, field = '', property = '') {
  if (field === 'valore' && property === 'tipo') return translate(terms, record);
  if (field === 'valore' && property !== 'geometria') return record;
  if (Array.isArray(record)) return record.map(item => convert(item, field, property));
  if (record === null || typeof record !== 'object') {
    if (field === 'protocollo' && record === '1.0') return '2.0';
    if (['tipo', 'proprieta', 'stato', 'precisione', 'allestimento'].includes(field)) return translate(terms, record);
    return record;
  }
  if (field === 'ruoli') {
    return Object.fromEntries(Object.entries(record).map(([id, role]) => [id, translate(terms, role)]));
  }
  const entries = Object.entries(record).map(([key, value]) => [
    translate(fields, key), convert(value, key, record.proprieta),
  ]);
  if (new Set(entries.map(([key]) => key)).size !== entries.length) throw new Error('Mixed v1 and v2 fields in a record.');
  return Object.fromEntries(entries);
}

export function importV1(bundle) {
  if (bundle?.manifesto?.protocollo !== '1.0') throw new Error('Expected a version 1.0 package.');
  return convert(bundle);
}
