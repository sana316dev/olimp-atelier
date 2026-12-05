import test from "node:test";
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { build } from "esbuild";
import { inflateSync } from "node:zlib";

// Texte d'un PDF compressé : chaque flux FlateDecode est décompressé.
function texte(octets) {
  let out = "", i = 0;
  const s = octets.toString("latin1");
  while ((i = s.indexOf("stream", i)) >= 0) {
    const debut = s[i + 6] === "\r" ? i + 8 : i + 7, fin = s.indexOf("endstream", debut);
    try { out += inflateSync(octets.subarray(debut, fin)).toString("latin1"); } catch {}
    i = fin + 9;
  }
  return out;
}
const code = await build({
  stdin: { contents: "export * from './src/pro-report-file';", resolveDir: process.cwd() },
  bundle: true,
  write: false,
  format: "esm",
  platform: "node",
  loader: { ".png": "dataurl", ".jpg": "dataurl", ".webp": "dataurl", ".svg": "dataurl" },
});
const { proReportFile } = await import(
  "data:text/javascript;base64," + Buffer.from(code.outputFiles[0].contents).toString("base64")
);
const image =
  process.env.IMAGE_VUE ||
  "data:image/jpeg;base64," + (await readFile("assets/tuiles-terre-cuite-impression.jpg")).toString("base64");
const rect = (x0, y0, x1, y1) => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];

test("Le rapport pro reprend l'étude solaire des vues où elle est cochée", async () => {
  const vue = {
    id: "v", building: "Maison exemple", title: "Vue IGN", image, width: 1000, height: 800,
    echelleAuto: true, centre: { lat: 45.6075, lon: 4.0653 }, solaire: true,
    source: "Orthophoto IGN (image d'essai)",
    reference: { points: [{ x: 0, y: 400 }, { x: 1000, y: 400 }], metres: 50 },
    marks: [
      { id: "s", number: 1, kind: "area", label: "Pan sud", pente: 35, points: rect(400, 400, 600, 480),
        pvgis: { kwh: 1220, angle: 19, aspect: 0 } },
      { id: "n", number: 2, kind: "area", label: "Pan nord", pente: 35, points: rect(400, 320, 600, 400) },
    ],
    photos: [], notes: "",
  };
  const rapport = { site: "Maison exemple", address: "Montbrison", date: "2026-12-05", views: [vue] };
  const blob = await proReportFile(rapport, true);
  const octets = Buffer.from(await blob.arrayBuffer());
  if (process.env.SORTIE_PDF) await writeFile(process.env.SORTIE_PDF, octets);
  const brut = texte(octets);
  assert.match(brut, /tude solaire/);
  assert.match(brut, /Plan de pose/);
  assert.match(brut, /10 panneaux de 425 Wc/);
  assert.match(brut, /5 185 kWh/);
  assert.match(brut, /claration pr/); // Déclaration préalable, dans les démarches
  const sans = await proReportFile({ ...rapport, views: [{ ...vue, solaire: undefined }] }, true);
  assert.doesNotMatch(texte(Buffer.from(await sans.arrayBuffer())), /tude solaire/);
});
