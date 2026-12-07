import assert from "node:assert/strict";
import test from "node:test";
import { build } from "esbuild";

const bundle = await build({
  stdin: {
    contents: 'export * from "./src/dictee.js";',
    resolveDir: process.cwd(),
    loader: "js",
  },
  bundle: true,
  format: "esm",
  write: false,
  platform: "node",
});
const mod = await import(
  "data:text/javascript;base64," +
    Buffer.from(bundle.outputFiles[0].text).toString("base64")
);

const { repartirCompteRendu, resumeClient, resumeCompteRendu, resumeLignes } =
  mod;

test("Une phrase sans mot-clé reste un constat", () => {
  const r = repartirCompteRendu("Tuiles cassées au faîtage.");
  assert.deepEqual(r.champs, { observations: "Tuiles cassées au faîtage." });
  assert.match(resumeCompteRendu(r), /Constats/);
});

test("Les mots-clés répartissent la phrase entre les champs", () => {
  const r = repartirCompteRendu(
    "Constat : faîtage descellé. Travaux : trois faîtières reposées. Réserve : solin à revoir. Suite : contrôle au printemps.",
  );
  assert.equal(r.champs.observations, "faîtage descellé.");
  assert.equal(r.champs.travaux, "trois faîtières reposées.");
  assert.equal(r.champs.reserves, "solin à revoir.");
  assert.equal(r.champs.suite, "contrôle au printemps.");
  assert.deepEqual(r.mots, ["observations", "travaux", "reserves", "suite"]);
});

test("Le texte avant le premier mot-clé complète les constats", () => {
  const r = repartirCompteRendu(
    "Toiture très encrassée. Travaux : nettoyage complet.",
  );
  assert.equal(r.champs.observations, "Toiture très encrassée.");
  assert.equal(r.champs.travaux, "nettoyage complet.");
});

test("Deux phrases du même champ sont gardées sur deux lignes", () => {
  const r = repartirCompteRendu(
    "Réserve : solin fissuré. Observation : mousse abondante. Réserve : gouttière à revisser.",
  );
  assert.equal(r.champs.reserves, "solin fissuré.\ngouttière à revisser.");
  assert.equal(r.champs.observations, "mousse abondante.");
});

test("Les accents de la dictée ne cachent pas un mot-clé", () => {
  const r = repartirCompteRendu("Réserve : tuile manquante.");
  assert.equal(r.champs.reserves, "tuile manquante.");
  assert.equal(r.champs.observations, undefined);
});

test("Un texte vide ne remplit rien", () => {
  assert.deepEqual(repartirCompteRendu("   ").champs, {});
  assert.match(resumeCompteRendu(repartirCompteRendu("")), /Rien à ranger/);
});

test("Le résumé d'un devis annonce les lignes et les quantités", () => {
  const lignes = [
    { designation: "Gouttière zinc", quantite: 8, unite: "m" },
    { designation: "Descente EP", quantite: 2, unite: "u" },
    { designation: "Crochets", quantite: 12, unite: "u" },
  ];
  assert.equal(
    resumeLignes(lignes),
    "3 lignes : Gouttière zinc (8 m), Descente EP (2 u) et 1 autre(s).",
  );
  assert.match(resumeLignes([]), /Aucune ligne/);
});

test("Le résumé client nomme les champs reconnus", () => {
  assert.equal(
    resumeClient({ nom: "Camille Rivière", ville: "Montbrison", email: "" }),
    "Remplira : nom, ville.",
  );
  assert.match(resumeClient({}), /Aucun champ/);
});
