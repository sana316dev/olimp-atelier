import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
const code = await build({
  stdin: {
    contents: "export * from './src/plan-echelle';",
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: "esm",
});
const { barreEchelle, formatMetres, libelleNord, orientationNord, pointeNord } =
  await import(
    "data:text/javascript;base64," +
      Buffer.from(code.outputFiles[0].contents).toString("base64")
  );

// Orthophoto type : 768 px pour 153,6 m (0,2 m/px), imprimée sur 176 mm.
const MPP = 0.2;
const MM_PAR_PIXEL = 176 / 768;

test("La barre retient la plus grande distance ronde qui tient sous 46 mm", () => {
  const bar = barreEchelle(MPP, MM_PAR_PIXEL);
  assert.equal(bar.metres, 20);
  assert.equal(bar.demi, 10);
  // 20 m × (0,2292 mm/px ÷ 0,2 m/px) ≈ 22,9 mm sur la page.
  assert.ok(Math.abs(bar.mm - 20 * (MM_PAR_PIXEL / MPP)) < 1e-9);
  // La moitié ne dépasse jamais la page et reste lisible.
  assert.ok(bar.mm <= 46 && bar.mm >= 10);
});

test("Une autre échelle de papier change la distance, pas le calcul", () => {
  assert.equal(barreEchelle(1, 0.5).metres, 50); // 50 m → 25 mm
  assert.equal(barreEchelle(0.05, 0.1).metres, 20); // 20 m → 40 mm
});

test("Un plan non étalonné ou une barre illisible ne produisent rien", () => {
  assert.equal(barreEchelle(0, MM_PAR_PIXEL), null);
  assert.equal(barreEchelle(MPP, 0), null);
  assert.equal(barreEchelle(null, MM_PAR_PIXEL), null);
  assert.equal(barreEchelle(NaN, MM_PAR_PIXEL), null);
  // 1 m vaudrait 0,0002 mm : aucune distance ronde ne donne 10 mm de barre.
  assert.equal(barreEchelle(1e6, 0.2), null);
});

test("Les libellés de la barre restent courts et en français", () => {
  assert.equal(formatMetres(0), "0");
  assert.equal(formatMetres(20), "20 m");
  assert.equal(formatMetres(0.5), "0,5 m");
  assert.equal(formatMetres(1000), "1 km");
  assert.equal(formatMetres(undefined), "0");
});

test("L'orientation du nord se normalise dans [0, 360[", () => {
  assert.equal(orientationNord(undefined), null);
  assert.equal(orientationNord(""), null);
  assert.equal(orientationNord("abc"), null);
  assert.equal(orientationNord(0), 0);
  assert.equal(orientationNord("12"), 12);
  assert.equal(orientationNord(370), 10);
  assert.equal(orientationNord(-30), 330);
});

test("La flèche pointe vers le haut à 0°, vers la droite à 90°", () => {
  const haut = pointeNord(0, 1);
  assert.ok(Math.abs(haut.x) < 1e-12);
  assert.ok(Math.abs(haut.y + 1) < 1e-12);
  const droite = pointeNord(90, 1);
  assert.ok(Math.abs(droite.x - 1) < 1e-12);
  assert.ok(Math.abs(droite.y) < 1e-12);
  const bas = pointeNord(180, 1);
  assert.ok(Math.abs(bas.y - 1) < 1e-12);
});

test("La légende sous la flèche dit l'orientation en clair", () => {
  assert.equal(libelleNord(0), "nord en haut");
  assert.equal(libelleNord(25), "nord à 25°");
  assert.equal(libelleNord(370), "nord à 10°");
  assert.equal(libelleNord(undefined), null);
});
