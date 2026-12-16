/* Repérage sur orthophoto IGN : mosaïque de tuiles BD ORTHO 20 cm servie par
   la Géoplateforme, sans clé. Licence Ouverte 2.0, attribution obligatoire,
   brûlée dans l'image pour qu'elle survive à un PDF archivé.
   Le métré se fait ensuite dans l'éditeur de plan, avec une échelle connue. */

const TUILE = 256;
export const ZOOM = 19; // ~20 cm par pixel à la latitude du Forez
const BASE =
  "https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0" +
  "&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&FORMAT=image/jpeg" +
  "&TILEMATRIXSET=PM";

export const ATTRIBUTION = "© IGN · BD ORTHO 20 cm · Licence Ouverte 2.0";

/** Résolution au sol d'un pixel de tuile, en mètres. */
export function metresParPixel(lat, z = ZOOM) {
  return (156543.03392 * Math.cos((lat * Math.PI) / 180)) / 2 ** z;
}

/** Coordonnées flottantes de tuile (Web Mercator) pour un point. */
export function tuileDe(lon, lat, z = ZOOM) {
  const n = 2 ** z;
  const rad = (lat * Math.PI) / 180;
  return {
    x: ((lon + 180) / 360) * n,
    y:
      ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) *
      n,
  };
}

export const urlTuile = (z, x, y) =>
  BASE + "&TILEMATRIX=" + z + "&TILEROW=" + y + "&TILECOL=" + x;

/** Décrit la mosaïque carrée de tuiles autour d'un point. */
// Deux tuiles de côté (102 m) : une toiture occupe la vue, au lieu d'un
// quartier entier où le bâtiment se perd.
export function mosaique(lon, lat, { z = ZOOM, cote = 2 } = {}) {
  const t = tuileDe(lon, lat, z);
  // Première tuile choisie pour que le point tombe au milieu, que le côté soit
  // pair ou impair : avec 2 tuiles, on prend celles qui l'encadrent.
  const x0 = Math.floor(t.x - cote / 2 + 0.5),
    y0 = Math.floor(t.y - cote / 2 + 0.5);
  const tuiles = [];
  for (let dy = 0; dy < cote; dy++)
    for (let dx = 0; dx < cote; dx++)
      tuiles.push({
        z,
        x: x0 + dx,
        y: y0 + dy,
        url: urlTuile(z, x0 + dx, y0 + dy),
      });
  return {
    z,
    cote,
    taille: cote * TUILE,
    tuiles,
    metresParPixel: metresParPixel(lat, z),
    centre: {
      x: (t.x - x0) * TUILE,
      y: (t.y - y0) * TUILE,
    },
  };
}

function chargerImage(url) {
  return new Promise((ok, ko) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => ok(image);
    image.onerror = () => ko(Error("Tuile IGN indisponible"));
    image.src = url;
  });
}

/** Compose la mosaïque et renvoie une image étalonnée, prête pour l'éditeur. */
export async function orthophoto({ lon, lat, z = ZOOM, cote = 2 } = {}) {
  const plan = mosaique(lon, lat, { z, cote });
  const images = await Promise.all(plan.tuiles.map((t) => chargerImage(t.url)));
  const canvas = document.createElement("canvas");
  canvas.width = plan.taille;
  canvas.height = plan.taille;
  const ctx = canvas.getContext("2d");
  images.forEach((image, i) =>
    ctx.drawImage(
      image,
      (i % plan.cote) * TUILE,
      Math.floor(i / plan.cote) * TUILE,
    ),
  );
  ctx.font = "600 11px sans-serif";
  const largeur = ctx.measureText(ATTRIBUTION).width + 14;
  ctx.fillStyle = "rgba(0,0,0,.6)";
  ctx.fillRect(canvas.width - largeur - 6, canvas.height - 22, largeur, 16);
  ctx.fillStyle = "#fff";
  ctx.fillText(ATTRIBUTION, canvas.width - largeur + 1, canvas.height - 10);
  return {
    image: canvas.toDataURL("image/jpeg", 0.9),
    width: canvas.width,
    height: canvas.height,
    metresParPixel: plan.metresParPixel,
    centre: plan.centre,
    attribution: ATTRIBUTION,
  };
}

/** Tuiles nécessaires pour couvrir une fenêtre centrée sur `centre` (pixels monde). */
export function tuilesVisibles(centre, z, largeur, hauteur) {
  const x0 = Math.floor((centre.x - largeur / 2) / TUILE),
    x1 = Math.floor((centre.x + largeur / 2) / TUILE),
    y0 = Math.floor((centre.y - hauteur / 2) / TUILE),
    y1 = Math.floor((centre.y + hauteur / 2) / TUILE);
  const tuiles = [];
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++)
      tuiles.push({
        x,
        y,
        url: urlTuile(z, x, y),
        gauche: Math.round(x * TUILE - (centre.x - largeur / 2)),
        haut: Math.round(y * TUILE - (centre.y - hauteur / 2)),
      });
  return tuiles;
}
