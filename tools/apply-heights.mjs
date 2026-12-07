// Apply measured DBTR heights to dated heritage volumes using the recorded building match.
export const SOURCE_DBTR = {
  id: 'DBTR',
  type: 'Banca dati topografica',
  represented_period: 'Rilievo 2012',
  title: 'Regione Emilia-Romagna, Database Topografico Regionale (DBTR): unità volumetriche',
  area: 'Parma',
  content: 'Altezza di ciascun volume degli edifici (campo H_uvl), primo caricamento 2012 dal GIS comunale.',
  access_and_reuse: 'Servizio WMS pubblico della Regione Emilia-Romagna (CC BY 4.0 secondo il catalogo INSPIRE, da confermare).',
  url: 'https://servizigis.regione.emilia-romagna.it/wms/dbtr',
};

/** Update the supplied heritage data and return the number of adjusted objects. */
export function applyHeights(heritage, heights) {
  let n = 0;
  for (const o of heritage.objects) {
    const a = heights.buildings?.[o.id];
    if (!a || !(a.h_main >= 3 && a.h_main <= 60)) continue;
    // A palace matched to a church in the DBTR can indicate that the sample point hit an adjacent building.
    if (/palazzo/i.test(o.name ?? '') && /chiesa/i.test(a.type ?? '')) continue;
    const h = Math.round(a.h_main * 10) / 10;
    let touched = false;
    for (const g of o.geometry) {
      if (g.shape !== "polygon" || !g.h || g.h[0] !== 0) continue;
      g.h = [0, h];
      touched = true;
    }
    if (!touched) continue;
    o.rendering = {
      ...o.rendering,
      height: "measured",
      note: `Sagoma attuale (OSM) estrusa a ${h} m: altezza del volume principale nel Database Topografico Regionale (DBTR, rilievo 2012)${a.h_max > h + 1 ? `; il volume più alto dell’edificio (torre, campanile o cupola) misura ${Math.round(a.h_max * 10) / 10} m` : ''}.`,
    };
    const l = heritage.places.find((x) => x.id === o.place_id);
    if (l?.point_label) l.point_label[1] = h + 6;
    n++;
  }
  if (n && !heritage.scene_sources.some((f) => f.id === 'DBTR')) heritage.scene_sources.push(SOURCE_DBTR);
  return n;
}
