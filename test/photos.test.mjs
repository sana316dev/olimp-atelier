import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
const code = await build({
  stdin: {
    contents:
      "export * from './src/photo-legende'; export * from './src/roof-measure';",
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: "esm",
});
const {
  legendePrise,
  alerteStockage,
  poidsPhotos,
  repriseQuantite,
  totauxSurfaces,
  decalerReperes,
  horsCadre,
  reprendreReperes,
} = await import(
  "data:text/javascript;base64," +
    Buffer.from(code.outputFiles[0].contents).toString("base64")
);

test("La légende horodate la prise de vue, sans nom de fichier", () => {
  assert.equal(
    legendePrise(new Date(2026, 11, 1, 14, 12)),
    "Prise le 01/12/2026 à 14 h 12",
  );
  assert.equal(
    legendePrise(new Date(2026, 0, 9, 8, 5)),
    "Prise le 09/01/2026 à 08 h 05",
  );
});

test("L'alerte de stockage se déclenche à 80 % du quota", () => {
  assert.deepEqual(alerteStockage(79, 100), {
    part: 0.79,
    pourcentage: 79,
    alerte: false,
  });
  assert.equal(alerteStockage(80, 100).alerte, true);
  assert.equal(alerteStockage(200, 100).pourcentage, 100);
  assert.equal(alerteStockage(50, 0), null);
  assert.equal(alerteStockage(NaN, 100), null);
  assert.equal(alerteStockage(-1, 100), null);
});

// 100 px = 100 m : un pixel vaut un mètre, les quantités sont lisibles.
const reference = {
  points: [
    { x: 0, y: 0 },
    { x: 100, y: 0 },
  ],
  metres: 100,
};
const carre = {
  kind: "area",
  points: [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 10 },
    { x: 0, y: 10 },
  ],
};

test("La reprise reprend la quantité mesurée du repère", () => {
  assert.deepEqual(repriseQuantite(carre, reference), {
    unite: "m²",
    quantite: 100,
  });
  // Avec une pente de 25 %, c'est la surface développée qui part au devis.
  assert.deepEqual(repriseQuantite({ ...carre, pente: 25 }, reference), {
    unite: "m²",
    quantite: 103.08,
  });
  assert.deepEqual(
    repriseQuantite(
      {
        kind: "line",
        points: [
          { x: 0, y: 0 },
          { x: 10, y: 0 },
        ],
      },
      reference,
    ),
    { unite: "ml", quantite: 10 },
  );
  assert.deepEqual(repriseQuantite({ kind: "point", points: [{ x: 1, y: 1 }] }), {
    unite: "u",
    quantite: 1,
  });
});

test("Le total additionne les pans et leur surface développée", () => {
  const marks = [{ ...carre, pente: 25 }, { ...carre, pente: 0 }];
  assert.deepEqual(totauxSurfaces(marks, reference), {
    projetes: 200,
    developpes: 203.08,
    pans: 2,
    points: 0,
    longueur: 0,
  });
  // Un repère ponctuel compte aussi : le total n'est jamais vide.
  assert.deepEqual(
    totauxSurfaces(
      [
        { kind: "point", points: [{ x: 1, y: 1 }] },
        { kind: "line", points: [{ x: 0, y: 0 }, { x: 10, y: 0 }] },
      ],
      reference,
    ),
    { projetes: 0, developpes: 0, pans: 0, points: 1, longueur: 10 },
  );
  assert.equal(totauxSurfaces(marks, null), null);
});

test("Le poids des photos se déduit de la taille des data URL", () => {
  assert.equal(
    poidsPhotos([{ image: "data:image/jpeg;base64," + "A".repeat(4000) }]),
    3000,
  );
  assert.equal(poidsPhotos([]), 0);
  assert.equal(poidsPhotos([{ image: null }]), 0);
});

test("Changer d'angle emmène les repères avec la toiture", () => {
  const marks = [
    { id: "a", points: [{ x: 256, y: 256 }] },
    { id: "b", points: [{ x: 400, y: 8 }] },
  ];
  const apres = decalerReperes(marks, 20, 0, 0.2);
  assert.deepEqual(apres[0].points, [{ x: 156, y: 256 }]);
  assert.equal(apres.length, 2);
  // Aucun repère n'est supprimé, même entièrement sorti du cadre.
  assert.deepEqual(decalerReperes(marks, 120, 0, 0.2), [
    { id: "a", points: [{ x: -344, y: 256 }] },
    { id: "b", points: [{ x: -200, y: 8 }] },
  ]);
  assert.equal(horsCadre(apres[0], 512, 512), false);
  assert.equal(horsCadre(apres[1], 512, 512), false);
  assert.equal(horsCadre({ points: [{ x: 600, y: 8 }] }, 512, 512), true);
  assert.equal(decalerReperes(marks, 20, 0, 0).length, 2);
});

test("Une vue reprise garde les repères de l'autre angle", () => {
  const source = {
    decalage: { dx: 0, dy: 0 },
    marks: [{ id: "a", number: 1, points: [{ x: 256, y: 256 }] }],
  };
  const cible = {
    decalage: { dx: -40, dy: 0 },
    reference: { metres: 102.4, points: [{ x: 0, y: 0 }, { x: 512, y: 0 }] },
  };
  const repris = reprendreReperes(source, cible);
  assert.deepEqual(repris[0].points, [{ x: 56, y: 256 }]);
  assert.equal(reprendreReperes(source, { reference: null }).length, 0);
});

test("Un plan non étalonné ne produit aucune quantité", () => {
  assert.equal(repriseQuantite(carre, null), null);
  assert.equal(repriseQuantite(carre, { points: [], metres: 10 }), null);
});
