import { configurationFor, prepareCity, cityStateAt, yearIndex, yearFromIndex } from "./protocol/engine.mjs";
import { createMap } from "./map.js";

const $ = id => document.getElementById(id);
function node(tag, text, category) {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  if (category) el.className = category;
  return el;
}
const format = year => year < 0 ? `${-year} a.C.` : `${year} d.C.`;
const options = record => record.map(r => new Option(r.name, r.id));
const names = {
  event: "Event", appearance: "Appearance", construction: "Construction", demolition: "Demolition", disappearance: "Disappearance",
  point: "Point", volume: 'Volume', line: "Line",
};
const meters = new Intl.NumberFormat('it', { maximumFractionDigits: 2 });
function describeValue(a) {
  if ((a.property === "height" || a.property === "width") && typeof a.value === 'number') {
    return `${meters.format(a.value)} m`;
  }
  if ((a.property === "ring" || a.property === "points") && Array.isArray(a.value)) return `${a.value.length} vertici`;
  if (a.property === "position" && Array.isArray(a.value)) {
    return `${meters.format(a.value[0])} m est, ${meters.format(a.value[1])} m nord`;
  }
  if (a.property === "geometry" && a.value?.type) return names[a.value.type] ?? a.value.type;
  return typeof a.value === 'string' ? a.value : JSON.stringify(a.value);
}

function detailsEvidenceItem(e, sources, reason) {
  const source = sources.get(e.source);
  const details = node('details');
  details.append(node('summary', `${reason} · ${source.title}`));
  details.append(node('p', e.observation), node('p', `Localizzatore · ${e.locator}`), node('p', `Limiti · ${e.limits}`));
  if (e.witness) {
    const original = sources.get(e.witness);
    details.append(node('p', `Testimonianza di origine · ${original.title}. ${original.reference}`));
  }
  details.append(node('p', [source.author, source.version].join(' · ')));
  if (/^https?:\/\//i.test(source.reference)) {
    const link = node("a", 'Consulta la fonte');
    link.href = source.reference;
    details.append(link);
  } else details.append(node('p', source.reference));
  details.append(node('p', `Riuso · ${source.reuse}`, "note"));
  return details;
}

function detailsBase(title, base, indices, claimInDraft) {
  const section = node('section', undefined, 'traccia');
  section.append(node('h3', title));
  if (base.illustrative) section.append(node('p', `Resa illustrativa · ${base.illustrative}`));
  if (!base.revision && !claimInDraft) return section;
  const r = indices.revisions.get(base.revision);
  const a = claimInDraft ?? indices.claims.get(r.claim);
  section.append(node('p', `${a.property} · ${describeValue(a)}`));
  section.append(node('p', `Precisione ${a.precision}. ${a.rationale}`));
  if (a.uncertainty) {
    const namesBounds = { year: 'della data', from: "dell’inizio", to: 'della fine' };
    for (const [bound, [min, max]] of Object.entries(a.uncertainty)) {
      section.append(node('p', `Margine di incertezza ${namesBounds[bound]} · da ${format(min)} a ${format(max)}`));
    }
  }
  section.append(node('p', r ? `Revisione ${r.state} · ${r.author} · ${r.date}. ${r.rationale}` : 'In attesa della prima revisione.', r?.state === "contested" ? "notice" : "note"));
  const predecessors = node('details');
  predecessors.append(node('summary', 'Revisioni precedenti'));
  for (let p = r?.previous; p;) {
    const revision = indices.revisions.get(p);
    predecessors.append(node('p', `${revision.date} · ${revision.author} · ${revision.state}. ${revision.rationale}`));
    for (const id of revision.evidence) {
      predecessors.append(detailsEvidenceItem(indices.evidence.get(id), indices.sources, labelRole(revision.roles?.[id])));
    }
    p = revision.previous;
  }
  if (r?.previous) section.append(predecessors);
  const citations = new Map(a.evidence.map(id => [id, 'A favore']));
  for (const id of a.opposing) citations.set(id, "Opposing");
  for (const id of r?.evidence ?? []) {
    if (r.roles?.[id] || !citations.has(id)) citations.set(id, labelRole(r.roles?.[id]));
  }
  for (const [id, role] of citations) {
    section.append(detailsEvidenceItem(indices.evidence.get(id), indices.sources, role));
  }
  return section;
}

function labelRole(role) {
  return { supporting: 'A favore nella revisione', opposing: 'Contraria nella revisione', context: 'Contesto della revisione' }[role] ?? 'Discussa in revisione';
}

function phasesForYear(object, state) {
  return object.phases.filter(f => f.id === state.phase || state.events.includes(f.id));
}

function showResearch(cityPackage, indices) {
  $("legend").textContent = 'Il pacchetto contiene la ricerca. Nessuna scena da visualizzare.';
  $("drawing").hidden = true;
  document.querySelector(".panel-time").hidden = true;
  $("scenes").disabled = true;
  const selector = $("objects");
  document.querySelector("label[for=\"objects\"]").textContent = 'Catalogo della ricerca';
  const supersededIds = new Set(cityPackage.revisions.map(r => r.previous));
  const entries = [];
  const current = new Map(cityPackage.revisions.filter(r => !supersededIds.has(r.id)).map(r => [r.claim, r]));
  for (const a of cityPackage.claims) {
    const r = current.get(a.id);
    entries.push({
      name: `${a.subject} · ${a.property}`,
      show: () => detailsBase(a.subject, { revision: r?.id }, indices, a),
    });
  }
  for (const f of cityPackage.sources) {
    entries.push({
      name: f.title,
      show() {
        const section = node('section');
        section.append(node('h2', f.title), node('p', `${f.author} · ${f.version}`), node('p', f.reference), node('p', f.reuse, "note"));
        for (const e of cityPackage.evidence.filter(e => e.source === f.id)) section.append(detailsEvidenceItem(e, indices.sources, e.locator));
        return section;
      },
    });
  }
  selector.replaceChildren(...entries.map((v, i) => new Option(v.name, i)));
  selector.disabled = !entries.length;
  const update = () => $("detail").replaceChildren(entries[selector.value]?.show() ?? node('p', 'Il catalogo è vuoto.'));
  selector.addEventListener('change', update);
  update();
}

function start(cityPackage, context, { maps = [], vegetation = null, rivers = [] } = {}) {
  const { manifest } = cityPackage;
  const scenes = cityPackage.scenes.length || (!context && !maps.length && !vegetation && !rivers.length) ? cityPackage.scenes :
    [{ id: 'urban-context', name: 'Contesto urbano', objects: [] }];
  const [start, end] = manifest.years;
  const city = prepareCity(cityPackage);
  const indices = Object.fromEntries(["sources", "evidence", "claims", "revisions"].map(name =>
    [name, new Map(cityPackage[name].map(r => [r.id, r]))]));
  const atlasLink = $("atlas-back");
  const name = atlasLink.hidden ? manifest.name : new URL(atlasLink.href).searchParams.get('city') ?? manifest.name;
  $("city").textContent = name;
  document.title = `${name} · Italia nel tempo`;
  if (!scenes.length) {
    return showResearch(cityPackage, indices);
  }
  const map = createMap($("drawing"), id => { $("objects").value = id; update(); }, manifest.origin);
  let year = start, scene, milestones, writingAddress;
  const layers = $("urban-context");
  const mapSheets = $("map-sheet");
  const mapCredit = $("map-sheet-credit");
  if (context || vegetation) {
    $("context-controls").hidden = false;
    layers.querySelector('[value="modern"]').hidden = !context;
    if (context?.historical || vegetation) {
      layers.add(new Option('Tessuto urbano illustrativo', 'historical'));
      const credits = [...(context?.historical?.sources ?? [])];
      if (vegetation) credits.push(vegetation.credit + ' · ' + vegetation.license);
      $("context-sources").querySelector('ul').replaceChildren(...credits.map(credit => node('li', credit)));
    }
    if (!cityPackage.scenes.length && context) layers.value = 'modern';
  }
  if (maps.length) {
    $("map-sheet-controls").hidden = false;
    for (const sheet of maps) mapSheets.add(new Option(sheet.name + ' · ' + format(sheet.year), sheet.id));
  }
  function creditItem(entry) {
    if (!entry.url) return document.createTextNode(entry.credit + ' · ' + entry.license);
    const link = node('a', entry.credit);
    link.href = entry.url;
    const label = node('span');
    label.append(link, document.createTextNode(' · ' + entry.license));
    return label;
  }
  if (rivers.length) {
    $("water-sources").hidden = false;
    $("water-sources").querySelector('ul').replaceChildren(...rivers.map(river => {
      const row = node('li', river.name + ' · ');
      row.append(creditItem(river));
      return row;
    }));
  }
  function prepareScene() {
    const mode = layers.value;
    const fabric = context?.[mode];
    const modern = mode === 'modern';
    const sheet = maps.find(item => item.id === mapSheets.value);
    map.prepare(scene, fabric, context?.extent, {
      modern, sheet,
      rivers: modern ? fabric?.rivers ?? [] : rivers,
      vegetation: modern ? fabric?.vegetation : mode === 'historical' ? vegetation ?? fabric?.vegetation : undefined,
    });
    $("context-sources").hidden = mode !== 'historical';
    $("water-sources").hidden = modern || !rivers.length;
    $("context-note").textContent = modern && context
      ? `Base contemporanea (${context.dataDate ?? context.snapshotDate}). Altezze, verde e larghezze prive di misura sono schematici. La base non segue l’anno storico.`
      : mode === 'historical' ? 'Volumi, strade e verde illustrativi seguono la cronologia selezionata.' : '';
    mapCredit.replaceChildren();
    if (sheet) mapCredit.append(creditItem(sheet), document.createTextNode(' · Carta di riferimento, indipendente dall’anno della scena.'));
  }
  $("scenes").replaceChildren(...options(scenes));
  $("time").min = yearIndex(start);
  $("time").max = yearIndex(end);
  $("year").min = start;
  $("year").max = end;

  function update() {
    const state = cityStateAt(city, year).scenes.find(s => s.id === scene.id) ?? { objects: [] };
    const id = $("objects").value;
    const drawYear = layers.value === 'modern' && context ? Number(context.snapshotDate.slice(0, 4)) + 2 : year;
    const noticeStaging = map.update(state.objects, id, drawYear, year);
    const object = scene.objects.find(o => o.id === id);
    const s = state.objects.find(o => o.id === id);
    const address = new URLSearchParams({ year: String(year), scene: scene.id });
    if (layers.value !== "none") address.set("layer", layers.value);
    if (object) address.set("object", object.id);
    clearTimeout(writingAddress);
    if (location.hash !== '#' + address) {
      writingAddress = setTimeout(() => history.replaceState(null, '', '#' + address), 150);
    }
    const visible = state.objects.filter(o => o.visible).length;
    const events = state.objects.reduce((n, o) => n + o.events.length, 0);
    const summary = `${format(year)} · Oggetti visibili: ${visible}. Eventi: ${events}.`;
    $("drawing").setAttribute('aria-label', summary);
    $("legend").textContent = `${summary} ${map.instructions}`;
    $("date").textContent = format(year);
    $("year").value = year;
    $("time").value = yearIndex(year);
    $("time").setAttribute('aria-valuetext', format(year));
    $("previous").disabled = year <= milestones[0];
    $("next").disabled = year >= milestones.at(-1);
    if (!object) {
      $("detail").replaceChildren(node('p', 'Questa scena non contiene ancora oggetti.'));
      $("notices").replaceChildren();
      return;
    }
    const phases = phasesForYear(object, s);
    $("detail").replaceChildren(node('h2', object.name));
    $("detail").append(node('p', s.description));
    if (s.events.length) $("detail").append(node('p', 'Evento registrato in questo anno.'));
    const configuration = configurationFor(object, s);
    if (s.configuration) {
      $("detail").append(detailsBase(`Trasformazione · ${format(configuration.year)}`, configuration.base, indices));
    }
    for (const [field, base] of Object.entries(configuration.bases)) {
      const entry = field === "geometry" ? names[configuration.geometry.type] : field;
      $("detail").append(detailsBase(`Geometria · ${entry}`, base, indices));
    }
    for (const f of phases) {
      const period = f.year === undefined ? `${format(f.from)} – ${format(f.to)}` : format(f.year);
      const section = detailsBase(`${names[f.type]} · ${period}`, f.base, indices);
      if (f.staging) {
        const description = { medieval: 'ponteggi in legno e gru a ruota', earlyModern: 'ponteggi in legno', twentiethCentury: 'ponteggi metallici' };
        section.append(node('p', `Allestimento illustrativo · ${description[f.staging]}.`));
        if (noticeStaging) section.append(node('p', noticeStaging, "note"));
      }
      $("detail").append(section);
    }
    for (const note of object.historicalNotes ?? []) {
      const section = detailsBase('Nota storica sul luogo', note, indices);
      section.querySelector('h3').after(node('p', note.note));
      $("detail").append(section);
    }
    const notices = [];
    for (const [i, o] of scene.objects.entries()) {
      const current = state.objects[i];
      const bases = phasesForYear(o, current).map(f => f.base);
      if (current.visible || current.events.length) {
        const activeConfiguration = configurationFor(o, current);
        bases.push(...Object.values(activeConfiguration.bases));
        if (current.configuration) bases.push(activeConfiguration.base);
      }
      if (current.visible || current.events.length || o.id === id) bases.push(...(o.historicalNotes ?? []));
      const revisions = new Set(bases.map(b => b.revision));
      for (const rid of revisions) {
        const revision = indices.revisions.get(rid);
        if (revision?.state === "contested") {
          notices.push(node('p', `${o.name} · Interpretazione contestata. ${revision.rationale}`, "notice"));
        }
      }
    }
    $("notices").replaceChildren(...notices);
  }

  function selectScene(initialObject) {
    scene = scenes.find(s => s.id === $("scenes").value);
    $("objects").replaceChildren(...options(scene.objects));
    if (initialObject) $("objects").value = initialObject;
    const years = new Set([start, end]);
    for (const object of scene.objects) {
      for (const f of object.phases) {
        if (f.year === undefined) { years.add(f.from); years.add(f.to); }
        else years.add(f.year);
      }
      for (const configuration of object.configurations ?? []) years.add(configuration.year);
    }
    milestones = [...years].sort((a, b) => a - b);
    prepareScene();
    update();
  }
  function openAddress() {
    const address = new URLSearchParams(location.hash.slice(1));
    const destination = address.get("object") ?? address.get("oggetto");
    let choice = scenes.find(s => s.id === (address.get("scene") ?? address.get("scena"))) ?? scenes[0];
    let object;
    if (destination) {
      for (const candidate of scenes) {
        object = candidate.objects.find(o => o.id === destination || o.aliases?.includes(destination));
        if (object) { choice = candidate; break; }
      }
    }
    const layer = address.get("layer");
    if (layer && [...layers.options].some(option => option.value === layer && !option.hidden)) layers.value = layer;
    const data = Number(address.get("year") ?? address.get("anno"));
    if (data !== 0 && Number.isSafeInteger(data) && data >= start && data <= end) year = data;
    $("scenes").value = choice.id;
    selectScene(object?.id);
  }
  $("scenes").addEventListener('change', () => selectScene());
  $("objects").addEventListener('change', update);
  for (const control of [layers, mapSheets]) control.addEventListener('change', () => { prepareScene(); update(); });
  $("time").addEventListener('input', () => { year = yearFromIndex(Number($("time").value)); update(); });
  $("year").addEventListener('input', () => $("year").setCustomValidity(''));
  $("year").addEventListener('change', () => {
    const selected = $("year").valueAsNumber;
    $("year").setCustomValidity(selected === 0 ? 'Dopo 1 a.C. viene 1 d.C. Usa -1 o 1.' : '');
    if ($("year").reportValidity()) { year = selected; update(); }
  });
  $("previous").addEventListener('click', () => { year = milestones.findLast(t => t < year) ?? year; update(); });
  $("next").addEventListener('click', () => { year = milestones.find(t => t > year) ?? year; update(); });
  window.addEventListener('hashchange', openAddress);
  openAddress();
}

try {
  const responses = await Promise.all([fetch("./city-package.json"), fetch("./urban-context.json"), fetch("./scene-layers.json")]);
  const failure = responses.find(response => !response.ok);
  if (failure) throw new Error(`HTTP ${failure.status}`);
  const [cityPackage, context, catalog] = await Promise.all(responses.map(response => response.json()));
  start(cityPackage, context, catalog ?? undefined);
} catch (failure) {
  $("legend").textContent = `Impossibile aprire l’anteprima. ${failure.message}`;
  $("legend").setAttribute('role', 'alert');
}
