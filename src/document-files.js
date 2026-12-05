import { signatureBlob } from "./signature-file";
import { PDFDocument } from "pdf-lib";
import { referralFile } from "./referral-sheet";

import { genererPdfDevis, genererPdfFacture } from "./voltis/pdf";
import { genererXmlFacturX } from "./voltis/facturx";
import { creerPdfRemise } from "./kit/report";
import { taxValues } from "./model";

export function commercialSnapshot(data, job) {
  return {
    client: structuredClone(data.clients.find((c) => c.id === job.clientId)),
    settings: structuredClone(data.settings),
    address: job.address,
    title: job.title,
  };
}
export function bankDetails(doc, settings) {
  const company = doc.snapshot?.settings.entreprise || settings.entreprise;
  return {
    iban: doc.bank?.iban ?? company.iban ?? "",
    bic: doc.bank?.bic ?? company.bic ?? "",
    show:
      doc.bank?.show ??
      (!!company.iban &&
        doc.kind === "facture" &&
        doc.modePaiement === "virement"),
  };
}
export function bankError(bank) {
  if (!bank.show) return "";
  const iban = bank.iban.replace(/\s/g, "").toUpperCase(),
    bic = bank.bic.replace(/\s/g, "").toUpperCase();
  if (!iban) return "Saisis l’IBAN à afficher.";
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban))
    return "Vérifie le format de l’IBAN.";
  const digits = (iban.slice(4) + iban.slice(0, 4)).replace(/[A-Z]/g, (c) =>
    String(c.charCodeAt(0) - 55),
  );
  let remainder = 0;
  for (const digit of digits) remainder = (remainder * 10 + Number(digit)) % 97;
  if (remainder !== 1) return "Vérifie la clé de contrôle de l’IBAN.";
  if (bic && !/^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(bic))
    return "Le BIC contient 8 ou 11 caractères.";
  return "";
}
export function commercialFile(doc, data, job, example, xml = false) {
  if (!xml && doc.kind === "devis" && doc.signature)
    return signatureBlob(doc.signature);
  const info = doc.snapshot || commercialSnapshot(data, job),
    settings = structuredClone(info.settings);
  const bank = bankDetails(doc, settings);
  const show =
    bank.show &&
    doc.subtype !== "avoir" &&
    (doc.kind === "devis" || doc.modePaiement === "virement");
  if (doc.statut === "brouillon" && show && bankError(bank))
    throw Error(bankError(bank));
  settings.entreprise.iban = show
    ? bank.iban
        .replace(/\s/g, "")
        .toUpperCase()
        .match(/.{1,4}/g)
        ?.join(" ") || ""
    : "";
  settings.entreprise.bic = show
    ? bank.bic.toUpperCase().replace(/\s/g, "")
    : "";
  settings.defauts.conditionsPaiement = doc.conditions || "";
  const printable = {
    ...doc,
    ...taxValues(doc),
    lignes: doc.lignes.map((l) => ({
      ...l,
      prixUnitaireHT: Number(l.prixUnitaireHT),
      quantite: Number(l.quantite),
      remisePourcent: Number(l.remisePourcent),
    })),
    chantier: { nom: info.title, adresse: info.address },
    notes: [
      doc.linkedNumber &&
        (doc.subtype === "avoir"
          ? "Facture d’origine · "
          : "Devis de référence · ") + doc.linkedNumber,
      doc.notes,
      example && "Exemple fictif de démonstration",
    ]
      .filter(Boolean)
      .join("\n"),
  };
  if (xml) return genererXmlFacturX(printable, info.client, settings);
  return (doc.kind === "devis" ? genererPdfDevis : genererPdfFacture)(
    printable,
    info.client,
    settings,
  ).output("blob");
}
function prestationsDuChantier(data, job) {
  const devis = (data.docs || [])
    .filter((d) => d.kind === "devis" && d.jobId === job?.id && d.statut === "accepte")
    .sort((a, b) => String(b.dateCreation || "").localeCompare(String(a.dateCreation || "")))[0];
  if (!devis) return {};
  const nombre = (v) =>
    new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(Number(v) || 0).replace(/[\u202f\u00a0]/g, " ");
  return {
    devisNumero: devis.numero,
    prestations: devis.lignes
      .filter((l) => l.designation && Number(l.quantite) > 0)
      .map((l) => ({
        designation: l.designation,
        quantite: nombre(l.quantite) + " " + (l.unite === "forfait" ? "forfait" : l.unite || ""),
      })),
  };
}
export async function reportFile(report, data, job, example, photoChoices) {
  if (report.signature) return signatureBlob(report.signature);
  const info = report.delivery || commercialSnapshot(data, job);
  const e = info.entreprise || data.settings.entreprise;
  const pdf = await creerPdfRemise(
    {
      p: {
        ...report,
        zones: report.zones.map((z) => ({
          ...z,
          photos: z.photos.map((p) => ({
            ...p,
            data:
              p.data ||
              data.photos?.find((x) => x.id === p.sourcePhotoId)?.data,
          })),
        })),
        nom: info.title,
        client: info.client?.nom || "",
        ref: info.address,
      },
      identite: {
        entreprise: e.nom,
        logo: e.logoDataUrl,
        adresse: [e.adresse, e.codePostal, e.ville].filter(Boolean).join(" "),
        siret: e.siret,
        email: e.email,
        telephone: e.telephone,
      },
      fictif: example,
      photoChoices,
      // Les prestations du devis accepté du chantier, en quantités seulement :
      // les prix appartiennent à la facture.
      ...prestationsDuChantier(data, job),
      assurance: (info.settings || data.settings)?.assuranceDecennale,
    },
    "dossier",
  );
  return new Blob([pdf], { type: "application/pdf" });
}

export function jobReferralFile(report, data, job, example) {
  const entreprise =
    report.delivery?.contactSettings?.entreprise ||
    report.delivery?.entreprise ||
    data.settings.entreprise;
  return referralFile(
    { entreprise, review: data.settings.review },
    { title: report.delivery?.title || job.title },
    example,
  );
}

export async function reportPrintFile(report, data, job, example) {
  const reportPdf = await reportFile(report, data, job, example);
  const printCopy = await PDFDocument.load(await reportPdf.arrayBuffer());
  const sheet = jobReferralFile(report, data, job, example);
  const leaflet = await PDFDocument.load(await sheet.arrayBuffer());
  for (const page of await printCopy.copyPages(
    leaflet,
    leaflet.getPageIndices(),
  ))
    printCopy.addPage(page);
  return new Blob([await printCopy.save()], { type: "application/pdf" });
}
