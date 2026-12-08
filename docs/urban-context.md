# Shared urban context

A city's historical package supplies the relevant places, geometry and evidence. The urban-context pipeline provides the surrounding streets, anonymous buildings, vegetation and watercourses. The CLI uses the package's WGS84 origin, so the two layers share the same local metres without city-specific rendering code.

## Build a contemporary base

Start with a small area around the first scene. Specify the bounding box as south, west, north, east, in decimal degrees. For example, Piazza Grande in Modena uses:

```sh
npm run city -- context cities/modena/city.json 44.6444,10.9227,44.6483,10.9284 modena-context.json
npm run city -- preview cities/modena/city.json --context modena-context.json
```

Open the URL printed by the preview: it is the atlas page of the city. In the **Livelli** menu, switch **Base contemporanea** off to see only the documented reconstruction and on again for the base. The base draws streets, buildings, mapped trees and planted areas, squares, water surfaces and open watercourses derived from the OSM extract. It stays fixed as you move the historical year. Building heights and facade details are schematic. The extract covers standalone building ways and the supported highway classes. Multipolygon building relations and building parts need a separate importer.

Small areas use the OSM map API. Larger extents use Overpass. To reproduce the result offline, keep the exact provider response and pass `--snapshot PATH`. The command accepts OSM map JSON, Overpass JSON with way geometry, or the existing normalized OSM snapshot from Parma. Pass `--date YYYY-MM-DD` if an offline input has no extract or provider date. Keep the date, coverage and [OpenStreetMap attribution and ODbL terms](https://www.openstreetmap.org/copyright) with the distributed data.

The context file is an optional input to the viewer. It does not modify the five historical collections or the fingerprint of the contribution. The CLI rejects a context built for a different city ID or geographic origin.

## Generate illustrative fabric

Historical fabric is a separate layer. Use `--history RECIPE.json` when you have locally referenced surveys and dating rules. The recipe gives paths relative to itself and may carry local parameters:

```json
{
  "landUse": "land-use.json",
  "enclosures": "enclosures.json",
  "census": "census.json",
  "settings": {
    "center": [0, 0],
    "surveyYear": 1853
  }
}
```

Only `landUse`, `settings.center` and `settings.surveyYear` are required. The land-use file records its publisher or survey in `source` and contains `editions` with integer `year` and `classes`. Each class contains polygons. Each polygon contains a flat exterior ring followed by any flat holes, in local east/north metres. Use the `urbanized` class in the reference survey. Include only urban land-use classes in later editions. The optional inputs use the formats of [Parma's land-use data](../cities/parma/context/parma-land-use.json), [enclosures](../cities/parma/context/historical-walls.json) and [ISTAT census sections](../cities/parma/context/parma-census-sections.json). A historic enclosure can set `use_reference_survey` to use the reference extent. A former channel or a reserved site can be represented in `settings.channels` or `settings.constraints` to delay construction within the affected area. See the [Parma profile](../cities/parma/context/fabric-profile.json) and its [adapter](../tools/generate-urban-fabric.mjs) for an explicit example including historical road overrides.

The generator uses footprint centres and area-level evidence to assign illustrative periods. A survey dates the extent of settlement. It does not prove that the footprint of a particular present-day building existed then. Start without fallback dates. Features without placement evidence stay in the contemporary base. If you choose a fallback or a road override, record its historical rationale, source, and uncertainty. Review changes in the terrain and reserve the places used by documented buildings where the two layers overlap.

## Reproduce the Parma pilot

```sh
node tools/generate-urban-fabric.mjs /tmp/parma-dated.json
npm run city -- context cities/parma/city.json 44.768,10.272,44.842,10.392 /tmp/parma-context.json --snapshot cities/parma/context/urban-fabric-osm.json --dated /tmp/parma-dated.json
npm run city -- preview cities/parma/city.json --context /tmp/parma-context.json --layers cities/parma/layers.json
```

A 2.1 package declares these files in `manifest.context` (see the [protocol](city-protocol.md#context-files-21)): `urban` for the generated context and `layers` for the catalogue, with paths relative to the manifest. `validate` then reads and checks them, and `preview` and the published atlas use them. `--context` and `--layers` replace them in a preview. The Parma package keeps its context data in `cities/parma/context/`, its catalogue in `cities/parma/layers.json` and its map sheets in `cities/parma/maps/`.

The original atlas and the common viewer share the road, facade, vegetation, historical map and water rendering code. Parma's catalogue supplies the historical sheets, dated vegetation and alignments of the Parma torrent. Its original interactive flood scene and individual monuments remain local to Parma.

## Add vegetation, historical maps and waterways

For illustrative historical greenery, set `settings.vegetationZones` in the history recipe. Each entry has a `ring` of flat east/north metre pairs, an integer `year` and a source `credit`. List the most specific zone first where zones overlap. Modern OSM shapes provide the input to the generator. Document what the evidence establishes about the planted area and describe the generated trees as illustrative.

Use `preview --layers CATALOG.json` for curated layers. Start with [Parma's catalogue](../cities/parma/layers.json). The catalogue has `version: 1`, the package's `city` ID and its exact WGS84 `origin` in longitude/latitude order. The collections are optional:

- `maps` lists georeferenced raster crops. Each entry has an `id`, `name`, `year`, local PNG/JPEG/WebP `file`, and WGS84 `bounds` with `west`, `south`, `east`, `north`. Use north-up rasters without margins. Optional `opacity` and `ink` control how the sheet blends into the map. A sheet that no scene object draws appears in the **Carta storica** selector of the layer menu; selecting it leaves the timeline at the current year, so it can also be used for comparison across years. A `mapSheet` part of a scene object draws the sheet in its dated phases instead.
- `vegetation` references a dated JSON `file` containing a flat `trees` array of east, north, year and normalized size tuples, plus `lawns` and `woods` arrays with each polygon's flat ring `a` and its first visible `year`. The atlas draws it with the city fabric.
- `rivers` lists alignments with a unique `id`, `name`, ordered upstream-to-downstream `points` in local east/north metres and a `width` in metres. Use optional `from` and `until` years to change the alignment at the start of a year. Omitted endpoints leave the interval open. Optional `speed` controls the stylized flow. The atlas validates these alignments but does not draw them yet: it draws the contemporary waterways of the OSM base and the `channelShift` effects of scene objects.

Each entry in the catalogue needs a source `credit` and `license`, plus an optional `url`. Keep file references inside the catalogue directory and check reuse terms before distributing rasters. In the contemporary base, watercourses follow the OSM centreline direction and use the tagged width or a default by class. Contemporary OSM geometry stays separate from authored historical alignments. Capture an alternate alignment as its own entry when there is historical evidence for it.

For a permitted HTTPS WMS raster crop that supports WMS 1.3.0 and CRS:84, put `endpoint`, `layer`, `bounds` and optional `width`, `height` or `format` in a request JSON file. The command downloads the raster; track its provenance and register its bounds, credit and licence in the catalogue separately.

```sh
npm run city -- map cities/parma/city.json sheet-request.json sheet.png
```
