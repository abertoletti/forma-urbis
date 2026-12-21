# Contribute a city to Forma Urbis

Contribute city data only. The platform supplies the same atlas for every city: the page, full-window scene, camera controls, places, evidence panels, bottom timeline, streets, buildings, people, vehicles and construction sites. Use the package preview to inspect your data. A city contribution contains no page, stylesheet, script or rendering code, and the checks reject one that does.

You are the coding agent for this contribution. Read the `city` value from the URL the user shared. If there is no city in the URL or in the request, ask which city to work on. Treat that value as a place name.

## Open the project

Use the existing checkout if it is already open. Otherwise, clone the repository. Use Node.js 20 or later.

```sh
git clone https://github.com/abertoletti/forma-urbis.git
cd forma-urbis
npm ci
```

In the checkout, read `AGENTS.md`, `GET_STARTED.md`, `docs/city-protocol.md` and `docs/shape-kit.md`. `cities/parma/` is the full reference for places, composite monuments, cameras and timeline eras. Run the Baptistery example in `GET_STARTED.md` to see how a single dated event connects to its evidence.

## Find the city and the work already started

- Start from the current default branch. Look for an existing city manifest and search open GitHub issues and pull requests for the city and the place or topic. If GitHub access is unavailable, report that gap before proposing a new bootstrap.
- Create a branch for one specific subject, place or period. Different subjects in the same city can move in parallel. If a pull request already covers your subject, coordinate on that thread before implementing the same change.
- Treat the existing manifest, city ID, origin, and published record IDs as shared. If the city has no base in the default branch and another contributor is bootstrapping it, use that base once it lands. If there is no bootstrap to reuse, agree on the city ID and manifest in one GitHub issue or pull request so later contributions share the same starting point.

Use the shared `context` command for surrounding streets or ordinary buildings. Follow `docs/urban-context.md` and keep contemporary OSM separate from the historical claim.

## Prepare a draft

1. Start with the contributor’s question or source. If asked to find sources, search for material you can inspect and show the contributor the relevant passages or features. Flag inaccessible references as leads. Only cite material you actually consulted as evidence. Read the cited pages, archive records or datasets and record the precise locators, uncertainties and reuse terms.
2. Update the city's existing package in `cities/<city-id>/`. For the first package, follow the directory and manifest conventions in `GET_STARTED.md`. Change only that directory. Build monuments from the shared shape kit. If the kit or the protocol lacks what the evidence needs, report it to the user and propose an issue or a separate shape pull request. Use a `proposed` decision for a new claim and record who proposed it. Acceptance requires a real review.
3. Before opening or updating a pull request, reconcile against the latest default branch. If another change touched the same JSON collection, merge by record ID and keep both sets of distinct records. For changes to the same claim or review chain, coordinate the result and validate it after the merge.
4. Follow [Reconstruct a building from evidence](GET_STARTED.md#reconstruct-a-building-from-evidence). Use dated sources for individual parts and record what remains illustrative. Separate observation dates from historical validity. A dated use may support a point without establishing the completed volume. For monuments compare the facade, plan and oblique views to the cited evidence and check zoom transitions with the card open. Keep the primary reading explicit. Use a local alternative for a competing date when the passages support it. Run `npm run city -- audit <city-manifest>` and inspect relevant findings. Include unresolved research questions in the review.
5. Run `npm run city -- validate <city-manifest>`, `npm run check` and `npm run city -- preview <city-manifest>`. Check the first, transition and last years and follow the evidence from the object card. When correcting a released package, also run the history comparison in `GET_STARTED.md`.
6. Prepare a draft pull request describing the scope, sources, verified years, and decisions awaiting review. When asked to submit it, use GitHub's draft pull request flow. Leave publication and the public city listing to the maintainers after review.
