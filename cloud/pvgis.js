// Passerelle PVGIS (Commission européenne), partagée par la fonction Vercel et
// le serveur local : l'API PVGIS refuse les appels directs d'un navigateur.
// Une seule requête relayée, PVcalc pour 1 kWc, avec l'inclinaison et
// l'orientation d'un pan. Rien n'est enregistré : seules la position du
// bâtiment et la géométrie du pan transitent.
const PERTES = 14;

export async function pvgis(query, fetcher = fetch) {
  const lat = Number(query.lat),
    lon = Number(query.lon),
    angle = Number(query.angle),
    aspect = Number(query.aspect);
  const valides =
    Number.isFinite(lat) && lat >= 41 && lat <= 52 &&
    Number.isFinite(lon) && lon >= -6 && lon <= 10 &&
    Number.isFinite(angle) && angle >= 0 && angle <= 90 &&
    Number.isFinite(aspect) && aspect >= -180 && aspect <= 180;
  if (!valides)
    return { status: 400, body: { error: "Paramètres attendus : lat, lon (France), angle 0 à 90, aspect -180 à 180." } };
  const url =
    "https://re.jrc.ec.europa.eu/api/v5_3/PVcalc" +
    `?lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}&peakpower=1&loss=${PERTES}` +
    `&angle=${Math.round(angle)}&aspect=${Math.round(aspect)}&outputformat=json`;
  try {
    const r = await fetcher(url, { signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw Error("PVGIS " + r.status);
    const d = await r.json();
    return {
      status: 200,
      cache: "public, s-maxage=2592000, max-age=86400",
      body: {
        kwhParKwcAn: Math.round(d.outputs.totals.fixed.E_y),
        mensuel: (d.outputs.monthly?.fixed || []).map((m) => Math.round(m.E_m)),
        source: `PVGIS v5.3, Commission européenne : 1 kWc, ${Math.round(angle)}°, orientation ${Math.round(aspect)}° (0 = sud), pertes ${PERTES} %`,
      },
    };
  } catch {
    return { status: 502, body: { error: "PVGIS ne répond pas pour le moment." } };
  }
}
