# Development

Use Node.js 20 or later and run `npm ci` in the repository root.

| Command | Purpose |
| --- | --- |
| `npm run dev` | Open the national city map. Every package in `cities/` is served at `/cities/<id>/`. |
| `npm run city -- preview MANIFEST` | Open the same atlas for one package, inside or outside this repository. |
| `npm run check` | Validate every city package and check that cities and shapes contain only accepted files. |
| `npm test` | Check timeline behavior, evidence links, history preservation, the shape kit, the Parma package digest, site discovery and the public CLI. |
| `npm run build` | Build the site, one page per city, and copy the contributor guides, schemas and example into `dist/`. |
| `npm start` | Serve the production build on `PORT` (default 3000). |

## One atlas for every city

`src/main.js` and `src/rendering/` are the only viewer. They take their data from `compileAtlas` in `protocol/atlas.mjs`, which turns a validated package and its context files into the model the viewer draws. `src/` contains no city-specific code. A feature a city needs is added to the protocol and the atlas, so every city can use it from data.

- `protocol/` holds the schema, validator, timeline engine and the compile step. `protocol/shapes/` holds the parameter contract of each shape and `src/rendering/shapes/` its renderer. See the [shape kit guide](docs/shape-kit.md).
- `cities/<id>/` holds one package per city. `tools/site.mjs` discovers them for the dev server and the build, fills `city.html` from each manifest and writes `cities/index.json` for the national map. Every valid package is explorable. Review state belongs to each claim, and the index counts the verified ones.
- `cities/parma/` is the reference package and uses every protocol feature. `test/fixtures/parma-atlas-digest.json` pins its compiled model. After an intended change to Parma or to the compile step, regenerate it with `node protocol/atlas-digest.mjs --write` and review the difference.
- `trials/` and `examples/` hold small packages used as test fixtures and as the tutorial.

The homepage lives in `index.html` and `src/landing/`. Its catalogue uses Istat municipality IDs, and a package links itself with the `istat` field of its manifest. The homepage and `/contribuire.html` share `AGENT_GUIDE.md` with the selected city in the link. The protocol reference at `/docs/city-protocol.html` renders its canonical Markdown at build time.

The home page shows the three most recently updated city packages. The site builder reads first-parent Git history for JSON data and map images under `cities/<id>/`. The optional `updatedAt` field uses the commit time on the publishing branch. Ties are sorted by city name. An archive or shallow clone falls back to the full alphabetical directory. The publishing workflow fetches full history. No GitHub requests run in a visitor’s browser.

## Contribution checks

| Workflow | Runs | Purpose |
| --- | --- | --- |
| `verify.yml` | The pull request's own code | `npm run check`, tests and build. Publishes the site from `main`. |
| `contribution.yml` | Code from `main`, with the pull request as data | Keeps an outside contribution inside one city or the shape kit, rejects files a city cannot contain, and validates every package. A pull request cannot change these checks for itself. |
| `review.yml` | Code from `main`, after both checks pass | Asks a language model for an advisory review that follows [the review checklist](docs/review.md) and posts it as one comment. |

`tools/check-contribution.mjs` reserves dependencies, workflows, the checks, the review rules and agent instructions to maintainers. The review needs the `FORMA_URBIS_OPENAI_API_KEY` repository secret, a key created for this project alone so its spending can be capped separately, and reads the model from the `REVIEW_MODEL` repository variable (default `gpt-6.2-sol`). The model receives the pull request as text and can only search the web. A separate job posts its answer.
