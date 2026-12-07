// Rôles de la dictée.
//
// Une phrase dictée ne sert que si elle devient une donnée : une ligne
// chiffrée, un champ de fiche, un constat rattaché à un repère. Ce module
// range une phrase libre dans les champs prévus et annonce ce qui sera rempli
// avant que l'utilisateur valide — le micro n'écrit jamais en vrac.

const sansAccent = (mot) =>
  mot
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

const CHAMPS = {
  observations: ["constat", "constats", "observation", "observations", "etat des lieux"],
  travaux: ["travaux", "travail", "intervention", "interventions", "realise", "realises"],
  reserves: [
    "reserve",
    "reserves",
    "point a reprendre",
    "points a reprendre",
    "a reprendre",
  ],
  suite: [
    "suite",
    "conseil",
    "conseils",
    "recommandation",
    "recommandations",
    "a prevoir",
    "prochaine visite",
  ],
};

export const LIBELLES = {
  observations: "Constats",
  travaux: "Travaux réalisés",
  reserves: "Réserves",
  suite: "Conseils et suite",
};

const parMot = Object.entries(CHAMPS).flatMap(([champ, mots]) =>
  mots.map((mot) => [mot, champ]),
);
const MOTS = new Map(parMot);

const MOTIF = new RegExp(
  "\\b(" +
    parMot
      .map(([mot]) => mot.replace(/ /g, "\\s+"))
      .sort((a, b) => b.length - a.length)
      .join("|") +
    ")\\b\\s*:?\\s*",
  "gi",
);

// Même nombre de caractères que l'original : les positions trouvées dans la
// version sans accent peuvent donc découper le texte accentué.
const aplatir = (texte) =>
  Array.from(texte)
    .map((c) => c.normalize("NFD").replace(/[\u0300-\u036f]/g, "") || c)
    .join("");

const nettoyer = (texte) =>
  texte
    .replace(/^[\s:,.;–—-]+/, "")
    .replace(/[\s,;–—-]+$/, "")
    .replace(/\s+/g, " ")
    .trim();

/**
 * Répartit un compte rendu dicté entre les champs du rapport.
 * Les mots-clés (« constat », « travaux », « réserve », « suite ») ouvrent un
 * champ ; ce qui précède le premier mot-clé reste un constat.
 */
export function repartirCompteRendu(texte = "") {
  const clair = String(texte).replace(/\s+/g, " ").trim();
  const champs = {};
  if (!clair) return { champs, mots: [] };

  const reperes = [];
  const cible = aplatir(clair);
  MOTIF.lastIndex = 0;
  let m;
  while ((m = MOTIF.exec(cible))) {
    if (!m[0].trim()) break;
    reperes.push({
      champ: MOTS.get(sansAccent(m[1])),
      debut: m.index,
      fin: MOTIF.lastIndex,
    });
  }

  const ajouter = (champ, valeur) => {
    const propre = nettoyer(valeur);
    if (!propre) return;
    champs[champ] = champs[champ] ? champs[champ] + "\n" + propre : propre;
  };

  if (!reperes.length) {
    ajouter("observations", clair);
    return { champs, mots: [] };
  }
  ajouter("observations", clair.slice(0, reperes[0].debut));
  reperes.forEach((repere, i) => {
    const fin = i + 1 < reperes.length ? reperes[i + 1].debut : clair.length;
    ajouter(repere.champ, clair.slice(repere.fin, fin));
  });
  return { champs, mots: reperes.map((r) => r.champ) };
}

/** Ce que la dictée va remplir, annoncé avant validation. */
export function resumeCompteRendu(resultat) {
  const cles = Object.keys(resultat?.champs || {});
  if (!cles.length) return "Rien à ranger pour l'instant.";
  return "Remplira : " + cles.map((c) => LIBELLES[c] || c).join(", ") + ".";
}

/** Ce que la dictée va ajouter au devis, annoncé avant validation. */
export function resumeLignes(lignes = []) {
  if (!lignes.length) return "Aucune ligne reconnue.";
  const detail = lignes
    .slice(0, 2)
    .map((l) => `${l.designation} (${l.quantite} ${l.unite})`)
    .join(", ");
  const reste = lignes.length > 2 ? ` et ${lignes.length - 2} autre(s)` : "";
  return `${lignes.length} ligne${lignes.length > 1 ? "s" : ""} : ${detail}${reste}.`;
}

/** Ce que la dictée va remplir dans la fiche client. */
export function resumeClient(champs = {}) {
  const noms = {
    nom: "nom",
    telephone: "téléphone",
    email: "e-mail",
    adresse: "adresse",
    codePostal: "code postal",
    ville: "ville",
    siret: "SIRET",
    notes: "notes",
  };
  const cles = Object.keys(champs).filter((c) => champs[c]);
  if (!cles.length) return "Aucun champ reconnu.";
  return "Remplira : " + cles.map((c) => noms[c] || c).join(", ") + ".";
}
