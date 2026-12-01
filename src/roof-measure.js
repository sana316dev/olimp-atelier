export const markColors = {
  point: "#b3311b",
  line: "#166382",
  area: "#276142",
  scale: "#654382",
};
// Coordinates are image pixels. Calibration relates a known horizontal length to that image.
export const measureKinds = {
  point: "Repère",
  line: "Longueur",
  area: "Surface projetée",
};
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export function metresPerPixel(reference) {
  if (!reference || !(reference.metres > 0) || reference.points?.length !== 2)
    return null;
  const pixels = distance(...reference.points);
  return pixels > 0 ? reference.metres / pixels : null;
}
function cross(a, b, c) {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}
function between(x, a, b) {
  return x >= Math.min(a, b) && x <= Math.max(a, b);
}
function onSegment(p, a, b) {
  return between(p.x, a.x, b.x) && between(p.y, a.y, b.y);
}
function intersect(a, b, c, d) {
  const ac = cross(a, b, c),
    ad = cross(a, b, d),
    ca = cross(c, d, a),
    cb = cross(c, d, b);
  return (
    (ac * ad < 0 && ca * cb < 0) ||
    (ac === 0 && onSegment(c, a, b)) ||
    (ad === 0 && onSegment(d, a, b)) ||
    (ca === 0 && onSegment(a, c, d)) ||
    (cb === 0 && onSegment(b, c, d))
  );
}
export function shapeAmount(kind, points) {
  if (kind === "point") return points.length === 1 ? 1 : 0;
  if (
    points.length < 2 ||
    points.some((p, i) => i && distance(p, points[i - 1]) === 0)
  )
    return 0;
  if (kind === "line")
    return points
      .slice(1)
      .reduce((sum, p, i) => sum + distance(points[i], p), 0);
  if (kind !== "area" || points.length < 3) return 0;
  let doubleArea = 0;
  for (let i = 0; i < points.length; i++) {
    const j = (i + 1) % points.length;
    for (let k = i + 1; k < points.length; k++) {
      const l = (k + 1) % points.length;
      if (
        k !== j &&
        l !== i &&
        intersect(points[i], points[j], points[k], points[l])
      )
        return 0;
    }
    doubleArea += points[i].x * points[j].y - points[i].y * points[j].x;
  }
  return Math.abs(doubleArea) / 2;
}
const nombre = (value) =>
  new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 })
    .format(value)
    .replace(/[\u202f\u00a0]/g, " ");
/* Un pan incliné à p % développe sa surface projetée de 1 / cos(arctan(p/100)).
   C'est une pente de toiture, pas une pente de terrain ; on plafonne la saisie
   pour qu'une valeur aberrante ne fausse pas le métré. */
export const PENTE_MAX = 300;
export function penteFacteur(pente) {
  const p = Math.min(Number(pente), PENTE_MAX);
  if (!Number.isFinite(p) || p <= 0) return 1;
  return 1 / Math.cos(Math.atan(p / 100));
}
/** Un champ « pente % » vide ou hors bornes n'ouvre aucun calcul développé. */
export function penteValide(pente) {
  const p = Number(pente);
  return Number.isFinite(p) && p > 0 && p <= PENTE_MAX;
}
/**
 * Repères d'une vue après un décalage du cadrage (dx vers l'est, dy vers le
 * nord, en mètres) : ils restent posés sur la même toiture d'une vue à l'autre.
 * Aucun repère n'est perdu : ceux qui sortent du cadre restent au dossier.
 */
export function decalerReperes(marks, dx, dy, mpp) {
  if (!mpp) return marks || [];
  const px = -dx / mpp,
    py = dy / mpp;
  return (marks || []).map((m) => ({
    ...m,
    points: m.points.map((p) => ({ x: p.x + px, y: p.y + py })),
  }));
}

/** Vrai quand tous les points du repère sont sortis du cadre affiché. */
export function horsCadre(mark, largeur, hauteur) {
  if (!largeur || !hauteur) return false;
  return mark.points.every(
    (p) => p.x < 0 || p.y < 0 || p.x > largeur || p.y > hauteur,
  );
}

/** Repères d'une vue reportés sur une autre vue du même site, à partir des
 * décalages en mètres de chaque cadrage. */
export function reprendreReperes(source, cible) {
  if (!source?.marks?.length || !cible?.reference) return [];
  const mpp = metresPerPixel(cible.reference);
  if (!mpp) return [];
  const dx = (source.decalage?.dx || 0) - (cible.decalage?.dx || 0);
  const dy = (source.decalage?.dy || 0) - (cible.decalage?.dy || 0);
  return decalerReperes(source.marks, dx, dy, mpp);
}

const arrondi = (value) => Math.round(value * 100) / 100;

/** Somme des pans d'une vue : projeté et développé, pour la commande. */
export function totauxSurfaces(marks, reference) {
  const scale = metresPerPixel(reference);
  if (!scale) return null;
  let projetes = 0,
    developpes = 0,
    pans = 0,
    points = 0,
    longueur = 0;
  for (const mark of marks || []) {
    if (mark.kind === "point") {
      points += 1;
      continue;
    }
    if (mark.kind === "line") {
      longueur += shapeAmount("line", mark.points) * scale;
      continue;
    }
    if (mark.kind !== "area") continue;
    const aire = shapeAmount("area", mark.points) * scale ** 2;
    if (!aire) continue;
    pans += 1;
    projetes += aire;
    developpes +=
      aire * (penteValide(mark.pente) ? penteFacteur(mark.pente) : 1);
  }
  if (!pans && !points && !longueur) return null;
  return {
    projetes: arrondi(projetes),
    developpes: arrondi(developpes),
    pans,
    points,
    longueur: arrondi(longueur),
  };
}
/** Quantité à reporter au devis pour la reprise d'un ouvrage repéré. */
export function repriseQuantite(mark, reference) {
  if (mark.kind === "point") return { unite: "u", quantite: 1 };
  const scale = metresPerPixel(reference);
  if (!scale) return null;
  const mesure = shapeAmount(mark.kind, mark.points);
  if (!mesure) return null;
  const value =
    mark.kind === "line"
      ? mesure * scale
      : mesure *
        scale ** 2 *
        (penteValide(mark.pente) ? penteFacteur(mark.pente) : 1);
  return {
    unite: mark.kind === "line" ? "ml" : "m²",
    quantite: Math.round(value * 100) / 100,
  };
}
export function measureText(mark, reference) {
  if (mark.kind === "point") return "1 unité";
  const scale = metresPerPixel(reference);
  if (!scale) return "À étalonner";
  const area = mark.kind === "area";
  const value = shapeAmount(mark.kind, mark.points) * scale ** (area ? 2 : 1);
  if (!area) return nombre(value) + " m";
  return (
    nombre(value) +
    " m² projetés" +
    (penteValide(mark.pente)
      ? " · " +
        nombre(value * penteFacteur(mark.pente)) +
        " m² développés (pente " +
        nombre(Number(mark.pente)) +
        " %)"
      : "")
  );
}
