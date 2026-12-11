import cities from './cities.json';
import geography from './italy-map.json';
import { bindAgentLink } from './agent-link.js';
import { availableCities, bookmarkTarget } from './explorable.js';

// The explorable cities are the packages in cities/, listed at build time (tools/site.mjs).
const index = await fetch('./cities/index.json').then(response => (response.ok ? response.json() : { cities: [] })).catch(() => ({ cities: [] }));
const available = availableCities(index);

// Links from the first atlas carried the view in the address of the home page.
function redirectBookmark() {
  const target = bookmarkTarget(index, location.hash);
  if (target) location.replace(target + location.search + location.hash);
}
redirectBookmark();
window.addEventListener('hashchange', redirectBookmark);

const get = id => document.getElementById(id);
const svg = get('city-map');
const content = get('map-content');
const markers = get('map-markers');
const search = get('city-search');
const clearSearch = get('search-clear');
const searchMenu = get('search-menu');
const results = get('city-results');
const noResults = get('no-results');
const choices = get('map-choices');
const filter = get('show-published');
const pins = new Map();
const cityContribute = get('city-contribute');
const width = 640;
const height = 572;
const levels = [1, 1.65, 2.65];
let level = 0;
let offset = [0, 0];
// Preselect the first explorable city of the index (published first, then the most documented).
const defaultCity = cities.find(city => city.id === index.cities[0]?.istat) ?? cities[0];
const cityFromAddress = () => {
  const name = new URLSearchParams(location.search).get('city');
  return cities.find(city => city.name === name);
};
let selected = cityFromAddress() ?? defaultCity;
let onlyPublished = false;
let matches = [];
let activeOption = -1;
let drag;
let suppressClick = false;
let hovered;

const visibleCities = () => onlyPublished ? cities.filter(city => available[city.id]) : cities;
let contributionCity;
const resetJoinCopy = bindAgentLink(get('join-contribute'), () => contributionCity);

function svgElement(name, attrs, parent) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', name);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  parent.append(node);
  return node;
}

const land = get('land');
svgElement('path', { class: 'country', d: geography.outline }, land);
for (const d of geography.regions) svgElement('path', { class: 'region', d }, land);

// Say plainly how far the atlas has come.
{
  const list = names => new Intl.ListFormat('it', { type: 'conjunction' }).format(names);
  const ready = cities.filter(city => available[city.id]).map(city => city.name);
  const missing = cities.length - ready.length;
  get('atlas-status').textContent = `Un atlante aperto, costruito una città alla volta. ${ready.length ? `Oggi puoi esplorare ${list(ready)}. ` : ''}Le altre aspettano qualcuno che le racconti.`;
  get('atlas-progress').textContent = `${missing} capoluoghi su ${cities.length} sono ancora da raccontare`;
}

function status(city) {
  if (!available[city.id]) return 'Da aggiungere';
  return 'Esplorabile';
}

for (const city of cities) {
  const group = svgElement('g', {
    class: 'pin', role: 'button', tabindex: '-1', 'aria-pressed': 'false',
    'aria-label': city.name + ' · ' + status(city),
    transform: 'translate(' + city.point.join(' ') + ')',
  }, markers);
  if (available[city.id]) group.dataset.available = '';
  svgElement('title', {}, group).textContent = city.name;
  svgElement('circle', { class: 'pin-ring', r: 8.2 }, group);
  svgElement('circle', { class: 'pin-dot', r: available[city.id] ? 5.2 : 3.2 }, group);
  group.addEventListener('keydown', event => onPinKey(event, city));
  pins.set(city.id, group);
}
const labels = get('map-labels');
const mapLabel = svgElement('text', { class: 'pin-label' }, labels);
const hoverLabel = svgElement('text', { class: 'pin-label hover-label' }, labels);

function positionLabel(label, city) {
  if (city && onlyPublished && !available[city.id]) city = undefined;
  label.textContent = city?.name ?? '';
  if (!city) return;
  const [x, y] = city.point.map((point, i) => point * levels[level] + offset[i]);
  label.setAttribute('x', x + (x > width * .7 ? -12 : 12));
  label.setAttribute('y', y - 10);
  label.setAttribute('text-anchor', x > width * .7 ? 'end' : 'start');
}

function clearHover() {
  hovered = undefined;
  positionLabel(hoverLabel);
  svg.removeAttribute('data-pointing');
}

function updateMap() {
  const scale = levels[level];
  offset = offset.map((value, i) => Math.min(0, Math.max(value, [width, height][i] * (1 - scale))));
  content.style.transform = 'translate(' + offset[0] + 'px, ' + offset[1] + 'px) scale(' + scale + ')';
  content.style.setProperty('--pin-scale', String(1 / scale));
  clearHover();
  positionLabel(mapLabel, selected);
  svg.toggleAttribute('data-pannable', level > 0);
  get('zoom-in').disabled = level === levels.length - 1;
  get('zoom-out').disabled = level === 0;
  get('zoom-reset').disabled = level === 0;
}

function centerSelection() {
  offset = selected.point.map((point, i) => [width, height][i] / 2 - point * levels[level]);
  updateMap();
}

function setZoom(next) {
  choices.hidden = true;
  level = Math.max(0, Math.min(next, levels.length - 1));
  centerSelection();
}
get('zoom-in').addEventListener('click', () => setZoom(level + 1));
get('zoom-out').addEventListener('click', () => setZoom(level - 1));
get('zoom-reset').addEventListener('click', () => setZoom(0));

function nearbyCities(event, radius) {
  // Measure in screen pixels so zoom separates neighbouring targets.
  const matrix = content.getScreenCTM();
  return visibleCities().map(city => {
    const point = new DOMPoint(...city.point).matrixTransform(matrix);
    return { city, distance: Math.hypot(point.x - event.clientX, point.y - event.clientY) };
  }).filter(candidate => candidate.distance <= radius).sort((a, b) => a.distance - b.distance);
}

function showNearbyChoices(candidates, event) {
  const heading = document.createElement('p');
  heading.textContent = 'Quale capoluogo?';
  choices.replaceChildren(heading);
  for (const { city } of candidates) {
    const option = document.createElement('button');
    option.type = 'button';
    option.textContent = city.name;
    option.addEventListener('click', () => choose(city, { revealCard: true, focusPin: true, keepPosition: true }));
    choices.append(option);
  }
  const stage = get('map-stage').getBoundingClientRect();
  choices.hidden = false;
  choices.scrollTop = 0;
  choices.style.left = Math.max(6, Math.min(event.clientX - stage.left, stage.width - choices.offsetWidth - 6)) + 'px';
  choices.style.top = Math.max(6, Math.min(event.clientY - stage.top + 10, stage.height - choices.offsetHeight - 6)) + 'px';
  choices.querySelector('button').focus({ preventScroll: true });
}

svg.addEventListener('click', event => {
  if (suppressClick) return;
  const coarse = ['touch', 'pen'].includes(event.pointerType);
  const candidates = nearbyCities(event, coarse ? 22 : 12);
  const [nearest] = candidates;
  if (!nearest) {
    choices.hidden = true;
    return;
  }
  const uncertainty = Math.max(coarse ? 3 : 2.5, nearest.distance + (coarse ? 3.5 : 2.5));
  const plausible = candidates.filter(({ distance }) => distance <= uncertainty);
  if (plausible.length > 1) {
    showNearbyChoices(plausible, event);
    return;
  }
  choose(nearest.city, { revealCard: true });
});

svg.addEventListener('pointerdown', event => {
  if (!level || event.button !== 0 || nearbyCities(event, 9).length) return;
  suppressClick = false;
  drag = { id: event.pointerId, start: [event.clientX, event.clientY], offset: [...offset] };
  svg.setPointerCapture(event.pointerId);
});
svg.addEventListener('pointermove', event => {
  if (drag?.id !== event.pointerId) {
    if (event.pointerType !== 'mouse') return;
    const city = nearbyCities(event, 14)[0]?.city;
    if (city === hovered) return;
    hovered = city;
    positionLabel(hoverLabel, city === selected ? undefined : city);
    svg.toggleAttribute('data-pointing', Boolean(city));
    return;
  }
  const delta = [event.clientX - drag.start[0], event.clientY - drag.start[1]];
  if (!suppressClick && Math.hypot(...delta) < 4) return;
  suppressClick = true;
  svg.dataset.dragging = '';
  const ratio = width / svg.getBoundingClientRect().width;
  offset = drag.offset.map((value, i) => value + delta[i] * ratio);
  updateMap();
});
svg.addEventListener('pointerleave', clearHover);
svg.addEventListener('lostpointercapture', () => {
  drag = undefined;
  delete svg.dataset.dragging;
  setTimeout(() => { suppressClick = false; }, 0);
});

function setMapSelection(city, pressed) {
  const pin = pins.get(city.id);
  pin.setAttribute('aria-pressed', String(pressed));
  pin.setAttribute('tabindex', pressed ? '0' : '-1');
  return pin;
}

function choose(city, { revealCard = false, focusPin = false, keepPosition = false, remember = true, syncSearch = true } = {}) {
  choices.hidden = true;
  clearHover();
  closeResults();
  if (syncSearch) search.value = city.name;
  clearSearch.hidden = !search.value;
  setMapSelection(selected, false);
  selected = city;
  const pin = setMapSelection(city, true);
  contributionCity = syncSearch ? city : undefined;
  resetJoinCopy();
  markers.append(pin);
  positionLabel(mapLabel, selected);
  if (level && focusPin && !keepPosition) centerSelection();
  if (focusPin) pin.focus({ preventScroll: true });

  const release = available[city.id];
  svg.toggleAttribute('data-other-selected', !release);
  const state = get('city-state');
  state.textContent = status(city);
  state.dataset.available = String(Boolean(release));
  get('city-name').textContent = city.name;
  get('city-description').textContent = release?.description ??
    city.region + ' · La scheda storica di questa città è ancora da costruire.';
  // Every statement carries its source. Checking them is open to anyone and never finished.
  const facts = get('city-facts');
  facts.hidden = !release;
  if (release) {
    facts.firstChild.textContent = `${release.claims} ${release.claims === 1 ? 'voce' : 'voci'} con fonte` +
      (release.verified ? ` · ${release.verified} già ${release.verified === 1 ? 'verificata' : 'verificate'}` : '') + ' · ';
  }
  const action = get('city-action');
  action.hidden = !release;
  cityContribute.href = './contribuire.html?' + new URLSearchParams({ city: city.name });
  cityContribute.textContent = release ? 'Aggiungi una fonte' : 'Inizia la storia della città';
  if (release) {
    action.href = release.href;
    action.firstElementChild.textContent = 'Esplora ' + city.name;
  }
  if (onlyPublished) setPublishedFilter(true);
  get('join-guide').href = contributionCity ? cityContribute.href : './contribuire.html';
  get('join-title').textContent = contributionCity
    ? (release ? 'Contribuisci alla storia di ' : 'Aggiungi ') + city.name
    : 'Aggiungi una fonte o una città';
  if (remember) {
    const url = new URL(location.href);
    url.searchParams.set('city', city.name);
    if (url.href !== location.href) history.pushState(null, '', url);
  }
  const card = get('city-card');
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    for (const animation of card.getAnimations()) animation.cancel();
    card.animate([{ opacity: .5, transform: 'translateY(4px)' }, { opacity: 1, transform: 'translateY(0)' }],
      { duration: 230, easing: 'ease-out' });
  }
  if (revealCard && matchMedia('(max-width: 690px)').matches) {
    card.scrollIntoView({ block: 'nearest' });
  }
}

function onPinKey(event, city) {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    choose(city, { revealCard: true });
    return;
  }
  const axes = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [1, -1], ArrowDown: [1, 1] };
  const direction = axes[event.key];
  if (!direction) return;
  event.preventDefault();
  const [axis, sign] = direction;
  const delta = (candidate, i) => candidate.point[i] - city.point[i];
  const distance = candidate => Math.hypot(delta(candidate, axis), delta(candidate, 1 - axis) * 1.7);
  const next = visibleCities().filter(candidate => delta(candidate, axis) * sign > 0)
    .sort((a, b) => distance(a) - distance(b))[0];
  if (next) choose(next, { focusPin: true });
}

function normalize(value) {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('it').trim();
}

function closeResults() {
  activeOption = -1;
  searchMenu.hidden = true;
  noResults.hidden = true;
  search.setAttribute('aria-expanded', 'false');
  search.removeAttribute('aria-activedescendant');
}

function showResults() {
  clearSearch.hidden = !search.value;
  const query = normalize(search.value);
  if (!query) {
    matches = [];
    closeResults();
    return;
  }
  matches = visibleCities().filter(city => normalize(city.name).includes(query))
    .sort((a, b) => Number(Boolean(available[b.id])) - Number(Boolean(available[a.id]))
      || Number(normalize(b.name).startsWith(query)) - Number(normalize(a.name).startsWith(query)));
  results.replaceChildren();
  activeOption = -1;
  search.removeAttribute('aria-activedescendant');
  for (const city of matches) {
    const option = document.createElement('li');
    option.id = 'city-option-' + city.id;
    option.setAttribute('role', 'option');
    option.setAttribute('aria-selected', 'false');
    option.dataset.city = city.id;
    const name = document.createElement('span');
    name.textContent = city.name;
    const detail = document.createElement('small');
    detail.textContent = city.region + ' · ' + status(city);
    option.append(name, detail);
    results.append(option);
  }
  searchMenu.hidden = matches.length === 0;
  noResults.hidden = matches.length !== 0;
  noResults.textContent = onlyPublished ? 'Nessun risultato tra le città esplorabili. Disattiva il filtro per cercare tutti i capoluoghi.' :
    'La mappa elenca i capoluoghi. Prova un nome più breve o un’altra grafia.';
  search.setAttribute('aria-expanded', String(!searchMenu.hidden));
  get('search-summary').textContent = matches.length ?
    matches.length + (matches.length === 1 ? ' città trovata' : ' città trovate') : '';
}

function chooseResult(city) {
  choose(city, { revealCard: true });
  if (level) centerSelection();
}

search.addEventListener('input', showResults);
search.addEventListener('focus', () => {
  if (search.value !== selected.name) showResults();
});
clearSearch.addEventListener('click', () => {
  search.value = '';
  search.focus();
  showResults();
});
results.addEventListener('pointerdown', event => {
  if (event.pointerType === 'mouse') event.preventDefault();
});
document.addEventListener('pointerdown', event => {
  if (!event.target.closest('.search-wrap')) closeResults();
  if (!event.target.closest('#map-choices, #city-map')) choices.hidden = true;
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !choices.hidden) {
    choices.hidden = true;
    pins.get(selected.id).focus({ preventScroll: true });
  }
  if (event.key === '/' && !event.target.matches('input, textarea, [contenteditable]') &&
      !event.ctrlKey && !event.metaKey && !event.altKey) {
    event.preventDefault();
    search.focus();
  }
});
results.addEventListener('click', event => {
  const option = event.target.closest('[data-city]');
  if (option) chooseResult(matches.find(city => city.id === option.dataset.city));
});
search.addEventListener('keydown', event => {
  if (event.key === 'Escape' || event.key === 'Tab') {
    if (event.key === 'Escape') event.preventDefault();
    closeResults();
    return;
  }
  if (event.key === 'Enter' && !searchMenu.hidden && matches.length) {
    event.preventDefault();
    chooseResult(matches[Math.max(0, activeOption)]);
    return;
  }
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
  event.preventDefault();
  if (searchMenu.hidden) showResults();
  if (!matches.length) return;
  results.children[activeOption]?.setAttribute('aria-selected', 'false');
  activeOption = event.key === 'ArrowDown' ? Math.min(matches.length - 1, activeOption + 1) :
    activeOption <= 0 ? matches.length - 1 : activeOption - 1;
  const option = results.children[activeOption];
  search.setAttribute('aria-activedescendant', option.id);
  option.setAttribute('aria-selected', 'true');
  option.scrollIntoView({ block: 'nearest' });
});

function setPublishedFilter(value) {
  onlyPublished = value;
  filter.setAttribute('aria-pressed', String(onlyPublished));
  const mapFocus = !onlyPublished || available[selected.id] ? selected : visibleCities()[0];
  for (const city of cities) {
    const pin = pins.get(city.id);
    pin.toggleAttribute('hidden', onlyPublished && !available[city.id]);
    pin.setAttribute('tabindex', city === mapFocus ? '0' : '-1');
  }
  positionLabel(mapLabel, selected);
  updateFilterStatus();
}

function updateFilterStatus() {
  const kept = onlyPublished && !available[selected.id];
  get('filter-status').textContent = kept ?
    'La mappa mostra solo le città esplorabili. La tua selezione resta ' + selected.name + '.' : '';
}

filter.addEventListener('click', () => {
  setPublishedFilter(!onlyPublished);
  if (onlyPublished && !available[selected.id] && level) setZoom(0);
});

window.addEventListener('popstate', () => {
  const city = cityFromAddress();
  if (!city) search.value = '';
  choose(city ?? defaultCity, { remember: false, syncSearch: Boolean(city) });
  if (level && (!onlyPublished || available[selected.id])) centerSelection();
});

choose(selected, { remember: false, syncSearch: Boolean(cityFromAddress()) });
updateMap();
