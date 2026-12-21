# City protocol 2.4

The protocol connects a change on the map to a historical claim, its review history and the precise evidence behind it. For example, the [Parma Baptistery](../examples/parma-baptistery/city.json) records the start of construction in 1196 while leaving the building’s height unknown.

The [contributor workflow](../GET_STARTED.md) describes how to research and submit a city. This reference defines how a renderer or agent reads its records. [Package schema](../protocol/schema.json) · [Query result schemas](../protocol/results.schema.json) · [Atlas compiler](../protocol/atlas.mjs)

Version 2.4 adds optional, dated replacements for individual base buildings. Existing 2.0–2.3 packages keep their behaviour.

Version 2.3 adds optional observation dates, persistence notes, event testimony and a preferred camera bearing. These fields require 2.3 or later. Packages declaring 2.0 through 2.2 retain their existing fields and defaults.

Version 2.2 adds optional architectural assemblies, dated observations, survey accuracy, open construction sites and local alternative dates. Existing 2.0 and 2.1 packages remain readable. These representations require at least 2.2. See the [Bologna study](../trials/bologna-architecture/README.md) for executable examples.

Version 2.1 adds the fields an explorable atlas needs: places, composite geometry, appearance, timelines, cameras, scene events, population and context files. It is additive. A package declaring `protocol: "2.0"` stays valid and is read with the defaults below. A 2.0 package that uses a 2.1 field fails validation with `…: requires protocol "2.1" in the manifest`.

## Manifest and identity

`city.json` declares `protocol` (`"2.0"`, `"2.1"`, `"2.2"`, `"2.3"` or `"2.4"`), a stable city `id`, a display `name`, WGS84 `origin` as [longitude, latitude], and an inclusive `years` pair. A partial reconstruction may declare a short period. Negative years indicate BCE. The year after −1 is 1.

A 2.1 manifest may also declare how the atlas presents the city. None of these fields carries a historical date.

| Field | Meaning |
| --- | --- |
| `istat` | Six-digit ISTAT code of the municipality. It places the city on the national map. Two packages cannot claim the same code. |
| `description` | One sentence for the national map and the page description. |
| `legend` | Wording of the legend items: `volume`, `estimate`, `shell`, `hypothesis`, `scaffolding`, `outline`, `eras`, `vegetation`, `figures`, `informational`, `mapSheet`, `heritage`, and the closing `note`. An item appears only when the city draws that feature; a missing key uses the default text. |
| `credits` | Attribution line of the page, a list of `label`, `holder` and optional `url` and `license`. Without it the atlas credits the contemporary base and the map sheets of the layer catalogue. |

The five entries in `collections` identify UTF-8 JSON arrays by relative paths inside the package. In 2.1, `collections.population` may add a sixth array. IDs are case-sensitive within each collection. Object IDs, aliases and place IDs are unique across the city. Phase and configuration IDs are local to an object. Scene event IDs are local to a scene. Preserve published IDs and citations across releases.

| Collection | Fields and meaning |
| --- | --- |
| `sources` | `id, title, author, reference, version, reuse`. Use a URL or archive identifier. Include the edition, survey version or access date. Record reuse terms separately from historical reliability. 2.1 adds optional `kind`, `period`, `coverage`, `description` and `note`. |
| `evidence` | `id, source, locator, observation, limits`. Identify a reproducible passage or feature. Optional `witness` points to the underlying source when the item consulted reproduces it. 2.1 adds an optional direct `url`. |
| `claims` | `id, subject, property, value, precision, evidence, opposing, rationale`. Separate conclusions that could change independently. Precision is `documented`, `estimated` or `conventional`. Optional `uncertainty` gives inclusive bounds on `year`, `from` or `to` containing the chosen date. 2.1 adds `title`, `dating` (`label` and `granularity`: `year`, `interval` or `period`), `category` (`history`, `graphicExample` or `modernSurvey`) and `precisionNote` for display. |
| `revisions` | `id, claim, previous, state, author, date, rationale, evidence`. The first decision has `previous: null`. Each later decision links to its predecessor. Use a civil date in YYYY-MM-DD format. Optional `roles` assigns `supporting`, `opposing` or `context` to evidence IDs cited in this decision. 2.1 adds `openQuestions`, the checks a reviewer still has to make. |
| `scenes` | `id, name, objects`. Each object has `id, name, geometry, bases, phases` and may add `aliases`, `configurations` or `historicalNotes`. Research can precede a scene. |
| `population` (2.1) | `year, kind, text, base` and optional `label`. Kind is `count`, `estimate` or `clue`. The base cites a claim whose subject is the city `id` and whose property is `population`. |

A claim subject is an object ID, one of its aliases, a place ID or the city `id`. A claim about a place supports every object and event of that place.

## Physical history

A phase links to a decision through `base.revision`. Its subject and value must match the object and date. Use the same ID for an enduring building, even when its appearance changes. An alias can keep earlier references to the same building resolvable.

| Phase type | Dates | Historical claim property | Result |
| --- | --- | --- | --- |
| `event` | `year` | `event`, `attestation`, `work-start`, `incomplete` | A marker in that year, independent of physical presence. |
| `attestation` (2.2) | `year` | `attestation` | First supported presence. Earlier presence remains unknown unless independently specified. |
| `openConstruction` (2.2) | `year` | `work-start`, `incomplete` | Work is attested. Progress is unknown until another physical phase. |
| `appearance` | `year` | `presence`, `presence-start` | Physical presence from that year. Document the basis for persistence. |
| `construction` | `from, to` | `constructionPeriod` | Linear progress from zero to one. |
| `demolition` | `year` or `from, to` | `demolition` | Instant or gradual removal of a present object. |
| `disappearance` | `year` | `presence-end` | Absence beginning in that year. |
| `fade` (2.1) | `from, to`, `direction` | `presence`, `presence-start`, `presence-end`, `transformation` | Linear cross-fade, `appear` or `disappear`, for comparing two surveys. It does not claim a gradual change. |

Physical intervals require `from < to`. One physical phase governs an object at a time; consecutive phases may touch but not overlap. Events can coincide with a transition. Before any physical phase the object has condition `presence_unknown`, unless 2.1 `initialPresence` (0 to 1) states its presence for the whole period; such an object may have no phases. For interpolation use the continuous index `i(y) = y < 0 ? y + 1 : y`. Construction progress is `(i(year) - i(from)) / (i(to) - i(from))` during the interval. Demolition reverses it. The final state begins at the end year. A positive fraction is visible. Validation rejects the appearance of a present object, the removal of an absent one and a construction that lowers progress.

In 2.1 a phase may add:

- `startValue` (construction or demolition with `from`) and `endValue` (construction): partial progress, for example a building finished in a later campaign;
- `label` and `note`, shown while the phase is active, and `precision` of its years;
- `showInTimeline: false`, which keeps the interval out of the timeline lanes;
- `base.illustrative`, which explains why the rendering departs from the cited claim (another date, phase type or subject). The revision is still required, so the evidence chain is never replaced. Without it, the subject, property and value must match.

In an open construction phase the physical condition is `construction_unknown`. The output uses `value: 0` and `visible: false` for the solid. The atlas can outline the reference geometry without implying a completion percentage. Use an `event` for a record that only mentions the site. Keep a separate claim for completion or later presence.

A physical step with a single year may include `alternatives`. Each item has a unique local `id`, a display `label`, another `year` and one `evidence` ID from the primary claim's supporting or opposing evidence. Each year must fit the manifest range, any declared uncertainty bounds and the remaining physical sequence. The normal timeline, exports and queries use the primary year. A visitor can temporarily change the date of that step on one focused object. Closing the card restores the primary reading. Other objects and review decisions remain unchanged.

## Geometry and shared rendering

Coordinates are local metres [east, north] from the city origin. Record any transformation from a survey grid in the evidence. A `point` needs `position`, a `line` needs `points` and positive `width`, and a `volume` needs a simple `ring` and positive `height`. Omit the repeated closing vertex of a ring.

A 2.1 `composite` geometry lists `parts` in the scene frame. Each part is a [shape kit](shape-kit.md) part or one of four references to context data:

| Reference | Parameters | Needs |
| --- | --- | --- |
| `footprint_osm` | `osm` (`way/ID`, `relation/ID` or `node/ID`), `h` [base, top] | `context.osm` or the scene `osm`. One extruded polygon per ring. |
| `outline_osm` | `osm`, optional `elevation` | The same. A dashed reference outline. |
| `land_use` | `edition` (survey year), optional `elevation` | `context.landUse` and `appearance.material: "landUse"`. |
| `mapSheet` | `sheet` (map ID), optional `elevation` | `context.layers` and `appearance.material: "mapSheet"`. |

Use `bases.geometry` for a single basis or supply one basis per geometry field as specified by the schema. Cite a revision for a documented measurement. Describe an illustrative choice with `illustrative`. A basis may cite a measurement and explain how the rendering simplifies it.

For a change of form, append a configuration with its own `id, year, geometry, bases, base`. The transformation decision dates the change. The geometry bases explain the new measurements. The latest configuration starting on or before the selected year applies. Qualitative observations can use `historicalNotes` with `revision` and `note`.

A 2.1 object may also declare how it is drawn. These are rendering choices; they never carry a historical date.

| Field | Values |
| --- | --- |
| `place` | ID of a place in the same scene. Required on every object once a scene has places. |
| `appearance` | `mode` (`growth` clips by height, `presence` animates in and out, `opacity` fades, `outline` draws a dashed reference); optional `color`, `roofColor` (`#rrggbb`), `material` (`water`, `gravel`, `ruin`, `brick`, `landUse`, `mapSheet`), `facade` (`type`: `palace`, `church` or `wall`; `brick`, `shutters`, `arches`, `roof: "flat"`, `windows` [floor height, spacing, width, height] in metres), `opacity`, `dashedBorder`, `selectable`, `cutaway` (`hide` or `show` in the scene cutaway) and `inAtlas: false` to keep a documented record out of the 3D scene. |
| `labels` | State labels: `present`, `notYetPresent`, `gone`, `underConstruction`, `underDemolition`. |
| `certainty` | Display certainty: `shape` (`schematic`, `hypothetical`, `measured`), `position` (`currentOutline`, `estimated`, `hypothetical`, `schematic`, `documented`), `height` (`estimated`, `measured`, `documentedFinal`, `hypothetical`, `unrepresented`), optional `heightNote` (the survey or source behind the height, shown next to it) and `positionSource` (a source ID cited for the position). |
| `staging` | `false`, or an illustrative construction site for a construction phase: `era` (`medieval`, `earlyModern`, `twentiethCentury`), `eraFromYear`, `crane`, `cranePosition`, `workers` (0–30), `materials` (`stoneBlocks` or `logs` with `position` and `rotation`), `shed`, `shedRotation`, `stone` (`light`, `pink`, `brick`), `scaffoldingBase`, `cycleOffset` (0–1), `note`. A 2.0 phase can still choose `staging` by era. |
| `effect` | `channelShift`: when the object, a single ribbon part, is removed, the watercourse moves to `newLine` (city coordinates) with optional `newWidths` per point, `newLineSource`, `riverbedWidth`, `durationSeconds` and `captions` (`from` 0–1, `title`, `text`, `base`). Each caption cites a claim. |

### Source-based geometry (2.2)

Compose custom forms from the [shape kit](shape-kit.md#custom-architecture-22). Record the plan, elevation, material, openings and their transformations independently when the sources allow it. A `point` with `certainty.height: "unrepresented"` is displayed as a location marker. A survey of today's footprint alone cannot date a previous facade.

An object may add any of the following fields.

- `attributes` lists observations. Each has a free `property` and a `basis` with `revision`, `illustrative` or both. Optional fields are `part` (a named component), `value`, `unit`, `precision`, `note`, `validFrom` and `validUntil`. Validity bounds are inclusive. Explain values that differ from the cited same-property claim with `illustrative`. A historical measurement outside its period is flagged as an extrapolation. To change the rendered dimensions, use a dated configuration or component.
- `survey` records `horizontalAccuracy` in metres. Include an optional `method`, `source` ID and `controlPoints` pairing `local` coordinates in scene metres with `image` pixels measured from the top left. Describe how the error was estimated. This metadata supports manual verification.
- `maskBase: false` opts out of automatic clipping of overlapping ordinary buildings and roads. The viewer rasterizes active ground-level plan rings in city coordinates and preserves courtyard holes. It restores the context on removal. Custom meshes and profiles without plan rings need a companion ground plan for clipping. Check thin edges at the actual city scale.

### Replacing a base building (2.4)

Use `baseReplacements` on a historical object when the ordinary footprint leaves a modern wall in an arch or a duplicate roof. The context must provide buildings through `urbanFabric` or `urban`. Each `way` must identify a building in the selected fabric that is not already in `excludedBase`. The identifiers below are examples.

```json
{
  "baseReplacements": [
    { "way": "way/123", "from": 1475, "until": 1506 },
    { "way": "way/456", "ring": [[8, 2], [24, 2], [24, 9], [8, 9]] }
  ]
}
```

- Without `ring`, remove only the named building, including its shadow. For a frontage, give an open list of 3–64 distinct vertices in **city metres** [east, north]. The viewer closes the simple polygon and cuts only the part of that building inside it. Include the empty space below the arches. Allow for differences in survey registration without extending the historical geometry.
- `from` and `until` are optional inclusive years. A rule applies while the active non-point configuration occupies the site, including an open construction site. Removal, filtering or switching to a point restores the context. Multiple active rules combine. No rule alters the roads or other buildings.
- The ordinary plan mask runs independently. Use `maskBase: false` to disable that automatic cut while keeping explicit replacements. The global scene exclusion is permanent and cannot be reversed by a rule.
- Check every date boundary in both directions with the base on and off. Compare the passage, rear, neighbouring buildings and shadows. Document the choice of way and margin in the city notes. The cut is a display decision, not a survey of a historical parcel. Audit overlap percentages measure geometry before clipping. On a matching overlap, `replacements` lists the active way IDs and their `whole` or `partial` extent for the sampled year. `mask` still refers to the automatic footprint.

### Dating a measurement or an event (2.3)

An attribute's `observedYear` records when the observation was made. With neither validity bound, an observation dated this way is supported only in that year. Explicit `validFrom` and `validUntil` describe the represented period independently. A missing endpoint on an explicit interval remains open. Without dates the existing undated behavior applies. Use `persistence` to explain why an extrapolation is being displayed. The note never extends the period or promotes a hypothesis to evidence.

For example, a survey may document the size of an opening that is independently known to have survived a particular interval. Cite both observations in the supporting research.

```json
{
  "part": "portal", "property": "width", "value": 2.5, "unit": "m",
  "observedYear": 2019, "validFrom": 1908, "validUntil": 2019,
  "persistence": "Earlier views suggest the same opening, but its width is uncertain.",
  "basis": {"revision": "portal-width-r1"}
}
```

Name the enclosing component for a measurement shared by its descendants. The viewer checks the current configuration and intersects all parent dates. One supported observation for a property and part covers that pair for that year. Another part's dates cannot cover it.

An object phase of type `event` may include `testimony` with `kind` set to `presence` or `inUse` and an optional `part` naming a component active in that year. The basis must cite a documented, non-illustrative claim matching the event. Use this only when the cited passage explicitly establishes the presence or use. A record of a ceremony may establish use of one bay while the remaining works are unknown.

```json
{
  "id": "service", "type": "event", "year": 1450,
  "base": {"revision": "service-r1"},
  "testimony": {"kind": "inUse", "part": "chapel"}
}
```

The `state` response includes `testimonies` with event and revision IDs only in the event year. Physical progress, visibility and ground occupancy are unchanged. The viewer may show a location even when no volume can be established. Use a separate object with its own phases for a part whose physical history can be reconstructed. Generic events never establish continuing presence.

### Reading modes

A place may supply `viewBearing` (2.3), the observer's azimuth from the monument in city coordinates, in degrees clockwise from north, from 0 inclusive to 360 exclusive. Use 0 for a north-facing facade and 90 for an east-facing one. The viewer uses this bearing as a starting point for place focus. It may raise or turn the camera to reduce occlusion by nearby buildings. Overhead views keep the default framing. Isolation temporarily hides the surroundings and allows a direct front view when a bearing is supplied. Grouped markers expose individual labels on demand. A mixed group keeps its full extent in the overview. The isolated front view frames the current volumes without distant markers.

When construction progress is unknown, the immersive and documentary views show a dashed ground reference where a plan is available, otherwise a point. The outline does not establish the footprint built in that year. Evidence mode continues to require dated support.

The default immersive view uses the primary interpretation and keeps surface finishes when a measurement falls outside its period. Documentary mode highlights inferred or extrapolated forms, traces disputed removals and shows a position error ring when available. Evidence mode hides environmental layers and uses location markers where the time is supported but the volume is uncertain. A dated testimony can supply a point independently of the current physical phase. Only a supported complete state with sufficiently documented geometry can show a solid. It filters on historical precision and geometry, independently of editorial acceptance. Drafts can contain documented observations awaiting review. Compare a local reference image from the layer menu by adjusting opacity and matching the camera manually.

## Scenes, places and the timeline (2.1)

A scene may add `subtitle`, `description` and a `role`: one `city` overview, explorable `detail` scenes and background `layer` scenes. Without roles the first scene is the city. `frame` gives the scene's `offset` [east, north] in city metres and `rotation` in degrees, with an optional `note`; parts, labels and cameras use this frame. `osm` names an OSM file for the scene's references. `excludedBase` lists OSM elements of the city base to hide in the scene, and `rejectedCandidates` records elements considered and set aside.

| Field | Meaning |
| --- | --- |
| `places` | Points of interest that group objects: `id, name, label` [east, north, height], `objects`, `claims`, and optional `shortName`, `mapLabel`, `period`, `existing`, `description`, `trivia`, `scale` (`city`, `mixed`, `place`, `nearby`), `informational` (no physical object), `visibleFrom`, `visibleUntil`, `visibilityNote`, `part` (part of a larger building), `category` and `wikidata` (`Q…`). Every listed object must name the place. |
| `events` | Dated markers of a place: `id, place, year, title, base` and optional `state`. The year must equal the claim value or an end of its interval, or the base explains the choice in `illustrative`. |
| `initialYear` | The year shown when the scene opens. |
| `timeline` | `window` (`from`, `to`, `note`); `axis`, contiguous segments `from, to, weight, label` with optional `focus` that stretch the slider; `unmodelled` spans with `text`; `planned` spans with `label`. All years lie in the manifest range. |
| `cameras` | `oblique` (required) and `overhead`, each `position` and `target` [east, north, height], optional `label` and `shadowRadius`. |
| `marker` | City-map marker of a detail scene: `label`, `point` [east, north, height] and `names`, ascending `until` years with `label` and optional `place`. |
| `cutaway` | `label` and `description` of a cutaway view that hides the objects marked `appearance.cutaway: "hide"`. |

## Context files (2.1)

`manifest.context` lists data files by paths relative to the manifest: `osm` (contemporary base with `buildings`, `roads`, `squares`, `parks`, `waterways`, `references`, `named_buildings`), `urbanFabric` (dated anonymous buildings and roads), `tramways` (`lines`), `landUse` (`editions`), `layers` (the [layer catalogue](urban-context.md#add-vegetation-historical-maps-and-waterways): map sheets and dated vegetation) and `urban` (a generated urban context). Files with `origin_wgs84`, the catalogue and the urban context must match the manifest origin. `validate` reads every declared file and checks each reference part against it. `preview` uses the declared context; `--context` replaces `context.urban` and `--layers` replaces `context.layers`. A snapshot carries no context.

An urban context without a historical layer is a **contemporary base**: the atlas draws today's buildings, roads and green without simulated street life in every year, labels the layer menu entry «Base contemporanea» and lets the visitor switch it off to see only the documented reconstruction.

## Atlas model

`protocol/atlas.mjs` compiles a package and its loaded context into the model the viewer draws. It runs in the browser and in Node. `contextFiles(pkg, loaded)` lists the files to load; call it again with the files loaded so far until the list stops growing, because the catalogue names its vegetation file. `compileAtlas(pkg, files)` returns the scenes, entries, sources, population, window and context, together with `research`, which holds every source, evidence item, claim, revision chain, place and object. `placeResearch(model, "scene/place")` returns everything a details panel shows.

A 2.0 package compiles with defaults: each object is its own place, the timeline is linear over the manifest years with one axis segment, cameras frame the geometry, a point becomes a column, a line a ribbon and a volume a polygon, and event phases become scene events. Each configuration becomes a sibling object `object~configuration`.

## Publication

Every directory of `cities/` with a valid `city.json` is published at `cities/<id>/`; no list needs editing. The build (`npm run build`, `tools/site.mjs`) fills the generic page `city.html` with the manifest's name, description, years and status and copies the manifest, the collections, the context files and the map sheets of the layer catalogue next to it at their package-relative paths. The viewer fetches them at runtime. `cities/index.json` lists the cities for the national map, with the number of claims each one holds and how many have an accepted decision. A package with validation issues stops the build; `npm run dev` skips it with a warning.

Every valid package is explorable as soon as it is merged. Review happens claim by claim: the evidence panel shows the state of each decision, and `npm run check` reports whether a whole package passes `validatePackage(pkg, { publication: true })`, which a snapshot release requires. The view lives in the hash of the page (`#year=1196&scene=…&place=…&camera=free&layer=none`). Earlier addresses redirect with their query and hash: `<id>.html` and `bozze/<istat>/` lead to `cities/<id>/`, and a home-page address that names a scene or place leads to the city that has it.

A package with no scene is shown as its research catalogue: the claims and sources, each with its evidence chain.

## Review and release

A decision can be `proposed`, `accepted`, `contested`, `rejected` or `superseded`. Record disagreement and new evidence in a successor decision. For a changed historical value, create a new claim and use `replacedBy` on the superseding decision to cite the replacement claim. Keep the chain linear. Update every affected scene reference. Publication permits a contested basis following a still-effective acceptance. A proposal or rejection requires a new acceptance before use in a release. This also applies to illustrative phase bases, scene events, captions and population.

Run `impact` while editing to locate affected claims, decisions and scene fields, including events, captions and population. The publication check verifies the current package. The separate `history` check compares it against another valid draft or release of the same city. It preserves research IDs, previous decisions, reviewed claims, used evidence and the editions of cited sources. A repaired catalogue URL can be tracked in Git. A new source edition receives a new record.

Run `node tools/city.mjs audit MANIFEST` to get advisory research tasks. The JSON report includes `city`, `contextChecked` and `findings`. Each finding includes a `code` and a `task`, plus relevant IDs, dates or measurements. The audit samples candidate footprint overlaps with the available building fabric at transition years and reports coverage of at least 5% of a ring. Open sites and the first year of construction occupy the ground even at zero physical progress. An overlap finding identifies a sampled year and whether the viewer masks the base. A study perimeter can opt out with `maskBase: false`. Read the percentage with the reported grid step. A `measurement-period` finding groups observations by configuration, part and property, with the first sampled extrapolation year, dates, revision IDs and source IDs when available. A correctly clipped overlap can be intentional. Check period boundaries, sources and rendering in the preview. Only validation and the release checks enforce publication rules.

## Machine access

Run `node tools/city.mjs --help` for command syntax. Query output is JSON on stdout. Errors go to stderr with a nonzero exit status. `state` returns the ordered scenes and objects, physical fraction, visibility, current or most recent physical phase, events, scene events and active configuration. `details` resolves the canonical object or an alias and returns effective geometry, bases, active phases, transformation, notes and its place. `impact` returns affected claims, revisions and uses. Inspect the result schema for each command. `preview` serves the atlas itself for one manifest or snapshot, wherever it is on disk, at `/cities/<id>/`.

`export` produces a portable snapshot containing `manifest` and all collection arrays. For the spatial audit, supply a manifest with its context files. The reader imports version 1.0 at the input boundary for historical comparisons. Current exports and new contributions use 2.0, 2.1, 2.2, 2.3 or 2.4. Published IDs, free text and the previous release on disk retain their original spelling.
