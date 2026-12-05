import { createServer } from "node:http";
import { createHash, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { pvgis } from "./cloud/pvgis.js";
const root = dirname(fileURLToPath(import.meta.url));
const storage = process.env.OLIMP_DATA_DIR || join(root, "private-data");
const token = process.env.OLIMP_SYNC_TOKEN || "";
const digest = (text) => createHash("sha256").update(text).digest();
const assets = {
  "/": ["index.html", "text/html; charset=utf-8"],
  "/index.html": ["index.html", "text/html; charset=utf-8"],
  "/sw.js": ["sw.js", "text/javascript"],
  "/manifest.webmanifest": [
    "manifest.webmanifest",
    "application/manifest+json",
  ],
  "/icon-192.png": ["icon-192.png", "image/png"],
  "/icon-512.png": ["icon-512.png", "image/png"],
  "/icon.svg": ["icon.svg", "image/svg+xml"],
};
let tail = Promise.resolve();
async function readStore() {
  try {
    return JSON.parse(await readFile(join(storage, "atelier.json"), "utf8"));
  } catch (e) {
    if (e.code === "ENOENT") return { version: 0, seq: 0, env: null };
    throw e;
  }
}
async function writeStore(value) {
  await mkdir(storage, { recursive: true, mode: 0o700 });
  const path = join(storage, "atelier.json");
  await writeFile(path + ".tmp", JSON.stringify(value), { mode: 0o600 });
  await rename(path + ".tmp", path);
}
const server = createServer(async (req, res) => {
  const path = (req.url || "").split("?")[0];
  function json(code, payload) {
    res.writeHead(code, {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });
    res.end(JSON.stringify(payload));
  }
  try {
    if (Object.hasOwn(assets, path) && req.method === "GET") {
      const [file, type] = assets[path];
      res.writeHead(200, {
        "Content-Type": type,
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "no-referrer",
        "Cache-Control": "no-cache",
      });
      res.end(await readFile(join(root, "dist", file)));
      return;
    }
    if (path === "/api/pvgis" && req.method === "GET") {
      const r = await pvgis(Object.fromEntries(new URL(req.url, "http://x").searchParams));
      res.writeHead(r.status, {
        "Content-Type": "application/json",
        "Cache-Control": r.cache || "no-store",
        "X-Content-Type-Options": "nosniff",
      });
      res.end(JSON.stringify(r.body));
      return;
    }
    if (path === "/recevoir-photos" && req.method === "POST") {
      res.writeHead(303, {
        Location: "/?reception=activer",
        "Cache-Control": "no-store",
      });
      res.end();
      return;
    }
    if (path !== "/api/coffre")
      return json(404, { error: "Ressource inconnue." });
    if (token.length < 24)
      return json(503, {
        error: "La synchronisation privée doit être configurée sur le serveur.",
      });
    const bearer = req.headers.authorization || "";
    if (!timingSafeEqual(digest(bearer), digest("Bearer " + token)))
      return json(401, { error: "Clé de liaison incorrecte." });
    if (req.method === "GET") {
      await tail;
      return json(200, await readStore());
    }
    if (req.method !== "POST")
      return json(405, { error: "Méthode incorrecte." });
    let size = 0;
    const chunks = [];
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 128 * 1024 * 1024)
        return json(413, { error: "Coffre trop volumineux pour ce serveur." });
      chunks.push(chunk);
    }
    let next;
    try {
      next = JSON.parse(Buffer.concat(chunks).toString());
    } catch {
      return json(400, { error: "Corps illisible." });
    }
    const env = next?.env;
    if (
      env?.format !== "olimp-atelier-v1" ||
      typeof env.payload !== "string" ||
      !env.payload ||
      typeof env.iv !== "string" ||
      typeof env.salt !== "string"
    )
      return json(400, { error: "Coffre chiffré attendu." });
    const work = tail.then(async () => {
      const current = await readStore();
      const start = next.initialSeq ?? current.seq;
      if (
        !Number.isSafeInteger(start) ||
        start < 0 ||
        (next.initialSeq !== undefined && current.version !== 0)
      )
        return json(400, { error: "Compteur initial incompatible." });
      if (
        next.base !== current.version ||
        (current.env && env.salt !== current.env.salt) ||
        (next.issue !== undefined && next.issue !== start + 1)
      )
        return json(409, {
          error:
            "La version distante a changé. Synchronise avant de réessayer.",
        });
      const saved = {
        version: current.version + 1,
        seq: next.issue ?? start,
        env,
      };
      await writeStore(saved);
      json(200, { version: saved.version, seq: saved.seq });
    });
    tail = work.catch(() => {});
    await work;
  } catch (error) {
    console.error(error.name);
    if (!res.headersSent)
      json(500, { error: "Opération interrompue. Réessaie." });
    else res.end();
  }
});
server.listen(
  Number(process.env.PORT || 3210),
  process.env.HOST || "127.0.0.1",
);
