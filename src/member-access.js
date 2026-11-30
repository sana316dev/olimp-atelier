import {
  startAuthentication,
  startRegistration,
} from "@simplewebauthn/browser";
import { verifyAuthenticationResponse } from "@simplewebauthn/server";
import { base64, un64, savedDevices } from "./vault";

async function post(action, fields = {}) {
  const res = await fetch("/api/access", {
    method: "POST",
    cache: "no-store",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, ...fields }),
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.error || "La vérification a échoué.");
  return data;
}
export async function register(email, invitation) {
  const optionsJSON = await post("register-options", { email, invitation });
  const response = await startRegistration({ optionsJSON });
  return post("register", { response });
}
export async function identify() {
  const optionsJSON = await post("login-options");
  const response = await startAuthentication({ optionsJSON });
  return post("login", { response });
}
export async function identifyOffline() {
  const devices = (await savedDevices()).filter((d) => d.until > Date.now());
  if (!devices.length)
    throw Error("Connecte cet appareil à Internet pour vérifier ton accès.");
  const challenge = base64(crypto.getRandomValues(new Uint8Array(32)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
  const response = await startAuthentication({
    optionsJSON: {
      challenge,
      rpId: location.hostname,
      userVerification: "required",
      allowCredentials: devices.map((d) => ({ id: d.id, type: "public-key" })),
    },
  });
  const device = devices.find((d) => d.id === response.id);
  if (!device) throw Error("Clé d’accès inconnue sur cet appareil.");
  const proof = await verifyAuthenticationResponse({
    response,
    expectedChallenge: challenge,
    expectedOrigin: location.origin,
    expectedRPID: location.hostname,
    credential: {
      id: device.id,
      publicKey: un64(device.publicKey),
      counter: 0,
    },
    requireUserVerification: true,
  });
  if (!proof.verified)
    throw Error("L’identité hors ligne n’a pas pu être vérifiée.");
  return { ...device, offline: true };
}
export function logoutMember() {
  return post("logout").catch(() => {});
}
export async function verifyMember(email) {
  const me = await identify();
  if (me.email !== email) {
    await logoutMember();
    throw Error("Utilise la clé d’accès avec laquelle tu as ouvert l’atelier.");
  }
  return me;
}
async function recoveryKey(identity) {
  const res = await post("recovery-key");
  if (res.email !== identity.email)
    throw Error("Utilise ta clé d’accès personnelle pour cette fiche.");
  return crypto.subtle.importKey("raw", un64(res.key), "AES-GCM", false, [
    "encrypt",
    "decrypt",
  ]);
}
const encoder = new TextEncoder();
const format = "olimp-secours-v1";
function params(file) {
  return {
    name: "AES-GCM",
    iv: un64(file.iv),
    additionalData: encoder.encode(
      JSON.stringify([format, file.origin, file.email, file.salt]),
    ),
  };
}
export async function makeRecoveryFile(pass, salt, identity) {
  const file = {
    format,
    origin: location.origin,
    email: identity.email,
    salt,
    iv: base64(crypto.getRandomValues(new Uint8Array(12))),
  };
  const key = await recoveryKey(identity);
  file.cipher = base64(
    new Uint8Array(
      await crypto.subtle.encrypt(params(file), key, encoder.encode(pass)),
    ),
  );
  return JSON.stringify(file);
}
export async function recoverPhrase(input, salt, identity) {
  if (!input || input.size > 32768)
    throw Error("Sélectionne ta fiche personnelle .olimp-secours.");
  let file;
  try {
    file = JSON.parse(await input.text());
  } catch {}
  if (
    file?.format !== format ||
    file.origin !== location.origin ||
    file.email !== identity.email ||
    (salt && file.salt !== salt)
  )
    throw Error(
      "Cette fiche appartient à un autre compte ou à un autre atelier.",
    );
  const key = await recoveryKey(identity);
  try {
    return new TextDecoder().decode(
      await crypto.subtle.decrypt(params(file), key, un64(file.cipher)),
    );
  } catch {
    throw Error("Fiche de secours invalide ou endommagée.");
  }
}
