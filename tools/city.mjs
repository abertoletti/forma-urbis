import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { readPackage, readContext, impact } from "../protocol/package.mjs";
import { validateContext, validatePackage, validateStructure } from "../protocol/validate.mjs";
import { configurationFor, prepareCity, cityStateAt } from "../protocol/engine.mjs";
import { writeUrbanContext } from '../pipeline/urban-context.mjs';
import { fetchMapRaster } from "../pipeline/wms-map.mjs";

const usage = `Usage: npm run city -- COMMAND MANIFEST_OR_SNAPSHOT [arguments]
  validate [--publication]    Validate a draft or check publication readiness
  audit                       List research tasks, conflicting accounts and potential overlaps
  state YEAR                  Inspect the city in a historical year (BCE is negative)
  details YEAR OBJECT_ID      Resolve the geometry and sources of an object or alias
  impact COLLECTION ID        List claims, revisions and scene fields affected by a record
  history PREVIOUS            Check record integrity against a draft or release
  export [--output FILE]      Write a publication-ready snapshot to stdout or a new file
  context SOUTH,WEST,NORTH,EAST OUTPUT [--snapshot FILE] [--date YYYY-MM-DD]
                              Generate an urban context from OSM
                              Optional: --history RECIPE or --dated FILE
  map WMS_SPEC OUTPUT         Download a georeferenced raster as PNG or JPEG
  preview [PORT] [--context FILE] [--layers CATALOG]
                              Serve the atlas for this package, wherever it lives
                              (default: the context its manifest declares)
For machine-readable stdout, run node tools/city.mjs directly.`;

function options(args, allowed) {
  const values = {};
  for (let i = 0; i < args.length; i += 2) {
    const name = args[i].slice(2);
    const value = args[i + 1];
    if (!args[i].startsWith('--') || !allowed.includes(name) || !value || value.startsWith('--') || Object.hasOwn(values, name)) {
      throw new Error(usage);
    }
    values[name] = value;
  }
  return values;
}

function show(data) {
  console.log(JSON.stringify(data, null, 2));
}

async function main([command, path, ...args]) {
  if (!command || command === '--help') return console.log(usage);
  if (!path) throw new Error(usage);
  const p = await readPackage(path);
  const publication = command === "export" || (command === "validate" && args[0] === "--publication");
  const issues = validatePackage(p, { publication });
  // A manifest can declare context files (2.1). A snapshot carries no context, so it is not checked.
  const snapshot = Object.hasOwn(JSON.parse(await readFile(path, 'utf8')), 'manifest');
  const declaresContext = p.manifest.context || p.scenes.some((scene) => scene.osm);
  const context = !snapshot && declaresContext && !validateStructure(p).length ? await readContext(path, p) : null;
  if (context) issues.push(...context.issues, ...validateContext(p, context.files));
  if (issues.length) {
    // During a correction, a phase may still refer to a superseded revision.
    // Impact analysis can still run when the record structure is valid.
    if (command !== "impact" || validateStructure(p).length) throw new Error(issues.join('\n'));
    console.error(issues.join('\n'));
  }
  switch (command) {
    case "validate": {
      if (args.length > Number(publication)) throw new Error(usage);
      const footprint = createHash('sha256').update(JSON.stringify(p)).digest('hex');
      return show({ city: p.manifest.id, profile: publication ? "publication" : "draft", sha256: footprint });
    }
    case "impact":
      if (args.length !== 2) throw new Error(usage);
      return show(impact(p, ...args));
    case "export":
      if (args.length === 2 && args[0] === '--output') {
        await writeFile(args[1], JSON.stringify(p, null, 2) + '\n', { encoding: 'utf8', flag: 'wx' });
        return;
      }
      if (args.length) throw new Error(usage);
      return show(p);
    case "audit": {
      if (args.length || snapshot && declaresContext) throw new Error('Use a manifest with its context files for audit.');
      const {auditPackage} = await import('../protocol/audit.mjs');
      return show(auditPackage(p,context?.files));
    }
    case "history": {
      if (args.length !== 1) throw new Error(usage);
      const previous = await readPackage(args[0]);
      const { checkHistory } = await import("../protocol/history.mjs");
      const problems = checkHistory(previous, p);
      if (problems.length) throw new Error(problems.join('\n'));
      return show({ city: p.manifest.id, historyStatus: "preserved" });
    }
    case "details":
    case "state": {
      const year = Number(args[0]);
      if (args.length !== (command === "details" ? 2 : 1)) throw new Error(usage);
      if (!Number.isSafeInteger(year) || year === 0 || year < p.manifest.years[0] || year > p.manifest.years[1]) {
        throw new Error('Expected an integer year inside the manifest range, excluding zero.');
      }
      const state = cityStateAt(prepareCity(p), year);
      if (command === "state") return show(state);
      for (const [i, scene] of p.scenes.entries()) {
        const index = scene.objects.findIndex(o => o.id === args[1] || o.aliases?.includes(args[1]));
        if (index < 0) continue;
        const object = scene.objects[index];
        const current = state.scenes[i].objects[index];
        const configuration = configurationFor(object, current);
        return show({
          year, scene: scene.id, object: object.id, state: current,
          ...(object.place && { place: scene.places?.find(l => l.id === object.place) ?? null }),
          geometry: configuration.geometry, bases: configuration.bases, transformation: configuration.base ?? null,
          phases: object.phases.filter(f => f.id === current.phase || current.events.includes(f.id)),
          ...(object.attributes && { attributes: object.attributes }),
          ...(object.survey && { survey: object.survey }),
          historicalNotes: object.historicalNotes ?? [],
        });
      }
      throw new Error('Unknown object or alias: ' + args[1]);
    }
    case "context": {
      const [bounds, output, ...flags] = args;
      if (!bounds || !output || output.startsWith('--')) throw new Error(usage);
      const config = options(flags, ['snapshot', 'date', 'history', 'dated']);
      if (config.history && config.dated) throw new Error('Choose either --history or --dated');
      const region = bounds.split(',').map(value => value.trim() ? Number(value) : NaN);
      return show(await writeUrbanContext(p.manifest, region, output, config));
    }
    case "map": {
      if (args.length !== 2) throw new Error(usage);
      const spec = JSON.parse(await readFile(args[0], 'utf8'));
      const { bytes, width, height, format } = await fetchMapRaster(spec);
      await writeFile(args[1], bytes, { flag: 'wx' });
      return show({ city: p.manifest.id, width, height, format, bounds: spec.bounds });
    }
    case "preview": {
      const port = Number(args[0] && !args[0].startsWith('--') ? args.shift() : 0);
      if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('Invalid port');
      // Flags override the urban context and the layer catalogue the manifest declares.
      const flags = options(args, ['context', 'layers']);
      const { startPreview } = await import('./site.mjs');
      const { url } = await startPreview(path, { port, ...flags });
      console.log(`Preview: ${url}`);
      break;
    }
    default: throw new Error(usage);
  }
}

main(process.argv.slice(2)).catch((failure) => { console.error(failure.message); process.exitCode = 1; });
