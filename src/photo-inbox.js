import Dexie from "dexie";
const db = new Dexie("olimp-photo-inbox-v1");
db.version(1).stores({ devices: "id", batches: "id,created,salt" });
const DAY = 86400000;
const rsa = { name: "RSA-OAEP", hash: "SHA-256" };
export const photoAccept = "image/jpeg,image/png,image/webp";
export function validatePhotos(files) {
  if (!files.length || files.length > 20)
    throw Error("Choisis entre une et vingt photos.");
  if (
    files.some(
      (f) =>
        !photoAccept.split(",").includes(f.type) ||
        !f.size ||
        f.size > 16 * 1024 * 1024,
    )
  )
    throw Error(
      "Choisis des photos JPEG, PNG ou WebP de moins de 16 Mo chacune.",
    );
  if (files.reduce((n, f) => n + f.size, 0) > 48 * 1024 * 1024)
    throw Error("Le lot dépasse 48 Mo. Partage les photos en plusieurs fois.");
}
export async function enableInbox(session) {
  if (session.demo) return;
  const prev = await db.devices.get("active");
  if (prev?.salt === session.salt) return;
  const pair = await crypto.subtle.generateKey(
    { ...rsa, modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) },
    true,
    ["encrypt", "decrypt"],
  );
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const secret = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    session.key,
    await crypto.subtle.exportKey("pkcs8", pair.privateKey),
  );
  const pub = await crypto.subtle.exportKey("jwk", pair.publicKey);
  await db.transaction("rw", db.devices, async () => {
    const current = await db.devices.get("active");
    if (current?.salt !== session.salt)
      await db.devices.put({
        id: "active",
        salt: session.salt,
        iv,
        secret,
        pub,
      });
  });
}
async function prune() {
  await db.batches
    .where("created")
    .below(Date.now() - DAY)
    .delete();
}
export async function receivePhotos(files) {
  validatePhotos(files);
  await prune();
  const device = await db.devices.get("active");
  if (!device) throw Error("setup");
  const pub = await crypto.subtle.importKey("jwk", device.pub, rsa, false, [
    "encrypt",
  ]);
  const key = await crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    true,
    ["encrypt", "decrypt"],
  );
  const wrapped = await crypto.subtle.encrypt(
    rsa,
    pub,
    await crypto.subtle.exportKey("raw", key),
  );
  const id = crypto.randomUUID(),
    parts = [];
  for (const file of files) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const header = new TextEncoder().encode(
      JSON.stringify([file.name, file.type]) + "\n",
    );
    const bytes = await new Blob([header, file]).arrayBuffer();
    parts.push({
      iv,
      cipher: await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, bytes),
    });
  }
  await db.batches.put({
    id,
    created: Date.now(),
    salt: device.salt,
    wrapped,
    parts,
  });
  return id;
}
export async function nextBatch(session, requested) {
  await prune();
  if (requested) {
    const b = await db.batches.get(requested);
    if (b?.salt === session.salt) return b;
  }
  return db.batches.where("salt").equals(session.salt).first();
}
export async function readBatch(session, batch) {
  const d = await db.devices.get("active");
  if (!d || batch.salt !== session.salt || d.salt !== session.salt)
    throw Error("Déverrouille l’atelier qui a reçu ces photos.");
  const pk = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: d.iv },
    session.key,
    d.secret,
  );
  const priv = await crypto.subtle.importKey("pkcs8", pk, rsa, false, [
    "decrypt",
  ]);
  const raw = await crypto.subtle.decrypt(rsa, priv, batch.wrapped);
  const key = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, [
    "decrypt",
  ]);
  return Promise.all(
    batch.parts.map(async (p) => {
      const bytes = new Uint8Array(
        await crypto.subtle.decrypt(
          { name: "AES-GCM", iv: p.iv },
          key,
          p.cipher,
        ),
      );
      const end = bytes.indexOf(10),
        [name, type] = JSON.parse(
          new TextDecoder().decode(bytes.subarray(0, end)),
        );
      return new File([bytes.subarray(end + 1)], name, { type });
    }),
  );
}
export const dropBatch = (id) => db.batches.delete(id);
