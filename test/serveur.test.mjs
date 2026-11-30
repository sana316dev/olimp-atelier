import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:net";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
test("Le serveur refuse les accès anonymes et sérialise deux émissions concurrentes", async () => {
  const reserved = createServer();
  reserved.listen(0, "127.0.0.1");
  await once(reserved, "listening");
  const port = reserved.address().port;
  await new Promise((r) => reserved.close(r));
  const dir = await mkdtemp(join(tmpdir(), "atelier-tests-")),
    token = randomBytes(28).toString("hex");
  const child = spawn(process.execPath, ["server.mjs"], {
    env: {
      ...process.env,
      PORT: String(port),
      OLIMP_DATA_DIR: dir,
      OLIMP_SYNC_TOKEN: token,
    },
    stdio: "ignore",
  });
  const done = once(child, "exit");
  const url = "http://127.0.0.1:" + port + "/api/coffre",
    headers = {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    };
  const env = {
    format: "olimp-atelier-v1",
    salt: "exemple-de-sel",
    iv: "test",
    payload: "chiffre",
  };
  const push = (body) =>
    fetch(url, { method: "POST", headers, body: JSON.stringify(body) });
  try {
    for (let i = 0; i < 80; i++) {
      try {
        const result = await fetch(url);
        assert.equal(result.status, 401);
        break;
      } catch {
        await delay(30);
      }
    }
    assert.equal((await fetch(url)).status, 401);
    assert.equal((await push({ base: 0, env, initialSeq: 40 })).status, 200);
    const both = await Promise.all([
      push({ base: 1, env, issue: 41 }),
      push({ base: 1, env, issue: 41 }),
    ]);
    assert.deepEqual(both.map((x) => x.status).sort(), [200, 409]);
    assert.equal((await push({ base: 2, env, issue: 43 })).status, 409);
    assert.equal(
      (await push({ base: 2, env: { ...env, salt: "autre" } })).status,
      409,
    );
    assert.equal((await fetch(url, { headers }).then((r) => r.json())).seq, 41);
    assert.equal(
      (await fetch(new URL("/private-data/atelier.json", url))).status,
      404,
    );
    assert.equal(
      JSON.parse(await readFile(join(dir, "atelier.json"), "utf8")).version,
      2,
    );
  } finally {
    child.kill();
    await done;
    await rm(dir, { recursive: true, force: true });
  }
});
