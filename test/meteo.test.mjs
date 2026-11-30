import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
const code = await build({
  stdin: {
    contents: "export * from './src/weather';",
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: "esm",
});
const { SEUILS_METEO, reperesDeTerrain, mesure, cardinal } = await import(
  "data:text/javascript;base64," +
    Buffer.from(code.outputFiles[0].contents).toString("base64")
);

const releve = {
  temp: 7.2,
  ressenti: 5.4,
  vent: 12,
  rafales: 24,
  pluie: 0,
  humidite: 82,
  visibilite: 14000,
};
const niveaux = (reperes) => reperes.map((r) => r.niveau);
const parle = (reperes, mot) =>
  reperes.some((r) => r.texte.toLowerCase().includes(mot));

test("Un relevé calme ne rend qu'un repère favorable", () => {
  const reperes = reperesDeTerrain(releve);
  assert.deepEqual(niveaux(reperes), ["ok"]);
  assert.ok(parle(reperes, "vent compatible"));
});

test("Les seuils par défaut restent des repères d'atelier", () => {
  assert.deepEqual(SEUILS_METEO, {
    vent: 30,
    rafales: 40,
    ventFort: 50,
    rafalesFort: 60,
    pluie: 0.2,
    gel: 3,
    humidite: 85,
  });
});

test("Un seuil de gel personnalisé déclenche l'avertissement", () => {
  const reperes = reperesDeTerrain(releve, { ...SEUILS_METEO, gel: 20 });
  assert.deepEqual(niveaux(reperes), ["ok", "warn"]);
  assert.ok(parle(reperes, "gel"));
});

test("Un seuil de vent abaissé passe le relevé en prudence", () => {
  const reperes = reperesDeTerrain(releve, { ...SEUILS_METEO, vent: 10 });
  assert.deepEqual(niveaux(reperes), ["warn"]);
  assert.ok(parle(reperes, "vent soutenu"));
});

test("Des rafales au-delà du seuil d'arrêt arrêtent le travail en hauteur", () => {
  const reperes = reperesDeTerrain(
    { ...releve, rafales: 65 },
    { ...SEUILS_METEO, rafalesFort: 60 },
  );
  assert.deepEqual(niveaux(reperes), ["stop"]);
  assert.ok(parle(reperes, "ne pas monter"));
});

test("La pluie et l'humidité suivent leurs propres seuils", () => {
  const pluie = reperesDeTerrain(
    { ...releve, pluie: 0.4 },
    { ...SEUILS_METEO, pluie: 0.2 },
  );
  assert.deepEqual(niveaux(pluie), ["ok", "stop"]);
  assert.ok(parle(pluie, "glissante"));

  const humide = reperesDeTerrain(
    { ...releve, humidite: 95 },
    { ...SEUILS_METEO, humidite: 85 },
  );
  assert.deepEqual(niveaux(humide), ["ok", "warn"]);
  assert.ok(parle(humide, "humide"));
});

test("Un relevé sous la pluie n'ajoute pas l'alerte humidité en double", () => {
  const reperes = reperesDeTerrain({
    ...releve,
    pluie: 1.2,
    humidite: 96,
  });
  assert.deepEqual(niveaux(reperes), ["ok", "stop"]);
});

test("Les seuils relus depuis les réglages (chaînes) restent exploitables", () => {
  const reperes = reperesDeTerrain(releve, {
    vent: "10",
    rafales: "40",
    ventFort: "50",
    rafalesFort: "60",
    pluie: "0.2",
    gel: "3",
    humidite: "85",
  });
  assert.deepEqual(niveaux(reperes), ["warn"]);
});

test("Un seuil absent retombe sur la valeur par défaut", () => {
  const reperes = reperesDeTerrain({ ...releve, vent: 32 }, { gel: 0 });
  assert.deepEqual(niveaux(reperes), ["warn"]);
});

test("Les unités et la direction restent lisibles en français", () => {
  assert.equal(mesure(12, "km/h"), "12 km/h");
  assert.equal(mesure(7.24, "°C", 1).replace(/\u202f|\u00a0/g, " "), "7,2 °C");
  assert.equal(cardinal(225), "SO");
  assert.equal(cardinal(0), "N");
});
