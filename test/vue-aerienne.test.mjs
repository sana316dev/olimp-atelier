import test from "node:test";
import assert from "node:assert/strict";
import { tuilesVisibles } from "../src/orthophoto.js";

test("la vue aérienne charge juste les tuiles qui couvrent l'écran", () => {
  // Centre au milieu de la tuile (1000, 2000) : une fenêtre de 256 px la
  // chevauche avec ses voisines, soit 2 × 2 tuiles.
  const t = tuilesVisibles({ x: 1000 * 256 + 128, y: 2000 * 256 + 128 }, 19, 256, 256);
  assert.equal(t.length, 4);
  assert.deepEqual([...new Set(t.map((x) => x.x))].sort(), [1000, 1001]);
  // La tuile du centre est placée au coin haut gauche de la fenêtre.
  const c = t.find((x) => x.x === 1000 && x.y === 2000);
  assert.deepEqual([c.gauche, c.haut], [0, 0]);
  assert.ok(t.every((x) => x.url.includes("TILEMATRIX=19")));
});

test("une fenêtre plus large demande plus de tuiles, sans trou", () => {
  const t = tuilesVisibles({ x: 5000, y: 5000 }, 18, 1000, 600);
  const xs = [...new Set(t.map((x) => x.x))].sort((a, b) => a - b);
  for (let i = 1; i < xs.length; i++) assert.equal(xs[i], xs[i - 1] + 1);
  assert.ok(Math.min(...t.map((x) => x.gauche)) <= 0);
  assert.ok(Math.max(...t.map((x) => x.gauche + 256)) >= 1000);
});
