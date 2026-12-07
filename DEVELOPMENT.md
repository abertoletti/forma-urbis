# Development

Use Node.js 20 or later and run `npm ci` in the repository root.

| Command | Purpose |
| --- | --- |
| `npm run dev` | Open the national city map. Choose Parma or visit `/parma.html` for its terrain layers, historical maps and detailed scenes. |
| `npm run city -- preview trials/parma/city.json` | Open the protocol viewer for a specific package. It also accepts a manifest outside this repository. |
| `npm test` | Check timeline behavior, evidence links, history preservation, scene geometry and the public CLI. |
| `npm run build` | Build the site and copy the canonical contributor guide, schemas and example into `dist/`. |
| `npm start` | Serve the production build on `PORT` (default 3000). |
| `npm run sources` | Regenerate the Parma prototype source audit and check its external links. |

The reusable protocol lives in `protocol/`. The original Parma atlas uses `src/time/`, `src/rendering/` and the data in `scenes/`. A contributor adding a city can follow [Get started](GET_STARTED.md) without changing the Parma atlas.

The homepage lives in `index.html` and `src/landing/`. Its catalogue uses Istat municipality IDs. The public destinations in `src/landing/landing.js` give each released city its visitor link. Use the CLI to preview packages in development. The homepage and `/contribuire.html` share `AGENT_GUIDE.md` with the selected city in the link. The protocol reference at `/docs/city-protocol.html` renders its canonical Markdown at build time.
