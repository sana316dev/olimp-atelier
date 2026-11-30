import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import pg from "pg";
import handler from "../api/coffre.js";
import {
  PART_SIZE,
  FORMAT,
  readCloud,
  writeCloud,
} from "../src/cloud-transfer.js";

const adminUrl = process.env.OLIMP_TEST_PG_ADMIN;
test(
  "Coffre Vercel sur PostgreSQL, reprise par fragments et compteur atomique",
  { skip: !adminUrl },
  async () => {
    const address = new URL(adminUrl);
    assert.ok(
      ["localhost", "127.0.0.1", "[::1]"].includes(address.hostname),
      "Instance PostgreSQL locale de recette requise.",
    );
    const dbName = "olimp_test_" + randomBytes(10).toString("hex");
    const admin = new pg.Client({ connectionString: adminUrl });
    await admin.connect();
    await admin.query("CREATE DATABASE " + dbName);
    address.pathname = "/" + dbName;
    const token = randomBytes(32).toString("hex");
    process.env.POSTGRES_URL = address.href;
    process.env.OLIMP_SYNC_TOKEN = token;
    const server = createServer(handler);
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const url = "http://127.0.0.1:" + server.address().port + "/api/coffre";
    async function send(suffix, body) {
      const response = await fetch(url + suffix, {
        method: body ? "POST" : "GET",
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      const json = await response.json();
      if (!response.ok)
        throw Object.assign(new Error(json.error), { status: response.status });
      return json;
    }
    try {
      assert.equal((await fetch(url)).status, 401);
      assert.equal((await send("")).env, null);
      const encrypted = randomBytes(4 * PART_SIZE).toString("base64");
      const meta = {
        format: FORMAT,
        salt: randomBytes(16).toString("base64"),
        iv: randomBytes(12).toString("base64"),
      };
      const env = { ...meta, payload: encrypted };
      const start = await send("", {
        action: "begin",
        base: 0,
        initialSeq: 30,
        env: meta,
        length: encrypted.length,
      });
      await send("", {
        action: "part",
        ...start,
        index: 0,
        part: encrypted.slice(0, PART_SIZE),
      });
      await assert.rejects(send("", { action: "publish", ...start }), {
        status: 409,
      });
      assert.equal((await send("")).env, null);
      assert.deepEqual(
        await writeCloud({ base: 0, initialSeq: 30, env }, send),
        { version: 1, seq: 30 },
      );
      assert.deepEqual((await readCloud(await send(""), send)).env, env);
      // Independently staged writes contend for the very same invoice number.
      const small = { ...meta, iv: randomBytes(12).toString("base64") };
      const stage = async () => {
        const up = await send("", {
          action: "begin",
          base: 1,
          issue: 31,
          env: small,
          length: 4,
        });
        await send("", { action: "part", ...up, index: 0, part: "AAAA" });
        await send("", { action: "part", ...up, index: 0, part: "AAAA" });
        return up;
      };
      const contenders = await Promise.all([stage(), stage()]);
      const publish = (up) => send("", { action: "publish", ...up });
      const results = await Promise.allSettled(contenders.map(publish));
      const winner = results.findIndex((r) => r.status === "fulfilled");
      assert.notEqual(winner, -1);
      assert.equal(results[1 - winner].reason.status, 409);
      assert.deepEqual(await publish(contenders[winner]), {
        version: 2,
        seq: 31,
      });
      await assert.rejects(send("?version=1&part=0"), { status: 409 });
      await assert.rejects(writeCloud({ base: 2, issue: 33, env }, send), {
        status: 409,
      });
      await assert.rejects(
        writeCloud(
          {
            base: 2,
            env: { ...env, salt: randomBytes(16).toString("base64") },
          },
          send,
        ),
        { status: 409 },
      );
      const fresh = new pg.Client({ connectionString: address.href });
      await fresh.connect();
      try {
        const {
          rows: [row],
        } = await fresh.query("SELECT version, seq FROM olimp_private.head");
        assert.deepEqual(row, { version: "2", seq: "31" });
      } finally {
        await fresh.end();
      }
    } finally {
      await new Promise((resolve) => server.close(resolve));
      await admin.query("DROP DATABASE " + dbName + " WITH (FORCE)");
      await admin.end();
    }
  },
);
