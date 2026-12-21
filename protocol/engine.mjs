import { testimoniesOf } from './attributes.mjs';
import { prepareScene, stateAt } from "../src/time/engine.js";

// Contiguous indices for sliders and interpolation: 1 BCE maps to 0, 1 CE to 1.
export function yearIndex(year) {
  if (!Number.isSafeInteger(year) || year === 0) throw new RangeError('Expected a nonzero integer historical year.');
  return year < 0 ? year + 1 : year;
}

export function yearFromIndex(index) {
  return index <= 0 ? index - 1 : index;
}

/** Return the geometry and its evidence for the selected year. */
export function configurationFor(object, state) {
  return object.configurations?.find(a => a.id === state.configuration) ?? object;
}

// Map a protocol phase to the atlas engine on the continuous year index. 2.1 adds fades,
// partial construction progress (startValue, endValue) and a starting value for demolition.
function physicalPhase(phase) {
  const type = phase.type === "disappearance" ? "demolition" : phase.type;
  const timing = phase.year === undefined
    ? { from: yearIndex(phase.from), a: yearIndex(phase.to) }
    : { year: yearIndex(phase.year) };
  return {
    id: phase.id, type, ...timing,
    ...(phase.direction && { direction: phase.direction }),
    ...(phase.startValue !== undefined && { start_value: phase.startValue }),
    ...(phase.endValue !== undefined && { end_value: phase.endValue }),
    ...(phase.precision && { precision: phase.precision }),
  };
}

/** Prepare the phases of each scene once, using a validated package. */
export function prepareCity(cityPackage) {
  return {
    years: [...cityPackage.manifest.years],
    scenes: cityPackage.scenes.map(scene => {
      const events = new Map();
      const objects = scene.objects.map((object, index) => {
        const phases = [];
        for (const phase of object.phases) {
          if (phase.type === "event") {
            if (!events.has(phase.year)) events.set(phase.year, new Map());
            const byObject = events.get(phase.year);
            if (!byObject.has(object.id)) byObject.set(object.id, []);
            byObject.get(object.id).push(phase.id);
          } else {
            phases.push(physicalPhase(phase));
          }
        }
        return { id: String(index), phases, ...testimoniesOf(object, yearIndex), ...(object.initialPresence !== undefined && { initial_value: object.initialPresence }) };
      });
      const sceneEvents = new Map();
      for (const e of scene.events ?? []) {
        if (!sceneEvents.has(e.year)) sceneEvents.set(e.year, []);
        sceneEvents.get(e.year).push(e.id);
      }
      return {
        id: scene.id,
        descriptions: scene.objects.map(({ id, configurations, initialPresence }) => ({
          id, configurations: configurations?.slice().sort((x, y) => x.year - y.year), known: initialPresence !== undefined,
        })),
        events,
        sceneEvents: scene.events ? sceneEvents : null,
        engine: prepareScene({ places: [], objects }),
      };
    }),
  };
}

/** Resolve physical state and independent point-in-time events for a historical year. */
export function cityStateAt(city, year) {
  const index = yearIndex(year);
  if (year < city.years[0] || year > city.years[1]) throw new RangeError('Year outside the manifest range.');
  return {
    year,
    scenes: city.scenes.map(scene => {
      const state = stateAt(scene.engine, index);
      const eventsYear = scene.events.get(year);
      return {
        id: scene.id,
        ...(scene.sceneEvents && { events: [...(scene.sceneEvents.get(year) ?? [])] }),
        objects: scene.descriptions.map(({ id, configurations, known }, i) => {
          const physical = state.objects[i];
          const modelled = Boolean(physical.phase) || known;
          return {
            id,
            condition: modelled ? physical.condition : "presence_unknown",
            value: physical.value,
            visible: physical.value > 0,
            phase: physical.phase?.id ?? null,
            ...(physical.testimonies && {testimonies:physical.testimonies}),
            events: [...(eventsYear?.get(id) ?? [])],
            ...(configurations && { configuration: configurations.findLast(a => a.year <= year)?.id ?? null }),
            description: modelled || physical.testimonies ? physical.label : 'Presenza fisica non modellata per questo anno.',
          };
        }),
      };
    }),
  };
}
