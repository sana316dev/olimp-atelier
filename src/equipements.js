// Équipements de toiture repérés sur une vue : lignes de vie, fenêtres de
// toit, stores et volets. Chaque repère porte sa fiche (mark.equipement) ; ce
// module en tire les quantités, la nomenclature et les lignes de devis.
// Les coordonnées restent en pixels image, l'échelle vient de la référence.

import { metresPerPixel, shapeAmount } from "./roof-measure";

// ---------- Fenêtres de toit ----------

/** Dimensions extérieures du dormant (cm), par code de taille VELUX. */
export const TAILLES = {
  CK02: [55, 78],
  CK04: [55, 98],
  CK06: [55, 118],
  FK06: [66, 118],
  FK08: [66, 140],
  MK04: [78, 98],
  MK06: [78, 118],
  MK08: [78, 140],
  MK10: [78, 160],
  PK06: [94, 118],
  PK08: [94, 140],
  PK10: [94, 160],
  SK06: [114, 118],
  SK08: [114, 140],
  UK04: [134, 98],
  UK08: [134, 140],
};
export const OUVERTURES = { rotation: "à rotation", projection: "à projection" };
export const COMMANDES = { manuelle: "manuelle", electrique: "électrique", solaire: "solaire" };
export const POSES = { neuve: "création d’ouverture", remplacement: "remplacement" };
export const RACCORDS = { tuiles: "tuiles profilées", ardoises: "ardoises ou tuiles plates", encastre: "encastré" };
export const INTERIEURS = {
  "": "aucun",
  occultant: "store occultant",
  tamisant: "store tamisant",
  venitien: "store vénitien",
  plisse: "store plissé",
};
export const EXTERIEURS = { "": "aucune", volet: "volet roulant", paresoleil: "store pare-soleil" };

export const FENETRE_DEFAUT = {
  type: "fenetre",
  taille: "MK06",
  ouverture: "rotation",
  commande: "manuelle",
  pose: "remplacement",
  raccord: "tuiles",
  interieur: "",
  interieurCommande: "manuelle",
  exterieur: "",
  exterieurCommande: "solaire",
};

export function libelleTaille(code) {
  const t = TAILLES[code];
  return t ? `${t[0]} × ${t[1]} cm (${code})` : code || "taille à relever";
}

/** Description courte d'une fenêtre, pour une légende ou une ligne de tableau. */
export function descriptionFenetre(f) {
  const e = { ...FENETRE_DEFAUT, ...f };
  return [
    "Fenêtre de toit " + OUVERTURES[e.ouverture],
    libelleTaille(e.taille),
    "commande " + COMMANDES[e.commande],
  ].join(", ");
}

export function protectionsFenetre(f) {
  const e = { ...FENETRE_DEFAUT, ...f };
  return [
    e.interieur && INTERIEURS[e.interieur] + " " + COMMANDES[e.interieurCommande],
    e.exterieur && EXTERIEURS[e.exterieur] + " " + COMMANDES[e.exterieurCommande],
  ].filter(Boolean);
}

/**
 * Points d'attention d'une fenêtre, tirés des notices fabricant : un volet
 * électrique sur une fenêtre manuelle demande une alimentation, un volet ne se
 * combine pas avec une autre protection extérieure (une seule à la fois ici).
 */
export function alertesFenetre(f) {
  const e = { ...FENETRE_DEFAUT, ...f };
  const out = [];
  if (e.exterieur && e.exterieurCommande === "electrique" && e.commande === "manuelle")
    out.push("Protection extérieure électrique sur une fenêtre manuelle : prévoir une alimentation électrique.");
  if (e.commande === "electrique") out.push("Fenêtre électrique : alimentation 230 V à amener jusqu’à la fenêtre.");
  if (e.pose === "neuve") out.push("Création d’ouverture : chevêtre dans la charpente, déclaration préalable en mairie le plus souvent.");
  return out;
}

// ---------- Lignes de vie ----------

export const SYSTEMES = {
  rail: { nom: "rail rigide", norme: "NF EN 795 type D", ecart: 6 },
  cable: { nom: "câble", norme: "NF EN 795 type C", ecart: 10 },
};
export const SUPPORTS = {
  charpente: "sur charpente, sous couverture",
  bac: "sur bac acier",
  beton: "sur béton ou acrotère",
};
export const LIGNE_DEFAUT = {
  type: "ligne-de-vie",
  systeme: "rail",
  support: "charpente",
  utilisateurs: 1,
  ecartMax: null, // m, sinon celui du système ; toujours selon la notice
  pose: "",
};

function prochaineVerification(iso) {
  const d = iso ? new Date(iso + "T12:00:00") : new Date();
  d.setFullYear(d.getFullYear() + 1);
  return d.toISOString().slice(0, 10);
}

/**
 * Quantités d'une ligne de vie tracée : longueur, supports intermédiaires sur
 * chaque tronçon au plus tous les « écart » mètres, une pièce d'angle à chaque
 * changement de direction, deux ancrages d'extrémité.
 */
export function quantitesLigne(mark, reference, dateIso) {
  const e = { ...LIGNE_DEFAUT, ...mark.equipement };
  const sys = SYSTEMES[e.systeme] || SYSTEMES.rail;
  const mpp = metresPerPixel(reference);
  const ecart = e.ecartMax > 0 ? e.ecartMax : sys.ecart;
  const troncons = [];
  for (let i = 1; i < mark.points.length; i++)
    troncons.push(mpp ? shapeAmount("line", [mark.points[i - 1], mark.points[i]]) * mpp : 0);
  const longueur = troncons.reduce((s, l) => s + l, 0);
  const intermediaires = troncons.reduce((s, l) => s + Math.max(0, Math.ceil(l / ecart - 1e-9) - 1), 0);
  return {
    systeme: sys.nom,
    norme: sys.norme + (e.systeme === "cable" && e.utilisateurs > 1 ? ", CEN/TS 16415" : ""),
    support: SUPPORTS[e.support] || "",
    longueur,
    troncons: troncons.length,
    angles: Math.max(0, troncons.length - 1),
    intermediaires,
    extremites: 2,
    absorbeur: e.systeme === "cable" ? 1 : 0,
    tendeur: e.systeme === "cable" ? 1 : 0,
    coulisseaux: Math.max(1, Number(e.utilisateurs) || 1),
    plaque: 1,
    utilisateurs: Math.max(1, Number(e.utilisateurs) || 1),
    ecart,
    prochaineVerification: prochaineVerification(e.pose || dateIso),
    mesuree: Boolean(mpp),
  };
}

/** Position des supports intermédiaires sur l'image, répartis sur chaque tronçon. */
export function positionsSupports(mark, reference) {
  const e = { ...LIGNE_DEFAUT, ...mark.equipement };
  const sys = SYSTEMES[e.systeme] || SYSTEMES.rail;
  const ecart = e.ecartMax > 0 ? e.ecartMax : sys.ecart;
  const mpp = metresPerPixel(reference);
  if (!mpp) return [];
  const out = [];
  for (let i = 1; i < mark.points.length; i++) {
    const a = mark.points[i - 1],
      b = mark.points[i];
    const metres = Math.hypot(b.x - a.x, b.y - a.y) * mpp;
    const n = Math.max(0, Math.ceil(metres / ecart - 1e-9) - 1);
    for (let k = 1; k <= n; k++) out.push({ x: a.x + ((b.x - a.x) * k) / (n + 1), y: a.y + ((b.y - a.y) * k) / (n + 1) });
  }
  return out;
}

// ---------- Synthèse d'une vue ----------

export function equipementsVue(plan, dateIso) {
  const lignes = [],
    fenetres = [];
  for (const m of plan.marks || []) {
    const t = m.equipement?.type;
    if (t === "ligne-de-vie" && m.kind === "line") lignes.push({ mark: m, q: quantitesLigne(m, plan.reference, dateIso) });
    if (t === "fenetre") fenetres.push({ mark: m, f: { ...FENETRE_DEFAUT, ...m.equipement } });
  }
  if (!lignes.length && !fenetres.length) return null;
  return { lignes, fenetres, nomenclature: nomenclature(lignes, fenetres) };
}

/**
 * Nomenclature regroupée : une ligne par article, prête à chiffrer. Les
 * désignations reprennent celles du catalogue de l'atelier.
 */
export function nomenclature(lignes, fenetres) {
  const items = new Map();
  const ajouter = (designation, unite, quantite, type = "materiel", detail = "") => {
    if (!(quantite > 0)) return;
    const cle = designation + "|" + detail;
    const it = items.get(cle) || { designation, unite, quantite: 0, type, detail };
    it.quantite += quantite;
    items.set(cle, it);
  };
  for (const { mark, q } of lignes) {
    const rail = mark.equipement?.systeme !== "cable";
    ajouter(rail ? "Pose de ligne de vie sur rail" : "Pose de ligne de vie sur câble", "ml", Math.ceil(q.longueur * 10) / 10, "main_oeuvre");
    ajouter("Ancrage d’extrémité de ligne de vie", "u", q.extremites);
    ajouter("Support intermédiaire de ligne de vie", "u", q.intermediaires);
    ajouter("Pièce d’angle de ligne de vie", "u", q.angles);
    ajouter("Absorbeur d’énergie", "u", q.absorbeur);
    ajouter("Tendeur de câble", "u", q.tendeur);
    ajouter(rail ? "Chariot coulissant" : "Coulisseau de câble", "u", q.coulisseaux);
    ajouter("Plaque signalétique de ligne de vie", "u", q.plaque);
  }
  for (const { f } of fenetres) {
    const taille = libelleTaille(f.taille);
    ajouter(f.pose === "neuve" ? "Pose de fenêtre de toit (création d’ouverture)" : "Remplacement de fenêtre de toit", "u", 1, "main_oeuvre", taille);
    ajouter("Fourniture de fenêtre de toit", "u", 1, "materiel", OUVERTURES[f.ouverture] + ", " + COMMANDES[f.commande] + ", " + taille);
    ajouter("Raccord d’étanchéité", "u", 1, "materiel", RACCORDS[f.raccord] + ", " + f.taille);
    if (f.interieur)
      ajouter("Store intérieur de fenêtre de toit", "u", 1, "materiel", INTERIEURS[f.interieur] + " " + COMMANDES[f.interieurCommande] + ", " + f.taille);
    if (f.exterieur === "volet")
      ajouter("Volet roulant de fenêtre de toit", "u", 1, "materiel", COMMANDES[f.exterieurCommande] + ", " + f.taille);
    if (f.exterieur === "paresoleil")
      ajouter("Store extérieur pare-soleil", "u", 1, "materiel", COMMANDES[f.exterieurCommande] + ", " + f.taille);
    if (f.interieur || f.exterieur) ajouter("Pose de store ou de volet", "u", (f.interieur ? 1 : 0) + (f.exterieur ? 1 : 0), "main_oeuvre");
  }
  if (lignes.length) ajouter("Vérification annuelle de ligne de vie", "forfait", lignes.length, "main_oeuvre");
  return [...items.values()];
}

/** Texte à coller dans le devis : une ligne par article, « quantité unité désignation ». */
export function texteDevis(items) {
  const nb = (v) => String(Math.round(v * 10) / 10).replace(".", ",");
  return items
    .map((i) => nb(i.quantite) + " " + i.unite + " " + i.designation + (i.detail ? " (" + i.detail + ")" : ""))
    .join("\n");
}

export const fr2 = (v) =>
  new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(v).replace(/[  ]/g, " ");
