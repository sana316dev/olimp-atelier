/* Météo de chantier : lecture Open-Meteo (libre, sans clé) et seuils de
   prudence partagés entre les outils de terrain et le suivi de visite.
   Le géocodage d'adresse utilise la Géoplateforme de l'IGN (Licence Ouverte). */

export const SEUILS_METEO = {
  vent: 30,
  rafales: 40,
  ventFort: 50,
  rafalesFort: 60,
  pluie: 0.2,
  gel: 3,
  humidite: 85,
};

export const CARDINAUX = ["N", "NE", "E", "SE", "S", "SO", "O", "NO"];

export const TEMPS = {
  0: "Ciel dégagé",
  1: "Peu nuageux",
  2: "Partiellement nuageux",
  3: "Couvert",
  45: "Brouillard",
  48: "Brouillard givrant",
  51: "Bruine faible",
  53: "Bruine",
  55: "Bruine dense",
  61: "Pluie faible",
  63: "Pluie",
  65: "Pluie forte",
  71: "Neige faible",
  73: "Neige",
  75: "Neige forte",
  77: "Grains de neige",
  80: "Averses faibles",
  81: "Averses",
  82: "Averses violentes",
  85: "Averses de neige",
  86: "Averses de neige fortes",
  95: "Orage",
  96: "Orage avec grêle",
  99: "Orage violent",
};

export const mesure = (valeur, unite, chiffres = 0) =>
  Number.isFinite(valeur)
    ? new Intl.NumberFormat("fr-FR", {
        maximumFractionDigits: chiffres,
      }).format(valeur) +
      " " +
      unite
    : "—";

export const cardinal = (degres) =>
  Number.isFinite(degres) ? CARDINAUX[Math.round(degres / 45) % 8] : "";

/** Repères d'atelier, jamais des seuils réglementaires. */
export function reperesDeTerrain(m, seuils = SEUILS_METEO) {
  const s = { ...SEUILS_METEO, ...(seuils || {}) };
  const n = (v) => Number(v);
  const liste = [];
  if (n(m.rafales) >= n(s.rafalesFort) || n(m.vent) >= n(s.ventFort))
    liste.push({
      niveau: "stop",
      texte:
        "Vent fort : ne pas monter, rentrer les objets légers et sécuriser l’échafaudage.",
    });
  else if (n(m.rafales) >= n(s.rafales) || n(m.vent) >= n(s.vent))
    liste.push({
      niveau: "warn",
      texte:
        "Vent soutenu : prudence sur les rampants, plaques et tôles à tenir des deux mains.",
    });
  else
    liste.push({
      niveau: "ok",
      texte: "Vent compatible avec un travail en hauteur.",
    });
  if (n(m.pluie) >= n(s.pluie))
    liste.push({
      niveau: "stop",
      texte:
        "Pluie en cours : couverture glissante, déplacements sur le toit à limiter.",
    });
  if (n(m.temp) <= n(s.gel))
    liste.push({
      niveau: "warn",
      texte:
        "Température au seuil de gel : colles et scellements à reporter.",
    });
  if (n(m.humidite) >= n(s.humidite) && n(m.pluie) < n(s.pluie))
    liste.push({
      niveau: "warn",
      texte:
        "Air très humide : séchage lent, démoussage et peinture à vérifier avant de conclure.",
    });
  if (Number.isFinite(m.visibilite) && m.visibilite < 2000)
    liste.push({
      niveau: "warn",
      texte: "Visibilité réduite : repérage et photos plus difficiles.",
    });
  return liste;
}

/** Adresse → coordonnées, via le géocodage de la Géoplateforme. */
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

async function positionTelephone() {
  try {
    const p = await new Promise((ok, ko) => {
      if (!navigator.geolocation) return ko(Error());
      navigator.geolocation.getCurrentPosition(ok, ko, {
        timeout: 8000,
        maximumAge: 300000,
      });
    });
    return {
      lat: p.coords.latitude,
      lon: p.coords.longitude,
      label: "Position du téléphone",
    };
  } catch {
    return null;
  }
}

/** Lit la météo courante au plus près du chantier : adresse, puis position. */
export async function lireMeteo({ adresse = "" } = {}) {
  const point =
    (await geocoder(adresse)) ||
    (await positionTelephone()) || {
      lat: 45.6075,
      lon: 4.0653,
      label: "Montbrison (par défaut)",
    };
  const champs =
    "temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_gusts_10m,wind_direction_10m,visibility";
  const reponse = await fetch(
    "https://api.open-meteo.com/v1/forecast?latitude=" +
      point.lat +
      "&longitude=" +
      point.lon +
      "&current=" +
      champs +
      "&timezone=auto",
  );
  if (!reponse.ok) throw Error("Météo indisponible");
  const c = (await reponse.json()).current;
  return {
    at: new Date().toISOString(),
    lieu: point.label,
    mesures: {
      temp: c.temperature_2m,
      ressenti: c.apparent_temperature,
      humidite: c.relative_humidity_2m,
      pluie: c.precipitation,
      code: c.weather_code,
      nuages: c.cloud_cover,
      pression: c.pressure_msl,
      vent: c.wind_speed_10m,
      rafales: c.wind_gusts_10m,
      direction: c.wind_direction_10m,
      visibilite: c.visibility,
    },
  };
}
