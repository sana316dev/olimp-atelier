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
  if (reception) {
    stamp.addImage(seal, "PNG", 15, 12, 12, 12);
    stamp.setFont("helvetica", "bold");
    stamp.setFontSize(15);
    stamp.setTextColor("#202321");
    stamp.text("Olimp’Toitures", 30, 17.5);
    stamp.setFont("helvetica", "normal");
    stamp.setFontSize(9);
    stamp.text("Couverture & zinguerie", 30, 23);
    stamp.setFont("helvetica", "bold");
    stamp.setFontSize(8);
    stamp.text(
      example ? "ACCORD DU CLIENT · EXEMPLE FICTIF" : "ACCORD DU CLIENT",
      195,
      18,
      { align: "right" },
    );
    stamp.setDrawColor("#cfc7b9");
    stamp.line(15, 29, 195, 29);
    stamp.setDrawColor("#9a482a");
    stamp.setLineWidth(0.45);
    stamp.line(15, 29, 46, 29);
    stamp.setFont("times", "normal");
    stamp.setFontSize(31);
    stamp.text("Procès-verbal de réception", 17, 51);
    y = 65;
  } else {
    stamp.setFillColor(164, 77, 39);
    stamp.rect(0, 0, 210, 3, "F");
    stamp.setFont("helvetica", "bold");
    stamp.setFontSize(21);
    stamp.text("Bon pour accord", 17, 29);
    stamp.setFontSize(10);
    stamp.text("Olimp’Toitures" + (example ? " · Exemple fictif" : ""), 17, 39);
    y = 57;
  }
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
  stamp.setFont("helvetica", "normal");
  paragraph(reference + " · " + chantier);
  if (reception) {
    stamp.setFont("times", "italic");
    stamp.setTextColor("#874327");
  }
  paragraph(consent, reception ? 14 : 11);
  stamp.setFont("helvetica", "normal");
  stamp.setTextColor("#202321");
  if (reception && photoChoices) {
    stamp.setFont("helvetica", "bold");
    paragraph("Publication des photos du chantier", 11);
    stamp.setFont("helvetica", "normal");
    for (const decision of photoDecisions(photoChoices))
      paragraph(decision, 10);
  }
  paragraph("Signataire : " + signer);
  paragraph(
    "Signé sur place le " +
      new Intl.DateTimeFormat("fr-FR", {
        dateStyle: "long",
        timeStyle: "long",
        timeZone: "Europe/Paris",
      }).format(new Date(at)),
  );
  if (y > 198) {
    stamp.addPage();
    y = 22;
  }
  stamp.setDrawColor(218, 207, 192);
  if (reception) {
    stamp.setFillColor("#f6f3eb");
    stamp.roundedRect(17, y, 176, 48, 2, 2, "FD");
    stamp.setFont("helvetica", "bold");
    stamp.setFontSize(8);
    stamp.setTextColor("#605d55");
    stamp.text("SIGNATURE DU CLIENT", 188, y + 42, { align: "right" });
  } else stamp.roundedRect(17, y, 144, 48, 3, 3);
  stamp.setDrawColor(32, 37, 41);
  stamp.setLineWidth(0.65);
  stamp.setLineCap("round");
  for (const stroke of paths)
    for (let i = 1; i < stroke.length; i++) {
      const [x1, y1] = stroke[i - 1],
        [x2, y2] = stroke[i];
      stamp.line(
        19 + x1 * 140,
        y + 2 + y1 * 44,
        19 + x2 * 140,
        y + 2 + y2 * 44,
      );
    }
  y += 60;
  paragraph("Empreinte SHA-256 du document présenté", 9);
  paragraph(hash, 8);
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
