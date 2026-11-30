/* Géocodage d'adresse via la Géoplateforme de l'IGN.
   Service ouvert, sans clé, Licence Ouverte 2.0, 50 requêtes par seconde. */

export async function geocoder(adresse) {
  if (!adresse) return null;
  try {
    const reponse = await fetch(
      "https://data.geopf.fr/geocodage/search?q=" +
        encodeURIComponent(adresse) +
        "&limit=1",
    );
    if (!reponse.ok) return null;
    const feature = (await reponse.json()).features?.[0];
    if (!feature) return null;
    const [lon, lat] = feature.geometry.coordinates;
    return {
      lat,
      lon,
      label: feature.properties.label || adresse,
    };
  } catch {
    return null;
  }
}
