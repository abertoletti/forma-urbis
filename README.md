# Italia nel tempo

Choose a city on the national map, explore Parma across time or build another city's history using the shared city protocol. A city package brings together research, review decisions and scenes that can be inspected year by year.

[Open the atlas on GitHub Pages](https://abertoletti.github.io/italia-nel-tempo/).

Share **[Contribute a city](AGENT_GUIDE.md)** with a coding agent. It covers cloning, coordinating work on a city and preparing a draft pull request. **[Get started with a city](GET_STARTED.md)** documents the Baptistery example, source research, scene encoding, review and corrections.

| Need | Start here |
| --- | --- |
| Implement a package or reader | [City protocol 2.0](docs/city-protocol.md) |
| Trace a single event to its source | [Baptistery example](examples/parma-baptistery/city.json) |
| Inspect a disputed date or a change of shape | [Parma trial](trials/parma/city.json) · [Bologna trial](trials/bologna/city.json) |
| Explore the original Parma research | [Source catalogue](data/sources.json) · [Piazza Duomo chronology](data/piazza-duomo.json) |

## Run the project

Use Node.js 20 or later. Run `npm ci`, then `npm run dev` to open the national map. Choose Parma on the map or open `/parma.html` to visit its atlas. To open another city in the shared viewer, run `npm run city -- preview trials/bologna/city.json`. Run `npm test` for the test suite. Use `npm run build` and `npm run preview` to check the static build locally.

GitHub Actions publishes `dist/` to GitHub Pages after the tests and build pass on `main`.

## Repository language

Use English for code and technical documentation. Source material and city content may use their original or local language. See the [language policy](GET_STARTED.md#language-policy).

## Licensing

Project code is available under the [MIT License](LICENSE). Third-party data and materials retain their own [terms and attributions](DATA-LICENSES.md).
