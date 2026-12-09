# Forma Urbis

Choose a city on the national map, explore it across time or build another city's history using the shared city protocol. A city package brings together research, review decisions and scenes that can be inspected year by year. One atlas draws every city, so each has the same interface and a contribution is data only.

[Open the atlas on GitHub Pages](https://abertoletti.github.io/forma-urbis/).

Share **[Contribute a city](AGENT_GUIDE.md)** with a coding agent. It covers cloning, coordinating work on a city and preparing a draft pull request. **[Get started with a city](GET_STARTED.md)** documents the Baptistery example, source research, scene encoding, review and corrections.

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
