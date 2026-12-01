// Échelle graphique et flèche du nord : calculs purs, testés hors navigateur.
// Les distances viennent de l'étalonnage du plan (mètres par pixel image) et
// de l'échelle du papier (millimètres par pixel image) ; rien n'est supposé.

const RONDS = [1, 2, 5];
const nombre = (value) =>
  new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 })
    .format(value)
    .replace(/[\u202f\u00a0]/g, " ");

/** « 20 m », « 0,5 m », « 1 km » : libellés courts pour la barre. */
export function formatMetres(metres) {
  const m = Number(metres);
  if (!Number.isFinite(m) || m <= 0) return "0";
  if (m >= 1000) return nombre(m / 1000) + " km";
  return nombre(m) + " m";
}

/**
 * Plus grande distance ronde (1, 2 ou 5 × 10ⁿ) dont la barre tient dans maxMm.
 * Renvoie la distance en mètres et sa longueur sur le papier, ou null quand
 * le plan n'est pas étalonné ou que l'échelle est aberrante.
 */
export function barreEchelle(metresParPixel, mmParPixel, maxMm = 46) {
  const mpp = Number(metresParPixel),
    mm = Number(mmParPixel),
    max = Number(maxMm);
  if (!(mpp > 0) || !(mm > 0) || !(max > 0)) return null;
  const mmParMetre = mm / mpp;
  let metres = null;
  for (let exposant = -2; exposant <= 4; exposant++)
    for (const rond of RONDS) {
      const essai = rond * 10 ** exposant;
      if (essai * mmParMetre <= max) metres = essai;
    }
  if (!metres) return null;
  const longueur = metres * mmParMetre;
  // Sous 10 mm, la barre n'est plus lisible à l'impression : mieux vaut rien.
  if (longueur < 10) return null;
  return { metres, mm: longueur, demi: metres / 2 };
}

/** Orientation en degrés normalisée dans [0, 360[, ou null si inconnue. */
export function orientationNord(valeur) {
  if (valeur === "" || valeur === null || valeur === undefined) return null;
  const n = Number(valeur);
  if (!Number.isFinite(n)) return null;
  return ((n % 360) + 360) % 360;
}

/** Pointe de la flèche par rapport à son centre, en millimètres de papier. */
export function pointeNord(orientation, longueur) {
  const a = orientationNord(orientation) ?? 0;
  const rad = ((a - 90) * Math.PI) / 180;
  return { x: Math.cos(rad) * longueur, y: Math.sin(rad) * longueur, angle: a };
}

/** Légende courte sous la flèche : « nord en haut », « nord à 25° ». */
export function libelleNord(orientation) {
  const a = orientationNord(orientation);
  if (a === null) return null;
  if (a === 0) return "nord en haut";
  return "nord à " + nombre(a) + "°";
}
