import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
const code = await build({
  stdin: {
    contents: "export * from './src/roof-measure';",
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: "esm",
});
const { PENTE_MAX, measureText, penteFacteur, penteValide } = await import(
  "data:text/javascript;base64," +
    Buffer.from(code.outputFiles[0].contents).toString("base64")
);

// 100 px = 100 m : un pixel vaut un mètre, les surfaces sont lisibles.
const reference = {
  points: [
    { x: 0, y: 0 },
    { x: 100, y: 0 },
  ],
  metres: 100,
};
const carre = {
  kind: "area",
  label: "Versant sud",
  points: [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 10 },
    { x: 0, y: 10 },
  ],
};

test("Une toiture plate garde la seule surface projetée", () => {
  assert.equal(measureText(carre, reference), "100 m² projetés");
  assert.equal(measureText({ ...carre, pente: 0 }, reference), "100 m² projetés");
  assert.equal(measureText({ ...carre, pente: "" }, reference), "100 m² projetés");
});

test("La pente développe la surface du rampant", () => {
  // 100 m² projetés × 1 / cos(arctan(0,25)) = 103,08 m²
  assert.equal(
    measureText({ ...carre, pente: 25 }, reference),
    "100 m² projetés · 103,08 m² développés (pente 25 %)",
  );
  assert.equal(
    measureText({ ...carre, pente: 12.5 }, reference),
    "100 m² projetés · 100,78 m² développés (pente 12,5 %)",
  );
});

test("Le facteur de développement suit le cosinus de la pente", () => {
  assert.equal(penteFacteur(0), 1);
  assert.equal(penteFacteur(-10), 1);
  // 100 % de pente = 45° : la surface développée vaut √2 fois la projection.
  assert.ok(Math.abs(penteFacteur(100) - Math.SQRT2) < 1e-12);
  // Une saisie aberrante est plafonnée au lieu de partir à l'infini.
  assert.ok(Math.abs(penteFacteur(9999) - Math.sqrt(10)) < 1e-12);
  assert.equal(PENTE_MAX, 300);
});

test("Une pente vide ou hors bornes n'ouvre aucun calcul", () => {
  assert.equal(penteValide(""), false);
  assert.equal(penteValide(0), false);
  assert.equal(penteValide("25"), true);
  assert.equal(penteValide(301), false);
  assert.equal(penteValide("abc"), false);
});
