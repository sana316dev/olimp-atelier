import { jsPDF } from "jspdf";
import { measureText } from "./roof-measure";
import { prixOuvrage, recapPrix } from "./prix";
import mark from "../assets/sceau.png";

const fr = (value) =>
  new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 })
    .format(value)
    .replace(/[\u202f\u00a0]/g, " ");

const formatImage = (data) =>
  /^data:image\/webp/i.test(String(data)) ? "WEBP" : "JPEG";

// A4 laissée au client à la fin de la visite : le plan réduit, les ouvrages
// repérés avec leurs cotes et ce qu'il faut retenir. Une page, pas un dossier —
// c'est la mise en page qui compte, le dessin du plan existe déjà.
export function feuilleRouteFile(report, example = false) {
  const pdf = new jsPDF({ unit: "mm", format: "a4", compress: true });
  const vue = (report.views || [])[0];
  pdf.setProperties({
    title: "Feuille de route · " + report.site,
    author: "Olimp’Toiture",
  });

  pdf.setFillColor("#282425");
  pdf.rect(0, 0, 210, 26, "F");
  pdf.addImage(mark, "PNG", 14, 2, 20, 20);
  pdf.setTextColor("#ffffff");
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(14);
  pdf.text("OLIMP’TOITURE", 39, 12);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  pdf.text(
    "Feuille de route de visite" + (example ? " · exemple fictif" : ""),
    39,
    19,
  );

  let y = 38;
  pdf.setTextColor("#282425");
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(20);
  pdf.text(report.site, 17, y);
  y += 7;
  pdf.setFont("helvetica", "normal");
  pdf.setTextColor("#373536");
  pdf.setFontSize(10);
  const sousTitre = [
    report.address,
    report.date?.split("-").reverse().join("/"),
  ]
    .filter(Boolean)
    .join(" · ");
  if (sousTitre) {
    pdf.text(pdf.splitTextToSize(sousTitre, 176), 17, y);
    y += 5.5;
  }
  if (report.company) {
    pdf.text(
      "Pour " + report.company + (report.contact ? " · " + report.contact : ""),
      17,
      y,
    );
    y += 5.5;
  }
  y += 2;

  // Plan réduit : assez grand pour retrouver l'ouvrage sur le toit, assez
  // petit pour laisser la place à la liste et à l'encadré.
  if (vue?.image) {
    const maxW = 150,
      maxH = 74,
      scale = Math.min(maxW / vue.width, maxH / vue.height),
      w = vue.width * scale,
      h = vue.height * scale,
      left = 17 + (176 - w) / 2;
    pdf.addImage(vue.image, formatImage(vue.image), left, y, w, h, undefined, "FAST");
    const pos = (p) => [left + p.x * scale, y + p.y * scale];
    for (const m of vue.marks || []) {
      const pts = m.points.map(pos);
      const ring = m.kind === "area" ? [...pts, pts[0]] : pts;
      pdf.setDrawColor(
        m.kind === "area" ? "#8e431d" : m.kind === "line" ? "#276142" : "#a23b2a",
      );
      pdf.setLineWidth(0.6);
      for (let i = 1; i < ring.length; i++)
        pdf.line(...ring[i - 1], ...ring[i]);
      const [cx, cy] = pts[0];
      pdf.setFillColor(
        m.kind === "area" ? "#8e431d" : m.kind === "line" ? "#276142" : "#a23b2a",
      );
      pdf.circle(cx, cy, 2.6, "F");
      pdf.setTextColor("#ffffff");
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(8);
      pdf.text(String(m.number), cx, cy + 1, { align: "center" });
    }
    y += h + 7;
  }

  pdf.setTextColor("#282425");
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(12);
  pdf.text("Ouvrages repérés", 17, y);
  y += 6;

  const marques = (vue?.marks || []).slice(0, 14);
  pdf.setFontSize(10);
  for (const m of marques) {
    const prix = vue ? prixOuvrage(m, vue.reference) : null;
    const cote = vue ? measureText(m, vue.reference) : "";
    const droite = [cote, prix ? fr(prix.total) + " € HT" : ""]
      .filter(Boolean)
      .join(" · ");
    pdf.setFont("helvetica", "bold");
    pdf.setTextColor("#282425");
    pdf.text(String(m.number), 17, y);
    pdf.setFont("helvetica", "normal");
    pdf.setTextColor("#373536");
    const lignes = pdf.splitTextToSize(m.label, droite ? 112 : 168);
    pdf.text(lignes.slice(0, 2), 23, y);
    if (droite) {
      pdf.setFont("helvetica", "bold");
      pdf.text(droite, 193, y, { align: "right" });
    }
    y += Math.max(6, lignes.slice(0, 2).length * 4.6 + 1.5);
    pdf.setDrawColor("#e2d8cc");
    pdf.setLineWidth(0.2);
    pdf.line(17, y - 2.4, 193, y - 2.4);
  }
  if ((vue?.marks || []).length > marques.length) {
    pdf.setFont("helvetica", "italic");
    pdf.setTextColor("#625654");
    pdf.text(
      "+ " + ((vue.marks || []).length - marques.length) + " autre(s) ouvrage(s)",
      17,
      y,
    );
    y += 6;
  }
  const chiffre = vue ? recapPrix(vue.marks || [], vue.reference) : null;
  if (chiffre?.chiffres) {
    pdf.setFont("helvetica", "bold");
    pdf.setTextColor("#282425");
    pdf.setFontSize(10.5);
    pdf.text("Total chiffré : " + fr(chiffre.total.total) + " € HT", 17, y);
    y += 6;
  }

  const retenir = report.warning || vue?.notes || "";
  if (retenir) {
    const lignes = pdf.splitTextToSize(
      String(retenir).replace(/[\u202f\u00a0]/g, " "),
      160,
    );
    const hauteur = Math.min(lignes.length, 6) * 4.8 + 13;
    pdf.setFillColor("#fdf3ea");
    pdf.setDrawColor("#c98b5f");
    pdf.setLineWidth(0.4);
    pdf.roundedRect(17, y, 176, hauteur, 3, 3, "FD");
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(10);
    pdf.setTextColor("#8e431d");
    pdf.text("À retenir", 23, y + 7);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(10);
    pdf.setTextColor("#373536");
    lignes.slice(0, 6).forEach((ligne, i) => pdf.text(ligne, 23, y + 14 + i * 4.8));
    y += hauteur + 6;
  }

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8.5);
  pdf.setTextColor("#625654");
  pdf.text("Feuille remise au client · ne vaut pas devis signé.", 17, 289);
  pdf.text("Olimp’Toiture · Montbrison", 193, 289, { align: "right" });
  return pdf.output("blob");
}
