// Un prix de couverture se lit en deux parts : ce qui est fourni (tuiles,
// zinc, fixations) et ce qui est posé (le travail d'Olimpio). Séparer les deux
// permet de chiffrer juste quand le client fournit le matériel, et de suivre la
// marge réelle sur la fourniture — la main-d'œuvre, elle, est son salaire.
import { repriseQuantite } from "./roof-measure";
import { totalLigneHT } from "./voltis/types";

const arrondi = (v) => Math.round((v + Number.EPSILON) * 100) / 100;
const nombre = (v) => {
  if (v === "" || v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

/**
 * Parts d'une ligne, en euros HT par unité.
 * Une ligne ancienne (ou venue du catalogue) n'a pas encore de parts : son
 * type décide alors — un matériau est de la fourniture, le reste est du temps.
 */
export function partsLigne(ligne) {
  const prix = nombre(ligne.prixUnitaireHT) ?? 0;
  if (ligne.fournitureClient)
    return { fourniture: 0, mainOeuvre: prix, achat: 0, client: true };
  const fourniture = nombre(ligne.fournitureHT);
  const mainOeuvre = nombre(ligne.mainOeuvreHT);
  if (fourniture !== null || mainOeuvre !== null)
    return {
      fourniture: fourniture ?? 0,
      mainOeuvre: mainOeuvre ?? 0,
      achat: nombre(ligne.achatHT) ?? 0,
      client: false,
    };
  const deduite = ligne.type === "materiel" ? prix : 0;
  return {
    fourniture: deduite,
    mainOeuvre: arrondi(prix - deduite),
    achat: nombre(ligne.achatHT) ?? 0,
    client: false,
  };
}

/**
 * Ligne réécrite depuis ses deux parts. Le prix unitaire reste la somme des
 * deux, pour que les totaux, le PDF et l'export électronique ne changent pas.
 * Deux champs vidés valent « prix à renseigner » : la validation le signale.
 */
export function avecParts(ligne, parts) {
  const client = Boolean(parts.fournitureClient ?? parts.client);
  const vide = parts.fournitureHT === "" && parts.mainOeuvreHT === "";
  // La fourniture et son achat restent mémorisés quand le client fournit : on
  // les décoche d'un coup et elles reviennent telles quelles. Elles ne sont
  // simplement plus facturées, ni comptées comme un achat de l'atelier.
  const fourniture = nombre(parts.fournitureHT) ?? 0;
  const mainOeuvre = nombre(parts.mainOeuvreHT) ?? 0;
  const achat = nombre(parts.achatHT) ?? 0;
  // Une ligne dont le client fournit le matériel ne se facture plus que par la
  // main-d'œuvre : sans prix de pose, elle reste « à renseigner » au lieu de
  // tomber silencieusement à 0 €.
  const poseManquante = client && parts.mainOeuvreHT === "";
  return {
    ...ligne,
    fournitureHT: fourniture,
    mainOeuvreHT: poseManquante ? "" : mainOeuvre,
    achatHT: achat,
    fournitureClient: client,
    prixUnitaireHT:
      (vide && !client) || poseManquante
        ? ""
        : arrondi(client ? mainOeuvre : fourniture + mainOeuvre),
  };
}

/**
 * Parts réellement facturées d'une ligne : la remise s'applique aux deux parts,
 * pas à l'achat. Fourniture + main-d'œuvre redonnent le total HT de la ligne.
 */
export function partsFacturees(ligne) {
  const parts = partsLigne(ligne);
  const quantite = Number(ligne.quantite) || 0;
  const facteur = 1 - (Number(ligne.remisePourcent) || 0) / 100;
  const fourniture = arrondi(parts.fourniture * quantite * facteur);
  const mainOeuvre = arrondi(parts.mainOeuvre * quantite * facteur);
  return {
    fourniture,
    mainOeuvre,
    achat: arrondi(parts.achat * quantite),
    vente: arrondi(fourniture + mainOeuvre),
  };
}

/** Marge d'une ligne : le prix vendu moins l'achat de la fourniture. */
export function margeLigne(ligne) {
  const { achat } = partsLigne(ligne);
  const vente = totalLigneHT(ligne);
  const quantite = Number(ligne.quantite) || 0;
  const cout = arrondi(achat * quantite);
  const marge = arrondi(vente - cout);
  return { vente, cout, marge, taux: vente > 0 ? marge / vente : null };
}

/** Totaux d'un document : ventes, achats de fourniture et marge. */
export function totauxPrix(lignes = []) {
  const total = { vente: 0, cout: 0, marge: 0 };
  for (const ligne of lignes) {
    const m = margeLigne(ligne);
    total.vente = arrondi(total.vente + m.vente);
    total.cout = arrondi(total.cout + m.cout);
    total.marge = arrondi(total.marge + m.marge);
  }
  total.taux = total.vente > 0 ? total.marge / total.vente : null;
  return total;
}

/** Clé de regroupement d'un récapitulatif : même libellé, même ouvrage. */
export function cleOuvrage(label) {
  return String(label || "")
    .trim()
    .toLowerCase();
}

/** Parts d'un ouvrage repéré sur un plan, en euros HT par unité. */
export function partsOuvrage(prix) {
  // Une vue validée fige « prix: null » pour un repère non chiffré.
  prix = prix || {};
  const fourniture = nombre(prix.fournitureHT) ?? 0;
  const mainOeuvre = nombre(prix.mainOeuvreHT) ?? 0;
  const achat = nombre(prix.achatHT) ?? 0;
  const client = Boolean(prix.fournitureClient);
  return client
    ? { fourniture: 0, mainOeuvre, achat: 0, client }
    : { fourniture, mainOeuvre, achat, client };
}

function prixRenseigne(prix) {
  prix = prix || {};
  return ["fournitureHT", "mainOeuvreHT", "achatHT"].some(
    (k) => nombre(prix[k]) !== null && prix[k] !== "",
  );
}

/**
 * Prix d'un ouvrage repéré : la quantité mesurée multiplie les deux parts.
 * Rend null quand l'ouvrage n'a pas de prix ou pas de mesure exploitable.
 */
export function prixOuvrage(mark, reference) {
  if (!mark || !prixRenseigne(mark.prix)) return null;
  const quantite = repriseQuantite(mark, reference);
  if (!quantite) return null;
  const parts = partsOuvrage(mark.prix);
  const fourniture = arrondi(parts.fourniture * quantite.quantite);
  const mainOeuvre = arrondi(parts.mainOeuvre * quantite.quantite);
  const achat = arrondi(parts.achat * quantite.quantite);
  const total = arrondi(fourniture + mainOeuvre);
  return {
    unite: quantite.unite,
    quantite: quantite.quantite,
    fourniture,
    mainOeuvre,
    achat,
    total,
    marge: arrondi(total - achat),
    taux: total > 0 ? (total - achat) / total : null,
  };
}

/**
 * Récapitulatif chiffré du plan : un ouvrage par libellé, avec les repères qui
 * partagent ce libellé comptés ensemble.
 */
/**
 * Bilan d'un chantier : les repères du plan et les lignes de devis réunis.
 * Un repère déjà repris au devis n'est compté qu'une fois — sa ligne porte le
 * prix — pour que le total ne double pas la même prestation.
 */
export function margeChantier(reports = [], docs = [], jobId) {
  const bilan = {
    releves: { fourniture: 0, mainOeuvre: 0, achat: 0, total: 0, marge: 0, ouvrages: 0 },
    devis: { fourniture: 0, mainOeuvre: 0, achat: 0, total: 0, marge: 0, lignes: 0, documents: 0 },
    total: { fourniture: 0, mainOeuvre: 0, achat: 0, total: 0, marge: 0 },
    dejaChiffres: 0,
  };
  const devis = (docs || []).filter(
    (d) => d.jobId === jobId && d.kind === "devis" && d.statut !== "refuse",
  );
  const repris = new Set();
  for (const doc of devis)
    for (const ligne of doc.lignes || [])
      if (ligne.origine?.markId) repris.add(ligne.origine.markId);

  for (const rapport of reports || []) {
    if (rapport.jobId !== jobId) continue;
    for (const vue of rapport.views || []) {
      for (const marque of vue.marks || []) {
        if (repris.has(marque.id)) {
          bilan.dejaChiffres += 1;
          continue;
        }
        const prix = prixOuvrage(marque, vue.reference);
        if (!prix) continue;
        bilan.releves.fourniture = arrondi(bilan.releves.fourniture + prix.fourniture);
        bilan.releves.mainOeuvre = arrondi(bilan.releves.mainOeuvre + prix.mainOeuvre);
        bilan.releves.achat = arrondi(bilan.releves.achat + prix.achat);
        bilan.releves.total = arrondi(bilan.releves.total + prix.total);
        bilan.releves.marge = arrondi(bilan.releves.marge + prix.marge);
        bilan.releves.ouvrages += 1;
      }
    }
  }

  bilan.devis.documents = devis.length;
  for (const doc of devis)
    for (const ligne of doc.lignes || []) {
      const parts = partsFacturees(ligne);
      bilan.devis.fourniture = arrondi(bilan.devis.fourniture + parts.fourniture);
      bilan.devis.mainOeuvre = arrondi(bilan.devis.mainOeuvre + parts.mainOeuvre);
      bilan.devis.achat = arrondi(bilan.devis.achat + parts.achat);
      bilan.devis.total = arrondi(bilan.devis.total + parts.vente);
      bilan.devis.lignes += 1;
    }
  bilan.devis.marge = arrondi(bilan.devis.total - bilan.devis.achat);

  for (const cle of ["fourniture", "mainOeuvre", "achat", "total", "marge"])
    bilan.total[cle] = arrondi(bilan.releves[cle] + bilan.devis[cle]);
  bilan.total.taux = bilan.total.total > 0 ? bilan.total.marge / bilan.total.total : null;
  return bilan;
}

export function recapPrix(marks, reference) {
  const groupes = new Map();
  const total = { fourniture: 0, mainOeuvre: 0, achat: 0, total: 0, marge: 0 };
  let chiffres = 0;
  for (const mark of marks || []) {
    const cle = cleOuvrage(mark.label);
    const groupe = groupes.get(cle) || {
      label: String(mark.label || "").trim(),
      nombre: 0,
      fourniture: 0,
      mainOeuvre: 0,
      achat: 0,
      total: 0,
      marge: 0,
      chiffres: 0,
      unites: new Set(),
    };
    groupe.nombre += 1;
    const prix = prixOuvrage(mark, reference);
    if (prix) {
      groupe.fourniture = arrondi(groupe.fourniture + prix.fourniture);
      groupe.mainOeuvre = arrondi(groupe.mainOeuvre + prix.mainOeuvre);
      groupe.achat = arrondi(groupe.achat + prix.achat);
      groupe.total = arrondi(groupe.total + prix.total);
      groupe.marge = arrondi(groupe.marge + prix.marge);
      groupe.chiffres += 1;
      groupe.unites.add(prix.unite);
      chiffres += 1;
      total.fourniture = arrondi(total.fourniture + prix.fourniture);
      total.mainOeuvre = arrondi(total.mainOeuvre + prix.mainOeuvre);
      total.achat = arrondi(total.achat + prix.achat);
      total.total = arrondi(total.total + prix.total);
      total.marge = arrondi(total.marge + prix.marge);
    }
    groupes.set(cle, groupe);
  }
  total.taux = total.total > 0 ? total.marge / total.total : null;
  return {
    groupes: [...groupes.values()].map((g) => ({
      ...g,
      unites: [...g.unites],
    })),
    total,
    chiffres,
  };
}
