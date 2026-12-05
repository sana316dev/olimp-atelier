import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
const code = await build({
  stdin: {
    contents: "export * from './src/orthophoto';",
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: "esm",
});
const { metresParPixel, tuileDe, mosaique, urlTuile, ATTRIBUTION } =
  await import(
    "data:text/javascript;base64," +
      Buffer.from(code.outputFiles[0].contents).toString("base64")
  );

test("La résolution d'un pixel de tuile correspond au 20 cm de la BD ORTHO", () => {
  // Latitude du Forez : l'orthophoto est publiée à 20 cm par pixel, le zoom 19
  // la restitue à l'identique.
  const mpp = metresParPixel(45.6, 19);
  assert.ok(mpp > 0.2 && mpp < 0.22, "mpp inattendu : " + mpp);
  assert.equal(metresParPixel(0, 0), 156543.03392);
});

test("Le numéro de tuile suit la convention Web Mercator", () => {
  const zero = tuileDe(0, 0, 0);
  assert.equal(zero.x, 0.5);
  assert.equal(zero.y, 0.5);
  // Montbrison, zoom 19 : colonne ~268 000, ligne ~187 340 (vérifié sur la
  // grille WMTS de la Géoplateforme).
  const forez = tuileDe(4.0653, 45.6075, 19);
  assert.ok(forez.x > 267800 && forez.x < 268400, "x=" + forez.x);
  assert.ok(forez.y > 187000 && forez.y < 187700, "y=" + forez.y);
});

test("La mosaïque tient le point au centre et donne neuf tuiles", () => {
  const m = mosaique(4.0653, 45.6075, { cote: 3 });
  assert.equal(m.tuiles.length, 9);
  assert.equal(m.taille, 768);
  assert.ok(m.centre.x > 256 && m.centre.x < 512);
  assert.ok(m.centre.y > 256 && m.centre.y < 512);
  assert.ok(m.tuiles.every((t) => t.url.includes("TILEMATRIX=19")));
});

test("Deux tuiles de côté : quatre tuiles, le point dans la tuile centrale", () => {
  const m = mosaique(4.0653, 45.6075, { cote: 2 });
  assert.equal(m.tuiles.length, 4);
  assert.equal(m.taille, 512);
  // Le point reste à moins d'une demi-tuile du centre de la mosaïque.
  assert.ok(Math.abs(m.centre.x - 256) <= 128, "x=" + m.centre.x);
  assert.ok(Math.abs(m.centre.y - 256) <= 128, "y=" + m.centre.y);
  // Ordre ligne par ligne, celui du dessin sur le canevas.
  assert.equal(m.tuiles[1].x, m.tuiles[0].x + 1);
  assert.equal(m.tuiles[2].y, m.tuiles[0].y + 1);
});

test("L'attribution IGN accompagne chaque image et chaque URL", () => {
  assert.match(ATTRIBUTION, /IGN/);
  assert.match(urlTuile(19, 1, 2), /LAYER=ORTHOIMAGERY\.ORTHOPHOTOS/);
  assert.match(urlTuile(19, 1, 2), /TILECOL=1&TILEROW=2|TILEROW=2&TILECOL=1/);
});
