import pg from "pg";
import { initialize, SyncError } from "./store.js";

let pool, ready;
export async function database() {
  const url = process.env.POSTGRES_URL || process.env.DATABASE_URL;
  if (!url) throw new SyncError(503, "La base privée doit être connectée.");
  if (!pool) {
    pool = new pg.Pool({
      connectionString: url,
      max: 3,
      connectionTimeoutMillis: 8000,
      idleTimeoutMillis: 10000,
      allowExitOnIdle: true,
    });
    pool.on("error", () => {});
  }
  ready ??= initialize(pool).catch((error) => {
    ready = undefined;
    throw error;
  });
  await ready;
  return pool;
}
