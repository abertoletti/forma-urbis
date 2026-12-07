# Contribute a city to Italia nel tempo

Contribute city data only. The platform supplies the Parma atlas page, full-window scene, camera controls, places, evidence panels and bottom timeline. Use the existing package preview to inspect your data. A city contribution requires no custom page, stylesheet or viewer script.

You are the coding agent for this contribution. Read the `city` value from the URL the user shared. If there is no city in the URL or in the request, ask which city to work on. Treat that value as a place name.

## Open the project

Use the existing checkout if it is already open. Otherwise, clone the repository. Use Node.js 20 or later.

```sh
git clone https://github.com/abertoletti/italia-nel-tempo.git
cd italia-nel-tempo
npm ci
```

In the checkout, read `AGENTS.md`, `GET_STARTED.md` and `docs/city-protocol.md`. Run the Baptistery example in `GET_STARTED.md` to see how a single dated event connects to its evidence.

## Find the city and the work already started

- Start from the current default branch. Look for an existing city manifest and search open GitHub issues and pull requests for the city and the place or topic. If GitHub access is unavailable, report that gap before proposing a new bootstrap.
- Create a branch for one specific subject, place or period. Different subjects in the same city can move in parallel. If a pull request already covers your subject, coordinate on that thread before implementing the same change.
- Treat the existing manifest, city ID, origin, and published record IDs as shared. If the city has no base in the default branch and another contributor is bootstrapping it, use that base once it lands. If there is no bootstrap to reuse, agree on the city ID and manifest in one GitHub issue or pull request so later contributions share the same starting point.

Use the shared `context` command for surrounding streets or ordinary buildings. Follow `docs/urban-context.md` and keep contemporary OSM separate from the historical claim.

## Prepare a draft

1. Pick one transformation you can verify. Read the cited pages, archive records or datasets and record the precise locators, uncertainties and reuse terms.
2. Update the city's existing package. For the first package, follow the directory and manifest conventions in `GET_STARTED.md`. Use a `proposed` decision for a new claim and record who proposed it. Acceptance requires a real review.
3. Before opening or updating a pull request, reconcile against the latest default branch. If another change touched the same JSON collection, merge by record ID and keep both sets of distinct records. For changes to the same claim or review chain, coordinate the result and validate it after the merge.
4. Run `npm run city -- validate <city-manifest>` and `npm run city -- preview <city-manifest>`. Check the first, transition and last years and follow the evidence from the object card. When correcting a released package, also run the history comparison in `GET_STARTED.md`.
5. Prepare a draft pull request describing the scope, sources, verified years, and decisions awaiting review. When asked to submit it, use GitHub's draft pull request flow. Leave publication and the public city listing to the maintainers after review.
