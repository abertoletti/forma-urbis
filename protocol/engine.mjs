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

function physicalPhase(phase) {
  const type = phase.type === "disappearance" ? "demolition" : phase.type;
  return phase.year === undefined
    ? { id: phase.id, type, from: yearIndex(phase.from), a: yearIndex(phase.to) }
    : { id: phase.id, type, year: yearIndex(phase.year) };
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
        return { id: String(index), phases };
      });
      return {
        id: scene.id,
        descriptions: scene.objects.map(({ id, configurations }) => ({
          id, configurations: configurations?.slice().sort((x, y) => x.year - y.year),
        })),
        events,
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
        objects: scene.descriptions.map(({ id, configurations }, i) => {
          const physical = state.objects[i];
          return {
            id,
            condition: physical.phase ? physical.condition : "presence_unknown",
            value: physical.value,
            visible: physical.value > 0,
            phase: physical.phase?.id ?? null,
            events: [...(eventsYear?.get(id) ?? [])],
            ...(configurations && { configuration: configurations.findLast(a => a.year <= year)?.id ?? null }),
            description: physical.phase ? physical.label : 'Presenza fisica non modellata per questo anno.',
          };
        }),
      };
    }),
  };
}
