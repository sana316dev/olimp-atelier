import { invoice, line, totauxDocument, today } from "./model";
export const names = {
  standard: "Facture",
  acompte: "Facture d’acompte",
  solde: "Facture de solde",
  avoir: "Avoir",
};
export const docName = (d) =>
  d.kind === "devis" ? "Devis" : names[d.subtype || "standard"];
export const cents = (n) => Math.round((Number(n) + Number.EPSILON) * 100);
export function invoiceFrom(quote, docs, subtype, deposit) {
  const siblings = docs.filter(
    (x) => x.devisId === quote.id && x.subtype !== "avoir",
  );
  const existing = siblings.find((x) => (x.subtype || "standard") === subtype);
  if (existing) return existing;
  if (
    siblings.some((x) => (x.subtype || "standard") === "standard") ||
    (subtype === "standard" && siblings.length)
  )
    throw Error("Un parcours de facturation est déjà ouvert pour ce devis.");
  const f = {
    ...invoice(quote),
    id: quote.id + "-" + subtype,
    subtype,
    linkedNumber: quote.numero,
  };
  if (subtype === "acompte") {
    const ht = totauxDocument(quote.lignes, false, 0).totalHT;
    if (
      cents(deposit) <= 0 ||
      !Number.isFinite(Number(deposit)) ||
      cents(deposit) >= cents(ht)
    )
      throw Error(
        "Choisis un acompte HT positif et inférieur au total HT du devis.",
      );
    f.lignes = [
      {
        ...line(),
        designation: "Acompte sur devis " + quote.numero,
        prixUnitaireHT: cents(deposit) / 100,
      },
    ];
  } else if (subtype === "solde") {
    const paid = siblings.find(
      (x) => x.subtype === "acompte" && x.statut === "payee",
    );
    if (!paid || docs.some((x) => x.creditOf === paid.id))
      throw Error("Un acompte réglé est nécessaire pour préparer le solde.");
    f.depositId = paid.id;
    f.depositNumber = paid.numero;
    f.lignes = [
      ...f.lignes,
      {
        ...line(),
        designation: "Déduction de l’acompte facturé " + paid.numero,
        prixUnitaireHT: -totauxDocument(paid.lignes, false, 0).totalHT,
        deduction: true,
      },
    ];
  }
  return f;
}
export function creditFrom(source, docs) {
  if (source.statut === "brouillon" || source.subtype === "avoir")
    throw Error("Choisis une facture émise.");
  if (
    source.subtype === "acompte" &&
    docs.some((d) => d.depositId === source.id)
  )
    throw Error(
      "Cet acompte est déjà repris dans une facture de solde. Vérifie la régularisation avec le comptable.",
    );
  return (
    docs.find((x) => x.creditOf === source.id) || {
      ...structuredClone(source),
      id: source.id + "-avoir",
      numero: "PROVISOIRE",
      subtype: "avoir",
      creditOf: source.id,
      linkedNumber: source.numero,
      statut: "brouillon",
      dateEmission: today(),
      dateEcheance: today(),
      acompteVerse: 0,
      payments: [],
      notes: "Annulation intégrale de la facture " + source.numero,
    }
  );
}
export function checkBilling(doc, all) {
  const group = all.filter(
    (x) => x.id !== doc.id && x.kind === "facture" && x.devisId === doc.devisId,
  );
  if (doc.subtype === "avoir") {
    if (
      !all.some((x) => x.id === doc.creditOf && x.statut !== "brouillon") ||
      group.some((x) => x.creditOf === doc.creditOf)
    )
      throw Error(
        "Cette facture ne peut pas recevoir un deuxième avoir intégral.",
      );
    if (group.some((x) => x.depositId === doc.creditOf))
      throw Error("Un solde fait déjà référence à cet acompte.");
  } else {
    const siblings = group.filter(
      (x) => x.subtype !== "avoir" && x.statut !== "brouillon",
    );
    if (
      siblings.some(
        (x) =>
          (x.subtype || "standard") === "standard" ||
          (doc.subtype || "standard") === "standard" ||
          x.subtype === doc.subtype,
      )
    )
      throw Error(
        "Ce devis a déjà été facturé. Synchronise et ouvre sa facture.",
      );
    if (
      doc.subtype === "solde" &&
      (!group.some((x) => x.id === doc.depositId && x.statut === "payee") ||
        group.some((x) => x.creditOf === doc.depositId))
    )
      throw Error("Vérifie la facture d’acompte avant d’émettre le solde.");
  }
}

// Les encaissements peuvent progresser après émission. Les données imprimées
// et les identifiants des pièces déjà émises doivent parcourir toute restauration.
export function preserveLedger(previous, next) {
  const issued = (docs) =>
    docs.filter((d) => d.kind === "facture" && d.statut !== "brouillon");
  const legal = (d) => {
    const { payments, statut, ...snapshot } = d;
    return JSON.stringify(snapshot);
  };
  const current = new Map(issued(next).map((d) => [d.id, d]));
  const numbers = new Set();
  for (const d of current.values()) {
    if (numbers.has(d.numero))
      throw Error("Deux pièces portent le même numéro. Vérifie la sauvegarde.");
    numbers.add(d.numero);
  }
  for (const before of issued(previous)) {
    const after = current.get(before.id);
    if (
      !after ||
      legal(before) !== legal(after) ||
      (before.payments || []).some(
        (p) =>
          !(after.payments || []).some(
            (x) => x.id === p.id && x.date === p.date && x.amount === p.amount,
          ),
      )
    )
      throw Error(
        "Cette sauvegarde omet ou modifie une pièce déjà émise ou encaissée.",
      );
  }
}
export function lastNumber(docs) {
  return Math.max(
    0,
    ...docs
      .filter((d) => d.kind === "facture" && d.statut !== "brouillon")
      .map((d) => Number(/^F-(\d+)$/.exec(d.numero)?.[1]) || 0),
  );
}

export function preserveSignatures(before, after) {
  for (const key of ["docs", "reports"]) {
    for (const record of before[key] || []) {
      if (!record.signature) continue;
      const next = (after[key] || []).find((x) => x.id === record.id);
      if (!next) throw Error("La sauvegarde omet un document signé.");
      const immutable = ({ remis, ...rest }) => rest;
      if (
        JSON.stringify(immutable(record)) !== JSON.stringify(immutable(next)) ||
        (record.remis && next.remis !== record.remis)
      )
        throw Error(
          "Le document signé doit être conservé dans sa version d’origine.",
        );
    }
  }
}
