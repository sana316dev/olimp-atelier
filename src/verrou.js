// Vue validée : un relevé remis au client ne bouge plus.
//
// Une correction ne réécrit pas l'histoire : elle crée une version datée et
// c'est la dernière version validée qui part au client. Ce qui est figé :
// les repères, les mesures, les prix et les notes. Les photos restent liées à
// la vue — elles ne changent pas le chiffrage.

const empreinteTexte = (texte) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < texte.length; i++) {
    h ^= texte.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
};

// Seul le contenu qui fait foi est conservé : une légende de photo ou l'ordre
// d'un onglet ne crée pas une nouvelle version.
const contenuFige = (vue) => ({
  nom: vue.nom || "",
  title: vue.title || "",
  source: vue.source || "",
  notes: vue.notes || "",
  reference: vue.reference || null,
  marks: (vue.marks || []).map((m) => ({
    id: m.id,
    number: m.number,
    kind: m.kind,
    label: m.label,
    points: m.points,
    pente: m.pente ?? null,
    prix: m.prix || null,
  })),
});

export function empreinteVue(vue) {
  return empreinteTexte(JSON.stringify(contenuFige(vue)));
}

// Date locale : une validation faite le 7 décembre ne doit pas s'afficher la
// veille parce que le serveur est en UTC.
const maintenant = () => {
  const d = new Date(),
    deux = (n) => String(n).padStart(2, "0");
  return (
    d.getFullYear() +
    "-" +
    deux(d.getMonth() + 1) +
    "-" +
    deux(d.getDate()) +
    "T" +
    deux(d.getHours()) +
    ":" +
    deux(d.getMinutes())
  );
};

export function validerVue(vue, le = maintenant()) {
  const contenu = contenuFige(vue);
  // Copie indépendante : retoucher la vue après validation ne doit pas
  // modifier la version déjà remise au client.
  const fige = JSON.parse(JSON.stringify({ le, ...contenu }));
  return {
    ...vue,
    validee: { le, empreinte: empreinteTexte(JSON.stringify(contenu)) },
    versions: [...(vue.versions || []), fige],
  };
}

export function deverrouillerVue(vue) {
  return { ...vue, validee: null };
}

export function derniereVersion(vue) {
  const versions = vue?.versions || [];
  return versions.length ? versions[versions.length - 1] : null;
}

// Ce qui part au client : la dernière version validée, photos actuelles.
export function vueImprimee(vue) {
  const derniere = derniereVersion(vue);
  return derniere ? { ...vue, ...derniere } : vue;
}

// Une vue retouchée après validation reste affichable : la différence se voit
// dans le bilan, pas dans le PDF remis au client.
export function versionEnRetard(vue) {
  return Boolean(vue?.validee) && vue.validee.empreinte !== empreinteVue(vue);
}
