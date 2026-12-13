import assert from "node:assert/strict";
import test from "node:test";
import { build } from "esbuild";

const bundle = await build({
  stdin: {
    contents:
      'export * from "./src/verrou.js"; export { prixOuvrage } from "./src/prix.js";',
    resolveDir: process.cwd(),
    loader: "js",
  },
  bundle: true,
  format: "esm",
  write: false,
  platform: "node",
});
const { validerVue, deverrouillerVue, empreinteVue, vueImprimee, derniereVersion, versionEnRetard, prixOuvrage } =
  await import(
    "data:text/javascript;base64," +
      Buffer.from(bundle.outputFiles[0].text).toString("base64")
  );

const vue = () => ({
  id: "v1",
  nom: "Toiture principale",
  title: "Vue aérienne",
  source: "IGN",
  notes: "Faîtage descellé",
  reference: { p1: { x: 0, y: 0 }, p2: { x: 100, y: 0 }, metres: 12 },
  marks: [
    {
      id: "m1",
      number: 1,
      kind: "line",
      label: "Faîtière",
      points: [
        { x: 0, y: 0 },
        { x: 10, y: 0 },
      ],
      prix: { fournitureHT: 20, mainOeuvreHT: 15, achatHT: 12 },
    },
  ],
  photos: [{ id: "p1", image: "data:image/webp;base64,aaa", markId: "m1" }],
});

test("Valider fige repères, mesures, prix et notes", () => {
  const v = validerVue(vue(), "2026-12-07T10:00:00.000Z");
  assert.ok(v.validee.empreinte);
  assert.equal(v.versions.length, 1);
  assert.equal(v.versions[0].marks[0].prix.mainOeuvreHT, 15);
  assert.equal(v.versions[0].notes, "Faîtage descellé");
  assert.equal(v.versions[0].photos, undefined);
});

test("Une correction change l'empreinte, pas les versions passées", () => {
  const validee = validerVue(vue(), "2026-12-07T10:00:00.000Z");
  const corrigee = deverrouillerVue(validee);
  corrigee.marks[0].prix.mainOeuvreHT = 45;
  assert.notEqual(empreinteVue(corrigee), validee.validee.empreinte);
  assert.equal(validee.versions[0].marks[0].prix.mainOeuvreHT, 15);
});

test("Le client ne reçoit que la dernière version validée", () => {
  const premiere = validerVue(vue(), "2026-12-07T10:00:00.000Z");
  const corrigee = deverrouillerVue(premiere);
  corrigee.marks[0].prix.mainOeuvreHT = 45;
  corrigee.notes = "Faîtage descellé et solin à revoir";
  const seconde = validerVue(corrigee, "2026-12-08T09:00:00.000Z");
  const imprimable = vueImprimee(seconde);
  assert.equal(imprimable.notes, "Faîtage descellé et solin à revoir");
  assert.equal(imprimable.marks[0].prix.mainOeuvreHT, 45);
  assert.equal(seconde.versions.length, 2);
  // Les photos restent celles de la vue, même figée.
  assert.equal(imprimable.photos.length, 1);
});

test("Déverrouiller garde les versions et lève seulement le verrou", () => {
  const validee = validerVue(vue(), "2026-12-07T10:00:00.000Z");
  const ouverte = deverrouillerVue(validee);
  assert.equal(ouverte.validee, null);
  assert.equal(ouverte.versions.length, 1);
  assert.equal(derniereVersion(ouverte).notes, "Faîtage descellé");
});

test("Une vue validée non retouchée n'est pas en retard", () => {
  const validee = validerVue(vue(), "2026-12-07T10:00:00.000Z");
  assert.equal(versionEnRetard(validee), false);
  validee.marks[0].number = 2;
  assert.equal(versionEnRetard(validee), true);
});

test("Un repère sans prix d'une vue validée ne casse pas le rapport", () => {
  const sansPrix = vue();
  delete sansPrix.marks[0].prix;
  const imprimee = vueImprimee(validerVue(sansPrix, "2026-12-13T09:30"));
  assert.equal(imprimee.marks[0].prix, null);
  assert.equal(prixOuvrage(imprimee.marks[0], { points: [{ x: 0, y: 0 }, { x: 100, y: 0 }], metres: 12 }), null);
});
