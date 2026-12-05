import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
const code = await build({
  stdin: { contents: "export * from './src/solaire';", resolveDir: process.cwd() },
  bundle: true,
  write: false,
  format: "esm",
});
const S = await import(
  "data:text/javascript;base64," + Buffer.from(code.outputFiles[0].contents).toString("base64")
);

// Vue IGN : 1000 px pour 50 m, soit 5 cm par pixel, nord en haut.
const reference = { points: [{ x: 0, y: 400 }, { x: 1000, y: 400 }], metres: 50 };
const rect = (x0, y0, x1, y1) => [
  { x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 },
];
const plan = {
  reference,
  echelleAuto: true,
  centre: { lat: 45.6075, lon: 4.0653 },
  marks: [
    { id: "s", number: 1, kind: "area", label: "Pan sud", pente: 35, points: rect(400, 400, 600, 480) },
    { id: "n", number: 2, kind: "area", label: "Pan nord", pente: 35, points: rect(400, 320, 600, 400) },
    { id: "c", number: 3, kind: "point", label: "Cheminée", points: [{ x: 500, y: 390 }] },
  ],
};

test("L'orientation de chaque pan se déduit du faîtage commun", () => {
  const d = S.orientationsDeduites(plan.marks, reference, 0);
  assert.equal(S.nomOrientation(d.s), "sud");
  assert.equal(S.nomOrientation(d.n), "nord");
  // Un plan importé dont le nord pointe à droite : le « sud » de l'image regarde l'ouest.
  const tourne = S.orientationsDeduites(plan.marks, reference, 90);
  assert.equal(S.nomOrientation(tourne.s), "est");
});

test("Calepinage : 10 panneaux sur un pan de 10 m par 4,24 m, aucun au nord", () => {
  const e = S.etudeSolaire(plan);
  const sud = e.pans.find((p) => p.id === "s"), nord = e.pans.find((p) => p.id === "n");
  assert.equal(sud.panneaux, 10);
  assert.equal(nord.panneaux, 0);
  assert.equal(e.kwc, 4.25);
  assert.deepEqual(sud.params, { angle: 19, aspect: 0 });
  assert.equal(e.production, null);
  assert.equal(e.aReleverPVGIS.length, 1);
  // Chaque panneau reste dans le pan, en pixels image.
  const xs = sud.poses.flat().map((p) => p.x), ys = sud.poses.flat().map((p) => p.y);
  assert.ok(Math.min(...xs) >= 400 + 7.9 && Math.max(...xs) <= 600 - 7.9);
  assert.ok(Math.min(...ys) >= 400 + 7.4 && Math.max(...ys) <= 480 - 7.4);
});

test("Le relevé PVGIS d'un pan ne vaut que pour sa pente et son orientation", () => {
  const avec = {
    ...plan,
    marks: plan.marks.map((m) => (m.id === "s" ? { ...m, pvgis: { kwh: 1220, angle: 19, aspect: 0 } } : m)),
  };
  const e = S.etudeSolaire(avec);
  assert.equal(e.production, Math.round(4.25 * 1220));
  const change = { ...avec, marks: avec.marks.map((m) => (m.id === "s" ? { ...m, pente: 60 } : m)) };
  assert.equal(S.etudeSolaire(change).production, null);
});

test("Orientation saisie à la main et pan en L", () => {
  const L = [
    { x: 0, y: 0 }, { x: 200, y: 0 }, { x: 200, y: 80 }, { x: 80, y: 80 }, { x: 80, y: 200 }, { x: 0, y: 200 },
  ];
  const e = S.etudeSolaire({ reference, echelleAuto: true, marks: [
    { id: "l", number: 1, kind: "area", label: "L", pente: 0, orientation: "sud-ouest", points: L },
  ] });
  const p = e.pans[0];
  assert.equal(p.orientation.nom, "sud-ouest");
  assert.ok(p.panneaux > 0);
  // Aucun panneau dans le creux du L.
  for (const q of p.poses) for (const pt of q) assert.ok(!(pt.x > 81 && pt.y > 81), JSON.stringify(pt));
});

test("Paramètres PVGIS : 0 = sud, -90 = est, 90 = ouest", () => {
  assert.deepEqual(S.parametresPVGIS(100, 90), { angle: 45, aspect: -90 });
  assert.deepEqual(S.parametresPVGIS(0, 270), { angle: 0, aspect: 90 });
  assert.equal(S.parametresPVGIS(30, 0).aspect, -180);
});

test("Le relevé passe par la passerelle du serveur", async () => {
  let vu = "";
  const r = await S.releverPVGIS({ lat: 45.6, lon: 4.06 }, { angle: 19, aspect: 0 }, async (u) => {
    vu = u;
    return { ok: true, json: async () => ({ kwhParKwcAn: 1220 }) };
  });
  assert.equal(vu, "/api/pvgis?lat=45.6&lon=4.06&angle=19&aspect=0");
  assert.equal(r.kwh, 1220);
});

test("La passerelle PVGIS vérifie la requête et relaie la réponse", async () => {
  const { pvgis } = await import("../cloud/pvgis.js");
  assert.equal((await pvgis({ lat: "48", lon: "200", angle: "20", aspect: "0" })).status, 400);
  let vu = "";
  const r = await pvgis({ lat: "45.6075", lon: "4.0653", angle: "19", aspect: "-45" }, async (u) => {
    vu = u;
    return { ok: true, json: async () => ({ outputs: { totals: { fixed: { E_y: 1180.4 } }, monthly: { fixed: [{ E_m: 50.2 }] } } }) };
  });
  assert.match(vu, /PVcalc\?lat=45\.6075&lon=4\.0653&peakpower=1&loss=14&angle=19&aspect=-45&outputformat=json$/);
  assert.equal(r.status, 200);
  assert.equal(r.body.kwhParKwcAn, 1180);
  const panne = await pvgis({ lat: "45.6", lon: "4", angle: "0", aspect: "0" }, async () => ({ ok: false, status: 503 }));
  assert.equal(panne.status, 502);
});

test("Disposition, nomenclature et bilan économique d'un pan sud", () => {
  const mensuel = [49, 69, 107, 126, 136, 143, 151, 138, 115, 84, 54, 47]; // PVGIS pour 1 kWc
  const avec = {
    ...plan,
    solaireHyp: { consommation: 6000, partJour: 0.4 },
    marks: plan.marks.map((m) =>
      m.id === "s" ? { ...m, pvgis: { kwh: 1219, mensuel, angle: 19, aspect: 0 } } : m,
    ),
  };
  const e = S.etudeSolaire(avec);
  const sud = e.pans.find((p) => p.id === "s");
  assert.equal(sud.sens, "paysage");
  assert.deepEqual(sud.rangees, [5, 5]);
  assert.ok(Math.abs(sud.longueurs[0] - (5 * 1.722 + 4 * 0.02)) < 1e-9);
  assert.equal(e.nomenclature.microOnduleurs, 10);
  assert.equal(e.nomenclature.pincesIntermediaires, 2 * 4 * 4);
  assert.equal(e.nomenclature.pincesExtremite, 8);
  // 8,79 m de rail par rangée (8,69 m de panneaux et 5 cm à chaque bout), 2 rails, 2 rangées ; 9 crochets par rail.
  assert.equal(e.nomenclature.rails, 35.2);
  assert.equal(e.nomenclature.crochets, 36);
  // La série mensuelle est remise à l'échelle du total annuel du tableau.
  assert.ok(Math.abs(e.mensuel.reduce((a, v) => a + v, 0) - e.production) < 1e-6);
  assert.ok(Math.abs(e.mensuel[6] - 151 * 4.25) < 1);
  const b = e.bilan;
  // Juillet : 641,75 kWh produits, 200 kWh consommés de jour : 200 autoconsommés.
  assert.equal(Math.round(b.mois[6].autoconsomme), 200);
  // Décembre : 199,75 kWh produits, tout est consommé sur place.
  assert.equal(Math.round(b.mois[11].surplus), 0);
  assert.equal(b.production, e.production);
  assert.ok(b.vingtAns > 19 * b.total && b.vingtAns < 20 * b.total);
  assert.equal(b.economie, Math.round(b.autoconsomme * 0.2001));
  assert.ok(b.tauxAutoconsommation > 0.4 && b.tauxAutoconsommation < 0.5);
  assert.equal(b.retour, null);
  const chiffre = S.bilanEconomique(e.mensuel, { consommation: 6000, prixInstallation: 9000 });
  assert.ok(chiffre.retour > 9000 / chiffre.total); // la perte de rendement l'allonge
});

test("Puissance plafonnée : on retire les panneaux à l'égout du pan", () => {
  const e = S.etudeSolaire({ ...plan, solaireHyp: { puissanceMax: 3 } });
  const sud = e.pans.find((p) => p.id === "s");
  assert.equal(e.panneaux, 7); // 7 × 425 Wc = 2,975 kWc
  assert.equal(e.possible, 10);
  assert.ok(e.plafonne);
  assert.deepEqual(sud.rangees, [5, 2]);
  assert.ok(Math.abs(sud.longueurs[1] - (2 * 1.722 + 0.02)) < 1e-9);
  // La rangée complète est au faîtage (y = 400 sur l'image), la rangée
  // entamée en dessous, centrée sur le pan.
  const ys = (q) => q.map((p) => p.y), xs = (q) => q.map((p) => p.x);
  const r1 = sud.poses.slice(0, 5), r2 = sud.poses.slice(5);
  assert.ok(Math.max(...r1.flatMap(ys)) < Math.min(...r2.flatMap(ys)));
  const centre = (Math.min(...r2.flatMap(xs)) + Math.max(...r2.flatMap(xs))) / 2;
  assert.ok(Math.abs(centre - 500) < 36, "centre " + centre); // à un panneau près
});

test("Dimensionnements comparés et retour sur investissement prudent", () => {
  const mensuel = [49, 69, 107, 126, 136, 143, 151, 138, 115, 84, 54, 47];
  const avec = {
    ...plan,
    solaireHyp: { consommation: 6000, prixInstallation: 7000 },
    marks: plan.marks.map((m) => (m.id === "s" ? { ...m, pvgis: { kwh: 1219, mensuel, angle: 19, aspect: 0 } } : m)),
  };
  const e = S.etudeSolaire(avec);
  const o = S.scenarios(e, avec.solaireHyp);
  assert.equal(o[0].nom, "Toute la toiture");
  assert.equal(o[0].panneaux, 10);
  const ajuste = o.find((x) => x.nom === "Ajustée à la consommation");
  assert.ok(ajuste.bilan.tauxAutoconsommation >= 0.7 && ajuste.panneaux < 10);
  // Le retour tient compte de la perte de rendement : les gains cumulés à
  // cette date couvrent exactement le prix.
  const g = e.bilan.total, r = e.bilan.retour;
  let cumul = 0;
  for (let k = 0; k < Math.floor(r); k++) cumul += g * 0.995 ** k;
  cumul += (r - Math.floor(r)) * g * 0.995 ** Math.floor(r);
  assert.ok(Math.abs(cumul - 7000) < 7000 * 0.005); // gain annuel arrondi à l'euro
});
