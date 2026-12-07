import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
// Les modules de l'app sont assemblés par esbuild comme dans build.mjs : les
// imports sans extension et les fichiers .ts de Voltis se résolvent pareil.
const code = await build({
  stdin: {
    contents: "export * from './src/prix';",
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: "esm",
});
const {
  avecParts,
  cleOuvrage,
  margeLigne,
  partsLigne,
  prixOuvrage,
  recapPrix,
  totauxPrix,
} = await import(
  "data:text/javascript;base64," +
    Buffer.from(code.outputFiles[0].contents).toString("base64")
);

const ligne = (champs = {}) => ({
  id: "l1",
  type: "main_oeuvre",
  designation: "Reprise de faîtage",
  unite: "ml",
  quantite: 10,
  prixUnitaireHT: 40,
  remisePourcent: 0,
  ...champs,
});

test("Une ligne ancienne se lit selon son type", () => {
  assert.deepEqual(partsLigne(ligne({ prixUnitaireHT: 30 })), {
    fourniture: 0,
    mainOeuvre: 30,
    achat: 0,
    client: false,
  });
  assert.deepEqual(
    partsLigne(ligne({ type: "materiel", prixUnitaireHT: 12.5 })),
    { fourniture: 12.5, mainOeuvre: 0, achat: 0, client: false },
  );
});

test("Les deux parts écrites font le prix unitaire", () => {
  const l = avecParts(ligne({ prixUnitaireHT: "" }), {
    fournitureHT: 12,
    mainOeuvreHT: 28,
    achatHT: 9,
  });
  assert.equal(l.fournitureHT, 12);
  assert.equal(l.mainOeuvreHT, 28);
  assert.equal(l.prixUnitaireHT, 40);
  assert.equal(l.fournitureClient, false);
  assert.equal(l.achatHT, 9);
});

test("Une fourniture fournie par le client ne coûte rien et ne se facture pas", () => {
  const l = avecParts(ligne({ prixUnitaireHT: "" }), {
    fournitureHT: 12,
    mainOeuvreHT: 28,
    achatHT: 9,
    fournitureClient: true,
  });
  // La fourniture et son achat restent en mémoire pour le décochage…
  assert.equal(l.fournitureHT, 12);
  assert.equal(l.achatHT, 9);
  // …mais seule la pose est facturée, et rien n'est acheté par l'atelier.
  assert.equal(l.prixUnitaireHT, 28);
  assert.deepEqual(partsLigne(l), {
    fourniture: 0,
    mainOeuvre: 28,
    achat: 0,
    client: true,
  });
  assert.equal(margeLigne(l).cout, 0);
});

test("Fourniture client sans prix de pose : la ligne demande le tarif", () => {
  const l = avecParts(ligne({ prixUnitaireHT: "" }), {
    fournitureHT: 22,
    mainOeuvreHT: "",
    achatHT: 12,
    fournitureClient: true,
  });
  assert.equal(l.prixUnitaireHT, "");
  assert.equal(l.mainOeuvreHT, "");
  assert.equal(l.fournitureHT, 22);
  assert.equal(l.achatHT, 12);
  assert.equal(margeLigne(l).vente, 0);
});

test("Décocher la fourniture client rend la ligne entière", () => {
  const clientFornit = avecParts(ligne({ prixUnitaireHT: "" }), {
    fournitureHT: 22,
    mainOeuvreHT: 30,
    achatHT: 12,
    fournitureClient: true,
  });
  const retour = avecParts(clientFornit, {
    fournitureHT: clientFornit.fournitureHT,
    mainOeuvreHT: clientFornit.mainOeuvreHT,
    achatHT: clientFornit.achatHT,
    fournitureClient: false,
  });
  assert.equal(retour.prixUnitaireHT, 52);
  assert.equal(retour.fournitureClient, false);
  assert.deepEqual(partsLigne(retour), {
    fourniture: 22,
    mainOeuvre: 30,
    achat: 12,
    client: false,
  });
});

test("Deux champs vidés valent prix à renseigner", () => {
  const l = avecParts(ligne(), { fournitureHT: "", mainOeuvreHT: "" });
  assert.equal(l.prixUnitaireHT, "");
});


test("La marge déduit l'achat de la fourniture, jamais la main-d'œuvre", () => {
  const l = avecParts(ligne(), {
    fournitureHT: 12,
    mainOeuvreHT: 28,
    achatHT: 9,
  });
  const m = margeLigne(l);
  assert.equal(m.vente, 400);
  assert.equal(m.cout, 90);
  assert.equal(m.marge, 310);
  assert.equal(m.taux, 0.775);
});

test("La marge tient compte de la remise accordée", () => {
  const l = avecParts(ligne({ remisePourcent: 10 }), {
    fournitureHT: 12,
    mainOeuvreHT: 28,
    achatHT: 9,
  });
  const m = margeLigne(l);
  assert.equal(m.vente, 360);
  assert.equal(m.marge, 270);
});

test("Les totaux d'un document additionnent ventes, achats et marge", () => {
  const a = avecParts(ligne(), {
    fournitureHT: 10,
    mainOeuvreHT: 30,
    achatHT: 6,
  });
  const b = avecParts(ligne({ quantite: 2, type: "materiel" }), {
    fournitureHT: 5,
    mainOeuvreHT: 0,
    achatHT: 3,
  });
  const t = totauxPrix([a, b]);
  assert.equal(t.vente, 410);
  assert.equal(t.cout, 66);
  assert.equal(t.marge, 344);
  assert.ok(Math.abs(t.taux - 344 / 410) < 1e-9);
});

test("Un ouvrage repéré se chiffre avec la quantité mesurée", () => {
  // Deux points distants de 100 px pour 10 m : 1 m = 10 px.
  const reference = {
    points: [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
    ],
    metres: 10,
  };
  const mark = {
    id: "m1",
    number: 1,
    kind: "line",
    label: "Gouttière",
    points: [
      { x: 0, y: 0 },
      { x: 200, y: 0 },
    ],
    prix: { fournitureHT: 15, mainOeuvreHT: 25, achatHT: 11 },
  };
  const prix = prixOuvrage(mark, reference);
  assert.equal(prix.quantite, 20);
  assert.equal(prix.unite, "ml");
  assert.equal(prix.total, 800);
  assert.equal(prix.achat, 220);
  assert.equal(prix.marge, 580);
});

test("Sans prix ou sans mesure, l'ouvrage ne s'invente pas", () => {
  const mark = {
    id: "m1",
    kind: "point",
    label: "Descente",
    points: [{ x: 10, y: 10 }],
  };
  assert.equal(prixOuvrage(mark, null), null);
  assert.equal(
    prixOuvrage({ ...mark, prix: { mainOeuvreHT: 90 } }, null).total,
    90,
  );
});

test("Le récapitulatif regroupe les repères qui portent le même libellé", () => {
  const reference = {
    points: [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
    ],
    metres: 10,
  };
  const translucide = (id, x) => ({
    id,
    number: 1,
    kind: "point",
    label: "Translucide",
    points: [{ x, y: 0 }],
    prix: { fournitureHT: 120, mainOeuvreHT: 80, achatHT: 95 },
  });
  const other = {
    id: "m9",
    number: 9,
    kind: "point",
    label: "Descente EP",
    points: [{ x: 50, y: 50 }],
    prix: { mainOeuvreHT: 60 },
  };
  const recap = recapPrix(
    [translucide("a", 10), translucide("b", 20), other],
    reference,
  );
  assert.equal(recap.chiffres, 3);
  assert.deepEqual(
    recap.groupes.map((g) => g.nombre),
    [2, 1],
  );
  assert.equal(recap.groupes[0].total, 400);
  assert.equal(recap.groupes[0].unites[0], "u");
  assert.equal(recap.total.total, 460);
  assert.equal(recap.total.achat, 190);
  assert.equal(recap.total.marge, 270);
});

test("La clé d'ouvrage ignore casse et espaces", () => {
  assert.equal(cleOuvrage("  Descente EP "), "descente ep");
});
