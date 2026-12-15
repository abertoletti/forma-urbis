const get = id => document.getElementById(id);
const chapters = {
  1196: ['Scopri quando iniziano i lavori', 'L’iscrizione sul portale data l’inizio dei lavori. Quanto si costruì nel primo anno resta incerto.'],
  1205: [get('feature-title').textContent, get('feature-text').textContent],
  1216: ['Segui i primi usi', 'Il Battistero è già in uso. Non sappiamo con precisione quanto fosse avanzato il cantiere.'],
  1270: ['Ritrova la piazza dopo decenni', 'Il Battistero viene consacrato, 74 anni dopo l’inizio dei lavori.'],
};

// Commit the image and its caption together, even when requests finish out of order.
function bindYears(selector, image, urlFor, render) {
  const buttons = document.querySelectorAll(selector);
  let request = 0;
  for (const button of buttons) {
    button.addEventListener('click', async () => {
      const current = ++request;
      const year = Number(button.dataset.year);
      const next = new Image();
      next.src = urlFor(year);
      try {
        await next.decode();
      } catch {
        // Keep the text and the link to the live viewer usable without a preview.
        if (current !== request) return;
        image.removeAttribute('src');
      }
      if (current !== request) return;
      for (const item of buttons) item.setAttribute('aria-pressed', String(item === button));
      render(year);
      if (next.naturalWidth) image.src = next.src;
      else image.alt = 'Immagine non disponibile per il ' + year;
    });
  }
}

const preview = get('scene-preview');
bindYears('.chapters button', preview, year => new URL(`./img/parma-${year}.webp`, import.meta.url).href, year => {
  const [title, text] = chapters[year];
  get('feature-year').textContent = year;
  get('feature-title').textContent = title;
  get('feature-text').textContent = text;
  preview.alt = 'Ricostruzione di Piazza Duomo a Parma nel ' + year;
  const scene = `./cities/parma/#year=${year}&scene=piazza-duomo`;
  get('enter-scene').href = scene;
  get('feature-source').href = scene + '&place=battistero';
});

// The city server serves layer catalogues as JSON in preview and production.
async function bindArchive() {
  const response = await fetch('./cities/parma/layers.json');
  if (!response.ok) throw new Error('Layer catalogue unavailable');
  const { maps } = await response.json();
  const sheet = get('sheet-image');
  const mapFor = year => maps.find(map => map.year === year);
  bindYears('.sheet button', sheet, year => './cities/parma/' + mapFor(year).file, year => {
    const map = mapFor(year);
    sheet.alt = map.name + ' · Parma, ' + year;
    get('sheet-source').href = map.url;
    get('sheet-source').textContent = map.name;
    get('archive-link').href = './cities/parma/#year=' + year + '&maps=1&layer=none';
    get('archive-link').textContent = 'Apri ' + (year === 1853 ? 'la carta' : 'la foto') + ' del ' + year + ' in 3D →';
  });
}
bindArchive().catch(() => {
  get('sheet-source').textContent = 'Carta storica regionale · Altre carte non disponibili';
  document.querySelector('.sheet [role="group"]').hidden = true;
});
