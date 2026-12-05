import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
const charger = async (fichier) => {
  const code = await build({
    stdin: { contents: `export * from './src/${fichier}';`, resolveDir: process.cwd() },
    bundle: true,
    write: false,
    format: "esm",
    loader: { ".webp": "dataurl", ".png": "dataurl" },
  });
  return import("data:text/javascript;base64," + Buffer.from(code.outputFiles[0].contents).toString("base64"));
};
const E = await charger("equipements");
const M = await charger("model");

// 1000 px pour 50 m : 5 cm par pixel.
const reference = { points: [{ x: 0, y: 0 }, { x: 1000, y: 0 }], metres: 50 };

test("Ligne de vie sur rail : longueur, supports au plus tous les 6 m, angles, extrémités", () => {
  const mark = {
    kind: "line",
    points: [{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 130 }], // 20 m puis 6,5 m
    equipement: { type: "ligne-de-vie", systeme: "rail", utilisateurs: 2 },
  };
  const q = E.quantitesLigne(mark, reference, "2026-12-05");
  assert.equal(Math.round(q.longueur * 10) / 10, 26.5);
  // 20 m : 4 travées, 3 supports ; 6,5 m : 2 travées, 1 support.
  assert.equal(q.intermediaires, 4);
  assert.equal(q.angles, 1);
  assert.equal(q.extremites, 2);
  assert.equal(q.absorbeur, 0);
  assert.equal(q.coulisseaux, 2);
  assert.equal(q.norme, "NF EN 795 type D");
  assert.equal(q.prochaineVerification, "2027-12-05");
});

test("Ligne de vie sur câble à deux utilisateurs : absorbeur, tendeur, spécification multi-utilisateurs", () => {
  const mark = {
    kind: "line",
    points: [{ x: 0, y: 0 }, { x: 600, y: 0 }], // 30 m
    equipement: { type: "ligne-de-vie", systeme: "cable", utilisateurs: 2, ecartMax: 12, pose: "2026-03-01" },
  };
  const q = E.quantitesLigne(mark, reference);
  assert.equal(q.intermediaires, 2);
  assert.equal(q.absorbeur, 1);
  assert.equal(q.tendeur, 1);
  assert.match(q.norme, /type C, CEN\/TS 16415/);
  assert.equal(q.prochaineVerification, "2027-03-01");
});

test("Fenêtres de toit : description, protections, points d'attention et nomenclature", () => {
  const f = { type: "fenetre", taille: "MK06", commande: "manuelle", exterieur: "volet", exterieurCommande: "electrique", pose: "neuve" };
  assert.equal(E.descriptionFenetre(f), "Fenêtre de toit à rotation, 78 × 118 cm (MK06), commande manuelle");
  assert.deepEqual(E.protectionsFenetre(f), ["volet roulant électrique"]);
  const alertes = E.alertesFenetre(f);
  assert.ok(alertes.some((a) => /alimentation/.test(a)));
  assert.ok(alertes.some((a) => /chevêtre/.test(a)));
  const plan = {
    reference,
    marks: [
      { id: "a", number: 1, kind: "point", points: [{ x: 1, y: 1 }], equipement: f },
      { id: "b", number: 2, kind: "point", points: [{ x: 5, y: 5 }], equipement: { type: "fenetre", taille: "MK06", interieur: "occultant", interieurCommande: "solaire" } },
      { id: "c", number: 3, kind: "line", points: [{ x: 0, y: 0 }, { x: 200, y: 0 }], equipement: { type: "ligne-de-vie" } },
    ],
  };
  const eq = E.equipementsVue(plan, "2026-12-05");
  const n = Object.fromEntries(eq.nomenclature.map((i) => [i.designation + "|" + i.detail, i.quantite]));
  assert.equal(n["Pose de fenêtre de toit (création d’ouverture)|78 × 118 cm (MK06)"], 1);
  assert.equal(n["Remplacement de fenêtre de toit|78 × 118 cm (MK06)"], 1);
  assert.equal(n["Raccord d’étanchéité|tuiles profilées, MK06"], 2);
  assert.equal(n["Volet roulant de fenêtre de toit|électrique, MK06"], 1);
  assert.equal(n["Pose de store ou de volet|"], 2);
  assert.equal(n["Pose de ligne de vie sur rail|"], 10);
  assert.equal(n["Vérification annuelle de ligne de vie|"], 1);
  // Chaque article de la nomenclature existe au catalogue de l'atelier.
  const catalogue = new Set(M.blank().catalog.map((c) => c.designation));
  for (const i of eq.nomenclature) assert.ok(catalogue.has(i.designation), i.designation);
});

test("Le texte pour le devis se relit avec la saisie rapide", () => {
  const items = [{ designation: "Pose de ligne de vie sur rail", unite: "ml", quantite: 26.5, detail: "" }];
  const texte = E.texteDevis(items);
  assert.equal(texte, "26,5 ml Pose de ligne de vie sur rail");
  const [l] = M.parseLines(texte, M.blank().catalog);
  assert.equal(l.designation, "Pose de ligne de vie sur rail");
  assert.equal(l.quantite, 26.5);
});

test("Un dossier existant reçoit les nouveaux articles sans perdre les siens", () => {
  const data = M.blank();
  data.catalog = data.catalog.slice(0, 16);
  data.catalog[0].prixUnitaireHT = "95";
  M.completerCatalogue(data);
  assert.equal(data.catalog.length, M.blank().catalog.length);
  assert.equal(data.catalog[0].prixUnitaireHT, "95");
  assert.equal(new Set(data.catalog.map((c) => c.id)).size, data.catalog.length);
});

test("Sortie de poêle : débouché à 0,40 m au-dessus d'un faîtage à moins de 8 m", () => {
  const s = { type: "sortie", nature: "poele", diametre: 150, pente: 40, distanceFaitage: 3, hauteurHorsToit: 1.2 };
  const d = E.debouche(s);
  // Le faîtage est 3 × 0,40 = 1,20 m plus haut que la sortie, plus 0,40 m.
  assert.equal(d.requis, 1.6);
  assert.equal(d.conforme, false);
  assert.ok(E.alertesSortie(s).some((a) => a.startsWith("Débouché trop bas")));
  const n = E.nomenclature([], [], [{ mark: {}, s: { ...E.SORTIE_DEFAUT, ...s } }]);
  const noms = n.map((i) => i.designation);
  assert.deepEqual(noms, ["Création de sortie de toit", "Abergement de conduit", "Collet de solin", "Chapeau pare-pluie", "Rehausse de conduit"]);
  assert.equal(n.find((i) => i.designation === "Rehausse de conduit").detail, "0,4 m à ajouter, Ø 150 mm");
});

test("Toiture-terrasse : 1,20 m hors toit, 1 m au-dessus d'un acrotère de plus de 20 cm", () => {
  assert.equal(E.debouche({ nature: "chaudiere", couverture: "terrasse" }).requis, 1.2);
  assert.equal(E.debouche({ nature: "chaudiere", couverture: "terrasse", acrotere: 0.5 }).requis, 1.5);
  // Pente sous 15° (26,8 %) : même règle qu'une terrasse.
  assert.equal(E.debouche({ nature: "poele", couverture: "bac", pente: 10 }).requis, 1.2);
  // Une VMC n'est pas un conduit de fumée : pas de règle de débouché.
  assert.equal(E.debouche({ nature: "vmc" }), null);
});

test("Souche de cheminée : abergement de souche et chapeau, dimensions en cm, dans la vue", () => {
  const plan = {
    reference,
    marks: [{ id: "a", number: 1, kind: "point", points: [{ x: 1, y: 1 }], equipement: { type: "sortie", nature: "cheminee", largeur: 80, profondeur: 50, travaux: "remplacement", abergement: "plomb" } }],
  };
  const eq = E.equipementsVue(plan, "2026-12-05");
  assert.equal(eq.sorties.length, 1);
  const noms = eq.nomenclature.map((i) => i.designation + " | " + i.detail);
  assert.ok(noms.includes("Abergement de souche de cheminée | plomb, 80 × 50 cm"));
  assert.ok(noms.includes("Chapeau de cheminée | 80 × 50 cm"));
  // Chaque article proposé existe au catalogue de l'atelier.
  const catalogue = new Set(M.blank().catalog.map((c) => c.designation));
  for (const i of eq.nomenclature) assert.ok(catalogue.has(i.designation), i.designation);
});
