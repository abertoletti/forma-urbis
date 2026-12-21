import { bindReferenceImage } from './rendering/reference-image.js';
import { validAt, components, activeAttributes, extrapolations } from '../protocol/attributes.mjs';
import { hasEvidence, renderingStatus } from './rendering/fidelity.js';
import { interpretScene } from './time/engine.js';
import { bindYearSlider } from './time/slider.js';
import { phaseNote } from "./time/phase-note.js";
import { stateAt, placeObjectIds, milestones as computeMilestones, lastVisibleYear } from "./time/engine.js";
import { yearIndex, yearFromIndex } from "../protocol/engine.mjs";
import { createAxis, formatYear, century, parseYear, shiftYear } from "./time/axis.js";
import { createView } from "./rendering/viewer.js";
import { loadAtlas } from "./atlas-loader.js";
import { claimResearch, placeResearch } from "../protocol/atlas.mjs";

// The page lives next to its city package (city.json) and draws whatever the package describes.
window.__loading?.step('Carico i dati della città…');
const model = await loadAtlas(new URL('./', location.href), (text) => window.__loading?.step(text)).catch((failure) => {
  window.__loading?.failure(failure.message);
  throw failure;
});
// The city and its detailed scenes share one coordinate system.
const CITY = model.cityScene;
const SCENES = model.scenes;
const isLayer = (id) => Boolean(sceneById.get(id)?.layer);
const detailScenes = () => SCENES.map((s) => s.scene).filter((s) => s.id !== CITY && !s.layer);
const sceneById = new Map(SCENES.map(({ scene }) => [scene.id, scene]));
const entries = model.entries;
const entryById = new Map(entries.map((v) => [v.id, v]));
const sourcesById = new Map(model.sources.map((f) => [f.id, f]));
const key = (scene, id) => `${scene}/${id}`;
const placeByKey = new Map(SCENES.flatMap(({ scene }) => scene.places.map((l) => [key(scene.id, l.id), { l, scene }])));
const objectsByScene = new Map(SCENES.map(({ scene }) => [scene.id, new Map(scene.objects.map((o) => [o.id, o]))]));
const findObject = (scene, id) => objectsByScene.get(scene.id)?.get(id);
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const WINDOW = model.window;
const CITY_NAME = model.city.name;

const $ = (s) => document.querySelector(s);
const create = (tag, attr = {}, ...children) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attr)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const f of children.flat()) if (f != null && f !== false) el.append(f);
  return el;
};

/** Collect milestones from the active scene, or from all detailed scenes at city scale. */
function milestonesBy(idScene) {
  const list = (scene) => computeMilestones(scene, entries.filter((v) => scene.places.some((l) => l.entries.includes(v.id)))).filter((t) => t.year >= WINDOW.from && t.year <= WINDOW.a);
  if (idScene !== CITY) return list(sceneById.get(idScene));
  const union = new Map();
  for (const { scene } of SCENES) {
    if (scene.layer) continue;
    for (const t of list(scene)) {
      const u = union.get(t.year) ?? { year: t.year, entries: [], labels: [] };
      u.entries.push(...t.entries);
      u.labels.push(...t.labels.filter((e) => !u.labels.includes(e)));
      union.set(t.year, u);
    }
  }
  return [...union.values()].sort((a, b) => a.year - b.year);
}

// Track the active scene and the close-up place separately.
const fromMap = !reducedMotion && location.hash === '#from-map';
const ui = { year: model.initialYear, focus: CITY, nearby: null, place: null, playing: false, camera: "fixed", base: true };
readAddress();
let axis = createAxis(sceneById.get(ui.focus).axis);
let listMilestones = milestonesBy(ui.focus);
let comparison = null;
const reading = scene => comparison?.scene.id === scene.id ? comparison.scene : scene;
const stateAll = (year) => Object.fromEntries(SCENES.map(({ scene }) => [scene.id, stateAt(reading(scene), year)]));

// Create the 3D view.
window.__loading?.step('Costruisco edifici, strade e alberi…');
{
  const sample = document.createElement('canvas');
  if (!sample.getContext('webgl2') && !sample.getContext('webgl')) {
    window.__loading?.failure('WebGL non disponibile');
    throw new Error('WebGL non disponibile');
  }
}
const view = createView({
  origin: model.city.origin,
  container: $("#scene"),
  compass: $("#compass-rose"),
  base: model.context.base,
  landUse: model.context.landUse,
  urbanFabric: model.context.urbanFabric,
  vegetation: model.context.vegetation,
  tramways: model.context.tramways,
  startYear: model.city.years[0],
  fabricYear: model.context.fabricYear ?? null,
  scenes: SCENES.map(({ scene, osm }) => ({ scene, osm, excluded: scene.excluded_base ?? [] })),
  reducedMotion,
  onPoint: id => {
    if (ui.place && locationLabels.has(id)) previewPoint(id);
    else if (hoveredPoint) previewPoint(null);
  },
  onSelect: (hit) => {
    if (!hit) return closeDetails();
    openPlace(key(hit.scene, hit.place), hit.object);
  },
  getState: stateAll,
  onEvent: (e) => directionEvent(e),
});

// Use scene markers at city scale and place labels at detail scale.
const labels = new Map();
const locationLabels = new Map();
let hoveredPoint = null;
let chosenPoint = null;
function previewPoint(id) {
  if (hoveredPoint === id) return;
  hoveredPoint = id;
  updatePointLabels();
}
function updatePointLabels() {
  const available = [];
  if (ui.place) {
    const {scene,l} = placeByKey.get(ui.place);
    for (const id of l.objects) {
      const k = key(scene.id,id);
      const s = stateCurrent[scene.id].objects[id];
      if (locationLabels.has(k) && (ui.fidelity === 'evidence' ? hasEvidence(s,ui.year) : selectable(s))) available.push(k);
    }
  }
  if (!available.includes(hoveredPoint)) hoveredPoint = null;
  if (!available.includes(chosenPoint)) chosenPoint = null;
  const active = available.includes(hoveredPoint) ? hoveredPoint : chosenPoint ?? (available.length === 1 ? available[0] : null);
  for (const [k,tag] of locationLabels) {
    const hidden = active !== k;
    if (tag.hidden === hidden) continue;
    tag.hidden = hidden;
    view.labelChanged(tag);
  }
  return active;
}
const marker = new Map();
/** Choose the name appropriate to the selected year. */
const markerAt = (scene, year) => scene.pin?.names?.find(n => year <= n.until);
const nameScene = (scene, year) => markerAt(scene, year)?.label ?? scene.pin?.label ?? scene.title;
// A renamed scene can share its title with the principal place. A predecessor is a separate place.
function placeName(scene, place, year, fallback = place.name) {
  if (place.name !== scene.pin?.label) return fallback;
  const marker = markerAt(scene, year);
  return marker && !marker.place ? marker.label : fallback;
}
/** Before the present site exists, its scene marker can stand for an earlier place. */
/** Labels, meshes and list entries all open the same place. Background layers open their details in place. */
function openPlace(k, object) {
  const found = placeByKey.get(k);
  if (!found) return;
  const { l, scene } = found;
  const layer = l.objects.length > 0 && l.objects.every((id) => ["mapSheet", "land_use"].includes(findObject(scene, id)?.material));
  const point = l.objects.length > 1 && locationLabels.has(object) ? object : null;
  layer ? openDetails(k) : exploreFromNearby(k, {point});
}
/** A scene marker opens the scene or the place it represents in the selected year. */
function openScene(scene) {
  const k = placeOfMarker(scene, ui.year);
  k ? exploreFromNearby(k) : enterIn(scene.id);
}
const placeOfMarker = (scene, year) => {
  const id = markerAt(scene, year)?.place;
  return id ? key(scene.id, id) : null;
};
// A work site can be open before its first course of masonry is visible.
function selectable(state) {
  return !!state?.testimonies?.length || state?.visible || state?.condition === 'under_construction' || state?.condition === 'construction_unknown';
}
/** A scene exists when a structure is present or under construction. Water and gravel alone do not count. */
function sceneExists(scene) {
  const st = stateCurrent[scene.id];
  if (ui.fidelity === 'evidence') return scene.objects.some(o => hasEvidence(st.objects[o.id],ui.year));
  return scene.objects.some((o) => o.material !== "water" && o.material !== 'ghiaia' && selectable(st.objects[o.id]));
}
for (const { scene } of SCENES) {
  if (scene.pin) {
    const b = create('button', { type: 'button', class: "label marker", onclick: () => openScene(scene) }, create('span', { class: "name" }, scene.pin.label, ' ›'), create('span', { class: "note" }, 'Esplora da vicino'));
    b._name = b.querySelector(".name");
    marker.set(scene.id, b);
    $("#labels").append(b);
    view.registerLabel(b, { scene: scene.id, point: scene.pin.point, scale: "city" });
  }
  for (const l of scene.places) {
    const b = create('button', { type: 'button', class: `label${l.part ? ' part' : ''}${scene.layer ? ' minor' : ''}${l.objects.length && !l.informational ? '' : ' informational'}`, onclick: () => openPlace(key(scene.id, l.id)) }, create('span', { class: "name" }, l.short_name ?? l.map_label ?? l.name), create('span', { class: "note" }));
    $("#labels").append(b);
    const scale = scene.id === CITY ? (l.scale ?? "mixed") : scene.layer ? "nearby" : "place";
    b._name = b.querySelector(".name");
    b._note = b.querySelector(".note");
    view.registerLabel(b, { scene: scene.id, point: l.point_label, objects: l.objects.map((id) => key(scene.id, id)), scale });
    labels.set(key(scene.id, l.id), b);
    for (const id of l.objects) {
      const o = findObject(scene,id);
      if (!o?.point_marker) continue;
      const [x,y] = o.geometry[0].center;
      const note = ['estimated','hypothetical','schematic'].includes(o.rendering.position)
        ? 'Posizione stimata · quota ignota' : 'Localizzazione · quota ignota';
      const tag = create('div', {class:'label location-tag', hidden:true},
        create('span',{class:'name'},o.name), create('span',{class:'note'},note));
      $('#labels').append(tag);
      view.registerLabel(tag,{scene:scene.id, point:[x,0.32,y], scale:'place'});
      locationLabels.set(key(scene.id,id),tag);
    }
  }
}

// Build the timeline.
const elAxis = $("#axis");
const PALETTE = ['#b59a6d', '#c2786a', "#a8641c", '#6b5638', '#8f7c62', '#9e4f42', '#5d7a8c', '#7b8a4a', '#a3743c', '#6b4f5c', '#4f7a6a', '#b0623e'];
/** Select documented entry and phase years inside the active window. */
function placeYears(k) {
  const { l, scene } = placeByKey.get(k);
  const years = [];
  for (const v of l.entries.map((id) => entryById.get(id)).filter(Boolean)) years.push(v.time.year_from, v.time.end_year);
  for (const o of l.objects.map((id) => findObject(scene, id))) {
    if (o.geometry_from != null) years.push(o.geometry_from);
    else for (const f of o.phases) years.push(f.year, f.from, f.a);
  }
  for (const e of scene.events ?? []) if (e.place_id === l.id) years.push(e.year);
  return years.filter((a) => a != null && a >= WINDOW.from && a <= WINDOW.a);
}
/** Expand the years in which the selected place changes. */
function axisNearby(k) {
  const { l, scene } = placeByKey.get(k);
  const years = placeYears(k);
  let [f0, f1] = years.length ? [shiftYear(Math.min(...years), -15), shiftYear(Math.max(...years), 15)] : [WINDOW.from, WINDOW.a];
  const padding = Math.max(0, 40 - (yearIndex(f1) - yearIndex(f0)));
  f0 = shiftYear(f0, -Math.floor(padding / 2));
  f1 = shiftYear(f1, Math.ceil(padding / 2));
  f0 = Math.max(WINDOW.from, Math.round(f0));
  f1 = Math.min(WINDOW.a, Math.round(f1));
  const axisSections = [];
  if (f0 > WINDOW.from) axisSections.push({ from: WINDOW.from, a: f0, weight: 14, label: `prima del ${formatYear(f0)}` });
  axisSections.push({ from: f0, a: f1, weight: 72, label: placeName(scene, l, ui.year, l.short_name ?? l.name), focus: true });
  if (f1 < WINDOW.a) axisSections.push({ from: f1, a: WINDOW.a, weight: 14, label: `dopo il ${formatYear(f1)}` });
  return axisSections;
}
function milestonesNearby(k) {
  const { l, scene } = placeByKey.get(k);
  return computeMilestones({ events: (scene.events ?? []).filter((e) => e.place_id === l.id) }, l.entries.map((id) => entryById.get(id)).filter(Boolean)).filter((t) => t.year >= WINDOW.from && t.year <= WINDOW.a);
}

function drawTicks() {
  const width = elAxis.clientWidth;
  const ticks = document.createDocumentFragment();
  // Use decade ticks in short or expanded segments and century ticks elsewhere, adapting to available space.
  const STEPS = [10, 25, 50, 100, 200, 250, 500, 1000];
  const marks = new Map();
  for (const t of axis.axisSections) {
    const pxYear = ((t.p1 - t.p0) * width) / (t.a - t.from);
    const step = STEPS.find((p) => p * pxYear >= 14) ?? 1000;
    const stepLabel = STEPS.find((p) => p * pxYear >= 48 && p % step === 0) ?? 1000;
    for (let a = Math.ceil(t.from / step) * step; a <= t.a; a += step) marks.set(a, marks.get(a) || a % stepLabel === 0);
  }
  let latestEdge = -Infinity;
  for (const [a, withLabel] of [...marks].sort((x, y) => x[0] - y[0])) {
    if (!a) continue;
    const pos = axis.position(a);
    const half = formatYear(a).length * 3.5;
    const center = pos * width;
    const show = withLabel && center - half >= Math.max(0, latestEdge + 7) && center + half <= width;
    if (show) latestEdge = center + half;
    ticks.append(create('span', { class: `tick${withLabel ? ' major' : ''}`, style: `left:${pos * 100}%` }, show ? create('b', {}, formatYear(a)) : null));
  }
  const markLayer = $("#marks");
  markLayer.querySelectorAll('.tick').forEach(tick => tick.remove());
  markLayer.prepend(ticks);
}
new ResizeObserver(drawTicks).observe(elAxis);

function buildAxis() {
  axis = createAxis(ui.nearby ? axisNearby(ui.nearby) : sceneById.get(ui.focus).axis);
  listMilestones = ui.nearby ? milestonesNearby(ui.nearby) : milestonesBy(ui.focus);
  for (const id of ["#track", "#axisSections", "#marks", "#lanes"]) $(id).replaceChildren();
  for (const t of axis.axisSections) {
    $("#track").append(create('div', { class: `segment${t.focus ? ' focus' : ''}`, style: `left:${t.p0 * 100}%;width:${(t.p1 - t.p0) * 100}%` }));
    $("#axisSections").append(create('div', { class: `label-segment${t.focus ? ' focus' : ''}`, style: `left:${t.p0 * 100}%;width:${(t.p1 - t.p0) * 100}%` }, t.label));
  }
  drawTicks();
  // Label the milestone nearest the displayed year or the one under the pointer.
  for (const t of listMilestones) {
    const b = create('button', { type: 'button', class: "milestone-mark", tabindex: '-1', "data-Year": t.year, style: `left:${axis.position(t.year) * 100}%`, 'aria-label': `${formatYear(t.year)}: ${t.labels.join(' · ')}` });
    b.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      stopPlayback();
      setYear(t.year);
    });
    b.addEventListener('pointerenter', () => showMilestone(t, true));
    b.addEventListener('pointerleave', () => showMilestone(milestoneCurrent()));
    $("#marks").append(b);
  }
  // Use one lane for construction and transformation intervals, merging overlaps.
  const BACKGROUND_LAYERS = new Set(["mapSheet", "land_use"]);
  const phasesOf = (scene, l) => l.objects.flatMap((id) => {
    const o = findObject(scene, id);
    // All forms of a structure share its phases. Draw the work interval once.
    if (o.geometry_from != null || BACKGROUND_LAYERS.has(o.material)) return [];
    return o.phases.filter((f) => f.from != null && f.a != null && f.a > f.from && f.show_in_timeline !== false)
      .map((f) => ({ f, name: placeName(scene, l, f.from, l.short_name ?? l.name) }));
  });
  let phases = [];
  if (ui.nearby) {
    const { l, scene } = placeByKey.get(ui.nearby);
    phases = phasesOf(scene, l);
  } else if (ui.focus === CITY) {
    const city = sceneById.get(CITY);
    for (const l of city.places) phases.push(...phasesOf(city, l));
    for (const scene of detailScenes()) phases.push(...scene.places.flatMap((l) => phasesOf(scene, l)).map((x) => ({ ...x, name: nameScene(scene, x.f.from) })));
  } else {
    const scene = sceneById.get(ui.focus);
    phases = scene.places.flatMap((l) => phasesOf(scene, l));
  }
  barsConstruction = phases.map(({ f, name }) => {
    const sx = axis.position(f.from);
    const el = create('span', { class: `bar ${f.precision ?? ''}`, style: `left:${sx * 100}%;width:${Math.max(axis.position(f.a) - sx, 0.004) * 100}%`, title: `${name}: ${formatYear(f.from)}–${formatYear(f.a)}${f.precision === "conventional" ? ' (estremi convenzionali)' : ''}` });
    $("#lanes").append(el);
    return { el, from: f.from, a: f.a, name, sx, active: null };
  });
  $("#lanes").append(create('span', { class: "sites-names", id: "sites-names" }));
}
let barsConstruction = [];

/** Find the latest milestone reached in the selected year. */
const milestoneCurrent = () => listMilestones.findLast((t) => t.year <= ui.year) ?? null;
function showMilestone(t, underPointer = false) {
  const el = $("#milestone-nearby");
  if (!t) return void (el.textContent = '');
  const p = axis.position(t.year) * 100;
  el.textContent = `${formatYear(t.year)} · ${t.labels[0]}${t.labels.length > 1 ? ` +${t.labels.length - 1}` : ''}`;
  // Keep the label anchored to the tick and inside the slider.
  el.style.left = `${p}%`;
  el.style.transform = `translateX(-${p}%)`;
  el.classList.toggle('exact', t.year === ui.year);
  el.classList.toggle('hovered', underPointer);
}
function updateSites() {
  const active = [];
  for (const b of barsConstruction) {
    const on = ui.year >= b.from && ui.year < b.a;
    if (on) active.push(b);
    if (b.active === on) continue;
    b.active = on;
    b.el.classList.toggle("active", on);
  }
  const el = $("#sites-names");
  if (!el) return;
  const names = [...new Set(active.map((b) => b.name))];
  for (const {scene} of SCENES) {
    if (ui.focus !== CITY && scene.id !== ui.focus) continue;
    for (const o of scene.objects) if (stateCurrent[scene.id].objects[o.id].condition === 'construction_unknown')
      names.push(o.name + ' · fine ignota');
  }
  el.classList.toggle('empty', !names.length);
  if (!names.length) {
    el.textContent = barsConstruction.length ? 'Cantieri e trasformazioni: nessuno in corso' : '';
    el.style.left = '0%';
    el.style.transform = 'none';
    return;
  }
  const p = active.length ? Math.min(...active.map((b) => b.sx)) * 100 : 0;
  el.textContent = `In cantiere: ${names.slice(0, 3).join(' · ')}${names.length > 3 ? ` +${names.length - 3}` : ''}`;
  el.style.left = `${p}%`;
  el.style.transform = `translateX(-${p}%)`;
}

// Handle slider input.
bindYearSlider(elAxis, $('#track'), () => axis, () => ui.year, setYear, stopPlayback);
document.addEventListener('keydown', (e) => {
  if (e.target.closest?.('input, textarea')) return;
  if (e.key === '[') goToMilestone(-1);
  else if (e.key === ']') goToMilestone(1);
  else if (e.key === 'Escape') {
    if (!$("#legend").hidden) $("#btn-legend").click();
    else if ($("#levels").open) $("#levels").open = false;
    else if (ui.nearby) exitFromNearby();
    else if (ui.focus !== CITY) enterIn(CITY);
    else if (ui.place) closeDetails();
  }
  else if (e.key === ' ' && (e.target === elAxis || e.target === document.body)) {
    e.preventDefault();
    togglePlayback();
  }
});
$("#btn-prior").addEventListener('click', () => goToMilestone(-1));
$("#btn-succ").addEventListener('click', () => goToMilestone(1));
$("#btn-play").addEventListener('click', togglePlayback);

function goToMilestone(direction) {
  stopPlayback();
  const years = listMilestones.map((t) => t.year);
  const next = direction > 0 ? years.find((a) => a > ui.year) : years.findLast((a) => a < ui.year);
  if (next != null) setYear(next);
}

// Playback covers the expanded period in a detail scene and the full timeline in the city view.
let playbackTimer = null;
function togglePlayback() {
  ui.playing ? stopPlayback() : startPlayback();
}
function playbackInterval() {
  if (ui.focus === CITY) return { from: axis.from, a: axis.a };
  const focus = axis.axisSections.filter((t) => t.focus);
  if (!focus.length) return { from: axis.from, a: axis.a };
  const next = focus.find((t) => ui.year < t.a) ?? focus[0];
  return { from: next.from, a: next.a };
}
/** Find physical changes, events and milestones in the current view. */
function changeYears() {
  const years = new Set(listMilestones.map((t) => t.year));
  const add = (scene, ids) => {
    for (const o of scene.objects) {
      if (ids && !ids.includes(o.id)) continue;
      // Map and land-use editions compare surveys without adding playback stops.
      if (o.material === "mapSheet" || o.material === "land_use") continue;
      if (o.geometry_from != null) years.add(o.geometry_from);
      else for (const f of o.phases) for (const a of [f.year, f.from, f.a]) if (a != null) years.add(a);
    }
    for (const e of scene.events ?? []) if (!ids || ids.includes(e.place_id)) years.add(e.year);
  };
  if (ui.nearby) {
    const { l, scene } = placeByKey.get(ui.nearby);
    add(scene, l.objects);
  } else if (ui.focus === CITY) for (const { scene } of SCENES) add(scene);
  else add(sceneById.get(ui.focus));
  return [...years].filter((a) => a >= axis.from && a <= axis.a).sort((x, y) => x - y);
}

// Vary playback speed with proximity to the next change.
const SPEED = {
  city: { min: 5, max: 160, construction: 7 },
  scene: { min: 2.5, max: 90, construction: 3.2 },
};
const PAUSE_MILESTONE = 1.1; // secondi di sosta su una tappa documentata
function startPlayback() {
  const { from, a } = playbackInterval();
  if (ui.year >= a || ui.year < from) setYear(from);
  ui.playing = true;
  updatePlay();
  if (reducedMotion) {
    playbackTimer = setInterval(() => {
      const next = listMilestones.find((t) => t.year > ui.year && t.year <= a);
      next ? setYear(next.year) : stopPlayback();
    }, 2200);
    return;
  }
  const years = changeYears().map(yearIndex);
  const end = yearIndex(a);
  const milestones = new Set(listMilestones.map((t) => yearIndex(t.year)));
  const v = ui.focus === CITY && !ui.nearby ? SPEED.city : SPEED.scene;
  let last = performance.now();
  let yearContinuous = yearIndex(ui.year);
  let speed = v.min;
  let pause = 0;
  const step = (t) => {
    if (!ui.playing) return;
    // Cap the per-frame advance to keep changes visible on slower machines.
    const dt = Math.min(0.25, (t - last) / 1000);
    last = t;
    // Pause at milestones and while a scene transition is running.
    if (pause > 0 || view.transitioning) {
      pause -= dt;
      speed = v.min;
      playbackTimer = requestAnimationFrame(step);
      return;
    }
    const next = years.find((x) => x > yearContinuous) ?? end;
    const previous = years.findLast((x) => x <= yearContinuous) ?? yearIndex(from);
    const sites = (ui.focus === CITY ? SCENES.map((s) => s.scene.id) : [ui.focus]).some((id) => Object.values(stateCurrent[id].objects).some((o) => o.condition === "under_construction" || o.condition === "in_transition"));
    // Slow down around each transition and accelerate in the gaps.
    const proximity = Math.min(next - yearContinuous, (yearContinuous - previous) * 2.5);
    let target = v.min + (v.max - v.min) * THREE_smooth(proximity, 2, 60);
    if (sites) target = Math.min(target, v.construction);
    speed += (target - speed) * Math.min(1, dt * 4);
    let nextValue = yearContinuous + dt * speed;
    // Stop on the year of a change and pause if it is a milestone.
    if (nextValue >= next && next <= end) {
      nextValue = next;
      if (milestones.has(next)) pause = PAUSE_MILESTONE;
    }
    yearContinuous = nextValue;
    if (yearContinuous >= end) {
      setYear(a);
      return stopPlayback();
    }
    const current = yearFromIndex(Math.floor(yearContinuous));
    const display = yearFromIndex(yearContinuous);
    if (current !== ui.year) setYear(current, display);
    else {
      view.portA(display, true);
      $("#cursor").style.left = `${axis.position(display) * 100}%`;
    }
    playbackTimer = requestAnimationFrame(step);
  };
  playbackTimer = requestAnimationFrame(step);
}
const THREE_smooth = (x, a, b) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
// Coordinate event captions with animation progress, including the flood of 1177.
const elCaption = $("#caption-event");
let captionsEvent = [];
let timerCaption = null;
function directionEvent({ phase, key, progress, captions, jump }) {
  clearTimeout(timerCaption);
  // Close the caption on a distant or backward jump.
  if (jump) {
    if (!elCaption.hidden) closeCaption();
    return;
  }
  if (phase === "start") {
    captionsEvent = captions ?? [];
    if (!captionsEvent.length) return;
    elCaption.hidden = false;
    elCaption.classList.remove('exiting');
    if (ui.playing && ui.camera === "fixed" && !ui.nearby) {
      const idScene = key.split('/')[0];
      if (sceneById.has(idScene)) view.goTo(view.cameraScene(idScene, "oblique"));
    }
  }
  if (!captionsEvent.length) return;
  const d = captionsEvent.filter((x) => progress >= x.from).at(-1) ?? captionsEvent[0];
  if ($("#de-title").textContent !== d.title) {
    $("#de-title").textContent = d.title;
    $("#de-text").textContent = d.text;
    $("#de-sources").textContent = `Fonti: ${d.sources.map((id) => sourcesById.get(id)?.title ?? id).join('; ')}`;
  }
  $("#de-progress").style.width = `${Math.round(progress * 100)}%`;
  if (phase === "end") {
    // After playing forwards, leave the completed caption visible briefly.
    if (progress < 0.5) closeCaption();
    else timerCaption = setTimeout(closeCaption, 3500);
  }
}
function closeCaption() {
  elCaption.classList.add('exiting');
  timerCaption = setTimeout(() => {
    elCaption.hidden = true;
    captionsEvent = [];
  }, 400);
}

function stopPlayback() {
  if (!ui.playing) return;
  ui.playing = false;
  clearInterval(playbackTimer);
  cancelAnimationFrame(playbackTimer);
  updatePlay();
}
function updatePlay() {
  const b = $("#btn-play");
  b.textContent = ui.playing ? '❚❚' : '▶';
  b.setAttribute('aria-label', ui.playing ? 'Pausa' : 'Riproduci');
  b.title = ui.playing ? 'Pausa (Spazio)' : 'Riproduci (Spazio)';
}

// Update the displayed year.
let stateCurrent = null;
// Continuous playback supplies a fractional display year that the scene follows directly.
function setYear(year, displayYear = null) {
  ui.year = parseYear(year, ui.year, axis);
  stateCurrent = stateAll(ui.year);
  if (displayYear != null) view.portA(displayYear, true);
  else view.portA(ui.year);
  updateYear(displayYear ?? ui.year);
  scheduleInterface();
}

// Update the cursor immediately during dragging. Throttle the more expensive scene summaries.
const INTERVAL_UI = 120;
let latestInterface = -Infinity;
let timerInterface = null;
function scheduleInterface() {
  const wait = INTERVAL_UI - (performance.now() - latestInterface);
  if (wait <= 0) runInterface();
  else if (timerInterface == null) timerInterface = setTimeout(runInterface, wait);
}
function runInterface() {
  clearTimeout(timerInterface);
  timerInterface = null;
  latestInterface = performance.now();
  updateInterface();
  if (ui.place) fillDetails(ui.place);
  writeAddress();
}

/** Refresh the lightweight year and cursor indicators. */
function updateYear(yearCursor) {
  const a = ui.year;
  $("#cursor").style.left = `${axis.position(yearCursor) * 100}%`;
  $("#year").textContent = formatYear(a);
  $("#state-year").textContent = formatYear(a);
  $("#list-year").textContent = formatYear(a);
  elAxis.setAttribute('aria-valuenow', a);
}

/** Summarise the state of a place in the selected year. */
function statePlace(scene, l) {
  const st = stateCurrent[scene.id];
  const ids = placeObjectIds(l, st);
  const states = ids.map((id) => st.objects[id]);
  const ev = st.places[l.id].lastEvent;
  if (!states.length) {
    if (ui.fidelity === 'evidence' && !ev) return { visible:false, gone:false, informational:true, text:'Nessuna prova datata', badge:'informational' };
    // A standalone information marker follows its declared date bounds.
    const visible = (l.visible_from == null || ui.year >= l.visible_from) && (l.visible_until == null || ui.year <= l.visible_until);
    return { visible, gone: false, construction: false, informational: true, text: ev ? ev.state : 'Punto informativo', badge: "informational" };
  }
  // A marker for an event can remain visible independently of its associated geometry.
  const withinLimits = (l.visible_from == null || ui.year >= l.visible_from) && (l.visible_until == null || ui.year <= l.visible_until);
  const visible = ui.fidelity === 'evidence'
    ? states.some(s => hasEvidence(s,ui.year))
    : l.informational ? withinLimits : states.some(selectable);
  const gone = !l.informational && !visible && states.every((s) => s.condition === "gone");
  const inConstruction = states.filter((s) => s.condition === "under_construction");
  if (l.informational && !states.some(selectable)) {
    return { visible, gone, construction: false, informational: true, text: ev?.state ?? 'Punto informativo', badge: 'informational' };
  }
  const main = states.find((s) => s.condition !== "present" && selectable(s)) ?? states.find((s) => s.visible) ?? states[0];
  const object = findObject(scene, ids[states.indexOf(main)]);
  const hypothetical = object?.rendering?.shape === 'hypothetical' || object?.rendering?.height === 'hypothetical';
  const uncertain = object && renderingStatus(object, main, ui.year).uncertain;
  return {
    visible,
    gone,
    construction: inConstruction.length > 0 || states.some((s) => ['in_transition','construction_unknown'].includes(s.condition)),
    unknownProgress: states.some(s => s.condition === 'construction_unknown'),
    progress: inConstruction.length ? Math.max(...inConstruction.map((s) => s.value)) : null,
    text: ev?.year === ui.year ? ev.state ?? main.label : main.label,
    badge: gone ? "gone" : hypothetical ? "hypothesis" : uncertain ? "estimate" : "documented",
  };
}

function updateInterface() {
  markMapYear();
  const a = ui.year;
  updateYear(a);
  updatePath();
  const segment = axis.axisSections.find((t) => a >= t.from && a <= t.a);
  $("#period").textContent = `${century(a)}${segment?.focus ? ' · periodo ingrandito' : ''}`;
  // Keep the date next to its observation. A distant record is useful context on request.
  const record = model.population.findLast(p => p.year <= a);
  const population = $("#inhabitants");
  if (record && !ui.place) {
    const date = formatYear(record.year);
    const label = record.type === 'clue' ? record.label ?? date : `${record.type === 'estimate' ? 'Stima' : 'Dato'} del ${date}`;
    const source = sourcesById.get(record.source)?.title ?? record.source ?? '';
    const observation = create('span', { class: record.type === 'clue' ? 'observation' : '' }, record.text);
    const remote = yearIndex(a) - yearIndex(record.year) > 50;
    if (remote) {
      const wasOpen = population.querySelector('details[open]')?.dataset.year === String(record.year);
      population.replaceChildren(create('details', { 'data-year': record.year, open: wasOpen },
        create('summary', {}, `Popolazione · ultima notizia del ${date}`), observation));
    } else {
      population.replaceChildren(create('strong', {}, label), ' · ', observation);
    }
    population.title = source;
  } else population.replaceChildren();
  const context = $("#base-note");
  context.hidden = !model.context.fabricYear || ui.fidelity === 'evidence' || ui.isolated;
  if (!context.hidden) context.textContent = ui.base
    ? `Base del ${model.context.fabricYear} · Edifici e strade di oggi`
    : 'Base contemporanea disattivata';

  // Display the event for this year or the last milestone in the active scene.
  const scenesActive = ui.focus === CITY ? SCENES.map((s) => s.scene).filter((s) => !s.layer) : [sceneById.get(ui.focus)];
  const nearby = ui.nearby ? placeByKey.get(ui.nearby) : null;
  const events = (nearby ? (nearby.scene.events ?? []).filter((e) => e.place_id === nearby.l.id) : scenesActive.flatMap((s) => s.events ?? [])).sort((x, y) => x.year - y.year);
  const eventsYear = events.filter((e) => e.year === a);
  const yearMilestone = listMilestones.find((t) => t.year === a);
  const last = events.filter((e) => e.year <= a).at(-1);
  const textEvent = eventsYear.length ? eventsYear.map((e) => e.title).join(' · ') : yearMilestone ? yearMilestone.labels.join(' · ') : null;
  $("#event").replaceChildren(textEvent ? create('strong', {}, `${formatYear(a)} · ${textEvent}`) : last ? create('span', {}, `Ultima tappa: ${formatYear(last.year)} · ${last.title}`) : create('span', {}, 'Prima delle tappe documentate'));
  for (const b of document.querySelectorAll(".milestone-mark")) b.classList.toggle("active", Number(b.dataset.year) === a);
  showMilestone(milestoneCurrent());
  updateSites();
  elAxis.setAttribute('aria-valuetext', `${formatYear(a)}${textEvent ? `, ${textEvent}` : ''}`);

  // Show gaps explicitly when the current scene does not model a period.
  const outside = (sceneById.get(ui.focus).unmodelled_periods ?? []).find((p) => a >= p.from && a <= p.a);
  $("#notice-period").hidden = !outside;
  if (outside) $("#notice-period").textContent = outside.text;

  // Show a scene marker only when the scene exists and use its contemporary name.
  for (const [id, b] of marker) {
    const scene = sceneById.get(id);
    const name = nameScene(scene, a);
    const hidden = !sceneExists(scene);
    if (b._signature === `${name}|${hidden}`) continue;
    b._signature = `${name}|${hidden}`;
    // Anchor a marker representing a place to that place.
    const kl = placeOfMarker(scene, a);
    view.moveLabel(b, kl ? placeByKey.get(kl).l.point_label : scene.pin.point);
    b.hidden = hidden;
    b._name.textContent = `${name} ›`;
    view.labelChanged(b);
  }

  const activePoint = updatePointLabels();
  // Refresh place labels.
  const represented = new Set(SCENES.map(({ scene }) => !marker.get(scene.id)?.hidden && placeOfMarker(scene, a)).filter(Boolean));
  for (const { scene } of SCENES) {
    for (const l of scene.places) {
      const k = key(scene.id, l.id);
      const s = { ...statePlace(scene, l) };
      // Avoid duplicating the place already represented by a scene marker.
      if (represented.has(k) && ui.place !== k) s.visible = false;
      if (activePoint && ui.place === k && l.objects.length === 1) s.visible = false;
      const et = labels.get(k);
      // Update DOM labels only when their state changes.
      const showGone = s.gone && ui.place === k;
      const name = placeName(scene, l, a, l.short_name ?? l.map_label ?? l.name);
      const note = s.gone ? "scomparso" : s.unknownProgress ? "lavori · avanzamento ignoto" : s.progress != null ? `cantiere ${Math.round(s.progress * 100)}%`
        : l.informational && model.context.fabricYear ? (ui.place === k ? 'Punto storico' : 'Punto storico · Apri la scheda') : '';
      const signature = `${!s.visible && !showGone}|${s.gone}|${s.construction}|${ui.place === k}|${note}|${name}`;
      if (et._signature === signature) continue;
      et._signature = signature;
      // Keep a vanished place in the scene when it is selected.
      et.hidden = !s.visible && !showGone;
      et.classList.toggle("gone", s.gone);
      et.classList.toggle("construction", s.construction);
      et.classList.toggle("selected", ui.place === k);
      et._name.textContent = name;
      et._note.textContent = note;
      view.labelChanged(et);
    }
  }

  // Skip rebuilding the year panel while it is closed. The research catalogue does not change by year.
  if (!$("#panel-state").open || model.catalogue) return;
  const row = (k, name, s) =>
    create('li', {}, create('button', { type: 'button', class: ui.place === k ? "active" : null, onclick: () => openPlace(k) }, create('span', { class: `dot ${s.badge}`, role: 'img', 'aria-label': TEXT_BADGE[s.badge], title: TEXT_BADGE[s.badge] }), create('span', { class: "name" }, name), create('span', { class: 'condition' }, s.text)));
  const list = [];
  if (ui.focus === CITY) {
    list.push(create('li', { class: "section" }, 'Luoghi da esplorare'));
    for (const scene of detailScenes()) {
      if (!sceneExists(scene)) continue;
      const states = scene.places.map((l) => statePlace(scene, l));
      const sites = states.filter((s) => s.construction).length;
      const lastEv = (scene.events ?? []).filter((e) => e.year <= a).sort((x, y) => x.year - y.year).at(-1);
      list.push(create('li', {}, create('button', { type: 'button', class: "enter", onclick: () => openScene(scene) }, create('span', { class: "dot enter" }), create('span', { class: "name" }, `${nameScene(scene, a)} ›`), create('span', { class: 'condition' }, sites ? `${sites} ${sites === 1 ? 'cantiere aperto' : 'cantieri aperti'}` : lastEv ? `${formatYear(lastEv.year)} · ${lastEv.title}` : scene.subtitle))));
    }
    // Summarise the dated heritage layer.
    for (const layer of SCENES.map((s) => s.scene).filter((s) => s.layer)) {
      const states = layer.places.map((l) => statePlace(layer, l));
      const present = states.filter((s) => s.visible).length;
      const vanished = states.filter((s) => s.gone).length;
      list.push(create('li', {}, create('button', { type: 'button', onclick: () => $("#btn-legend").click() }, create('span', { class: "dot estimate" }), create('span', { class: "name" }, layer.title), create('span', { class: 'condition' }, `${present} edifici presenti${layer.subtitle ? ` · ${layer.subtitle}` : ''}`))));
    }
    list.push(create('li', { class: "section" }, 'In città'));
  }
  const scenePanel = sceneById.get(ui.focus);
  const vanished = [];
  for (const l of scenePanel.places) {
    const s = statePlace(scenePanel, l);
    if (s.visible) list.push(row(key(scenePanel.id, l.id), placeName(scenePanel, l, a), s));
    else if (s.gone) vanished.push(row(key(scenePanel.id, l.id), l.name, s));
  }
  // Keep vanished places accessible in a collapsed section at the bottom.
  if (vanished.length) {
    const d = create('details', { class: "vanished", open: openVanished }, create('summary', {}, `Scomparsi (${vanished.length})`), create('ul', {}, vanished));
    d.addEventListener('toggle', () => (openVanished = d.open));
    list.push(create('li', {}, d));
  }
  $("#state-list").replaceChildren(...list);
}
let openVanished = false;
const TEXT_BADGE = { estimate: 'Quota o data stimata', hypothesis: 'Volume ipotetico', documented: 'Presente nella ricostruzione', gone: 'Non più presente', informational: 'Punto informativo, senza geometria', enter: 'Scena di dettaglio' };

// Navigate between city and detail scenes.
/** Show the city, current scene and selected place in the breadcrumb. */
let signaturePath = null;
function updatePath() {
  const el = $("#path");
  const snapped = ui.focus !== CITY || Boolean(ui.nearby);
  // The scene name follows its history, including the monastery preceding Teatro Regio.
  const title = nameScene(sceneById.get(ui.focus), ui.year);
  const signature = `${ui.focus}|${ui.nearby}|${title}`;
  if (signature === signaturePath) return;
  if (ui.nearby) {
    const { l, scene } = placeByKey.get(ui.nearby);
    const segment = $("#axisSections .focus");
    if (segment) segment.textContent = placeName(scene, l, ui.year, l.short_name ?? l.name);
  }
  signaturePath = signature;
  el.classList.toggle("snapped", snapped);
  if (!snapped) return el.replaceChildren(create('span', { class: 'current' }, CITY_NAME), create('span', { class: "under" }, 'vista della città'));
  const scene = sceneById.get(ui.focus);
  const nearby = ui.nearby ? placeByKey.get(ui.nearby) : null;
  const parts = [create('button', { type: 'button', class: "breadcrumb back", onclick: () => enterIn(CITY), title: 'Torna alla vista della città (Esc)' }, `← ${CITY_NAME}`)];
  // Omit the repeated scene name when the selected place represents it.
  const represents = nearby && placeOfMarker(scene, ui.year) === ui.nearby;
  if (ui.focus !== CITY && !represents) parts.push(create('span', { class: 'sep' }, '›'), nearby ? create('button', { type: 'button', class: 'breadcrumb', onclick: () => enterIn(scene.id) }, title) : create('span', { class: 'current' }, title));
  const nearbyName = nearby && placeName(scene, nearby.l, ui.year, nearby.l.short_name ?? nearby.l.name);
  if (nearby && (ui.focus === CITY || represents || nearbyName !== title)) parts.push(create('span', { class: 'sep' }, '›'), create('span', { class: 'current' }, nearbyName));
  parts.push(create('button', { type: 'button', class: 'detach', onclick: () => enterIn(CITY), 'aria-label': 'Esci e torna alla vista della città', title: 'Esci e torna alla vista della città' }, '×'));
  el.replaceChildren(...parts);
}

function enterIn(idScene, { immediate = false, withoutCamera = false } = {}) {
  ui.focus = idScene;
  ui.nearby = null;
  document.body.dataset.focus = idScene === CITY ? "city" : "place";
  buildAxis();
  const framing = view.cameraScene(idScene, "oblique");
  distanceAnchor = framing.position.distanceTo(framing.target);
  if (!withoutCamera) view.goTo(framing, immediate);
  const scene = sceneById.get(idScene);
  updatePath();
  // Returning to the city closes the close-up place details.
  if (idScene === CITY && ui.place) closeDetails();
  if (ui.place && !ui.place.startsWith(`${idScene}/`) && idScene !== CITY) closeDetails();
  // Enable cutaways only in scenes that declare them and reset them on exit.
  const b = $("#btn-cutaway");
  b.hidden = !scene.cutaway;
  if (scene.cutaway) b.title = scene.cutaway.description;
  b.setAttribute('aria-pressed', 'false');
  view.setCutaway(false);
  setYear(ui.year);
}

/** Focus the camera, expand the timeline and open the details for a selected structure. */
function exploreFromNearby(k, { immediate = false, restore = false, point = null } = {}) {
  const found = placeByKey.get(k);
  if (!found) return;
  const { l, scene } = found;
  const detail = scene.id !== CITY && !scene.layer;
  if (detail && ui.focus !== scene.id) enterIn(scene.id, { immediate: true });
  if (!detail && ui.focus !== CITY) enterIn(CITY, { immediate: true });
  if (ui.place !== k) resetFocus();
  ui.nearby = k;
  document.body.dataset.focus = "place";
  buildAxis();
  const years = placeYears(k);
  const year = !restore && years.length ? Math.max(ui.year, Math.min(...years)) : ui.year;
  // Resolve the target configuration before evaluating the line of sight.
  if (year !== ui.year || view.displayYear !== year) setYear(year,year);
  const framing = point ? pointFrame(scene.id,point) : view.cameraPlace(scene.id, l.objects.map((id) => key(scene.id, id)), l.point_label, false, l.viewBearing);
  distanceAnchor = framing.position.distanceTo(framing.target);
  view.goTo(framing, immediate);
  updatePath();
  if (!restore) openDetails(k,point);
  setYear(year);
}
// Zooming away from a selected place returns to the city view.
let distanceAnchor = Infinity;
view._debug.controls.addEventListener('end', () => {
  if (ui.focus === CITY && !ui.nearby) return;
  if (view.distance() > Math.max(distanceAnchor * 2.6, 700)) enterIn(CITY, { withoutCamera: true });
});

function exitFromNearby() {
  const { scene } = placeByKey.get(ui.nearby);
  const detail = scene.id !== CITY && !scene.layer && placeOfMarker(scene, ui.year) !== ui.nearby;
  enterIn(detail ? scene.id : CITY);
}

// Display the selected place details.
const elDetails = $("#details");
let restorePanel = false;
function clearComparison() {
  if (!comparison) return;
  comparison = null;
  stateCurrent = stateAll(ui.year);
  view.portA(ui.year,true);
}
function resetFocus() {
  hoveredPoint = chosenPoint = null;
  if (ui.isolated) setIsolation(false);
  clearComparison();
}
function setIsolation(active) {
  ui.isolated = active;
  view.isolate(active ? ui.place : null);
  for (const id of ['btn-context','btn-maps','map-sheet']) $('#'+id).disabled = active || ui.fidelity === 'evidence';
}
function openDetails(k,point = null) {
  if (k !== ui.place) resetFocus();
  if (!placeByKey.has(k)) return;
  if (!ui.place) restorePanel = $("#panel-state").open;
  ui.place = k;
  if (point) {
    hoveredPoint = null;
    chosenPoint = point;
  }
  view.highlight(k);
  fillDetails(k);
  elDetails.hidden = false;
  document.body.classList.add("with-details");
  $("#panel-state").open = false;
  updateInterface();
  writeAddress();
  elDetails.scrollTop = 0;
}
function closeDetails() {
  resetFocus();
  ui.place = null;
  view.highlight(null);
  elDetails.hidden = true;
  if (restorePanel && !compactLayout.matches) $("#panel-state").open = true;
  restorePanel = false;
  document.body.classList.remove("with-details");
  updateInterface();
  writeAddress();
}

const LABELS_RENDERING = {
  shape: { schematic: 'Forma schematica, modellata per il progetto', hypothetical: 'Forma ipotetica', measured: 'Sagoma misurata' },
  position: { current_outline: 'Posizione dalla sagoma attuale (OSM)', estimated: 'Posizione stimata', hypothetical: 'Posizione ipotetica nella zona indicata dalla fonte', schematic: 'Tracciato schematico', documented: 'Posizione da cartografia datata' },
  height: { estimated: 'Altezza stimata', measured: 'Altezza misurata', documented_final: 'Altezza finale documentata', hypothetical: 'Altezza ipotetica', unrepresented: 'Altezza non rappresentata' },
};
/** The height label, with the survey or source the package names for it. */
const heightLabel = (r) => LABELS_RENDERING.height[r.height] && (r.height_note ? `${LABELS_RENDERING.height[r.height]} (${r.height_note})` : LABELS_RENDERING.height[r.height]);
// Default note on illustrative construction sites, by the era of the staging.
const STAGING_NOTES = {
  medieval: 'Ponteggi di pali, gru a ruota calcatoia e operai illustrano un cantiere medievale tipico: non sono documentati per questo edificio.',
  earlyModern: 'Ponteggi in legno e operai illustrano un cantiere di età moderna tipico: non sono documentati per questo edificio.',
  twentiethCentury: 'Ponteggi metallici e operai illustrano un cantiere del Novecento tipico: non sono documentati per questo edificio.',
};
const CATEGORIES = { history: 'Evidenza storica', graphic_example: 'Esempio di resa', modern_survey: 'Rilievo moderno' };

function interpretationControl(scene, object, phase) {
  const id = object.id.split('~')[0];
  const selected = comparison?.id === id && comparison.entry === phase.entry ? comparison.alt : '';
  const pick = create('select', {onchange:event => {
    const alt = event.target.value;
    comparison = alt ? {id, entry:phase.entry, alt, scene:interpretScene(scene,id,phase.entry,alt)} : null;
    stopPlayback();
    setYear(ui.year, ui.year);
  }}, create('option', {value:''}, 'Principale · ' + formatYear(phase.year)),
    phase.alternatives.map(a => create('option', {value:a.id, selected:selected === a.id}, a.label + ' · ' + formatYear(a.year))));
  const source = phase.alternatives.find(a => a.id === selected)?.evidence;
  return create('label', {class:'interpretation'}, object.name + ' · confronta le date', pick,
    create('small', {}, source ? 'Lettura temporanea · ' + model.research.sources.get(model.research.evidence.get(source).source).title +
      '. Le prove e la cronologia generale restano quelle principali.' : 'La lettura principale si ripristina chiudendo la scheda.'));
}

function basisLink(basis) {
  const id = model.research.revisions.get(basis.revision)?.claim;
  if (!id) return null;
  return create('button', {class:'jump', type:'button', onclick:() => {
    const block = document.getElementById('evidence-' + id);
    if (!block) return;
    block.open = true;
    block.querySelector('summary').focus({preventScroll:true});
    block.scrollIntoView({block:'nearest'});
  }}, 'Vedi prova');
}

function pointFrame(sceneId,id) {
  const frame = view.cameraPlace(sceneId,[id],[0,0,0]);
  frame.position.sub(frame.target).setLength(155).add(frame.target);
  return frame;
}

function pointChooser(scene, points) {
  if (points.length < 2) return null;
  const choices = create('div',{class:'point-choices',role:'group','aria-label':'Centra un punto sulla mappa'});
  for (const {o} of points) {
    const id = key(scene.id,o.id);
    const button = create('button',{type:'button','aria-pressed':String(chosenPoint === id),
      onpointerenter:() => previewPoint(id), onpointerleave:() => previewPoint(null),
      onfocus:() => previewPoint(id), onblur:() => previewPoint(null),
      onclick:() => {
        chosenPoint = id;
        for (const b of choices.children) b.setAttribute('aria-pressed',String(b === button));
        updatePointLabels();
        const frame = pointFrame(scene.id,id);
        distanceAnchor = frame.position.distanceTo(frame.target);
        view.goTo(frame);
      }},o.name);
    choices.append(button);
  }
  return create('section',{class:'point-list'},create('h3',{},'Centra sulla mappa'),choices);
}

function isolationControl(scene,l,hasVolume) {
  const front = create('button',{type:'button',class:'jump',onclick:() => {
    const ids = placeObjectIds(l,stateCurrent[scene.id]).map(id => key(scene.id,id));
    const frame = view.cameraPlace(scene.id,ids,l.point_label,false,l.viewBearing,{front:true});
    distanceAnchor = frame.position.distanceTo(frame.target);
    view.goTo(frame);
  }},'Vista frontale');
  const button = create('button',{type:'button',class:'isolate-place',onclick:() => {
    setIsolation(!ui.isolated);
    refresh();
    updateInterface();
  }});
  function refresh() {
    button.setAttribute('aria-pressed',String(!!ui.isolated));
    front.hidden = !ui.isolated || !hasVolume || l.viewBearing == null || ui.fidelity === 'evidence';
    button.textContent = ui.isolated ? 'Mostra il contesto' : 'Isola il luogo';
  }
  refresh();
  return create('div',{class:'focus-tools'},button,front);
}

function fillDetails(k) {
  const { l, scene } = placeByKey.get(k);
  const a = ui.year;
  const st = stateCurrent[scene.id];
  const ogg = placeObjectIds(l, st).map((oid) => ({ o: findObject(scene, oid), s: st.objects[oid] }));
  const entriesPlace = l.entries.map((v) => entryById.get(v)).filter(Boolean);
  const sl = statePlace(scene, l);
  const points = ogg.filter(({o,s}) => o.point_marker && (ui.fidelity === 'evidence' ? hasEvidence(s,a) : selectable(s)));
  const canIsolate = !scene.layer && ogg.some(({o,s}) => !o.point_marker && selectable(s) &&
    (ui.fidelity !== 'evidence' || hasEvidence(s,a)));
  if (!canIsolate && ui.isolated) setIsolation(false);

  // Describe the current state and identify estimates.
  const rowsYear = ogg.length && !sl.informational
    ? ogg.filter(({ s }) => selectable(s) || ogg.length <= 3).map(({ o, s }) => create('li', {}, create('b', {}, o.name), ': ', s.label.charAt(0).toLowerCase() + s.label.slice(1)))
    : [create('li', {}, sl.text)];
  const notices = [];
  const interpretations = [];
  const attributes = [];
  for (const {o,s} of ogg) {
    for (const f of o.phases) if (f.alternatives) interpretations.push(interpretationControl(scene,o,f));
    if (s.phase?.illustrative && !s.phase.note) notices.push('Rappresentazione illustrativa. Consulta le prove per la datazione.');
    if (s.condition === 'construction_unknown') {
      if (ui.fidelity !== 'evidence') notices.push(s.phase?.note ??
        'L’avanzamento dei lavori è ignoto. Dove disponibile, il tratteggio indica l’area di riferimento del cantiere.');
    } else if (s.phase?.note && !['under_construction','in_transition'].includes(s.condition)) notices.push(s.phase.note);
    if (ui.fidelity === 'evidence' && hasEvidence(s,a) && !renderingStatus(o,s,a).documented)
      notices.push(o.name + ' · il punto indica una testimonianza. La forma completa non è documentata per questo anno.');
    for (const t of s.testimonies ?? []) {
      const what = t.kind === 'inUse' ? 'Uso attestato' : 'Presenza attestata';
      const claim = model.research.claims.get(model.research.revisions.get(t.revision)?.claim);
      rowsYear.push(create('li', {}, [o.name, t.part, what + ' nel ' + formatYear(a), claim?.title].filter(Boolean).join(' · '),
        '. La testimonianza da sola non stabilisce il completamento dell’edificio. ', basisLink(t)));
    }
    if (s.phase?.uncertainty?.year) notices.push(o.name + ' · data incerta ' + s.phase.uncertainty.year.map(formatYear).join('–'));
    if (o.point_marker && selectable(s)) notices.push('Il richiamo indica la posizione in pianta. La quota e la forma non sono rappresentate.');
    if (o.survey) notices.push(o.name + ' · margine di posizione ' + o.survey.horizontalAccuracy + ' m' +
      (o.survey.method ? ' · ' + o.survey.method : '') + (ui.fidelity === 'documentary' ? ' · anello arancione' : ''));
    const labels = {height:'Altezza', width:'Larghezza', depth:'Profondità', length:'Lunghezza',
      position:'Posizione', inclination:'Inclinazione', crownHeight:'Altezza del coronamento',
      setbackHeight:'Quota di arretramento', plinthHeight:'Altezza del basamento', porticoHeight:'Altezza del portico',
      openings:'Aperture', loggias:'Ordini di logge', streetOpenings:'Passaggi stradali', streetPassages:'Passaggi stradali', facade:'Facciata'};
    const label = name => Object.hasOwn(labels,name) ? labels[name] : name;
    const outside = new Set(s.visible ? extrapolations(o,a) : []);
    for (const item of activeAttributes(o,a)) {
      if (!validAt(item,a) && !outside.has(item)) continue;
      const years = [item.validFrom,item.validUntil].map(y => y == null ? '…' : formatYear(y)).join('–');
      const detail = [item.part !== item.property && label(item.part), label(item.property), item.value == null ? null : item.unit ? String(item.value) : claimValue(item), item.unit,
        item.observedYear != null && 'Osservazione del ' + formatYear(item.observedYear),
        item.validFrom != null || item.validUntil != null ? 'Periodo attestato ' + years : null,
        PRECISION_CLAIM[item.precision], item.note, outside.has(item) && item.persistence,
        item.basis.illustrative].filter(Boolean).join(' · ');
      attributes.push(create('p', {class:outside.has(item) ? 'notice-estimate' : 'cr-meta'},
        outside.has(item) ? 'Fuori periodo · ' + detail : detail, ' ', basisLink(item.basis)));
    }
    const seen = new Set();
    for (const {part,from,until} of components(o.geometry)) {
      if (!part.basis || from > a || a > until) continue;
      const explanation = part.basis.illustrative ?? model.research.claims.get(model.research.revisions.get(part.basis.revision)?.claim)?.title ?? part.name;
      const key = JSON.stringify([explanation,part.basis.revision]);
      if (seen.has(key)) continue;
      seen.add(key);
      attributes.push(create('p', {class:'cr-meta'}, explanation, ' ', basisLink(part.basis)));
    }
  }
  if (sl.informational && model.context.fabricYear && ui.base && ui.fidelity !== 'evidence') {
    notices.push(`Il punto indica la posizione del luogo. La ricostruzione storica non è ancora disponibile. La base mostra gli edifici presenti nel ${model.context.fabricYear}.`);
  }
  for (const { o, s } of ogg) {
    if (ui.fidelity === 'evidence' && !hasEvidence(s,a)) notices.push(o.name + ' · escluso dal livello Solo evidenze per questo anno.');
    if (s.condition !== "under_construction" && s.condition !== "in_transition") continue;
    const f = s.phase;
    notices.push(phaseNote(s, a, model.research.claims.get(f.entry), entryById.get(f.entry)));
    if (o.construction && s.condition === "under_construction") notices.push(o.construction.note ?? STAGING_NOTES[o.construction.era] ?? STAGING_NOTES.medieval);
  }
  const gone = !l.existing && sl.gone;
  const lastVisible = gone ? Math.max(...l.objects.map(id => lastVisibleYear(reading(scene).objects.find(o => o.id === id), WINDOW.from, WINDOW.a) ?? -Infinity)) : null;

  // Explain the certainty of the rendering.
  const rendering = ogg.map(({ o }) => o.rendering).filter(Boolean);
  const badge = [
    ...new Set([
      ...entriesPlace.filter((v) => v.category === "history").slice(0, 4).map((v) => `Data: ${v.described_precision.toLowerCase()} (${v.time.label})`),
      ...rendering.flatMap((r) => [LABELS_RENDERING.shape[r.shape], LABELS_RENDERING.position[r.position], heightLabel(r)]),
      ...(sl.informational ? ['Punto informativo senza geometria storica'] : []),
    ]),
  ].filter(Boolean);
  const notesRendering = [...new Set(rendering.map((r) => r.note))];

  // List the supporting sources.
  const idSources = [...new Set([...entriesPlace.flatMap((v) => v.sources), ...rendering.map((r) => r.position_source).filter(Boolean), ...ogg.map(({o}) => o.survey?.source).filter(Boolean)])];

  const parts = [
    create(
      'header',
      { class: "details-head" },
      create('div', {}, create('p', { class: 'eyebrow' }, scene.id === CITY ? CITY_NAME : nameScene(scene, a), ' · ', l.existing ? 'Luogo esistente' : 'Elemento scomparso', ' · ', l.period), create('h2', { id: "details-title" }, placeName(scene, l, a))),
      create('button', { type: 'button', class: "close", 'aria-label': 'Chiudi la scheda', onclick: closeDetails }, '×'),
    ),
    canIsolate ? isolationControl(scene,l,ogg.some(({o,s}) => !o.point_marker && s.visible)) : null,
    pointChooser(scene,points),
    ...interpretations,
    create('section', { class: "In-year" }, create('h3', {}, `Nel ${formatYear(a)}`), create('ul', {}, rowsYear), ...[...new Set(notices)].map((t) => create('p', { class: "notice-estimate" }, t)), gone && Number.isFinite(lastVisible) ? create('p', { class: "returnValue" }, `Ultima fase visibile: ${formatYear(lastVisible)}. `, create('button', { type: 'button', onclick: () => setYear(lastVisible) }, `Torna al ${formatYear(lastVisible)}`)) : null),
    create(
      'p',
      { class: "detail-actions" },
      ui.nearby === k ? create('button', { type: 'button', class: 'jump', onclick: exitFromNearby }, scene.id !== CITY && !scene.layer && placeOfMarker(scene, a) !== k ? `‹ Tutta la scena: ${nameScene(scene, a)}` : '‹ Torna alla città') : null,
    ),
    create('p', { class: "description" }, l.description),
    l.trivia ? create('p', { class: "trivia" }, l.trivia) : null,
    create('section', {}, create('h3', {}, 'Attendibilità'), create('ul', { class: 'badge' }, badge.map((b) => create('li', {}, b))), ...notesRendering.map((n) => create('p', { class: "note-rendering" }, n))),
    create(
      'section',
      {},
      create('h3', {}, 'Trasformazioni'),
      create(
        'ol',
        { class: "timeline" },
        entriesPlace.map((v) =>
          create(
            'li',
            { class: `cat-${v.category}` },
            create('div', { class: "cr-head" }, create('span', { class: "cr-time" }, v.time.label), create('span', { class: `cr-cat ${v.category}` }, CATEGORIES[v.category] ?? v.category), v.validate ? create('span', { class: "cr-cat supplement", title: v.validate }, 'Da verificare') : null),
            create('p', {}, v.evidence_or_hypothesis),
            create('p', { class: 'cr-meta' }, `${v.described_precision} · ${v.reference}`),
            v.time.year_from != null ? create('button', { type: 'button', class: 'jump', onclick: () => setYear(v.time.year_from) }, `Vai al ${formatYear(v.time.year_from)}`) : create('span', { class: 'cr-meta' }, 'Datazione per periodo: nessun anno preciso'),
            v.time.end_year != null && v.time.end_year !== v.time.year_from ? create('button', { type: 'button', class: 'jump', onclick: () => setYear(v.time.end_year) }, `Vai al ${formatYear(v.time.end_year)}`) : null,
          ),
        ),
      ),
    ),
    attributes.length ? create('section', {}, create('h3', {}, 'Caratteristiche e misure'), ...attributes) : null,
    evidenceChain(k),
    create(
      'section',
      {},
      create('h3', {}, 'Fonti'),
      create(
        'ul',
        { class: "sources" },
        idSources.map((fid) => {
          const f = sourcesById.get(fid);
          if (!f) return null;
          return create('li', { id: `source-${fid}` }, create('p', { class: "f-title" }, create('span', { class: 'f-id' }, fid), ' ', f.title), create('p', { class: 'f-meta' }, `${f.type} · ${f.represented_period}`), create('p', {}, f.content), create('p', { class: "f-use" }, f.access_and_reuse), f.note ? create('p', { class: "f-use" }, `Nota di verifica: ${f.note}`) : null, create('a', { href: f.url, target: '_blank', rel: 'noopener' }, 'Apri la fonte ↗'));
        }),
      ),
    ),
  ];
  elDetails.replaceChildren(...parts.filter(Boolean));
}

// The evidence chain of a place: every claim it rests on, the review decision in force, earlier
// decisions and the cited evidence with its role, witness, source and reuse terms.
const STATE_TEXT = { proposed: 'proposta', accepted: 'accettata', contested: 'contestata', rejected: 'respinta', superseded: 'superata' };
const ROLE_TEXT = { supporting: 'A favore', opposing: 'Contraria', context: 'Contesto', discussed: 'Discussa nella revisione' };
const PRECISION_CLAIM = { documented: 'documentata', estimated: 'stimata', conventional: 'convenzionale', unknown:'sconosciuta' };
const BOUND_TEXT = { year: 'della data', from: 'dell’inizio', to: 'della fine' };
const TEMPORAL = new Set(['event', 'attestation', 'work-start', 'presence', 'presence-start', 'presence-end', 'constructionPeriod', 'demolition', 'transformation']);
const meters = new Intl.NumberFormat('it', { maximumFractionDigits: 2 });
const openClaims = new Set();

function claimValue(c) {
  if (c.dating?.label) return c.dating.label;
  const v = c.value;
  const year = (y) => (y === null ? '…' : formatYear(y));
  if (TEMPORAL.has(c.property) && typeof v === 'number') return formatYear(v);
  if (TEMPORAL.has(c.property) && Array.isArray(v) && v.length === 2) return `${year(v[0])}–${year(v[1])}`;
  if (typeof v === 'number') return ['height', 'width'].includes(c.property) ? `${meters.format(v)} m` : meters.format(v);
  if (c.property === 'position' && Array.isArray(v)) return `${meters.format(v[0])} m est, ${meters.format(v[1])} m nord`;
  if (Array.isArray(v)) return `${v.length} vertici`;
  if (v && typeof v === 'object') return v.type ?? JSON.stringify(v);
  return String(v);
}
function claimTitle(c) {
  const value = claimValue(c);
  return `${c.title ?? c.subject} · ${value.length <= 40 ? value : c.property}`;
}
function sourceLink(reference) {
  return /^https?:\/\//i.test(reference ?? '') ? create('a', { href: reference, target: '_blank', rel: 'noopener' }, 'Apri la fonte ↗') : reference ? create('p', { class: 'cr-meta' }, reference) : null;
}
function evidenceItem({ role, evidence, source, witness }) {
  if (!evidence) return null;
  return create(
    'li',
    { class: `ec-evidence ec-${role}` },
    create('p', { class: 'ec-role' }, `${ROLE_TEXT[role] ?? role} · ${source?.title ?? evidence.source}`),
    create('p', {}, evidence.observation),
    create('p', { class: 'cr-meta' }, `Passo: ${evidence.locator}`),
    create('p', { class: 'cr-meta' }, `Limiti: ${evidence.limits}`),
    witness ? create('p', { class: 'cr-meta' }, `Testimone originale: ${witness.title} · ${witness.reference}`) : null,
    source ? create('p', { class: 'cr-meta' }, `${source.author} · ${source.version}`) : null,
    source ? create('p', { class: 'f-use' }, `Riuso: ${source.reuse}`) : null,
    sourceLink(evidence.url ?? source?.reference),
  );
}
function claimBlock({ claim, revisions, current, citations }) {
  const earlier = revisions.slice(0, -1).reverse();
  const d = create(
    'details',
    { class: 'ec-claim', id:'evidence-' + claim.id, open: openClaims.has(claim.id) },
    create('summary', {}, create('span', { class: 'ec-title' }, claimTitle(claim)), create('span', { class: `ec-state ${current?.state ?? 'none'}` }, current ? STATE_TEXT[current.state] ?? current.state : 'senza revisione')),
    create('p', { class: 'cr-meta' }, `${claim.id} · ${claim.property} · valore ${claimValue(claim)} · precisione ${PRECISION_CLAIM[claim.precision] ?? claim.precision}`),
    ...Object.entries(claim.uncertainty ?? {}).map(([bound, [min, max]]) => create('p', { class: 'cr-meta' }, `Margine di incertezza ${BOUND_TEXT[bound] ?? bound}: da ${formatYear(min)} a ${formatYear(max)}`)),
    create('p', {}, claim.rationale),
    current
      ? create('p', { class: current.state === 'accepted' ? 'cr-meta' : 'notice-estimate' }, `Revisione ${STATE_TEXT[current.state] ?? current.state} (${current.id}) · ${current.author} · ${current.date}. ${current.rationale}`)
      : create('p', { class: 'notice-estimate' }, 'In attesa della prima revisione.'),
    current?.openQuestions ? create('p', { class: 'cr-meta' }, `Da verificare: ${current.openQuestions}`) : null,
    earlier.length
      ? create('details', { class: 'ec-earlier' }, create('summary', {}, `Revisioni precedenti (${earlier.length})`), earlier.map((r) => create('p', { class: 'cr-meta' }, `${r.date} · ${r.author} · ${STATE_TEXT[r.state] ?? r.state} (${r.id}). ${r.rationale}`)))
      : null,
    create('ul', { class: 'ec-evidence-list' }, citations.map(evidenceItem)),
  );
  d.addEventListener('toggle', () => (d.open ? openClaims.add(claim.id) : openClaims.delete(claim.id)));
  return d;
}
function evidenceChain(k) {
  const research = placeResearch(model, k);
  if (!research?.claims.length) return null;
  return create('section', { class: 'evidence-chain' }, create('h3', {}, 'Prove e revisioni'), ...research.claims.map(claimBlock));
}

// A package with research and no scene yet: the places list becomes the research catalogue.
function catalogueList() {
  const rows = [create('li', { class: 'section' }, 'Affermazioni')];
  for (const claim of model.research.claims.values()) {
    const current = model.research.chains.get(claim.id)?.at(-1);
    rows.push(create('li', {}, create('button', { type: 'button', onclick: () => openCatalogue('claim', claim.id) }, create('span', { class: 'pallino informational' }), create('span', { class: 'name' }, claimTitle(claim)), create('span', { class: 'condition' }, current ? `Revisione ${STATE_TEXT[current.state] ?? current.state}` : 'Senza revisione'))));
  }
  rows.push(create('li', { class: 'section' }, 'Fonti'));
  for (const source of model.research.sources.values()) {
    rows.push(create('li', {}, create('button', { type: 'button', onclick: () => openCatalogue('source', source.id) }, create('span', { class: 'pallino informational' }), create('span', { class: 'name' }, source.title), create('span', { class: 'condition' }, source.author))));
  }
  if (rows.length === 2) rows.push(create('li', {}, 'Il catalogo è vuoto.'));
  return rows;
}
function openCatalogue(kind, id) {
  let title;
  let body;
  if (kind === 'claim') {
    const research = claimResearch(model.research, id);
    title = claimTitle(research.claim);
    openClaims.add(id);
    body = create('section', { class: 'evidence-chain' }, claimBlock(research));
  } else {
    const source = model.research.sources.get(id);
    title = source.title;
    const items = [...model.research.evidence.values()].filter((e) => e.source === id || e.witness === id);
    body = create(
      'section',
      {},
      create('p', { class: 'cr-meta' }, `${source.author} · ${source.version}`),
      sourceLink(source.reference),
      create('p', { class: 'f-use' }, `Riuso: ${source.reuse}`),
      create('h3', {}, 'Prove tratte dalla fonte'),
      create('ul', { class: 'ec-evidence-list' }, items.map((evidence) => evidenceItem({ role: evidence.source === id ? 'context' : 'discussed', evidence, source, witness: evidence.witness ? model.research.sources.get(evidence.witness) : null }))),
    );
  }
  resetFocus();
  ui.place = null;
  elDetails.replaceChildren(create('header', { class: 'details-head' }, create('div', {}, create('p', { class: 'eyebrow' }, `${CITY_NAME} · Catalogo della ricerca`), create('h2', { id: 'details-title' }, title)), create('button', { type: 'button', class: 'close', 'aria-label': 'Chiudi la scheda', onclick: closeDetails }, '×')), body);
  elDetails.hidden = false;
  document.body.classList.add('with-details');
  elDetails.scrollTop = 0;
}

// Legend, credits and layer menu follow what the package draws; the manifest may word them.
const LEGEND = {
  volume: 'Volume schematico costruito per il progetto',
  estimate: 'In costruzione: quota stimata con interpolazione',
  shell: 'Ingombro finale del volume in cantiere',
  hypothesis: 'Forma e posizione ipotetiche',
  scaffolding: 'Ponteggi, gru e operai: illustrazione di un cantiere d’epoca, non documentata per questi edifici',
  outline: 'Sagoma attuale rilevata',
  eras: 'Tessuto anonimo: sagome attuali che compaiono quando il loro quartiere è documentato; facciate, tetti e strade seguono l’epoca in modo illustrativo',
  vegetation: 'Alberi, prati e parchi datati in modo illustrativo',
  figures: 'Persone e mezzi: comparse illustrative coerenti con l’epoca, visibili da vicino',
  informational: 'Punto informativo senza geometria',
  mapSheet: 'Carte storiche datate sul terreno',
  heritage: 'Strato di sfondo: edifici datati; i nomi compaiono avvicinandosi',
  note: 'Le date vengono dalle fonti citate in ogni scheda. Forme e altezze sono schematiche.',
};
const LEGEND_CONTEMPORARY = {
  eras: 'Base contemporanea: edifici e strade di oggi, uguali in ogni anno; facciate e altezze schematiche',
};
const catalogueSheets = (dated = false) => {
  const used = new Set(SCENES.flatMap(({ scene }) => scene.objects.flatMap((o) => (o.geometry ?? []).filter((p) => p.shape === 'mapSheet').map((p) => p.file))));
  const info = new Map((model.context.layers?.maps ?? []).map((m) => [m.id, m]));
  return model.context.maps.filter((m) => used.has(m.url) === dated).map((m) => ({ ...info.get(m.id), url: m.url, creditUrl: info.get(m.id)?.url }));
};
function drawnFeatures() {
  const objects = SCENES.flatMap(({ scene }) => scene.objects);
  const construction = objects.some((o) => o.phases.some((f) => f.type === 'construction'));
  const base = model.context.base;
  return {
    volume: objects.some((o) => !['land_use', 'mapSheet'].includes(o.material)),
    estimate: construction,
    shell: construction,
    hypothesis: objects.some((o) => o.rendering?.shape === 'hypothetical'),
    scaffolding: objects.some((o) => o.mode === 'growth' && o.construction !== false && o.phases.some((f) => f.type === 'construction')),
    outline: objects.some((o) => (o.geometry ?? []).some((p) => p.shape === 'outline_osm')),
    eras: Boolean(model.context.urbanFabric),
    vegetation: Boolean(model.context.vegetation),
    figures: !model.context.fabricYear && Boolean(model.context.urbanFabric?.roads?.length),
    informational: SCENES.some(({ scene }) => scene.places.some((l) => !l.objects.length || l.informational)),
    mapSheet: objects.some((o) => o.material === 'mapSheet') || catalogueSheets().length > 0,
    heritage: SCENES.some(({ scene }) => scene.layer),
    base: Boolean(model.context.urbanFabric || base.buildings.length || base.roads?.length || base.squares.length || base.parks.length),
  };
}
function defaultCredits() {
  const credits = [];
  const source = model.context.urbanSource;
  if (source) credits.push({ label: 'Base contemporanea', holder: source.credit.replace(/^©\s*/, ''), url: source.url, license: source.license });
  else if (drawnFeatures().base || SCENES.some(({ osm }) => osm)) credits.push({ label: 'Sagome', holder: 'OpenStreetMap contributors', url: 'https://www.openstreetmap.org/copyright', license: 'ODbL' });
  const seen = new Set();
  for (const m of model.context.layers?.maps ?? []) {
    const id = `${m.credit}|${m.license}`;
    if (seen.has(id)) continue;
    seen.add(id);
    credits.push({ label: 'Carte storiche', holder: m.credit, url: m.url, license: m.license });
  }
  return credits;
}
function setupPage() {
  const features = drawnFeatures();
  const contemporary = Boolean(model.context.fabricYear);
  const wording = model.city.legend ?? {};
  const text = (k) => wording[k] ?? (contemporary ? LEGEND_CONTEMPORARY[k] : undefined) ?? LEGEND[k];
  const sources = model.context.fabricSources?.length ? ` Fonti: ${model.context.fabricSources.join('; ')}.` : '';
  $("#legend-items").replaceChildren(...Object.keys(LEGEND).filter((k) => k !== 'note' && features[k]).map((k) => create('li', {}, create('i', { class: `swatch ${k}` }), k === 'eras' ? text(k) + sources : text(k))));
  $("#legend-note").textContent = text('note');
  const credits = model.city.credits ?? defaultCredits();
  const attribution = [];
  for (const c of credits) {
    attribution.push(attribution.length ? ' · ' : '', `${c.label} © `, c.url ? create('a', { href: c.url, target: '_blank', rel: 'noopener' }, c.holder) : c.holder, c.license ? ` (${c.license})` : '');
  }
  if (features.volume) attribution.push(attribution.length ? ' · ' : '', 'volumi schematici del progetto');
  $("#attribution").replaceChildren(...attribution);
  $("#attribution").hidden = !attribution.length;
  // Layer menu: dated map sheets drawn by the scenes, the anonymous fabric or contemporary base, and
  // the sheets of the catalogue that no scene draws, to lay on the ground at any year.
  const years = [...new Set(catalogueSheets(true).map(m => m.year))]
    .filter(year => year >= WINDOW.from && year <= WINDOW.a).sort((a, b) => a - b);
  for (const year of years) {
    $("#map-years").append(create('button', {
      type: 'button', 'data-year': year, 'aria-label': 'Mostra la carta del ' + formatYear(year),
      onclick: () => {
        stopPlayback();
        if (ui.focus !== CITY || ui.nearby) enterIn(CITY);
        setMaps(true);
        setYear(year, year);
      },
    }, formatYear(year)));
  }
  $("#btn-maps").hidden = !SCENES.some(({ scene }) => scene.objects.some((o) => o.material === 'mapSheet'));
  $("#btn-maps").title = `Carte storiche datate${years.length ? ` (${years.map(formatYear).join(', ')})` : ''}`;
  $("#btn-context").hidden = !features.base;
  if (contemporary) {
    $("#btn-context").textContent = 'Base contemporanea';
    $("#btn-context").title = `Edifici, strade e verde di oggi (${model.context.urbanDate}), uguali in ogni anno. Spegnila per vedere solo la ricostruzione documentata.`;
  }
  const sheets = catalogueSheets();
  $("#map-sheet-controls").hidden = !sheets.length;
  for (const sheet of sheets) $("#map-sheet").append(create('option', { value: sheet.id }, `${sheet.name ?? sheet.id} · ${formatYear(sheet.year)}`));
  $("#map-sheet").addEventListener('change', () => {
    const sheet = sheets.find((m) => m.id === $("#map-sheet").value) ?? null;
    view.setSheet(sheet);
    const credit = $("#map-sheet-credit");
    credit.hidden = !sheet;
    credit.replaceChildren(...(sheet ? [sheet.creditUrl ? create('a', { href: sheet.creditUrl, target: '_blank', rel: 'noopener' }, sheet.credit) : sheet.credit, ` · ${sheet.license} · carta di riferimento, indipendente dall’anno della scena.`] : []));
  });
  $("#levels").hidden = model.catalogue;
  elAxis.setAttribute('aria-valuemin', WINDOW.from);
  elAxis.setAttribute('aria-valuemax', WINDOW.a);
  if (model.catalogue) {
    $("#panel-state summary span").textContent = 'Catalogo della ricerca';
    $("#list-year").hidden = true;
    $("#state-list").replaceChildren(...catalogueList());
    if (!features.base) for (const el of [$("#dock"), $("#bounds"), $("#btn-legend"), $("#levels"), document.querySelector('.camera')]) el.hidden = true;
  }
}

// Switch between orbiting the selected site and moving freely across the city.
for (const b of document.querySelectorAll("[data-Mode]")) {
  b.addEventListener('click', () => {
    ui.camera = b.dataset.mode;
    view.setModeCamera(ui.camera);
    // Restore the active place or scene framing when returning to the fixed camera.
    if (ui.camera === "fixed") {
      if (ui.nearby) {
        const { l, scene } = placeByKey.get(ui.nearby);
        view.goTo(view.cameraPlace(scene.id, l.objects.map((id) => key(scene.id, id)), l.point_label, false, l.viewBearing));
      } else view.goTo(view.cameraScene(ui.focus, "oblique"));
    }
    updateCameraButtons();
    writeAddress();
  });
}
function updateCameraButtons() {
  for (const b of document.querySelectorAll("[data-Mode]")) b.setAttribute('aria-pressed', String(b.dataset.mode === ui.camera));
  document.body.dataset.camera = ui.camera;
}
$("#btn-context").addEventListener('click', (e) => setBase(e.currentTarget.getAttribute('aria-pressed') !== 'true'));
$("#fidelity").addEventListener('change', event => setFidelity(event.target.value));
function setFidelity(mode) {
  ui.fidelity = mode;
  $("#fidelity").value = mode;
  $("#reading-guide").textContent = {
    immersive:'Scena completa. Gli anelli indicano posizioni senza volume.',
    documentary:'Ambra chiara per forme o date incerte, più intensa per misure fuori periodo. Il tratteggio indica i cantieri.',
    evidence:'Un punto indica presenza, uso o lavori attestati senza una forma certa. Le fonti possono essere ancora in revisione.',
  }[mode];
  for (const id of ['btn-context','btn-maps','map-sheet']) $('#'+id).disabled = !!ui.isolated || mode === 'evidence';
  view.setFidelity(mode);
  setBase(ui.base);
  if (ui.place) fillDetails(ui.place);
}
function setBase(v) {
  ui.base = v;
  $("#btn-context").setAttribute('aria-pressed', String(v && ui.fidelity !== 'evidence'));
  view.showBase(v && ui.fidelity !== 'evidence');
  if (stateCurrent) updateInterface();
  writeAddress();
}
function markMapYear() {
  for (const button of $("#map-years").children) {
    button.setAttribute('aria-current', String(ui.maps && Number(button.dataset.year) === ui.year));
  }
}
function setMaps(enabled) {
  ui.maps = enabled && !$("#btn-maps").hidden;
  $("#btn-maps").setAttribute('aria-pressed', String(ui.maps));
  view.showMaps(ui.maps);
  markMapYear();
}
$("#btn-maps").addEventListener('click', () => {
  setMaps(!ui.maps);
  writeAddress();
});
$("#btn-cutaway").addEventListener('click', (e) => {
  const v = e.currentTarget.getAttribute('aria-pressed') !== 'true';
  e.currentTarget.setAttribute('aria-pressed', String(v));
  view.setCutaway(v);
});
$("#btn-legend").addEventListener('click', (e) => {
  const open = $("#legend").hidden;
  $("#legend").hidden = !open;
  e.currentTarget.setAttribute('aria-expanded', String(open));
});
document.addEventListener('pointerdown', (e) => {
  if ($("#levels").open && !e.target.closest("#levels")) $("#levels").open = false;
});
const compactLayout = window.matchMedia('(max-width: 720px), (max-height: 500px)');
function collapsePlaces() {
  if (compactLayout.matches) $("#panel-state").open = false;
}
collapsePlaces();
compactLayout.addEventListener('change', collapsePlaces);
window.matchMedia('(orientation: landscape)').addEventListener('change', collapsePlaces);
$("#panel-state").addEventListener('toggle', () => $("#panel-state").open && stateCurrent && updateInterface());

// Read links and bookmarks, including those of the first atlas (Italian keys) and of the first
// package preview (object, layer).
function readAddress() {
  const p = new URLSearchParams(location.hash.slice(1));
  ui.maps = p.get('maps') === '1';
  ui.base = p.get('layer') !== 'none';
  ui.fidelity = ['documentary','evidence'].includes(p.get('mode')) ? p.get('mode') : 'immersive';
  const year = p.get("year") ?? p.get("anno");
  if (year !== null) ui.year = parseYear(year, model.initialYear, WINDOW);
  // Legacy overhead-view bookmarks use the fixed camera.
  ui.camera = ['free', 'libera'].includes(p.get('camera')) ? "free" : "fixed";
  let place = p.get("place") ?? p.get("luogo");
  let scene = p.get("scene") ?? p.get("scena");
  // Resolve unqualified place IDs from early pilot links.
  if (place && !place.includes('/')) {
    const found = SCENES.find(({ scene: s }) => s.places.some((l) => l.id === place))?.scene;
    if (found) {
      place = key(found.id, place);
      scene ??= found.id;
    }
  }
  const object = p.get('object') ?? p.get('oggetto');
  if (!place && object) {
    for (const { scene: s } of SCENES) {
      const l = s.places.find((x) => x.objects.includes(object));
      if (l) {
        place = key(s.id, l.id);
        scene ??= s.id;
        break;
      }
    }
  }
  ui.focus = sceneById.has(scene) ? scene : CITY;
  ui.initialPlace = place;
  const nearby = p.get("nearby") ?? p.get("vicino");
  ui.initialNearby = placeByKey.has(nearby) ? nearby : null;
}
// Debounce writes to browser history during timeline scrubbing.
let timerAddress = null;
function writeAddress() {
  clearTimeout(timerAddress);
  timerAddress = setTimeout(writeAddressNow, 300);
}
function writeAddressNow() {
  const p = new URLSearchParams({ year: ui.year });
  if (ui.focus !== CITY) p.set("scene", ui.focus);
  if (ui.nearby) p.set("nearby", ui.nearby);
  if (ui.place) p.set("place", ui.place);
  if (ui.camera !== "fixed") p.set('camera', ui.camera);
  if (!ui.base) p.set('layer', 'none');
  if (ui.fidelity !== 'immersive') p.set('mode',ui.fidelity);
  if (ui.maps) p.set('maps', '1');
  history.replaceState(null, '', `#${p}`);
}
window.addEventListener('hashchange', () => {
  stopPlayback();
  clearComparison();
  readAddress();
  setFidelity(ui.fidelity);
  setMaps(ui.maps);
  updateCameraButtons();
  view.setModeCamera(ui.camera);
  enterIn(ui.focus);
  restoreSelection(false);
});

setupPage();
bindReferenceImage(document);
updateCameraButtons();
view.setModeCamera(ui.camera);
// The archive links to a year with the dated sheets already enabled.
setMaps(ui.maps);
setFidelity(ui.fidelity);
stateCurrent = stateAll(ui.year);
enterIn(ui.focus, { immediate: true });
restoreSelection(true);

// Restoring a bookmark must not trigger the jump to a place’s first documented year.
function restoreSelection(immediate) {
  if (ui.initialNearby) exploreFromNearby(ui.initialNearby, { immediate, restore: true });
  if (placeByKey.has(ui.initialPlace)) openDetails(ui.initialPlace);
  else if (ui.place) closeDetails();
}

// Expose the view for development inspection.
if (import.meta.env.DEV) window.__view = view;

// Dismiss the loading screen after shaders and the first frame are ready.
window.__loading?.step('Preparo la grafica…');
// Start above the destination before the first draw. Keep the package's own
// framing as the destination, whether it covers one square or the entire city.
if (fromMap) {
  const framing = view.cameraScene(CITY, 'oblique');
  const height = Math.min(3600, framing.position.distanceTo(framing.target) * 3);
  const position = framing.target.clone().addScaledVector(framing.position.clone().sub(framing.target), .04);
  position.y = framing.target.y + height;
  view.goTo({ ...framing, position }, true);
}
view.ready.then(() => {
  window.__loading?.end();
  if (fromMap) view.goTo({ ...view.cameraScene(CITY, 'oblique'), arrival: true });
});

// Expose the public controls used for browser checks.
window.atlas = { setYear, openDetails, enterIn, exploreFromNearby, state: () => stateCurrent, ui, view, model, cityScene: CITY };
