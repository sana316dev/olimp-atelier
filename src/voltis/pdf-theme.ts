import type jsPDF from "jspdf";

// Palette reprise de la couleur principale de l'application (terre cuite) et
// gabarit commun, pour que tous les PDF générés (devis, factures, dossier
// de préparation, et les futurs documents) restent visuellement cohérents.
export const ACCENT: [number, number, number] = [37, 55, 83];
export const ACCENT_FONCE: [number, number, number] = [35, 49, 71];
export const ACCENT_CLAIR: [number, number, number] = [237, 227, 216];
export const ACCENT_TRES_CLAIR: [number, number, number] = [245, 247, 251];
export const BORDURE: [number, number, number] = [203, 213, 225];
export const GRIS_TEXTE: [number, number, number] = [100, 116, 139];

export const MARGE = 14;
export const LARGEUR_UTILE = 182; // 210mm (A4) - 2 x 14mm de marge

// Numérote les pages en bas à droite ("Page X / N"), une fois le document
// entièrement construit (le nombre total de pages n'est connu qu'à la fin).
export function paginer(doc: jsPDF) {
  const total = doc.getNumberOfPages();
  for (let i = 1; i <= total; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...GRIS_TEXTE);
    doc.text(`Page ${i} / ${total}`, 196, 292, { align: "right" });
    doc.setTextColor(0);
  }
}

// Prépare une blob URL pour affichage dans <PdfPreviewDialog> (iframe dans
// l'appli). Pas de window.open() : peu fiable sur mobile, en particulier
// en PWA installée sur l'écran d'accueil (Safari iOS notamment).
export function pdfVersBlobUrl(doc: jsPDF, titre: string): string {
  doc.setProperties({ title: titre });
  return doc.output("bloburl").toString();
}
