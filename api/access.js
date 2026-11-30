import { database } from "../cloud/db.js";
import { configuration, sameOrigin, access } from "../cloud/access.js";
import { SyncError } from "../cloud/store.js";
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  function reply(status, value) {
    res.writeHead(status, {
      "Content-Type": "application/json; charset=utf-8",
    });
    res.end(JSON.stringify(value));
  }
  try {
    if (req.method !== "POST") throw new SyncError(405, "Méthode incorrecte.");
    const cfg = configuration();
    sameOrigin(req, cfg);
    if (!/^application\/json\b/i.test(req.headers["content-type"] || ""))
      throw new SyncError(415, "JSON attendu.");
    let input = req.body;
    if (input === undefined) {
      let size = 0;
      const bufs = [];
      for await (const b of req) {
        size += b.length;
        if (size > 65536) throw new SyncError(413, "Requête trop longue.");
        bufs.push(b);
      }
      input = Buffer.concat(bufs).toString();
    }
    if (typeof input === "string") {
      try {
        input = JSON.parse(input);
      } catch {
        throw new SyncError(400, "Requête illisible.");
      }
    }
    return reply(200, await access(req, res, await database(), cfg, input));
  } catch (e) {
    reply(e instanceof SyncError ? e.status : 503, {
      error:
        e instanceof SyncError
          ? e.message
          : "Le service d’accès est indisponible.",
    });
  }
}
