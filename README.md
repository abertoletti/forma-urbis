# Forma Urbis

Forma Urbis is a collaborative historical atlas of Italian cities. [Explore the atlas](https://abertoletti.github.io/forma-urbis/), move through the years and open a place to see which sources document each change and what remains uncertain.

## How to contribute

One documented event is enough to extend an existing city or start a new one.

- **Share local knowledge.** [Suggest a source on GitHub](https://github.com/abertoletti/forma-urbis/issues/new?template=source.md). Describe the place, the change and where to verify it, down to a page, archive reference or map detail. No coding required.
- **Use your coding agent.** Give it the [agent guide](AGENT_GUIDE.md), a city and a question. Supply your sources or ask it to find some. Check the passages and the preview before submitting the draft pull request.
- **Prepare the data yourself.** [Get started with a city](GET_STARTED.md) walks through the Baptistery example, research, scene encoding, review and corrections. The atlas supplies the interface for every city.

## Visual identity

[Brand guide](growth/brand.md) · [Preview](assets/branding/preview.png) · [Vector logo](assets/branding/brand/logo-color.svg) · [Orca project icon](assets/branding/orca/forma-urbis.png)

## Reference

| Need | Start here |
| --- | --- |
| Implement a package or reader | [City protocol](docs/city-protocol.md) |
| See everything a package can express | [Parma](cities/parma/city.json) |
| Compose a monument or propose a new shape | [Shape kit](docs/shape-kit.md) |
| Review a contribution | [Review checklist](docs/review.md) |
| Trace a single event to its source | [Baptistery example](examples/parma-baptistery/city.json) |
| Inspect a disputed date or a change of shape | [Teatro Regio trial](trials/parma/city.json) · [Bologna trial](trials/bologna/city.json) |
| Explore the Parma research | [Sources](cities/parma/research/sources.json) · [Claims](cities/parma/research/claims.json) |

## Run the project

Use mise with the Node.js version in `.node-version`. Run `npm ci`, then `npm run dev` to open the national map. Choose a city on the map or open `/cities/parma/`. Every directory in `cities/` appears on the map. To open a package from anywhere else in the same atlas, run `npm run city -- preview trials/bologna/city.json`. Run `npm test` for the test suite and `npm run check` to validate every city and the boundaries of a contribution. Use `npm run build` and `npm run preview` to check the static build locally.

GitHub Actions publishes `dist/` to GitHub Pages after the checks, tests and build pass on `main`. Pull requests from outside contributors must stay within one city or the shape kit, and receive an advisory automated review.

## Repository language

Use English for code and technical documentation. Source material and city content may use their original or local language. See the [language policy](GET_STARTED.md#language-policy).

## Licensing

Project code is available under the [MIT License](LICENSE). Third-party data and materials retain their own [terms and attributions](DATA-LICENSES.md).
