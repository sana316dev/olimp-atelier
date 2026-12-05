import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
const modules = await build({
  stdin: {
    contents: `export * from './src/model'; export * from './src/billing';export * from './src/merge';export * from './src/voltis/facturx';`,
    resolveDir: process.cwd(),
  },
  write: false,
  format: "esm",
  bundle: true,
  minify: false,
  loader: { ".webp": "empty", ".png": "empty" },
});
const {
  blank,
  demo,
  mergeRecords,
  preserveLedger,
  preserveSignatures,
  invoiceFrom,
  creditFrom,
  checkBilling,
  lastNumber,
  parseLines,
  parseClient,
  totauxDocument,
  taxValues,
  genererXmlFacturX,
} = await import(
  "data:text/javascript;base64," +
    Buffer.from(modules.outputFiles[0].contents).toString("base64")
);
test("Les dossiers privés démarrent vides avec quarante-cinq tarifs à renseigner", () => {
  const d = blank();
  // Seize articles de couverture, vingt de lignes de vie, fenêtres de toit, stores et volets, neuf de sorties de toit.
  assert.equal(d.catalog.length, 45);
  assert.ok(d.catalog.every((i) => i.prixUnitaireHT === ""));
  assert.deepEqual(d.docs, []);
});
test("La dictée propose deux lignes et les coordonnées séparées", () => {
  const d = blank();
  const lines = parseLines(
    "Huit mètres de gouttière et deux descentes",
    d.catalog,
  );
  assert.deepEqual(
    lines.map((x) => [x.quantite, x.unite]),
    [
      [8, "ml"],
      [2, "u"],
    ],
  );
  assert.deepEqual(
    parseClient("Nom Luc, adresse 2 rue du Test, ville Montbrison"),
    { nom: "Luc", adresse: "2 rue du Test", ville: "Montbrison" },
  );
});
test("Fusion après un travail hors connexion et conflit sur un même rapport", () => {
  const base = demo(),
    a = structuredClone(base),
    b = structuredClone(base);
  a.reports[0].observations = "Téléphone";
  b.docs[0].notes = "Bureau";
  const d = mergeRecords(base, a, b);
  assert.equal(d.docs[0].notes, "Bureau");
  assert.equal(d.reports[0].observations, "Téléphone");
  b.reports[0].observations = "Autre version";
  assert.throws(() => mergeRecords(base, a, b), /Conflit/);
});
test("Un acompte et son solde reconstituent le devis, avec référence sur l’avoir", () => {
  const d = demo(),
    q = d.docs[0],
    a = invoiceFrom(q, [], "acompte", 300);
  a.statut = "payee";
  a.numero = "F-0007";
  const solde = invoiceFrom(q, [a], "solde");
  assert.equal(totauxDocument(solde.lignes, true, 10).totalTTC, 1283.7);
  assert.throws(() => invoiceFrom(q, [a], "standard"), /déjà/);
  solde.numero = "F-0008";
  solde.statut = "envoyee";
  const avoir = creditFrom(solde, [a, solde]);
  assert.equal(avoir.creditOf, solde.id);
  const xml = genererXmlFacturX(
    { ...avoir, ...taxValues(avoir) },
    d.clients[0],
    d.settings,
  );
  assert.ok(xml.includes("381</ram:TypeCode>"));
  assert.ok(xml.includes("F-0008</ram:IssuerAssignedID>"));
});
test("Les pièces émises et les encaissements sont conservés après restauration", () => {
  const d = demo(),
    f = invoiceFrom(d.docs[0], [], "standard");
  Object.assign(f, {
    statut: "envoyee",
    numero: "F-0049",
    payments: [{ id: "p", date: "2026-11-30", amount: 12 }],
  });
  assert.equal(lastNumber([f]), 49);
  assert.throws(() => preserveLedger([f], []));
  assert.throws(() => preserveLedger([f], [{ ...f, payments: [] }]));
  assert.throws(() => preserveLedger([f], [{ ...f, numero: "F-0001" }]));
  assert.doesNotThrow(() => preserveLedger([f], [{ ...f, statut: "payee" }]));
});
test("Les conversions reprises gardent le même brouillon", () => {
  const d = demo(),
    q = d.docs[0],
    a = invoiceFrom(q, [], "standard");
  assert.equal(invoiceFrom(q, [], "standard").id, a.id);
  assert.equal(invoiceFrom(q, [a], "standard"), a);
  assert.throws(() =>
    checkBilling({ ...a, id: "autre" }, [{ ...a, statut: "envoyee" }]),
  );
});
test("Arrondis à la ligne et remise sur les quantités", () => {
  assert.deepEqual(
    totauxDocument(
      [
        { quantite: 2, prixUnitaireHT: 40, remisePourcent: 10 },
        { quantite: 8, prixUnitaireHT: 25, remisePourcent: 0 },
      ],
      true,
      10,
    ),
    { totalHT: 272, totalTVA: 27.2, totalTTC: 299.2 },
  );
});

test("Un document signé demeure intact après remise, facturation et restauration", () => {
  const data = demo();
  const sig = { pdf: "pdf-signe", signer: "Signataire fictif" };
  data.docs[0].signature = sig;
  data.reports[0].signature = sig;
  const after = structuredClone(data);
  after.reports[0].remis = "2026-09-11";
  assert.doesNotThrow(() => preserveSignatures(data, after));
  assert.equal(invoiceFrom(data.docs[0], [], "standard").signature, undefined);
  after.docs[0].lignes[0].quantite = 900;
  assert.throws(() => preserveSignatures(data, after), /signé/);
  assert.throws(
    () => preserveSignatures(data, { ...data, reports: [] }),
    /signé/,
  );
});
