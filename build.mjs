import { build } from "esbuild";
import { readFile, writeFile, mkdir, copyFile } from "node:fs/promises";
import { createHash } from "node:crypto";
const demoOnly = process.argv.includes("--demo");
const privateOnly = process.argv.includes("--pro");
// Vercel builds production in atelier/ and the trial from a standalone checkout.
const tsconfigRaw = { compilerOptions: { alwaysStrict: true } };
const result = await build({
  tsconfigRaw,
  plugins: [
    {
      // tiny-cbor checks this prototype when parsing a passkey. Regular browser tabs
      // expose ArrayBuffer but may omit SharedArrayBuffer entirely.
      name: "browser-cbor-buffer-check",
      setup(build) {
        build.onLoad(
          {
            filter: /[\/]@levischuck[\/]tiny-cbor[\/]esm[\/]cbor[\/]cbor\.js$/,
          },
          async ({ path }) => ({
            contents: (await readFile(path, "utf8")).replace(
              "prototype === SharedArrayBuffer.prototype",
              'typeof SharedArrayBuffer !== "undefined" && prototype === SharedArrayBuffer.prototype',
            ),
            loader: "js",
          }),
        );
      },
    },
    {
      name: "pdf-worker-offline",
      setup(build) {
        build.onLoad({ filter: /pdf\.worker\.min\.mjs$/ }, async (args) => ({
          contents: await readFile(args.path, "utf8"),
          loader: "text",
        }));
      },
    },
  ],
  entryPoints: ["src/app.jsx"],
  bundle: true,
  write: false,
  minify: true,
  legalComments: "inline",
  loader: {
    ".webp": "dataurl",
    ".jpg": "dataurl",
    ".png": "dataurl",
    ".svg": "dataurl",
  },
  define: {
    "process.env.NODE_ENV": '"production"',
    "process.env.OLIMP_DEMO_ONLY": JSON.stringify(demoOnly),
    "process.env.OLIMP_HOSTED": JSON.stringify(
      process.argv.includes("--hosted"),
    ),
    "process.env.OLIMP_PRIVATE_ONLY": JSON.stringify(privateOnly),
  },
  target: ["es2021"],
});
const code = result.outputFiles[0].text.replace(/<\/script/gi, "<\\/script"),
  css = await readFile("src/style.css", "utf8");
const icon = await readFile("assets/sceau.svg", "base64");
const html =
  '<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="theme-color" content="#efebe3"><link rel="icon" href="data:image/svg+xml;base64,' +
  icon +
  '"><title>Olimp’Toitures · Atelier</title><style>' +
  css +
  '</style></head><body><div id="root"></div><script>' +
  code +
  "</script></body></html>";
if (demoOnly) {
  await mkdir("dist-demo", { recursive: true });
  await writeFile("dist-demo/index.html", html);
  for (const file of [
    "apres-votre-chantier.pdf",
    "rapport-fin-de-travaux.pdf",
  ]) {
    await copyFile("livraisons/" + file, "dist-demo/" + file);
  }
  process.exit(0);
}
await mkdir("dist", { recursive: true });
await writeFile("dist/index.html", html);
await copyFile("assets/sceau.svg", "dist/icon.svg");
for (const size of [192, 512])
  await copyFile("assets/icon-" + size + ".png", "dist/icon-" + size + ".png");
await writeFile(
  "dist/manifest.webmanifest",
  JSON.stringify({
    id: "/",
    name: "Atelier Olimp’Toitures",
    short_name: "Atelier Olimp",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#efebe3",
    theme_color: "#efebe3",
    share_target: {
      action: "/recevoir-photos",
      method: "POST",
      enctype: "multipart/form-data",
      params: {
        files: [
          { name: "photos", accept: ["image/jpeg", "image/png", "image/webp"] },
        ],
      },
    },
    shortcuts: [
      { name: "Ajouter des photos", url: "/?action=photos" },
      { name: "Commande vocale", url: "/?action=vocal" },
    ],
    icons: [
      ...[192, 512].map((s) => ({
        src: "/icon-" + s + ".png",
        sizes: s + "x" + s,
        type: "image/png",
        purpose: "any maskable",
      })),
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
    ],
  }),
);
const cache =
  "olimp-atelier-" +
  createHash("sha256").update(html).digest("hex").slice(0, 12);
await build({
  tsconfigRaw,
  entryPoints: ["src/service-worker.js"],
  outfile: "dist/sw.js",
  bundle: true,
  minify: true,
  define: { CACHE_NAME: JSON.stringify(cache) },
});
