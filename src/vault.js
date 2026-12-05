import currentMark from "../assets/sceau.png";
import Dexie from "dexie";
import { PROTOCOL, readCloud, writeCloud } from "./cloud-transfer.js";
import { completerCatalogue } from "./model";
const db = new Dexie("olimp-atelier-prive-v1");
db.version(1).stores({ vault: "id" });
const encoder = new TextEncoder();
export function base64(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 16384)
    s += String.fromCharCode(...bytes.subarray(i, i + 16384));
  return btoa(s);
}
export const un64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export const randomSalt = () =>
  base64(crypto.getRandomValues(new Uint8Array(16)));
export async function keyFor(pass, salt) {
  const material = await crypto.subtle.importKey(
    "raw",
    encoder.encode(pass),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", iterations: 310000, salt: un64(salt) },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}
export async function seal(data, key, salt) {
  const iv = crypto.getRandomValues(new Uint8Array(12)),
    raw = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      key,
      encoder.encode(JSON.stringify(data)),
    );
  return {
    format: "olimp-atelier-v1",
    salt,
    iv: base64(iv),
    payload: base64(new Uint8Array(raw)),
  };
}
export async function openEnvelope(env, key) {
  if (env?.format !== "olimp-atelier-v1")
    throw Error("Ce fichier ne correspond pas à une sauvegarde de l’atelier.");
  let text;
  try {
    text = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: un64(env.iv) },
      key,
      un64(env.payload),
    );
  } catch {
    throw Error("Mot de passe incorrect ou sauvegarde endommagée.");
  }
  const data = JSON.parse(new TextDecoder().decode(text));
  if (
    data.schema !== 1 ||
    !["clients", "jobs", "docs", "reports", "catalog", "templates"].every((k) =>
      Array.isArray(data[k]),
    ) ||
    !data.settings?.entreprise
  )
    throw Error("Format de dossier incompatible.");
  completerCatalogue(data);
  // Refresh only the original defaults in the live settings. Issued and signed snapshots keep their identity.
  const company = data.settings.entreprise;
  if (company.nom === "Olimp’Toitures · Olimpio De Azevedo")
    company.nom = "Olimp’Toiture · Olimpio De Azevedo";
  if (
    company.logoDataUrl?.length === 19882 &&
    company.logoDataUrl.startsWith("data:image/png;base64,")
  ) {
    const bytes = await crypto.subtle.digest(
      "SHA-256",
      encoder.encode(company.logoDataUrl),
    );
    const hash = Array.from(new Uint8Array(bytes), (x) =>
      x.toString(16).padStart(2, "0"),
    ).join("");
    if (
      hash ===
      "05eb8d8c1142e66bd611c3a61d38a3eb7b48b6c3ed9035603e1c220d2c0ff407"
    )
      company.logoDataUrl = currentMark;
  }
  return data;
}
export const local = () => db.vault.get("active");
export const rememberDevice = (device) =>
  db.vault.put({ id: "member-device-" + device.email, device });
export const savedDevices = async () =>
  (await db.vault.where("id").startsWith("member-device-").toArray()).map(
    (row) => row.device,
  );
export async function store(
  env,
  expected,
  remote,
  dirty,
  baseEnv = null,
  deviceAuth = undefined,
) {
  return db.transaction("rw", db.vault, async () => {
    const prev = await local();
    if ((prev?.rev || 0) !== expected)
      throw Error(
        "Un autre onglet a enregistré une modification. Rouvre le coffre pour la retrouver.",
      );
    if (
      prev &&
      dirty &&
      (!prev.backedAt || Date.now() - prev.backedAt > 86400000)
    ) {
      await db.vault.put({ id: "snapshot-" + Date.now(), env: prev.env });
      const ids = (await db.vault.toCollection().primaryKeys())
        .filter((k) => String(k).startsWith("snapshot-"))
        .sort();
      await db.vault.bulkDelete(ids.slice(0, Math.max(0, ids.length - 5)));
      prev.backedAt = Date.now();
    }
    const record = {
      id: "active",
      rev: expected + 1,
      env,
      remote,
      dirty,
      baseEnv,
      deviceAuth: deviceAuth === undefined ? prev?.deviceAuth : deviceAuth,
      backedAt: prev?.backedAt || 0,
    };
    await db.vault.put(record);
    return record;
  });
}
async function request(path, token, body) {
  if (!/^https?:$/.test(location.protocol))
    throw Error(
      "Ouvre la version installée sur le serveur privé pour synchroniser.",
    );
  let res;
  try {
    res = await fetch("/api/" + path, {
      cache: "no-store",
      method: body ? "POST" : "GET",
      headers: {
        ...(process.env.OLIMP_HOSTED
          ? {}
          : { Authorization: "Bearer " + token }),
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  } catch {
    throw Error("Serveur inaccessible. Les dossiers restent sur cet appareil.");
  }
  const value = await res.json().catch(() => ({}));
  if (!res.ok)
    throw Object.assign(Error(value.error || "Service privé indisponible."), {
      status: res.status,
    });
  return value;
}
// Both server implementations are same-origin. A GET negotiates the transport before each write.
let chunked = false;
export async function api(path, token, body, cached) {
  const send = (suffix, value) => request(path + suffix, token, value);
  if (body) return chunked ? writeCloud(body, send) : send("", body);
  const head = await send("");
  chunked = head.protocol === PROTOCOL;
  if (!chunked) return head;
  if (
    cached?.baseEnv &&
    head.version === cached.remote &&
    head.env?.iv === cached.baseEnv.iv &&
    head.env.salt === cached.baseEnv.salt &&
    head.length === cached.baseEnv.payload.length
  )
    return { ...head, env: cached.baseEnv };
  return readCloud(head, send);
}
export function download(content, name, type) {
  const blob =
      content instanceof Blob ? content : new Blob([content], { type }),
    url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export const snapshots = () =>
  db.vault.where("id").startsWith("snapshot-").reverse().toArray();

export async function encodeDeviceToken(token, key) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const bytes = await crypto.subtle.encrypt(
    {
      name: "AES-GCM",
      iv,
      additionalData: encoder.encode("olimp-device-token"),
    },
    key,
    encoder.encode(token),
  );
  return { iv: base64(iv), bytes: base64(new Uint8Array(bytes)) };
}
export async function decodeDeviceToken(value, key) {
  if (!value) return "";
  const bytes = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: un64(value.iv),
      additionalData: encoder.encode("olimp-device-token"),
    },
    key,
    un64(value.bytes),
  );
  return new TextDecoder().decode(bytes);
}
