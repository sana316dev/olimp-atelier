// Local WebAuthn fixture. Uses a new disposable database on loopback only.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import pg from "pg";
import access from "../api/access.js";
import coffre from "../api/coffre.js";
const url = new URL(process.env.OLIMP_TEST_PG_ADMIN);
if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
  throw Error("PostgreSQL de recette local requis.");
const admin = new pg.Client({ connectionString: url.href });
const name = "olimp_access_" + randomBytes(8).toString("hex");
await admin.connect();
await admin.query("CREATE DATABASE " + name);
url.pathname = "/" + name;
process.env.POSTGRES_URL = url.href;
const files = {
  "/": "index.html",
  "/sw.js": "sw.js",
  "/manifest.webmanifest": "manifest.webmanifest",
  "/icon.svg": "icon.svg",
  "/icon-192.png": "icon-192.png",
  "/icon-512.png": "icon-512.png",
};
const types = {
  html: "text/html",
  js: "application/javascript",
  webmanifest: "application/manifest+json",
  svg: "image/svg+xml",
  png: "image/png",
};
const server = createServer(async (req, res) => {
  const path = new URL(req.url, "http://localhost").pathname;
  if (path === "/api/access") return access(req, res);
  if (path === "/api/coffre") return coffre(req, res);
  if (!Object.hasOwn(files, path)) {
    res.writeHead(404);
    res.end();
    return;
  }
  const file = files[path];
  res.setHeader("Content-Type", types[file.split(".").pop()]);
  res.end(await readFile(new URL("../dist/" + file, import.meta.url)));
});
server.listen(0, "127.0.0.1", () => {
  const origin = "http://localhost:" + server.address().port;
  process.env.OLIMP_ACCESS = JSON.stringify({
    ...JSON.parse(process.env.OLIMP_TEST_MEMBERS),
    origin,
  });
  console.log(origin);
});
process.on("SIGTERM", async () => {
  server.closeAllConnections();
  server.close();
  await admin.query("DROP DATABASE " + name + " WITH (FORCE)");
  await admin.end();
  process.exit(0);
});
