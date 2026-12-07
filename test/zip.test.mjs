import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
const code = await build({
  stdin: { contents: "export * from './src/zip';", resolveDir: process.cwd() },
  bundle: true,
  write: false,
  format: "esm",
});
const {
  zipStore,
  unzipStore,
  crc32,
  octetsDataUrl,
  dataUrlJpeg,
  dataUrlImage,
  extensionImage,
  mimeImage,
} = await import(
  "data:text/javascript;base64," +
    Buffer.from(code.outputFiles[0].contents).toString("base64")
);

const octets = (texte) => new TextEncoder().encode(texte);

test("L'archive rend les mêmes fichiers qu'on y a mis", async () => {
  const archive = zipStore([
    { nom: "suivi.json", octets: octets('{"version":2}') },
    { nom: "photos/01-abc.jpg", octets: new Uint8Array([1, 2, 3, 255]) },
  ]);
  const entrees = unzipStore(new Uint8Array(await archive.arrayBuffer()));
  assert.deepEqual(Object.keys(entrees).sort(), [
    "photos/01-abc.jpg",
    "suivi.json",
  ]);
  assert.equal(new TextDecoder().decode(entrees["suivi.json"]), '{"version":2}');
  assert.deepEqual([...entrees["photos/01-abc.jpg"]], [1, 2, 3, 255]);
});

test("Le contrôle CRC32 suit la norme ZIP", () => {
  assert.equal(crc32(octets("123456789")), 0xcbf43926);
});

test("Une data URL fait l'aller-retour avec ses octets", () => {
  const url = dataUrlJpeg(new Uint8Array([0xff, 0xd8, 0xff, 0x00]));
  assert.equal(url, "data:image/jpeg;base64,/9j/AA==");
  assert.deepEqual([...octetsDataUrl(url)], [0xff, 0xd8, 0xff, 0x00]);
});

test("Un fichier qui n'est pas un ZIP est refusé", () => {
  assert.throws(() => unzipStore(octets("pas une archive")), /ZIP/);
});

test("Les photos WebP gardent leur type dans l'archive", () => {
  assert.equal(extensionImage("data:image/webp;base64,UklGRg=="), "webp");
  assert.equal(extensionImage("data:image/jpeg;base64,/9j/"), "jpg");
  assert.equal(mimeImage("photos/02-abc.webp"), "image/webp");
  assert.equal(mimeImage("photos/02-abc.jpg"), "image/jpeg");
  const url = dataUrlImage(new Uint8Array([85, 75, 76]), "image/webp");
  assert.ok(url.startsWith("data:image/webp;base64,"));
  assert.ok(dataUrlJpeg(new Uint8Array([1, 2])).startsWith("data:image/jpeg;base64,"));
});
