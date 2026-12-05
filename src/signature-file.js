import seal from "../assets/sceau.png";
import { jsPDF } from "jspdf";
import { PDFDocument } from "pdf-lib";
import { photoDecisions } from "./photo-permissions";
import { base64, un64 } from "./vault";

export const signatureBlob = (sig) =>
  new Blob([un64(sig.pdf)], { type: "application/pdf" });
export function signatureConsent(kind) {
  return kind === "devis"
    ? "J’ai lu ce devis et ses conditions. Je donne mon accord pour les travaux et le montant indiqués."
    : "Je prononce la réception des travaux décrits dans ce document, avec les réserves qui y sont consignées le cas échéant.";
}
export async function signPdf({
  blob,
  kind,
  reference,
  chantier,
  signer,
  paths,
  photoChoices,
  example,
}) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const hash = Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
    (n) => n.toString(16).padStart(2, "0"),
  ).join("");
  const at = new Date().toISOString(),
    consent = signatureConsent(kind);
  const stamp = new jsPDF();
  const reception = kind === "reception";
  let y;
  // Bandeau sombre commun aux documents de l'atelier.
  stamp.setFillColor("#282425");
  stamp.rect(0, 0, 210, 29, "F");
  stamp.addImage(seal, "PNG", 14, 4, 21, 21);
  stamp.setFont("helvetica", "bold");
  stamp.setFontSize(15);
  stamp.setTextColor("#ffffff");
  stamp.text("OLIMP’TOITURE", 40, 14);
  stamp.setFont("helvetica", "normal");
  stamp.setFontSize(9);
  stamp.text("Couverture & zinguerie", 40, 20.5);
  stamp.setFont("helvetica", "bold");
  stamp.setFontSize(8);
  stamp.setTextColor("#e0a37f");
  stamp.text(
    (reception ? "ACCORD DU CLIENT" : "BON POUR ACCORD") + (example ? " · EXEMPLE FICTIF" : ""),
    196,
    16,
    { align: "right" },
  );
  stamp.setTextColor("#202321");
  stamp.setFont("times", "normal");
  stamp.setFontSize(30);
  stamp.text(reception ? "Procès-verbal de réception" : "Bon pour accord", 17, 50);
  stamp.setDrawColor("#c0622f");
  stamp.setLineWidth(0.6);
  stamp.line(17, 55, 47, 55);
  y = 66;
  function paragraph(text, size = 11) {
    stamp.setFontSize(size);
    for (const l of stamp.splitTextToSize(text, 174)) {
      if (y > 269) {
        stamp.addPage();
        y = 22;
      }
      stamp.text(l, 17, y);
      y += size * 0.5;
    }
    y += 5;
  }
  function carte(titre, valeur, x, w) {
    stamp.setFillColor("#f6f2ec");
    stamp.roundedRect(x, y, w, 18, 2, 2, "F");
    stamp.setFont("helvetica", "bold");
    stamp.setFontSize(6.5);
    stamp.setTextColor("#7a736a");
    stamp.text(titre.toUpperCase(), x + 4, y + 6, { charSpace: 0.3 });
    stamp.setFontSize(10);
    stamp.setTextColor("#26415e");
    stamp.text(stamp.splitTextToSize(valeur, w - 8)[0] || "", x + 4, y + 13);
  }
  carte("Document", reference, 17, 86);
  carte("Chantier", chantier, 107, 86);
  y += 26;
  stamp.setFont("times", "italic");
  stamp.setTextColor("#874327");
  paragraph(consent, 13);
  stamp.setFont("helvetica", "normal");
  stamp.setTextColor("#202321");
  if (reception && photoChoices) {
    stamp.setFont("helvetica", "bold");
    paragraph("Publication des photos du chantier", 11);
    stamp.setFont("helvetica", "normal");
    for (const decision of photoDecisions(photoChoices)) paragraph(decision, 10);
  }
  if (y > 190) {
    stamp.addPage();
    y = 22;
  }
  carte("Signataire", signer, 17, 86);
  carte(
    "Signé sur place le",
    new Intl.DateTimeFormat("fr-FR", {
      dateStyle: "long",
      timeStyle: "long",
      timeZone: "Europe/Paris",
    }).format(new Date(at)),
    107,
    86,
  );
  y += 26;
  stamp.setDrawColor(218, 207, 192);
  stamp.setFillColor("#fbf9f5");
  stamp.roundedRect(17, y, 176, 52, 2, 2, "FD");
  stamp.setFont("helvetica", "bold");
  stamp.setFontSize(7);
  stamp.setTextColor("#7a736a");
  stamp.text("SIGNATURE DU CLIENT", 188, y + 47, { align: "right" });
  stamp.setDrawColor(32, 37, 41);
  stamp.setLineWidth(0.65);
  stamp.setLineCap("round");
  for (const stroke of paths)
    for (let i = 1; i < stroke.length; i++) {
      const [x1, y1] = stroke[i - 1],
        [x2, y2] = stroke[i];
      stamp.line(19 + x1 * 140, y + 3 + y1 * 44, 19 + x2 * 140, y + 3 + y2 * 44);
    }
  y += 62;
  stamp.setFont("helvetica", "bold");
  stamp.setTextColor("#202321");
  paragraph("Empreinte SHA-256 du document présenté", 9);
  stamp.setFont("courier", "normal");
  stamp.setTextColor("#4d4740");
  paragraph(hash, 8);
  stamp.setFont("helvetica", "normal");
  stamp.setTextColor("#7a736a");
  paragraph(
    "Le document relu avant signature est joint à ce PDF : son empreinte permet de vérifier qu’il n’a pas été modifié depuis.",
    8,
  );
  const pdf = await PDFDocument.load(bytes);
  await pdf.attach(bytes, "document-presente.pdf", {
    mimeType: "application/pdf",
    description: "Version relue avant signature",
  });
  const receipt = await PDFDocument.load(stamp.output("arraybuffer"));
  for (const p of await pdf.copyPages(receipt, receipt.getPageIndices()))
    pdf.addPage(p);
  return {
    signer,
    at,
    consent,
    ...(kind === "reception" && photoChoices ? { photoChoices } : {}),
    sourceHash: hash,
    pdf: base64(await pdf.save()),
  };
}
