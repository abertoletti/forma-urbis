# Shape kit

The shape kit is the central, shared set of parametric forms the atlas uses to draw monuments. An object's `geometry` is a list of **parts**; each part names a `shape` from the kit and gives its parameters:

```json
{ "shape": "cuboid", "u": [21, 66], "v": [-20, 9], "h": [0, 13] }
```

City packages can only use shapes from this kit. They never ship rendering code: if a city needs a form the kit cannot express, propose a new shape here so every city can reuse it.

## Where it lives

| Path | Content |
| --- | --- |
| `protocol/shapes/<id>.json` | Contract: `id`, `title`, `description`, `params` (JSON Schema draft-07 for one part) and a valid `example`. |
| `protocol/shapes/index.mjs` | Node registry: `shapeIds`, `shapes` (id → contract) and `validatePart(part)` → list of issues. |
| `src/rendering/shapes/<id>.js` | Renderer: builds the part's three.js geometry. |
| `src/rendering/shapes/index.js` | Renderer registry (`builders`) used by the viewer. |
| `test/shape-kit.test.js` | Checks that contracts, renderers and examples agree and that the legacy scenes validate. |

## Conventions

- Lengths are metres in the scene's local frame: `u` is the horizontal x axis (east when the scene is not rotated), `v` the horizontal y axis (north), `h` the height above the scene ground.
- Points are `[u, v]`; rings and lines are lists of points without repeating the first one.
- `h` is usually `[base, top]`; `gable` and `grandstand` take three heights (see their contracts).
- Angles are degrees, measured from `+u` toward `+v`.
- Parameter names are English `snake_case`.

## Shapes

Read the contract for the meaning of each parameter.

| Shape | Use | Parameters |
| --- | --- | --- |
| `apse` | Half-cylinder with a half-cone roof | `center`, `radius`, `direction`, `h` |
| `band` | String course or cornice around a prism | `center`, `radius`, `sides`, `rotation`, `h` |
| `colonnade` | Row of evenly spaced columns | `from`, `to`, `n`, `radius`, `h` |
| `column` | Column, pole, round tower | `center`, `radius`, `h` |
| `cuboid` | Axis-aligned box | `u`, `v`, `h` |
| `dome` | Drum, dome and lantern | `center` (or `"centroid"`), `radius`, `drum`, `h` |
| `gable` | Two-slope roof over a rectangle | `u`, `v`, `axis`, `h` (base, eaves, ridge) |
| `grandstand` | Stepped seating between two polylines | `inner`, `outer`, `steps`, `closed`, `h` (ground, front, top) |
| `horseshoe` | Elliptical horseshoe band (theatre tiers, exedrae) | `center`, `semiaxes`, `thickness`, `arc_half_angle`, `h` |
| `pinnacles` | Ring of small square pinnacles | `center`, `radius`, `sides`, `rotation`, `base_width`, `h` |
| `polygon` | Extruded plan polygon with optional holes | `points`, `holes`, `h` |
| `prism` | Regular right prism | `center`, `radius`, `sides`, `rotation`, `h` |
| `pyramid` | Regular pyramid | `center`, `radius`, `sides`, `rotation`, `h` |
| `ribbon` | Band along a centre line (canals, walls, roads) | `line`, `width`, `h` |

### References are not shapes

Four part types point to context data instead of describing a form: `footprint_osm` and `outline_osm` (an OSM element), `land_use` (a land-use survey edition) and `mapSheet` (a georeferenced map sheet from the layer catalogue). Protocol 2.1 allows them in `composite` geometry next to kit parts; [`protocol/references.mjs`](../protocol/references.mjs) lists their parameters and the [city protocol](city-protocol.md#geometry-and-shared-rendering) says which context file each one needs. `src/rendering/references.js` resolves them before the kit builds anything; for example an OSM footprint becomes one `polygon` per ring. They are not part of the kit and have no contract here.

## Proposing a new shape

A new shape, for example a `trullo`, is one pull request with three files and no change to the viewer:

1. **Contract** `protocol/shapes/<id>.json`: copy an existing contract. Describe the form, the frame and every parameter, with units, defaults and how parameters relate (for example "same number of vertices as `inner`"). Keep `additionalProperties: false` and add an `example` that shows a typical use.
2. **Renderer** `src/rendering/shapes/<id>.js`: export `id` and `build(part)`, which returns an array of `THREE.BufferGeometry` in scene coordinates (x = u, y = h, z = −v). Add the optional hooks when they apply: `plan` (outer plan ring, used to orient facades and centre domes), `summit` and `scaffold` (construction scaffolding), `locate` (anchors relative to the rest of the object) and `surface: 'roof'` (roofing material). `src/rendering/shapes/index.js` documents each hook.
3. **Registration**: import the module in `src/rendering/shapes/index.js` and add it to `modules`.

Then run `npm test` and `npm run build`, and use the shape in a scene to check it in the viewer.

A shape is accepted when it is:

- **Parametric and city-agnostic**: a building type or construction element that several places could use, described by a few measurable parameters. It must not encode one specific monument or city.
- **In metres** in the local frame above, with angles in degrees.
- **Self-contained and deterministic**: the same part always gives the same geometry. No textures, models or other external assets, no network access, no randomness and no dependence on other data.
- **Free of new dependencies**: use three.js and its bundled addons only.
- **Modest in geometry**: a few hundred to a few thousand vertices per part. Prefer fewer segments; the atlas draws many monuments at once.
- **Compatible**: changing an existing shape must not change how published scenes look. Add an optional parameter with a default or propose a new shape instead.
