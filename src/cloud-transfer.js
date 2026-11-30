// Keep every request and response within the Vercel Function body limit.
export const PART_SIZE = 1024 * 1024;
export const MAX_LENGTH = 128 * PART_SIZE;
export const PROTOCOL = "olimp-parts-v1";
export const FORMAT = "olimp-atelier-v1";

export async function readCloud(head, request) {
  if (!head.env) return head;
  const parts = [];
  for (let index = 0; index < Math.ceil(head.length / PART_SIZE); index++) {
    const result = await request("?version=" + head.version + "&part=" + index);
    const expected = Math.min(PART_SIZE, head.length - PART_SIZE * index);
    if (typeof result.part !== "string" || result.part.length !== expected)
      throw Error("Transfert incomplet. Relance la synchronisation.");
    parts.push(result.part);
  }
  return {
    version: head.version,
    seq: head.seq,
    env: { ...head.env, payload: parts.join("") },
  };
}

export async function writeCloud({ env, ...counter }, request) {
  const { payload, ...envelope } = env;
  if (payload.length > MAX_LENGTH)
    throw Error(
      "Le coffre dépasse la capacité de synchronisation de 128 Mio. Exporte une sauvegarde.",
    );
  const { upload } = await request("", {
    action: "begin",
    ...counter,
    env: envelope,
    length: payload.length,
  });
  for (let offset = 0; offset < payload.length; offset += PART_SIZE) {
    await request("", {
      action: "part",
      upload,
      index: offset / PART_SIZE,
      part: payload.slice(offset, offset + PART_SIZE),
    });
  }
  return request("", { action: "publish", upload });
}
