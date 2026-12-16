// Équipements de toiture repérés sur une vue : lignes de vie, fenêtres de
// toit, stores et volets, sorties de toit (conduits de poêle, cheminées, VMC…). Chaque repère porte sa fiche (mark.equipement) ; ce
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
/** Libellé d'un choix, ou le texte libre saisi à la place. */
export const lib = (table, cle) => (cle in table ? table[cle] : cle || "");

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
    "Fenêtre de toit " + lib(OUVERTURES, e.ouverture),
    libelleTaille(e.taille),
    "commande " + lib(COMMANDES, e.commande),
  ].join(", ");
}

export function protectionsFenetre(f) {
  const e = { ...FENETRE_DEFAUT, ...f };
  return [
    e.interieur && lib(INTERIEURS, e.interieur) + " " + lib(COMMANDES, e.interieurCommande),
    e.exterieur && lib(EXTERIEURS, e.exterieur) + " " + lib(COMMANDES, e.exterieurCommande),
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
    support: lib(SUPPORTS, e.support) || "",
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

// ---------- Sorties de toit ----------
// Tout ce qui traverse la couverture : conduit de poêle ou de chaudière, souche
// de cheminée, VMC, ventilation de chute, extracteur, crosse de câbles. Le
// couvreur en fait l'abergement ; la hauteur du débouché d'un conduit de fumée
// se contrôle ici (NF DTU 24.1 P1 § 5.4.7, arrêté du 22 octobre 1969).

export const NATURES = {
  poele: { nom: "conduit de poêle ou d’insert", court: "Conduit de poêle", fumee: true, rond: true },
  chaudiere: { nom: "conduit de chaudière", court: "Conduit de chaudière", fumee: true, rond: true },
  cheminee: { nom: "souche de cheminée maçonnée", court: "Souche de cheminée", fumee: true, rond: false },
  vmc: { nom: "sortie de VMC", court: "Sortie de VMC", fumee: false, rond: true },
  ventilation: { nom: "ventilation de chute", court: "Ventilation de chute", fumee: false, rond: true },
  extracteur: { nom: "extracteur ou tourelle", court: "Extracteur", fumee: false, rond: true },
  crosse: { nom: "crosse de passage de câbles", court: "Crosse de câbles", fumee: false, rond: true },
};
export const COUVERTURES = {
  canal: "tuiles canal ou romanes",
  mecaniques: "tuiles mécaniques",
  plates: "ardoises ou tuiles plates",
  bac: "bac acier",
  terrasse: "toiture-terrasse (membrane)",
};
export const ABERGEMENTS = {
  zinc: "zinc façonné et soudé sur mesure",
  plomb: "plomb",
  kit: "embase d’étanchéité préfabriquée",
  platine: "platine pour bac acier",
  membrane: "relevé de membrane et collerette",
};
export const TRAVAUX = {
  creation: "création de la sortie",
  reprise: "reprise d’étanchéité",
  remplacement: "remplacement de l’abergement",
  controle: "contrôle seulement",
};
export const SORTIE_DEFAUT = {
  type: "sortie",
  nature: "poele",
  diametre: 150, // mm, diamètre extérieur du conduit
  largeur: 60, // cm, souche maçonnée
  profondeur: 40,
  couverture: "canal",
  abergement: "zinc",
  travaux: "creation",
  chapeau: true,
  pente: null, // % du pan, relevée sur place
  distanceFaitage: null, // m, à l'horizontale
  hauteurHorsToit: null, // m, débouché au-dessus du toit, mesuré côté amont
  acrotere: null, // m, toiture-terrasse
};

const nb = (v) => (v === null || v === undefined || v === "" ? null : Number(String(v).replace(",", ".")));

/** Dimension lisible : « Ø 150 mm » pour un conduit, « 60 × 40 cm » pour une souche. */
export function dimensionSortie(f) {
  const e = { ...SORTIE_DEFAUT, ...f };
  return NATURES[e.nature]?.rond ? "Ø " + e.diametre + " mm" : e.largeur + " × " + e.profondeur + " cm";
}

export function descriptionSortie(f) {
  const e = { ...SORTIE_DEFAUT, ...f };
  const n = NATURES[e.nature] || NATURES.poele;
  return n.court + " " + dimensionSortie(e) + ", " + lib(COUVERTURES, e.couverture);
}

/**
 * Hauteur demandée au débouché d'un conduit de fumée, au-dessus du toit à la
 * sortie. Toit en pente de 15° ou plus : 0,40 m au-dessus du faîtage quand il
 * est à moins de 8 m. Toiture-terrasse ou pente sous 15° : 1,20 m au-dessus du
 * point de sortie, et 1 m au-dessus d'un acrotère de plus de 20 cm.
 * Renvoie null quand il manque une mesure ou que la règle ne se tranche pas ici.
 */
export function debouche(f) {
  const e = { ...SORTIE_DEFAUT, ...f };
  if (!NATURES[e.nature]?.fumee) return null;
  const pente = nb(e.pente),
    d = nb(e.distanceFaitage),
    h = nb(e.hauteurHorsToit),
    acro = nb(e.acrotere);
  const plat = e.couverture === "terrasse" || (pente !== null && pente < 26.8); // 15° = 26,8 %
  let requis = null,
    regle = "";
  if (plat) {
    requis = Math.max(1.2, acro > 0.2 ? acro + 1 : 0);
    regle = acro > 0.2 ? "1 m au-dessus de l’acrotère" : "1,20 m au-dessus du point de sortie (pente sous 15°)";
  } else if (pente !== null && d !== null && d < 8) {
    requis = Math.round(((d * pente) / 100 + 0.4) * 100) / 100;
    regle = "0,40 m au-dessus du faîtage, à moins de 8 m";
  } else if (pente !== null && d !== null) {
    regle = "faîtage à 8 m ou plus : 0,40 m au-dessus de toute construction à moins de 8 m";
  }
  return { requis, regle, mesure: h, conforme: requis === null || h === null ? null : h >= requis - 1e-9 };
}

/** Points d'attention d'une sortie de toit. */
export function alertesSortie(f) {
  const e = { ...SORTIE_DEFAUT, ...f };
  const n = NATURES[e.nature] || NATURES.poele;
  const out = [];
  const d = debouche(e);
  if (d && d.requis !== null && d.mesure === null)
    out.push("Débouché : " + fr2(d.requis) + " m au moins hors toit (" + d.regle + "). Relever la hauteur sur place.");
  if (d && d.conforme === false)
    out.push(
      "Débouché trop bas : " + fr2(d.mesure) + " m hors toit, " + fr2(d.requis) + " m demandés (" + d.regle + "). Prévoir une rehausse.",
    );
  if (d && d.requis === null && d.regle) out.push("Débouché : " + d.regle + " (NF DTU 24.1 § 5.4.7).");
  if (n.fumee && e.nature !== "cheminee")
    out.push("Traversée de la charpente : écart au feu selon la plaque signalétique du conduit (distance de sécurité aux bois).");
  if (n.fumee && e.travaux === "creation")
    out.push("Sortie visible depuis la rue : déclaration préalable en mairie le plus souvent.");
  if (e.couverture === "terrasse" && e.abergement !== "membrane")
    out.push("Toiture-terrasse : l’étanchéité se fait par relevé de membrane et collerette, à faire valider par l’étancheur.");
  if (e.abergement === "zinc" && e.couverture === "bac")
    out.push("Sur bac acier, préférer une platine adaptée au profil des ondes.");
  return out;
}

// ---------- Synthèse d'une vue ----------

export function equipementsVue(plan, dateIso) {
  const lignes = [],
    fenetres = [],
    sorties = [];
  for (const m of plan.marks || []) {
    const t = m.equipement?.type;
    if (t === "ligne-de-vie" && m.kind === "line") lignes.push({ mark: m, q: quantitesLigne(m, plan.reference, dateIso) });
    if (t === "fenetre") fenetres.push({ mark: m, f: { ...FENETRE_DEFAUT, ...m.equipement } });
    if (t === "sortie") sorties.push({ mark: m, s: { ...SORTIE_DEFAUT, ...m.equipement } });
  }
  if (!lignes.length && !fenetres.length && !sorties.length) return null;
  return { lignes, fenetres, sorties, nomenclature: nomenclature(lignes, fenetres, sorties) };
}

/**
 * Nomenclature regroupée : une ligne par article, prête à chiffrer. Les
 * désignations reprennent celles du catalogue de l'atelier.
 */
export function nomenclature(lignes, fenetres, sorties = []) {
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
    ajouter("Fourniture de fenêtre de toit", "u", 1, "materiel", lib(OUVERTURES, f.ouverture) + ", " + lib(COMMANDES, f.commande) + ", " + taille);
    ajouter("Raccord d’étanchéité", "u", 1, "materiel", lib(RACCORDS, f.raccord) + ", " + f.taille);
    if (f.interieur)
      ajouter("Store intérieur de fenêtre de toit", "u", 1, "materiel", lib(INTERIEURS, f.interieur) + " " + lib(COMMANDES, f.interieurCommande) + ", " + f.taille);
    if (f.exterieur === "volet")
      ajouter("Volet roulant de fenêtre de toit", "u", 1, "materiel", lib(COMMANDES, f.exterieurCommande) + ", " + f.taille);
    if (f.exterieur === "paresoleil")
      ajouter("Store extérieur pare-soleil", "u", 1, "materiel", lib(COMMANDES, f.exterieurCommande) + ", " + f.taille);
    if (f.interieur || f.exterieur) ajouter("Pose de store ou de volet", "u", (f.interieur ? 1 : 0) + (f.exterieur ? 1 : 0), "main_oeuvre");
  }
  for (const { s } of sorties) {
    const n = NATURES[s.nature] || NATURES.poele;
    const detail = n.court + ", " + dimensionSortie(s) + ", " + lib(COUVERTURES, s.couverture);
    if (s.travaux === "controle") continue;
    ajouter(
      { creation: "Création de sortie de toit", reprise: "Reprise d’étanchéité de sortie de toit", remplacement: "Remplacement d’abergement de sortie de toit" }[s.travaux],
      "u",
      1,
      "main_oeuvre",
      detail,
    );
    if (s.travaux !== "reprise" || s.abergement !== "membrane")
      ajouter(n.rond ? "Abergement de conduit" : "Abergement de souche de cheminée", "u", 1, "materiel", lib(ABERGEMENTS, s.abergement) + ", " + dimensionSortie(s));
    if (n.fumee && n.rond) ajouter("Collet de solin", "u", 1, "materiel", dimensionSortie(s));
    if (s.chapeau && n.fumee) ajouter(n.rond ? "Chapeau pare-pluie" : "Chapeau de cheminée", "u", 1, "materiel", dimensionSortie(s));
    const d = debouche(s);
    if (d && d.conforme === false) ajouter("Rehausse de conduit", "u", 1, "materiel", fr2(d.requis - d.mesure) + " m à ajouter, " + dimensionSortie(s));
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
