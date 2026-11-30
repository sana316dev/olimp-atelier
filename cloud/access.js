import {
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} from "@simplewebauthn/server";
import { SyncError, transaction } from "./store.js";

const sessionCookie = "__Host-olimp-session",
  challengeCookie = "__Host-olimp-challenge";
const digest = (value) => createHash("sha256").update(value).digest();
const denied = () => {
  throw new SyncError(
    403,
    "Accès refusé. Vérifie ton invitation ou ta clé d’accès.",
  );
};
export function configuration() {
  let cfg;
  try {
    cfg = JSON.parse(process.env.OLIMP_ACCESS || "{}");
  } catch {}
  const key = process.env.OLIMP_ACCESS_KEY;
  const emails = Object.keys(cfg?.members || {});
  if (
    !cfg?.origin ||
    !key ||
    !/^[\w-]{43}$/.test(key) ||
    !emails.length ||
    emails.length > 2 ||
    emails.some(
      (e) =>
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ||
        e !== e.toLowerCase() ||
        !/^[a-f0-9]{64}$/.test(cfg.members[e]),
    )
  )
    throw new SyncError(503, "Les accès nominatifs doivent être configurés.");
  const url = new URL(cfg.origin);
  if (
    url.origin !== cfg.origin ||
    (url.protocol !== "https:" && url.hostname !== "localhost")
  )
    throw new SyncError(
      503,
      "L’adresse officielle de l’atelier doit être configurée.",
    );
  return { ...cfg, key, rpID: url.hostname };
}
const mac = (cfg, s) =>
  createHmac("sha256", Buffer.from(cfg.key, "base64url")).update(s).digest();
function getCookie(req, name) {
  const value = (req.headers.cookie || "")
    .split(/;\s*/)
    .find((v) => v.startsWith(name + "="));
  return value?.slice(name.length + 1) || "";
}
function setCookie(res, name, value, seconds) {
  const current = res.getHeader("Set-Cookie") || [];
  res.setHeader("Set-Cookie", [
    ...current,
    name +
      "=" +
      value +
      "; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=" +
      seconds,
  ]);
}
export function sameOrigin(req, cfg) {
  if (req.headers.origin !== cfg.origin) denied();
}
function ticket(res, cfg, details) {
  const value = Buffer.from(
    JSON.stringify({ ...details, until: Date.now() + 300000 }),
  ).toString("base64url");
  setCookie(
    res,
    challengeCookie,
    value + "." + mac(cfg, value).toString("base64url"),
    300,
  );
}
function getTicket(req, cfg, purpose) {
  const [v, sig] = getCookie(req, challengeCookie).split(".");
  if (
    !v ||
    !sig ||
    !/^[\w-]{43}$/.test(sig) ||
    !timingSafeEqual(mac(cfg, v), Buffer.from(sig, "base64url"))
  )
    denied();
  const t = JSON.parse(Buffer.from(v, "base64url").toString());
  if (t.until <= Date.now() || t.purpose !== purpose) denied();
  return t;
}
async function consumed(db, challenge) {
  await db.query(
    "DELETE FROM olimp_private.used_challenge WHERE expires < now()",
  );
  const used = await db.query(
    "INSERT INTO olimp_private.used_challenge VALUES ($1,now()+interval '6 minutes') ON CONFLICT DO NOTHING",
    [challenge],
  );
  if (!used.rowCount) denied();
}
export function sessionDigest(req) {
  const value = getCookie(req, sessionCookie);
  if (!/^[\w-]{43}$/.test(value))
    throw new SyncError(401, "Vérifie ton identité avec ta clé d’accès.");
  return digest(value);
}
export async function memberSession(db, cfg, hash, fresh = false) {
  const {
    rows: [row],
  } = await db.query(
    `SELECT email FROM olimp_private.login WHERE digest=$1 AND expires>now()
    AND (NOT $2::boolean OR created > now()-interval '5 minutes')`,
    [hash, fresh],
  );
  if (!row || !Object.hasOwn(cfg.members, row.email))
    throw new SyncError(
      401,
      "Vérifie de nouveau ton identité avec ta clé d’accès.",
    );
  return row.email;
}
export async function access(req, res, db, cfg, data) {
  const action = data?.action;
  if (action === "logout") {
    await db.query("DELETE FROM olimp_private.login WHERE digest=$1", [
      digest(getCookie(req, sessionCookie)),
    ]);
    setCookie(res, sessionCookie, "", 0);
    setCookie(res, challengeCookie, "", 0);
    return {};
  }
  if (action === "register-options") {
    const email = String(data.email || "")
        .trim()
        .toLowerCase(),
      invitation = String(data.invitation || "").trim();
    if (
      !Object.hasOwn(cfg.members, email) ||
      !timingSafeEqual(
        digest(invitation),
        Buffer.from(cfg.members[email], "hex"),
      )
    )
      denied();
    if (
      (
        await db.query("SELECT 1 FROM olimp_private.member WHERE email=$1", [
          email,
        ])
      ).rowCount
    )
      throw new SyncError(
        409,
        "Cette invitation a déjà servi. Utilise ta clé d’accès personnelle.",
      );
    const options = await generateRegistrationOptions({
      rpName: "Atelier Olimp’Toitures",
      rpID: cfg.rpID,
      userID: new Uint8Array(mac(cfg, "user/" + email)),
      userName: email,
      attestationType: "none",
      authenticatorSelection: {
        residentKey: "required",
        userVerification: "required",
      },
    });
    ticket(res, cfg, {
      purpose: "register",
      challenge: options.challenge,
      email,
      invite: cfg.members[email],
    });
    return options;
  }
  if (action === "register") {
    const t = getTicket(req, cfg, "register");
    if (cfg.members[t.email] !== t.invite) denied();
    let result;
    try {
      result = await verifyRegistrationResponse({
        response: data.response,
        expectedChallenge: t.challenge,
        expectedOrigin: cfg.origin,
        expectedRPID: cfg.rpID,
        requireUserVerification: true,
      });
    } catch {
      denied();
    }
    if (!result.verified) denied();
    const c = result.registrationInfo.credential;
    await transaction(db, async (conn) => {
      await consumed(conn, t.challenge);
      const inserted = await conn.query(
        "INSERT INTO olimp_private.member(email,credential,pubkey,counter) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING",
        [t.email, c.id, Buffer.from(c.publicKey), c.counter],
      );
      if (!inserted.rowCount) denied();
    });
    setCookie(res, challengeCookie, "", 0);
    return { registered: true };
  }
  if (action === "login-options") {
    const options = await generateAuthenticationOptions({
      rpID: cfg.rpID,
      userVerification: "required",
    });
    ticket(res, cfg, { purpose: "login", challenge: options.challenge });
    return options;
  }
  if (action === "login") {
    const t = getTicket(req, cfg, "login");
    const result = await transaction(db, async (conn) => {
      const {
        rows: [member],
      } = await conn.query(
        "SELECT * FROM olimp_private.member WHERE credential=$1 FOR UPDATE",
        [data.response?.id || ""],
      );
      if (
        !member ||
        !Object.hasOwn(cfg.members, member.email) ||
        data.response?.response?.userHandle !==
          mac(cfg, "user/" + member.email).toString("base64url")
      )
        denied();
      const cred = {
        id: member.credential,
        publicKey: new Uint8Array(member.pubkey),
        counter: Number(member.counter),
      };
      let proof;
      try {
        proof = await verifyAuthenticationResponse({
          response: data.response,
          expectedChallenge: t.challenge,
          expectedOrigin: cfg.origin,
          expectedRPID: cfg.rpID,
          credential: cred,
          requireUserVerification: true,
        });
      } catch {
        denied();
      }
      if (!proof.verified) denied();
      await consumed(conn, t.challenge);
      await conn.query(
        "UPDATE olimp_private.member SET counter=$1 WHERE email=$2",
        [proof.authenticationInfo.newCounter, member.email],
      );
      await conn.query(
        "DELETE FROM olimp_private.login WHERE expires<=now() OR digest=$1",
        [digest(getCookie(req, sessionCookie))],
      );
      const session = randomBytes(32).toString("base64url");
      await conn.query(
        "INSERT INTO olimp_private.login(digest,email,expires) VALUES($1,$2,now()+interval '12 hours')",
        [digest(session), member.email],
      );
      return {
        session,
        device: {
          email: member.email,
          id: cred.id,
          publicKey: member.pubkey.toString("base64"),
          until: Date.now() + 48 * 3600000,
        },
      };
    });
    setCookie(res, sessionCookie, result.session, 43200);
    setCookie(res, challengeCookie, "", 0);
    return result.device;
  }
  if (action === "recovery-key") {
    const email = await memberSession(db, cfg, sessionDigest(req), true);
    const {
      rows: [row],
    } = await db.query(
      "UPDATE olimp_private.member SET recovery_key=coalesce(recovery_key,$2) WHERE email=$1 RETURNING recovery_key",
      [email, randomBytes(32)],
    );
    return { email, key: row.recovery_key.toString("base64") };
  }
  throw new SyncError(400, "Action inconnue.");
}
