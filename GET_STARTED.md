# Get started with a city

To share a source without editing files, [open a source issue](https://github.com/abertoletti/forma-urbis/issues/new?template=source.md). Include the city, place, what you learned and the exact passage or feature someone else can check.

To add data directly, start with the existing city package if there is one. A contributor chooses the evidence, records an interpretation and encodes the result in JSON. The shared atlas draws every city with the same page, timeline, places list, evidence panel, streets, buildings, people, vehicles and construction sites, so a city contains data only. You can contribute one documented change to one building and expand the city later.

For the coding-agent entry point and GitHub coordination steps, see [Contribute a city](AGENT_GUIDE.md).

## Run the reference example

Clone the [project repository](https://github.com/abertoletti/forma-urbis) and use mise with the Node.js version in `.node-version`. Run these commands from the repository root.

```sh
npm ci
npm run city -- validate examples/parma-baptistery/city.json
npm run city -- details examples/parma-baptistery/city.json 1196 battistero
npm run city -- preview examples/parma-baptistery/city.json
```

Open the local address printed by the last command. Select the Baptistery in 1196 and follow the start-of-work event to the reading of the inscription on the north doorway. Compare 1195 and 1197. The evidence dates the start of work. The sample therefore shows an event in 1196 and makes no claim about the building’s height in the surrounding years. Stop the preview with Ctrl+C.

## Create a contribution

1. **Choose a place, period and question.** A first attestation, a construction interval and a change of footprint are different claims. Write down what evidence would let someone verify the one you are making.
2. **Create the package.** For an existing city, edit its collections in place and preserve published IDs. For a new city, copy `examples/parma-baptistery/` to `cities/<city-id>/`, using a lowercase ID that matches the manifest. The commands below use `cities/my-city/` as an example. Keep the file structure, replace the example records and set the city ID, display name, geographic origin and inclusive year range in [city.json](examples/parma-baptistery/city.json). Declare `protocol: "2.4"` and the six-digit `istat` municipality code to link the city from the Italy map. For a first package, choose a reproducible city-wide origin as described below. Each collection starts as a JSON array. Empty arrays allow you to begin with the research alone. A package can also live in its own repository. Pass its manifest path to the same commands.
3. **Catalogue the sources you consulted.** In [sources.json](examples/parma-baptistery/research/sources.json), identify each work, author or institution, edition or access date, reference and reuse terms. An archive shelfmark works for an offline source. In [evidence.json](examples/parma-baptistery/research/evidence.json), record the page, folio, inscription, map feature or dataset cell, what you observed, and its limits. If two publications read the same inscription, link both readings to that original witness.
4. **Propose a claim.** In [claims.json](examples/parma-baptistery/research/claims.json), give one independently correctable conclusion a stable ID. Specify its subject, property, value, precision, supporting evidence, opposing evidence and rationale. Record plausible date bounds when appropriate. Keep gaps visible.
5. **Record the review.** Start a decision chain in [revisions.json](examples/parma-baptistery/research/revisions.json) with a `proposed` decision that records who made the proposal, when and why. A reviewer follows the locators, examines contrary readings and appends a dated decision referencing its predecessor. Use a real reviewer attribution. An agent can prepare a draft and identify what still needs checking.
6. **Encode the scene.** In [scenes.json](examples/parma-baptistery/scenes.json), connect each historical phase to its exact revision. Supply a point, line or volume, or compose a monument from the parts of the [shared shape kit](docs/shape-kit.md). Group objects into places, and add cameras and timeline eras when the scene needs them. Document the basis for dimensions and mark illustrative choices. Use the shared construction staging when appropriate. [Parma](cities/parma/city.json) provides a city-scale example. The [technical reference](docs/city-protocol.md) specifies units, dates and phase behavior.
7. **Check and submit a draft.** Run the commands below from the repository root, replacing `my-city` with your city ID. A draft can cite `proposed` revisions in its scenes. Inspect the first, transition and last years in the preview and open the relevant evidence from the object card. In your pull request, list the changed records, the sources consulted, uncertainties and the years a reviewer should inspect. Flag the decisions still awaiting review.

```sh
npm run city -- validate cities/my-city/city.json
npm run city -- preview cities/my-city/city.json
npm run check
```

Before releasing the package, run the publication check. It rejects scene references whose basis is still awaiting acceptance. Append the review decision and update affected scene references to the accepted revision, then rerun the check. The Baptistery reference package already contains accepted decisions.

```sh
npm run city -- validate cities/my-city/city.json --publication
```

## Reconstruct a building from evidence

Use a dated survey, cadastral plan or orthophoto to locate the footprint. Check identifiable corners against other views. Record the source date, scale, reuse terms and positional error. Compare elevations, ground-level photos, paintings, excavation records and written accounts for the period you want to show. Separate observations from reconstructions, especially where a later image shows a surviving fragment. Cite the consulted reproduction and its underlying witness separately.

Use the [custom architecture guide](docs/shape-kit.md#custom-architecture-22) to model the building. A point can mark a site without a known plan. Leave progress unknown when only a work start survives. Run the audit for conflicts, missing information and overlaps, then compare the preview with a local photo under **Livelli → Confronta con una foto**. Match the camera, vary opacity and inspect the roofline and openings. Check the footprint again after demolition and with the base hidden.

```sh
node tools/architecture.mjs portico
npm run city -- audit trials/bologna-architecture/city.json
npm run city -- preview trials/bologna-architecture/city.json
```

For a dated measurement, separate the survey year from the historical period the source supports. Use [the 2.3 fields](docs/city-protocol.md#dating-a-measurement-or-an-event-23) when useful. Record a documented use without assigning a completion date. Give the place a preferred `viewBearing` when its facade matters.

If a modern wall still blocks a gate, use a [dated replacement for that building](docs/city-protocol.md#replacing-a-base-building-24). Check the rear and neighbouring lots before and after each transition.

For a monument, compare a front view, an overhead plan and an oblique view with dated references. Check the first view with the card open, zoom across scales, and inspect both sides of each change in both directions. Compare immersive surfaces, documentary warnings and evidence-only points. Note what the views establish and where the model remains approximate. Screenshots are useful when they clarify a discrepancy.

See the [study notes](trials/bologna-architecture/README.md) for dates and expected results. Replace the trial path with your city manifest when checking your contribution.

## Add streets and surrounding buildings

Use the [shared urban-context pipeline](docs/urban-context.md) to import contemporary streets, buildings, vegetation and waterways from OpenStreetMap, generate illustrative historical fabric from dated surveys, or attach licensed historical map sheets. Supply local data and source credits through the shared layer catalogue. The common viewer handles the visual presentation.

## Choose the city origin

Reuse the origin from the shared manifest whenever it exists. For a first draft, use the WGS84 position of the principal civic or historic square (or a civic reference point from a public gazetteer if the square has no reliable position). Record the source, feature ID or locator and the coordinates with the manifest proposal. For a mapped square polygon, use the centroid of its exterior ring. Store **longitude, latitude** in that order. Convert all geometry, OSM extracts and layers into local east/north metres relative to that same origin. Agree it once in the bootstrap review and keep it stable as the city grows.

## See the city on the Italy map

A directory in `cities/` with a valid manifest is all the atlas needs. Run `npm run dev`, open the Italy map, select the city and choose **Esplora**. The city opens at `/cities/<city-id>/`. The city is explorable from the first merge. Each claim shows its own review state in the evidence panel, and the map shows how many claims a city holds and how many have been verified.

## Stay inside the contribution

Automated checks run on every pull request, and `npm run check` runs the same checks locally.

- A city contribution changes one `cities/<city-id>/` directory and nothing else. It holds `.json` records, `.md` notes and `.png`, `.jpg` or `.webp` map sheets, with lowercase file names. Pages, styles, scripts and rendering code belong to the shared platform.
- A city uses the shapes of the shared kit. If a building needs a form the kit lacks, such as a regional roof or dwelling, propose it for the kit in its own pull request as described in the [shape kit guide](docs/shape-kit.md). Every city can then use it.
- If the protocol or the atlas cannot express what the evidence shows, open an issue describing the case. Keep the workaround out of the city package.
- An outside pull request receives an advisory automated review that follows the [review checklist](docs/review.md). A maintainer makes the decision and records acceptance.

## Correct a published city

Suppose a new reading changes the date of a building. Add the source and evidence, then run `impact` to find affected decisions and scene fields. Append a contested decision to record disagreement. To adopt a different date, add a new claim and link the old claim to it with a superseding decision. Update scene references and keep the original records readable. Use the previous release as the baseline for the history check.

```sh
node tools/city.mjs impact examples/parma-baptistery/city.json sources fabbriceria
node tools/city.mjs validate trials/bologna/city.json --publication
node tools/city.mjs history trials/bologna/city.json trials/bologna/previous-release-v1.json
node tools/city.mjs export trials/bologna/city.json --output bologna-release.json
```

The export writes a new, self-contained file. Preserve it with the release commit or tag. Validation checks the structure and consistency of the records. Historical verification requires reading the cited evidence.

## Language policy

Use **English** for code, new technical identifiers, directory and file names, commands, JSON keys, controlled values and contributor documentation. Use **the language appropriate to the source or city** for titles, quotations, place names, observations, arguments, uncertainty notes and public-facing historical text. Italian is welcome. Preserve proper names, original wording and published record IDs when revising an existing package.

For a new city, the deliverable is the manifest, its five collections and a reviewable account of what they establish. An agent receiving this guide can begin at the reference example and follow the same steps as any other contributor.
