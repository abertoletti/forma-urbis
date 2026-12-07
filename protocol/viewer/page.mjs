const escape = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);

// Fill the data-dependent slots in the Parma atlas page for a protocol package.
export function packagePage(template, manifest, atlasLink, publicDraft = false) {
  const name = atlasLink ? new URL(atlasLink, 'http://localhost').searchParams.get('city') : manifest.name;
  const title = escape(name) + ' nel tempo';
  const site = 'https://abertoletti.github.io/italia-nel-tempo/';
  const back = escape(atlasLink ?? site + '?city=' + encodeURIComponent(name) + '#mappa');
  const join = escape((atlasLink ? atlasLink.split('?')[0] : site) + 'contribuire.html?city=' + encodeURIComponent(name));
  const slots = {
    metadata: '<title>' + title + '</title>',
    badge: '<h1>' + title + '</h1>' + (publicDraft ? '<span>Bozza in revisione</span> ' : '') + '<a class="contributor-link" href="' + back + '">Tutte le città</a> <a class="contributor-link" href="' + join + '">Partecipa</a>',
    loading: '<h2 class="loading-title">' + title + '</h2>',
    layers: `<div id="context-controls" hidden><label>Contesto urbano <select id="urban-context"><option value="none">Solo ricostruzione documentata</option><option value="modern">Base contemporanea</option></select></label>
      <details id="context-sources" hidden><summary>Fonti del tessuto illustrativo</summary><ul></ul></details></div>
      <div id="map-sheet-controls" hidden><label>Carta storica <select id="map-sheet"><option value="">Nessuna carta</option></select></label><p id="map-sheet-credit"></p></div>
      <details id="water-sources" hidden><summary>Fonti dei corsi d’acqua</summary><ul></ul></details>`,
    legend: '<p>Seleziona un luogo per consultarne la geometria, le date, le fonti e le decisioni di revisione. Le etichette indicano gli eventi documentati nell’anno mostrato.</p>',
    attribution: '<p class="attribution" id="attribution"></p>',
    entry: '<script type="importmap">{"imports":{"three":"./three/three.module.js","three/addons/":"./addons/"}}</script><script type="module" src="./viewer.js"></script>',
  };
  return template.replace(/<!-- atlas:(\w+) -->[\s\S]*?<!-- \/atlas -->/g, (_, key) => slots[key])
    .replace('href="/src/styles.css"', 'href="./styles.css"');
}
