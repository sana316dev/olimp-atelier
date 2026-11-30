import { createHash, timingSafeEqual } from "node:crypto";
import pg from "pg";
import { initialize, read, write, SyncError } from "../cloud/store.js";
import { PART_SIZE } from "../src/cloud-transfer.js";

const digest = (value) => createHash("sha256").update(value).digest();
let pool, ready;
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  const json = (status, value) => {
    res.writeHead(status, {
      "Content-Type": "application/json; charset=utf-8",
    });
    res.end(JSON.stringify(value));
  };
  try {
    const token = process.env.OLIMP_SYNC_TOKEN || "";
    if (token.length < 24)
      throw new SyncError(
        503,
        "La liaison privée doit être configurée sur Vercel.",
      );
    if (
      !timingSafeEqual(
        digest(req.headers.authorization || ""),
        digest("Bearer " + token),
      )
    )
      throw new SyncError(401, "Clé de liaison incorrecte.");
    if (!["GET", "POST"].includes(req.method)) {
      res.setHeader("Allow", "GET, POST");
      throw new SyncError(405, "Méthode incorrecte.");
    }
    const url = process.env.POSTGRES_URL || process.env.DATABASE_URL;
    if (!url)
      throw new SyncError(
        503,
        "La base de l’atelier doit être connectée sur Vercel.",
      );
    if (!pool) {
      pool = new pg.Pool({
        connectionString: url,
        max: 3,
        connectionTimeoutMillis: 8000,
        idleTimeoutMillis: 10000,
        allowExitOnIdle: true,
      });
      pool.on("error", () => {}); // pg discards idle connections closed by the provider.
    }
    ready ??= initialize(pool).catch((error) => {
      ready = undefined;
      throw error;
    });
    await ready;
    if (req.method === "GET")
      return json(
        200,
        await read(pool, new URL(req.url, "http://localhost").searchParams),
      );
    if (!/^application\/json\b/i.test(req.headers["content-type"] || ""))
      throw new SyncError(415, "Un transfert JSON est attendu.");
    let body = req.body;
    if (body === undefined) {
      let size = 0;
      const buffers = [];
      for await (const part of req) {
        size += part.length;
        if (size > PART_SIZE + 8192)
          throw new SyncError(413, "Fragment trop volumineux.");
        buffers.push(part);
      }
      body = Buffer.concat(buffers).toString();
    }
    if (typeof body === "string") {
      try {
        body = JSON.parse(body);
      } catch {
        throw new SyncError(400, "Transfert illisible.");
      }
    }
    return json(200, await write(pool, body));
  } catch (error) {
    if (error instanceof SyncError)
      return json(error.status, { error: error.message });
    return json(503, {
      error:
        "La base privée est indisponible. Réessaie après vérification de la liaison.",
    });
  }
}
