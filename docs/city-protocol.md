# City protocol 2.0

The [contributor workflow](../GET_STARTED.md) describes how to research and submit a city. This reference defines how a renderer or agent reads its records. [Package schema](../protocol/schema.json) · [Query result schemas](../protocol/results.schema.json)

## Manifest and identity

`city.json` declares `protocol: "2.0"`, a stable city `id`, a display `name`, WGS84 `origin` as [longitude, latitude], and an inclusive `years` pair. A partial reconstruction may declare a short period. Negative years indicate BCE. The year after −1 is 1.

The five entries in `collections` identify UTF-8 JSON arrays by relative paths inside the package. IDs are case-sensitive within each collection. Object IDs and aliases are unique across the city. Phase and configuration IDs are local to an object. Preserve published IDs and citations across releases.

| Collection | Fields and meaning |
| --- | --- |
| `sources` | `id, title, author, reference, version, reuse`. Use a URL or archive identifier. Include the edition, survey version or access date. Record reuse terms separately from historical reliability. |
| `evidence` | `id, source, locator, observation, limits`. Identify a reproducible passage or feature. Optional `witness` points to the underlying source when the item consulted reproduces it. |
| `claims` | `id, subject, property, value, precision, evidence, opposing, rationale`. Separate conclusions that could change independently. Precision is `documented`, `estimated` or `conventional`. Optional `uncertainty` gives inclusive bounds on `year`, `from` or `to` containing the chosen date. |
| `revisions` | `id, claim, previous, state, author, date, rationale, evidence`. The first decision has `previous: null`. Each later decision links to its predecessor. Use a civil date in YYYY-MM-DD format. Optional `roles` assigns `supporting`, `opposing` or `context` to evidence IDs cited in this decision. |
| `scenes` | `id, name, objects`. Each object has `id, name, geometry, bases, phases` and may add `aliases`, `configurations` or `historicalNotes`. Research can precede a scene. |

## Physical history

A phase links to a decision through `base.revision`. Its subject and value must match the object and date. Use the same ID for an enduring building, even when its appearance changes. An alias can keep earlier references to the same building resolvable.

| Phase type | Dates | Historical claim property | Result |
| --- | --- | --- | --- |
| `event` | `year` | `event`, `attestation`, `work-start` | A marker in that year, independent of physical presence. |
| `appearance` | `year` | `presence`, `presence-start` | Physical presence from that year. Document the basis for persistence. |
| `construction` | `from, to` | `constructionPeriod` | Linear progress from zero to one. |
| `demolition` | `year` or `from, to` | `demolition` | Instant or gradual removal of a present object. |
| `disappearance` | `year` | `presence-end` | Absence beginning in that year. |

Physical intervals require `from < to`. One physical phase governs an object at a time. Events can coincide with a transition. Before any physical phase the object has condition `presence_unknown`. For interpolation use the continuous index `i(y) = y < 0 ? y + 1 : y`. Construction progress is `(i(year) - i(from)) / (i(to) - i(from))` during the interval. Demolition reverses it. The final state begins at the end year. A positive fraction is visible.

## Geometry and shared rendering

Coordinates are local metres [east, north] from the city origin. Record any transformation from a survey grid in the evidence. A `point` needs `position`, a `line` needs `points` and positive `width`, and a `volume` needs a simple `ring` and positive `height`. Omit the repeated closing vertex of a ring.

Use `bases.geometry` for a single basis or supply one basis per geometry field as specified by the schema. Cite a revision for a documented measurement. Describe an illustrative choice with `illustrative`. A basis may cite a measurement and explain how the rendering simplifies it. Construction of a volume can choose shared `staging` from `medieval`, `earlyModern` and `twentiethCentury`.

For a change of form, append a configuration with its own `id, year, geometry, bases, base`. The transformation decision dates the change. The geometry bases explain the new measurements. The latest configuration starting on or before the selected year applies. Qualitative observations can use `historicalNotes` with `revision` and `note`.

## Review and release

A decision can be `proposed`, `accepted`, `contested`, `rejected` or `superseded`. Record disagreement and new evidence in a successor decision. For a changed historical value, create a new claim and use `replacedBy` on the superseding decision to cite the replacement claim. Keep the chain linear. Update every affected scene reference. Publication permits a contested basis following a still-effective acceptance. A proposal or rejection requires a new acceptance before use in a release.

Run `impact` while editing to locate affected claims, decisions and scene fields. The publication check verifies the current package. The separate `history` check compares it against a previous release of the same city. It preserves research IDs, previous decisions, reviewed claims, used evidence and the editions of cited sources. A repaired catalogue URL can be tracked in Git. A new source edition receives a new record.

## Machine access

Run `node tools/city.mjs --help` for command syntax. Query output is JSON on stdout. Errors go to stderr with a nonzero exit status. `state` returns the ordered scenes and objects, physical fraction, visibility, current or most recent physical phase, events and active configuration. `details` resolves the canonical object or an alias and returns effective geometry, bases, active phases, transformation and notes. `impact` returns affected claims, revisions and uses. Inspect the result schema for each command.

`export` produces a portable snapshot containing `manifest` and all five arrays. Every command accepts either a manifest or a snapshot. The reader imports version 1.0 at the input boundary for historical comparisons. Current exports and new contributions use 2.0. Published IDs, free text and the previous release on disk retain their original spelling.
