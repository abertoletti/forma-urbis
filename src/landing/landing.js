import './feature.js';
import { coastBands, placeCallout } from './map-callout.js';
import { enterCity } from './arrival.js';
import parma from './img/parma-1205.webp';
import modena from './img/modena-1099.webp';
import cities from './cities.json';
import geography from './italy-map.json';
import { bindAgentLink } from './agent-link.js';
import { availableCities, bookmarkTarget, cityDestination, recentCities } from './explorable.js';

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
// The default city is a keyboard and zoom anchor, not an initial selection.
const defaultCity = cities.find(city => city.id === index.cities[0]?.istat) ?? cities[0];
const cityFromAddress = () => {
  const name = new URLSearchParams(location.search).get('city');
  return cities.find(city => city.name === name);
};
let selected = cityFromAddress();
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
svgElement('path', { id: 'coast', d: geography.outline }, land);
for (const size of [25, 14, 6]) {
  svgElement('use', { href: '#coast', fill: 'none', class: 'contour', 'stroke-width': size }, land);
}
svgElement('use', { href: '#coast', class: 'country' }, land);
svgElement('use', { href: '#coast', fill: 'url(#engraving)' }, land);
for (const d of geography.regions) svgElement('path', { class: 'region', d }, land);

// Preview images are optional. Navigation always comes from the city index.
const artwork = { parma, modena };
function activate(city) {
  choices.hidden = true;
  clearHover();
  const { href } = cityDestination(city, available);
  if (available[city.id]) enterCity(city, href, pins.get(city.id));
  else location.assign(href);
}

function followCity(event, city) {
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
  event.preventDefault();
  activate(city);
}

const directory = get('atlas-status');
const releases = new Map(index.cities.filter(item => item.istat).map(item => [item.istat, item]));
const ready = cities.filter(city => available[city.id]);
get('atlas-progress').textContent = `${cities.length - ready.length} capoluoghi su ${cities.length} sono ancora da raccontare`;
const formatYear = year => year < 0 ? Math.abs(year) + ' a.C.' : year;
const dateFormat = new Intl.DateTimeFormat('it-IT', { timeZone: 'Europe/Rome', day: 'numeric', month: 'short', year: 'numeric' });
const recent = recentCities(index.cities);
const all = [...index.cities].sort((a, b) => a.name.localeCompare(b.name, 'it'));
const mode = get('directory-mode');
mode.hidden = !recent.length || recent.length === all.length;

function renderDirectory(latest) {
  get('directory-title').textContent = latest ? 'Ultime città aggiornate' : 'Città esplorabili';
  mode.textContent = latest ? `Tutte (${all.length})` : 'Più recenti';
  directory.textContent = all.length ? '' : 'Nessuna città disponibile.';
  for (const release of latest ? recent : all) {
    const city = cities.find(item => item.id === release.istat);
    const art = artwork[release.id];
    const link = document.createElement('a');
    link.href = release.href;
    const title = document.createElement('span');
    title.textContent = city?.name ?? release.name;
    const period = document.createElement('small');
    period.textContent = release.years.map(formatYear).join(' — ');
    if (art) {
      const image = new Image();
      image.src = art;
      image.alt = '';
      link.append(image);
    }
    if (city) link.addEventListener('click', event => followCity(event, city));
    link.append(title, period);
    if (latest) {
      const time = document.createElement('time');
      time.dateTime = release.updatedAt;
      time.textContent = dateFormat.format(new Date(release.updatedAt));
      time.title = 'Ultimo aggiornamento dei contenuti';
      link.append(time);
    }
    directory.append(link);
  }
}
let showLatest = recent.length > 0;
renderDirectory(showLatest);
mode.addEventListener('click', () => {
  showLatest = !showLatest;
  renderDirectory(showLatest);
});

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
  group.addEventListener('focus', () => showPrompt(city));
  group.addEventListener('blur', clearHover);
  svgElement('circle', { class: 'pin-ring', r: 8.2 }, group);
  svgElement('circle', { class: 'pin-dot', r: available[city.id] ? 5.2 : 3.2 }, group);
  group.addEventListener('keydown', event => onPinKey(event, city));
  pins.set(city.id, group);
}
// A single callout serves every pin, including cities without a package.
const prompt = get('map-prompt');
const stage = get('map-stage');
const leader = get('map-leader');
const coast = coastBands(geography.outline);
const controls = stage.querySelectorAll('.north, .map-tools, .map-credit');
let hideTimer;

function showPrompt(city) {
  if (!city || !choices.hidden) return clearHover();
  clearHover();
  hovered = city;
  const { href, action } = cityDestination(city, available);
  prompt.href = href;
  prompt.firstElementChild.textContent = city.name;
  prompt.lastElementChild.textContent = action + ' →';
  prompt.hidden = false;
  const bounds = stage.getBoundingClientRect();
  const rect = svg.getBoundingClientRect();
  const unit = rect.width / width;
  const scale = levels[level] * unit;
  const projectX = x => rect.left - bounds.left + offset[0] * unit + x * scale;
  const projectY = y => rect.top - bounds.top + offset[1] * unit + y * scale;
  const point = { x: projectX(city.point[0]), y: projectY(city.point[1]) };
  const obstacles = coast.map(r => ({
    left: projectX(r.left), right: projectX(r.right), top: projectY(r.top), bottom: projectY(r.bottom),
  }));
  for (const control of controls) {
    const r = control.getBoundingClientRect();
    obstacles.push({ left: r.left - bounds.left, right: r.right - bounds.left, top: r.top - bounds.top, bottom: r.bottom - bounds.top });
  }
  const { left, top, endX, endY, docked } = placeCallout(point, prompt.getBoundingClientRect(), bounds, obstacles);
  prompt.toggleAttribute('data-docked', Boolean(docked));
  prompt.style.left = left + 'px';
  prompt.style.top = top + 'px';
  const dx = endX - point.x, dy = endY - point.y;
  leader.style.left = point.x + 'px';
  leader.style.top = point.y + 'px';
  leader.style.width = Math.hypot(dx, dy) + 'px';
  leader.style.transform = `rotate(${Math.atan2(dy, dx)}rad)`;
  leader.hidden = false;
  pins.get(city.id).setAttribute('data-highlight', '');
  svg.setAttribute('data-pointing', '');
}

function clearHover() {
  clearTimeout(hideTimer);
  hideTimer = undefined;
  if (hovered) pins.get(hovered.id).removeAttribute('data-highlight');
  hovered = undefined;
  prompt.hidden = leader.hidden = true;
  svg.removeAttribute('data-pointing');
}

// Allow travel to the link through empty water. Another city always wins
// immediately, even if it is under the line.
function leavePin() {
  clearTimeout(hideTimer);
  hideTimer = setTimeout(clearHover, 450);
}
prompt.addEventListener('pointerenter', () => clearTimeout(hideTimer));
prompt.addEventListener('pointerleave', clearHover);
prompt.addEventListener('pointerdown', event => event.preventDefault());
prompt.addEventListener('click', event => followCity(event, hovered));
stage.addEventListener('pointerleave', clearHover);
window.addEventListener('resize', clearHover);

function updateMap() {
  const scale = levels[level];
  offset = offset.map((value, i) => Math.min(0, Math.max(value, [width, height][i] * (1 - scale))));
  content.style.transform = 'translate(' + offset[0] + 'px, ' + offset[1] + 'px) scale(' + scale + ')';
  content.style.setProperty('--pin-scale', String(1 / scale));
  clearHover();
  svg.toggleAttribute('data-pannable', level > 0);
  get('zoom-in').disabled = level === levels.length - 1;
  get('zoom-out').disabled = level === 0;
  get('zoom-reset').disabled = level === 0;
}

function centerSelection() {
  offset = (selected ?? defaultCity).point.map((point, i) => [width, height][i] / 2 - point * levels[level]);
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
    option.textContent = city.name + (available[city.id] ? ' · Esplora' : ' · Inizia');
    option.addEventListener('click', () => activate(city));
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
    clearHover();
    showNearbyChoices(plausible, event);
    return;
  }
  activate(nearest.city);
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
    if (!city) {
      if (hovered && !hideTimer) leavePin();
      return;
    }
    clearTimeout(hideTimer);
    hideTimer = undefined;
    if (city !== hovered) showPrompt(city);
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
svg.addEventListener('pointerleave', event => {
  if (!prompt.contains(event.relatedTarget)) leavePin();
});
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

function choose(city, { revealCard = false, remember = true } = {}) {
  choices.hidden = true;
  clearHover();
  closeResults();
  search.value = city.name;
  clearSearch.hidden = !search.value;
  if (selected) setMapSelection(selected, false);
  selected = city;
  markers.querySelector('[tabindex="0"]')?.setAttribute('tabindex', '-1');
  const pin = setMapSelection(city, true);
  contributionCity = city;
  resetJoinCopy();
  markers.append(pin);

  get('city-index').hidden = true;
  get('city-card').hidden = false;
  const preview = get('city-preview');
  const art = artwork[releases.get(city.id)?.id];
  preview.hidden = !art;
  if (art) preview.src = art;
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
  cityContribute.href = cityDestination(city, available).contribution;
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
  if (revealCard && matchMedia('(max-width: 690px), (max-width: 900px) and (orientation: portrait)').matches) {
    card.scrollIntoView({ block: 'nearest' });
  }
}

function onPinKey(event, city) {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    activate(city);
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
  if (!next) return;
  pins.get(city.id).setAttribute('tabindex', '-1');
  const pin = pins.get(next.id);
  pin.setAttribute('tabindex', '0');
  if (level) {
    offset = next.point.map((point, i) => [width, height][i] / 2 - point * levels[level]);
    updateMap();
  }
  pin.focus({ preventScroll: true });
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
  if (search.value !== selected?.name) showResults();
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
  if (event.key === 'Escape') clearHover();
  if (event.key === 'Escape' && !choices.hidden) {
    choices.hidden = true;
    pins.get((selected ?? defaultCity).id).focus({ preventScroll: true });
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
  clearHover();
  onlyPublished = value;
  filter.setAttribute('aria-pressed', String(onlyPublished));
  const anchor = selected ?? defaultCity;
  const mapFocus = !onlyPublished || available[anchor.id] ? anchor : visibleCities()[0];
  for (const city of cities) {
    const pin = pins.get(city.id);
    pin.toggleAttribute('hidden', onlyPublished && !available[city.id]);
    pin.setAttribute('tabindex', city === mapFocus ? '0' : '-1');
  }
  updateFilterStatus();
}

function updateFilterStatus() {
  const kept = onlyPublished && selected && !available[selected.id];
  get('filter-status').textContent = kept ?
    'La mappa mostra solo le città esplorabili. La tua selezione resta ' + selected.name + '.' : '';
}

filter.addEventListener('click', () => {
  setPublishedFilter(!onlyPublished);
  if (onlyPublished && selected && !available[selected.id] && level) setZoom(0);
});

function restoreView() {
  const city = cityFromAddress();
  if (city) {
    choose(city, { remember: false });
    if (level && (!onlyPublished || available[city.id])) centerSelection();
    return;
  }
  if (selected) setMapSelection(selected, false);
  selected = undefined;
  contributionCity = undefined;
  resetJoinCopy();
  get('join-guide').href = './contribuire.html';
  get('join-title').textContent = 'Aggiungi una fonte o una città';
  get('city-index').hidden = false;
  get('city-card').hidden = true;
  svg.removeAttribute('data-other-selected');
  search.value = '';
  clearSearch.hidden = true;
  closeResults();
  setPublishedFilter(onlyPublished);
  setZoom(0);
}

get('city-action').addEventListener('click', event => followCity(event, selected));
get('all-cities').addEventListener('click', () => {
  const url = new URL(location.href);
  url.searchParams.delete('city');
  history.pushState(null, '', url);
  restoreView();
  directory.querySelector('a')?.focus({ preventScroll: true });
});
window.addEventListener('popstate', restoreView);
restoreView();
updateMap();
