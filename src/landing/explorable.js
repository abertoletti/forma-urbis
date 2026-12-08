// Read the index of explorable cities (cities/index.json, written by tools/site.mjs) for the
// national map, and send links of the first atlas, which kept the view in the address of the home
// page, to the city page that has that view.

const VIEW_KEYS = ['year', 'anno', 'place', 'luogo', 'scene', 'scena', 'camera', 'nearby', 'vicino'];
const ID_KEYS = ['scene', 'scena', 'place', 'luogo', 'nearby', 'vicino'];

/** Map ISTAT code → { href, description, claims, verified } for the cities that declare a code. */
export function availableCities(index) {
  const out = {};
  for (const city of index.cities ?? []) {
    if (!city.istat) continue;
    out[city.istat] = {
      href: city.href,
      claims: city.claims,
      verified: city.verified,
      description: city.description,
    };
  }
  return out;
}

/** The city page for a home-page address that names a year, scene or place; null otherwise. */
export function bookmarkTarget(index, hash) {
  const params = new URLSearchParams(String(hash).replace(/^#/, ''));
  if (!VIEW_KEYS.some((key) => params.has(key))) return null;
  const ids = ID_KEYS.map((key) => params.get(key)).filter(Boolean).flatMap((value) => value.split('/'));
  const cities = index.cities ?? [];
  const city = cities.find((c) => ids.some((id) => c.scenes.includes(id) || c.places.includes(id))) ?? cities[0];
  return city?.href ?? null;
}
