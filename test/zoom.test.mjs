import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
const code = await build({
  stdin: {
    contents: "export * from './src/plan-zoom';",
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: "esm",
});
const { ZOOM_MAX, bornerVue, deplacerVue, fenetre, pointImage, zoomerVue } =
  await import(
    "data:text/javascript;base64," +
      Buffer.from(code.outputFiles[0].contents).toString("base64")
  );

const W = 800,
  H = 600;

test("La vue reste dans le plan et dans les bornes de zoom", () => {
  assert.deepEqual(bornerVue({ x: -50, y: 900, z: 99 }, W, H), {
    z: ZOOM_MAX,
    x: 0,
    y: H - H / ZOOM_MAX,
  });
  assert.deepEqual(bornerVue({ x: 10, y: 20, z: 0.2 }, W, H), {
    z: 1,
    x: 0,
    y: 0,
  });
  assert.deepEqual(fenetre({ x: 100, y: 0, z: 2 }, W, H), {
    x: 100,
    y: 0,
    width: 400,
    height: 300,
    z: 2,
  });
});

test("Le zoom garde immobile le point sous le doigt", () => {
  const avant = { x: 0, y: 0, z: 1 };
  const apres = zoomerVue(avant, 2, 0.25, 0.75, W, H);
  const ancre = (vue, fx, fy) => {
    const f = fenetre(vue, W, H);
    return [f.x + fx * f.width, f.y + fy * f.height];
  };
  assert.deepEqual(ancre(apres, 0.25, 0.75), ancre(avant, 0.25, 0.75));
  assert.equal(apres.z, 2);
  // Un zoom au centre laisse les bords symétriques.
  const centre = zoomerVue(avant, 2, 0.5, 0.5, W, H);
  assert.deepEqual(centre, { x: W / 4, y: H / 4, z: 2 });
});

test("Dézoomer sous 1 ramène la vue entière", () => {
  const revenu = zoomerVue({ x: 400, y: 300, z: 2 }, 0.1, 0.5, 0.5, W, H);
  assert.deepEqual(revenu, { x: 0, y: 0, z: 1 });
});

test("Le déplacement ne sort jamais du plan", () => {
  assert.deepEqual(deplacerVue({ x: 100, y: 50, z: 2 }, 999, -999, W, H), {
    x: W / 2,
    y: 0,
    z: 2,
  });
});

test("Un point client se traduit en pixels image, zoom compris", () => {
  const box = { left: 0, top: 0, width: 400, height: 300 };
  assert.deepEqual(
    pointImage({ x: 200, y: 150 }, box, { x: 0, y: 0, z: 1 }, W, H),
    { x: 400, y: 300 },
  );
  // Vue zoomée ×2 décalée de 100 px : le centre de l'écran tombe sur (300, 200).
  assert.deepEqual(
    pointImage({ x: 200, y: 150 }, box, { x: 100, y: 50, z: 2 }, W, H),
    { x: 300, y: 200 },
  );
});
