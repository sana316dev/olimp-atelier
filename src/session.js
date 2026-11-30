import {
  local,
  store,
  seal,
  openEnvelope,
  keyFor,
  randomSalt,
  api,
  encodeDeviceToken,
  decodeDeviceToken,
} from "./vault";
import { blank, demo, put, today } from "./model";
import { formaterNumero } from "./voltis/numerotation";
import {
  checkBilling,
  preserveLedger,
  preserveSignatures,
  lastNumber,
} from "./billing";
import { mergeRecords } from "./merge";
export function demoSession() {
  return { demo: true, data: demo() };
}
export async function enter(mode, pass, token, file) {
  if (!globalThis.crypto?.subtle)
    throw Error(
      "Ouvre l’atelier sur localhost ou en HTTPS pour utiliser le coffre privé.",
    );
  const prev = await local();
  if (prev && mode !== "unlock")
    throw Error(
      "Un coffre existe déjà sur cet appareil. Déverrouille-le pour importer une sauvegarde.",
    );
  if (mode === "unlock" && !prev) throw Error("Aucun coffre sur cet appareil.");
  if (mode === "create" && pass.length < 12)
    throw Error("Choisis une phrase de passe d’au moins 12 caractères.");
  let remote = null,
    env;
  const enrolling =
    process.env.OLIMP_PRIVATE_ONLY && (mode === "create" || mode === "import");
  if (enrolling) {
    remote = await api("coffre", token);
    if (remote.env)
      throw Error(
        "Cet atelier existe déjà. Choisis « Relier un deuxième appareil » pour le retrouver.",
      );
  }
  if (mode === "remote") {
    remote = await api("coffre", token);
    if (!remote.env)
      throw Error("Le serveur ne contient encore aucun atelier.");
    env = remote.env;
  } else if (mode === "import") env = JSON.parse(await file.text());
  else if (mode === "unlock") env = prev.env;
  const salt = env?.salt || randomSalt(),
    key = await keyFor(pass, salt),
    data = env ? await openEnvelope(env, key) : blank();
  if (enrolling) {
    env ??= await seal(data, key, salt);
    const result = await api("coffre", token, {
      base: 0,
      env,
      initialSeq: lastNumber(data.docs),
    });
    remote = { ...result, env };
  }
  const rec =
    prev ||
    (await store(
      env || (await seal(data, key, salt)),
      0,
      remote?.version || 0,
      !remote,
      remote?.env || null,
      token ? await encodeDeviceToken(token, key) : undefined,
    ));
  return {
    demo: false,
    data,
    key,
    salt,
    rec,
    token: token || (await decodeDeviceToken(rec.deviceAuth, key)),
  };
}
export async function persist(s, data) {
  preserveSignatures(s.data, data);
  if (s.demo) return { ...s, data };
  preserveLedger(s.data.docs, data.docs);
  const env = await seal(data, s.key, s.salt),
    rec = await store(env, s.rec.rev, s.rec.remote, true, s.rec.baseEnv);
  return { ...s, data, rec };
}
export async function sync(s, token, pullOnly = false, document = null) {
  if (s.demo) throw Error("Ouvre ton atelier privé pour le synchroniser.");
  const remote = await api("coffre", token, undefined, s.rec);
  if (remote.env && remote.env.salt !== s.salt)
    throw Error("Ce serveur est associé à un autre coffre.");
  let data = s.data;
  if (pullOnly || remote.version !== s.rec.remote) {
    if (!remote.env)
      throw Error("Le coffre distant est vide. Conserve la sauvegarde locale.");
    const theirs = await openEnvelope(remote.env, s.key);
    if (pullOnly || !s.rec.dirty) data = theirs;
    else if (s.rec.baseEnv)
      data = mergeRecords(
        await openEnvelope(s.rec.baseEnv, s.key),
        data,
        theirs,
      );
    else
      throw Error(
        "Aucun historique commun. Exporte ta copie locale avant de reprendre la version du serveur.",
      );
  }
  preserveSignatures(s.data, data);
  const baseline = remote.version === 0 ? lastNumber(data.docs) : remote.seq;
  if (remote.version && (s.rec.dirty || document)) {
    const head = await openEnvelope(remote.env, s.key);
    preserveLedger(head.docs, data.docs);
    preserveSignatures(head, data);
    if (lastNumber(data.docs) > remote.seq)
      throw Error("Le compteur de cette sauvegarde dépasse celui du serveur.");
  }
  let number;
  if (document) {
    const original = data.docs.find((d) => d.id === document.id);
    if (original && original.statut !== "brouillon") return sync(s, token);
    if (
      original &&
      JSON.stringify(original) !==
        JSON.stringify(s.data.docs.find((d) => d.id === document.id))
    )
      throw Error(
        "Ce brouillon a changé sur un autre appareil. Synchronise et rouvre-le avant émission.",
      );
    checkBilling(document, data.docs);
    number = baseline + 1;
    const issued = {
      ...document,
      numero: formaterNumero("F-", number),
      dateEmission: today(),
      statut: document.fullyPaid ? "payee" : "envoyee",
    };
    data = { ...data, docs: put(data.docs, issued) };
  }
  const send = !pullOnly && (document || s.rec.dirty);
  let version = remote.version,
    env = remote.env;
  if (send) {
    env = await seal(data, s.key, s.salt);
    const result = await api("coffre", token, {
      base: version,
      env,
      issue: number,
      initialSeq: remote.version === 0 ? baseline : undefined,
    });
    version = result.version;
  }
  const rec = await store(
    env,
    s.rec.rev,
    version,
    false,
    env,
    token !== s.token ? await encodeDeviceToken(token, s.key) : undefined,
  );
  return { ...s, data, rec, token };
}

export async function unlink(s) {
  const rec = await store(
    s.rec.env,
    s.rec.rev,
    s.rec.remote,
    s.rec.dirty,
    s.rec.baseEnv,
    null,
  );
  return { ...s, rec, token: "" };
}
