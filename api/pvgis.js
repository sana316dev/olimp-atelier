import { pvgis } from "../cloud/pvgis.js";
export default async function handler(req, res) {
  const q = Object.fromEntries(new URL(req.url, "http://x").searchParams);
  const r = req.method === "GET" ? await pvgis(q) : { status: 405, body: { error: "Méthode incorrecte." } };
  res.writeHead(r.status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": r.cache || "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  res.end(JSON.stringify(r.body));
}
