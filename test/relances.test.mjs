import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
const { outputFiles } = await build({
  stdin: {
    contents:
      "export * from './src/followup'; export * from './src/merge'; export * from './src/model';",
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: "esm",
  loader: { ".webp": "empty", ".png": "empty" },
});
const { demo, remaining, reminderTasks, mergeRecords, messageDraft } =
  await import(
    "data:text/javascript;base64," +
      Buffer.from(outputFiles[0].contents).toString("base64")
  );
test("Un devis envoyé est à relancer à J+7 et la planification prend le relais", () => {
  const data = demo(),
    d = data.docs.find((d) => d.statut === "envoye");
  d.sentOn = "2026-06-01";
  let t = reminderTasks(data, "2026-06-07").find((t) => t.source.id === d.id);
  assert.equal(t.due, false);
  assert.equal(t.next, "2026-06-08");
  data.followups = [{ id: t.id, next: "2026-07-04" }];
  assert.equal(
    reminderTasks(data, "2026-06-29").find((x) => x.id === t.id).due,
    false,
  );
  d.statut = "accepte";
  assert.ok(!reminderTasks(data).some((x) => x.id === t.id));
});
test("Le solde présenté déduit les encaissements et exclut les avoirs et factures soldées", () => {
  const data = demo(),
    d = data.docs.find((x) => x.kind === "facture");
  assert.equal(remaining(d), 154.6);
  let t = reminderTasks(data).find((x) => x.source.id === d.id);
  assert.match(messageDraft(t, data.settings).text, /154,60/);
  data.docs.push({ ...d, id: "avoir", subtype: "avoir", creditOf: d.id });
  assert.equal(
    reminderTasks(data).filter((x) => x.type === "facture").length,
    0,
  );
  data.docs.pop();
  d.statut = "payee";
  assert.equal(
    reminderTasks(data).filter((x) => x.type === "facture").length,
    0,
  );
});
test("Un coffre antérieur conserve les relances lors d’une fusion avec un autre appareil", () => {
  const base = demo();
  delete base.followups;
  const left = structuredClone(base),
    right = structuredClone(base);
  left.followups = [{ id: "devis-1", history: [] }];
  right.jobs[0].notes = "Reprise du solin";
  const merged = mergeRecords(base, left, right);
  assert.equal(merged.followups.length, 1);
  assert.equal(merged.jobs[0].notes, "Reprise du solin");
});
