import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
const code = await build({
  stdin: {
    contents: "export * from './src/commands';export * from './src/model';",
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: "esm",
  loader: { ".webp": "empty", ".png": "empty" },
});
const { prepareCommand, demo, blank } = await import(
  "data:text/javascript;base64," +
    Buffer.from(code.outputFiles[0].contents).toString("base64")
);
test("Une commande propose ensemble une note, une visite et deux lignes de devis sur le bon chantier", () => {
  const data = demo();
  const plan = prepareCommand(
    "Pour la maison des Tilleuls, note fuite au raccord puis programme une visite demain et prépare un devis de huit mètres de gouttière et deux descentes",
    data,
  );
  assert.equal(plan.next.docs.length, data.docs.length + 1);
  assert.equal(plan.next.docs[0].statut, "brouillon");
  assert.deepEqual(
    plan.next.docs[0].lignes.map((x) => x.quantite),
    [8, 2],
  );
  assert.equal(plan.jobId, data.jobs[0].id);
  assert.match(plan.next.jobs[0].notes, /fuite au raccord/);
  assert.ok(!data.jobs[0].notes.includes("fuite au raccord"));
});
test("Client, chantier et diagnostic dans la même commande", () => {
  const p = prepareCommand(
    "Crée le client Jean Exemple, ville Montbrison, puis crée un chantier Réparation du garage, adresse 12 rue du Parc puis rédige un rapport de fuite : infiltration sur la noue",
    blank(),
  );
  assert.equal(p.next.clients[0].nom, "Jean Exemple");
  assert.equal(p.next.jobs[0].title, "Réparation du garage");
  assert.equal(p.next.jobs[0].address, "12 rue du Parc");
  assert.equal(p.next.reports[0].jobId, p.next.jobs[0].id);
});
test("Un chantier ambigu est demandé et un chantier annoncé prime sur la fiche visible", () => {
  const d = demo();
  assert.equal(prepareCommand("Note mousse sur tuiles", d).choose, "job");
  assert.equal(
    prepareCommand("Pour le garage côté cour, note trois tuiles cassées", d, {
      jobId: d.jobs[0].id,
    }).jobId,
    d.jobs[1].id,
  );
  assert.equal(
    prepareCommand("Pour le hangar, ajoute une note fuite", d, {
      jobId: d.jobs[0].id,
    }).choose,
    "job",
  );
});
test("La lecture du suivi ne modifie pas le registre et une demande financière non prise en charge reste sans effet", () => {
  const d = demo();
  assert.match(prepareCommand("Lis mes relances", d).summary, /154,60/);
  assert.throws(() => prepareCommand("Émets la facture", d), /préciser/);
});
test("Le vocal reprend un prix HT dicté et programme une relance sans envoyer le message", () => {
  const d = demo(),
    q = prepareCommand(
      "Pour la maison des Tilleuls, prépare un devis de huit mètres de gouttière à 28 euros HT et deux descentes à 40 euros",
      d,
    ).next.docs[0];
  assert.deepEqual(
    q.lignes.map((l) => l.prixUnitaireHT),
    [28, 40],
  );
  const p = prepareCommand("Programme la relance de la facture demain", d);
  assert.equal(p.next.followups.length, 1);
  assert.equal(p.next.followups[0].history, undefined);
});
