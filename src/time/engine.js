// Resolve scene phases as pure functions of time so moving backwards reconstructs the same state.

export const clamp01 = (x) => Math.min(1, Math.max(0, x));

/** Clamp linear progress between zero and one. */
export function linearProgress(year, start, end) {
  if (end === start) return year >= start ? 1 : 0;
  return clamp01((year - start) / (end - start));
}

/** Convert object phases into chronologically ordered keyframes. */
export function keyframes(object) {
  const points = [];
  for (const f of object.phases ?? []) {
    switch (f.type) {
      case "construction":
        points.push({ year: f.from, value: f.start_value ?? 0, interpolation: "linear", phase: f });
        points.push({ year: f.a, value: f.end_value ?? 1, interpolation: "step", phase: f });
        break;
      case "openConstruction":
        // No physical fraction is inferred. The viewer can still show the site's outline.
        points.push({ year: f.year, value: 0, interpolation: "step", phase: f });
        break;
      case "attestation":
      case "appearance":
        points.push({ year: f.year, value: 1, interpolation: "step", phase: f });
        break;
      case "demolition":
        if (f.from != null && f.a != null) {
          points.push({ year: f.from, value: f.start_value ?? 1, interpolation: "linear", phase: f });
          points.push({ year: f.a, value: 0, interpolation: "step", phase: f });
        } else {
          points.push({ year: f.year, value: 0, interpolation: "step", phase: f });
        }
        break;
      case "fade": {
        const [v0, v1] = f.direction === "disappear" ? [1, 0] : [0, 1];
        points.push({ year: f.from, value: v0, interpolation: "linear", phase: f });
        points.push({ year: f.a, value: v1, interpolation: "step", phase: f });
        break;
      }
      default:
        throw new Error(`Tipo di fase sconosciuto: ${f.type} (${object.id})`);
    }
  }
  // When keyframes share a year, the last declared point takes precedence.
  return points.map((p, i) => ({ ...p, i })).sort((a, b) => a.year - b.year || a.i - b.i);
}

/** Return presence and the phase that determines it for the selected year. */
export function valueAt(object, year) {
  // Only one geometry represents this object at a time. Switching geometry is not demolition.
  if ((object.geometry_from != null && year < object.geometry_from) || (object.geometry_until != null && year >= object.geometry_until)) {
    return { value: 0, activePhase: null, latestPhase: null, inactive: true };
  }
  const points = object._points ?? keyframes(object);
  let value = object.initial_value ?? 0;
  let active = null;
  let phase = null;
  for (let k = 0; k < points.length; k++) {
    const p = points[k];
    if (p.year > year) break;
    value = p.value;
    phase = p.phase;
    active = null;
    const next = points[k + 1];
    if (p.interpolation === "linear" && next && year < next.year) {
      value = p.value + (next.value - p.value) * linearProgress(year, p.year, next.year);
      active = p.phase;
    }
  }
  return { value: clamp01(value), activePhase: active, latestPhase: phase };
}

/** Precompute keyframes without modifying the source scene. */
export function prepareScene(scene) {
  // Index events by place once to avoid filtering on every frame.
  const eventsByPlace = new Map(scene.places.map((l) => [l.id, []]));
  for (const e of (scene.events ?? []).slice().sort((a, b) => a.year - b.year)) eventsByPlace.get(e.place_id)?.push(e);
  return {
    ...scene,
    objects: scene.objects.map((o) => ({ ...o, _points: keyframes(o) })),
    _eventsByPlace: eventsByPlace,
  };
}

/** A local reading changes one physical step. Keep the primary scene and research immutable. */
export function interpretScene(scene, objectId, entry, alternativeId) {
  const match = o => o.id.split('~')[0] === objectId;
  const phase = scene.objects.find(match)?.phases.find(f => f.entry === entry && f.alternatives);
  const alt = phase?.alternatives.find(a => a.id === alternativeId);
  if (!alt) return scene;
  const objects = scene.objects.map(o => !match(o) ? o : {
    ...o, phases:o.phases.map(f => f.entry === entry && f.alternatives ?
      {...f, year:alt.year, precision:'estimated', label:alt.label, note:alt.label} : f),
  });
  const events = scene.events?.map(e => e.entry === entry && e.year === phase.year && e.place_id === scene.objects.find(match).place_id
    ? {...e, year:alt.year, state:alt.label, title:alt.label} : e);
  return prepareScene({...scene,objects,events});
}

/** Return the complete state of a scene for one year. */
export function stateAt(scene, year) {
  const objects = {};
  for (const o of scene.objects) {
    const { value, activePhase, latestPhase, inactive } = valueAt(o, year);
    const visible = value > 0.001;
    let condition;
    if (inactive) condition = "inactive";
    else if (activePhase) condition = activePhase.type === "construction" ? "under_construction" : activePhase.type === "demolition" ? "under_demolition" : "in_transition";
    else if (latestPhase?.type === 'openConstruction') condition = 'construction_unknown';
    else if (!latestPhase && o.initial_value == null) condition = 'presence_unknown';
    else if (!visible) condition = latestPhase && (latestPhase.type === "demolition" || latestPhase.direction === "disappear") ? "gone" : "not_yet_present";
    else condition = "present";
    const basis = activePhase ?? latestPhase;
    const estimated = Boolean(basis && (basis.precision !== "documented" || basis.open_start || basis.uncertainty));
    const testimonies = !inactive && o.testimonies?.filter(t => t.year === year)
      .map(({year: recordedYear, ...item}) => item);
    objects[o.id] = {
      ...(testimonies?.length && {testimonies}),
      value,
      visible,
      condition,
      estimated,
      phase: activePhase ?? latestPhase,
      label: testimonies?.length && !visible && condition !== 'construction_unknown'
        ? (testimonies.some(t => t.kind === 'inUse') ? 'Uso attestato' : 'Presenza attestata') + ' · volume ignoto'
        : labelObject(o, condition, basis, value),
    };
  }

  const places = {};
  for (const l of scene.places) {
    const ofPlace = scene._eventsByPlace?.get(l.id) ?? (scene.events ?? []).filter((e) => e.place_id === l.id).sort((a, b) => a.year - b.year);
    let last = null;
    for (const e of ofPlace) {
      if (e.year > year) break;
      last = e;
    }
    places[l.id] = { lastEvent: last };
  }
  return { year, objects, places };
}

// An open site may occupy a plan even when no solid fraction is known.
export function occupiesGround(state) {
  return state.visible || state.condition === 'construction_unknown' || state.condition === 'under_construction';
}

/** Preserve actually absent objects in the history while excluding alternative geometries. */
export function placeObjectIds(place, state) {
  return place.objects.filter(id => state.objects[id].condition !== 'inactive');
}

function labelObject(o, condition, phase, value) {
  const e = o.labels ?? {};
  switch (condition) {
    case "presence_unknown":
      return "Presenza non documentata";
    case "construction_unknown":
      return "Lavori attestati · avanzamento ignoto";
    case "inactive":
      return "";
    case "under_construction":
      if (phase.start_value != null && phase.start_value === phase.end_value) return phase.label ?? "Restauro";
      return `${phase.label ?? e.under_construction ?? 'In costruzione'} · avanzamento grafico ${Math.round(value * 100)}%`;
    case "under_demolition":
      return e.under_demolition ?? 'In demolizione';
    case "in_transition":
      return `${phase.label ?? 'Transizione'} (dissolvenza di confronto)`;
    case "gone":
      return e.gone ?? 'Non più presente';
    case "not_yet_present":
      return e.not_yet_present ?? 'Non ancora costruito';
    default:
      if (phase?.open_start) return "Inizio lavori noto · forma illustrativa";
      if (phase?.type === 'attestation') return "Presenza attestata · origine ignota";
      return e.present ?? "Presente";
  }
}

/** Find the last visible year before removal. */
export function lastVisibleYear(object, startYear, endYear) {
  let last = null;
  for (let a = startYear; a <= endYear; a++) if (valueAt(object, a).value > 0.001) last = a;
  return last;
}

/** Build navigation stops from entries and documented phase boundaries. */
export function milestones(scene, entries) {
  const map = new Map();
  const add = (year, t) => {
    if (year == null) return;
    if (!map.has(year)) map.set(year, { year, entries: [], labels: [] });
    const v = map.get(year);
    if (t.entry && !v.entries.includes(t.entry)) v.entries.push(t.entry);
    if (t.label && !v.labels.includes(t.label)) v.labels.push(t.label);
  };
  for (const v of entries) {
    if (v.time.year_from == null) continue;
    const name = v.category === "graphic_example" ? `${v.subject} (esempio di resa)` : v.subject;
    add(v.time.year_from, { entry: v.id, label: v.time.year_from === v.time.end_year ? name : `${name}: inizio` });
    if (v.time.end_year !== v.time.year_from) add(v.time.end_year, { entry: v.id, label: `${v.subject}: fine` });
  }
  for (const e of scene.events ?? []) add(e.year, { entry: e.entry, label: e.title });
  return [...map.values()].sort((a, b) => a.year - b.year);
}
