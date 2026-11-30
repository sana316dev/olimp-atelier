import { build } from "esbuild";
import { readFile, writeFile, mkdir, copyFile } from "node:fs/promises";
import { createHash } from "node:crypto";
const result = await build({
  plugins: [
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
  loader: { ".webp": "dataurl", ".png": "dataurl", ".svg": "dataurl" },
  define: { "process.env.NODE_ENV": '"production"' },
  target: ["es2021"],
});
const code = result.outputFiles[0].text.replace(/<\/script/gi, "<\\/script"),
  css = await readFile("src/style.css", "utf8");
const icon = await readFile("assets/sceau.svg", "base64");
const html =
  '<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="theme-color" content="#f6f7fb"><link rel="icon" href="data:image/svg+xml;base64,' +
  icon +
  '"><title>Olimp’Toitures · Atelier</title><style>' +
  css +
  '</style></head><body><div id="root"></div><script>' +
  code +
  "</script></body></html>";
await mkdir("dist", { recursive: true });
await writeFile("dist/index.html", html);
await copyFile("assets/sceau.svg", "dist/icon.svg");
await writeFile(
  "dist/manifest.webmanifest",
  JSON.stringify({
    id: "/",
    name: "Atelier Olimp’Toitures",
    short_name: "Atelier Olimp",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#f6f7fb",
    theme_color: "#f6f7fb",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
    ],
  }),
);
const cache =
  "olimp-atelier-" +
  createHash("sha256").update(html).digest("hex").slice(0, 12);
await writeFile(
  "dist/sw.js",
  `const name=${JSON.stringify(cache)};self.addEventListener('install',e=>e.waitUntil(caches.open(name).then(c=>c.addAll(['/','/manifest.webmanifest','/icon.svg'])).then(()=>self.skipWaiting())));self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('olimp-atelier-')&&n!==name).map(n=>caches.delete(n)))).then(()=>self.clients.claim())));self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method==='GET'&&u.origin===self.location.origin&&['/','/index.html','/icon.svg','/manifest.webmanifest'].includes(u.pathname))e.respondWith(fetch(e.request).catch(()=>caches.match(u.pathname==='/index.html'?'/':u.pathname)));});`,
);
