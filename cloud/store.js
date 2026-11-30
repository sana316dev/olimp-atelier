import { randomUUID } from "node:crypto";
import {
  FORMAT,
  MAX_LENGTH,
  PART_SIZE,
  PROTOCOL,
} from "../src/cloud-transfer.js";

export class SyncError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
function invalid() {
  throw new SyncError(400, "Transfert de coffre invalide.");
}
function conflict() {
  throw new SyncError(
    409,
    "La version distante a changé ou le transfert a expiré. Relance la synchronisation.",
  );
}
const integer = (value) => Number.isSafeInteger(value) && value >= 0;
export async function transaction(pool, work) {
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    const value = await work(db);
    await db.query("COMMIT");
    return value;
  } catch (error) {
    await db.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    db.release();
  }
}

export function initialize(pool) {
  return transaction(pool, async (db) => {
    await db.query("SELECT pg_advisory_xact_lock(14321984, 1)");
    await db.query(`
      CREATE SCHEMA IF NOT EXISTS olimp_private;
      REVOKE ALL ON SCHEMA olimp_private FROM PUBLIC;
      CREATE TABLE IF NOT EXISTS olimp_private.upload (
        id uuid PRIMARY KEY, created_at timestamptz NOT NULL DEFAULT now(),
        base bigint NOT NULL, seq bigint NOT NULL, salt text NOT NULL, iv text NOT NULL,
        length integer NOT NULL CHECK (length > 0)
      );
      CREATE TABLE IF NOT EXISTS olimp_private.part (
        upload uuid REFERENCES olimp_private.upload(id) ON DELETE CASCADE,
        idx integer NOT NULL, data text NOT NULL, PRIMARY KEY (upload, idx)
      );
      CREATE TABLE IF NOT EXISTS olimp_private.head (
        id integer PRIMARY KEY CHECK (id = 1), version bigint NOT NULL DEFAULT 0,
        seq bigint NOT NULL DEFAULT 0, upload uuid REFERENCES olimp_private.upload(id)
      );
      CREATE TABLE IF NOT EXISTS olimp_private.member (
        email text PRIMARY KEY, credential text NOT NULL UNIQUE, pubkey bytea NOT NULL,
        counter bigint NOT NULL, recovery_key bytea
      );
      CREATE TABLE IF NOT EXISTS olimp_private.login (
        digest bytea PRIMARY KEY, email text NOT NULL REFERENCES olimp_private.member(email),
        created timestamptz NOT NULL DEFAULT now(), expires timestamptz NOT NULL
      );
      CREATE TABLE IF NOT EXISTS olimp_private.used_challenge (
        challenge text PRIMARY KEY, expires timestamptz NOT NULL
      );
      INSERT INTO olimp_private.head(id) VALUES (1) ON CONFLICT DO NOTHING;
    `);
  });
}

export async function read(pool, params) {
  if (params.has("part") || params.has("version")) {
    const index = params.get("part"),
      version = params.get("version");
    if (!/^\d{1,3}$/.test(index) || !/^\d{1,16}$/.test(version)) invalid();
    const { rows } = await pool.query(
      `SELECT p.data FROM olimp_private.head h JOIN olimp_private.part p ON p.upload = h.upload
       WHERE h.id = 1 AND h.version = $1 AND p.idx = $2`,
      [version, index],
    );
    if (!rows.length) conflict();
    return { part: rows[0].data };
  }
  const {
    rows: [head],
  } = await pool.query(
    `SELECT h.version, h.seq, u.salt, u.iv, u.length FROM olimp_private.head h
     LEFT JOIN olimp_private.upload u ON h.upload = u.id WHERE h.id = 1`,
  );
  return {
    protocol: PROTOCOL,
    version: Number(head.version),
    seq: Number(head.seq),
    length: head.length,
    env: head.salt ? { format: FORMAT, salt: head.salt, iv: head.iv } : null,
  };
}

export async function write(pool, data) {
  if (data?.action === "begin") {
    const { base, issue, initialSeq, env, length } = data;
    if (
      !integer(base) ||
      !integer(length) ||
      length < 4 ||
      length % 4 ||
      length > MAX_LENGTH ||
      env?.format !== FORMAT ||
      typeof env.salt !== "string" ||
      typeof env.iv !== "string" ||
      !/^[A-Za-z0-9+/]{22}==$/.test(env.salt) ||
      !/^[A-Za-z0-9+/]{16}$/.test(env.iv) ||
      (issue !== undefined && !integer(issue)) ||
      (initialSeq !== undefined && (!integer(initialSeq) || base !== 0))
    )
      invalid();
    return transaction(pool, async (db) => {
      const head = await read(db, new URLSearchParams());
      const start = initialSeq ?? head.seq;
      if (
        head.version !== base ||
        (head.env && head.env.salt !== env.salt) ||
        (issue !== undefined && issue !== start + 1)
      )
        conflict();
      // Incomplete uploads never become visible and expire on the next transfer.
      await db.query(`DELETE FROM olimp_private.upload u WHERE created_at < now() - interval '24 hours'
        AND NOT EXISTS (SELECT 1 FROM olimp_private.head h WHERE h.upload = u.id)`);
      const upload = randomUUID();
      await db.query(
        "INSERT INTO olimp_private.upload(id, base, seq, salt, iv, length) VALUES ($1,$2,$3,$4,$5,$6)",
        [upload, base, issue ?? start, env.salt, env.iv, length],
      );
      return { upload };
    });
  }
  if (
    !["part", "publish"].includes(data?.action) ||
    typeof data.upload !== "string" ||
    !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(data.upload)
  )
    invalid();
  return transaction(pool, async (db) => {
    // Publication serializes the invoice counter and the change of active vault.
    const {
      rows: [head],
    } = await db.query(
      "SELECT upload, version, seq FROM olimp_private.head WHERE id = 1 " +
        (data.action === "publish" ? "FOR UPDATE" : "FOR SHARE"),
    );
    if (head.upload === data.upload && data.action === "publish")
      return { version: Number(head.version), seq: Number(head.seq) };
    const {
      rows: [upload],
    } = await db.query(
      "SELECT base, seq, length FROM olimp_private.upload WHERE id = $1 FOR UPDATE",
      [data.upload],
    );
    if (!upload || upload.base !== head.version) conflict();
    const count = Math.ceil(upload.length / PART_SIZE);
    if (data.action === "part") {
      const { index, part } = data;
      if (
        !integer(index) ||
        index >= count ||
        typeof part !== "string" ||
        part.length !==
          Math.min(PART_SIZE, upload.length - PART_SIZE * index) ||
        !/^[A-Za-z0-9+/]+={0,2}$/.test(part) ||
        (index < count - 1 && part.endsWith("="))
      )
        invalid();
      const saved = await db.query(
        `INSERT INTO olimp_private.part(upload, idx, data) VALUES ($1,$2,$3)
         ON CONFLICT (upload, idx) DO UPDATE SET data = EXCLUDED.data WHERE part.data = EXCLUDED.data`,
        [data.upload, index, part],
      );
      if (!saved.rowCount) conflict();
      return { saved: true };
    }
    const {
      rows: [parts],
    } = await db.query(
      "SELECT count(*) AS count FROM olimp_private.part WHERE upload = $1",
      [data.upload],
    );
    if (Number(parts.count) !== count)
      throw new SyncError(
        409,
        "Le transfert est incomplet. Relance la synchronisation.",
      );
    await db.query(
      "UPDATE olimp_private.head SET version = version + 1, seq = $1, upload = $2 WHERE id = 1",
      [upload.seq, data.upload],
    );
    if (head.upload)
      await db.query("DELETE FROM olimp_private.upload WHERE id = $1", [
        head.upload,
      ]);
    return { version: Number(head.version) + 1, seq: Number(upload.seq) };
  });
}
