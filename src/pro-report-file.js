import { jsPDF } from "jspdf";
import {
  measureText,
  metresPerPixel,
  markColors,
  penteFacteur,
  penteValide,
  shapeAmount,
  totauxSurfaces,
} from "./roof-measure";
import { prixOuvrage, recapPrix } from "./prix";
import { derniereVersion, vueImprimee } from "./verrou";
import {
  barreEchelle,
  formatMetres,
  libelleNord,
  orientationNord,
  pointeNord,
} from "./plan-echelle";
import { TEMPS, cardinal, mesure } from "./weather";
import autoTable from "jspdf-autotable";
import {
  ABERGEMENTS,
  COMMANDES,
  NATURES,
  TRAVAUX,
  alertesSortie,
  debouche,
  dimensionSortie,
  COUVERTURES,
  OUVERTURES,
  POSES,
  RACCORDS,
  alertesFenetre,
  equipementsVue,
  libelleTaille,
  positionsSupports,
  protectionsFenetre, lib } from "./equipements";
const COULEUR_EQ = { "ligne-de-vie": "#c0622f", fenetre: "#2f5f8f", sortie: "#6d4f8f" };
import mark from "../assets/sceau.png";

const fr = (value) =>
  new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 })
    .format(value)
    .replace(/[\u202f\u00a0]/g, " ");

// Les photos de chantier sont stockées en WebP quand le navigateur sait
// l'encoder : jsPDF a besoin du format réel, pas de l'extension du fichier.
const formatImage = (data) =>
  /^data:image\/webp/i.test(String(data)) ? "WEBP" : "JPEG";

// A4 site report, separate from the signed reception. Coordinates stay attached to their source view.
export function proReportFile(report, example = false) {
  const pdf = new jsPDF({ unit: "mm", format: "a4", compress: true });
  const title = "Suivi de chantier";
  let y = 0;
  pdf.setProperties({
    title: title + " · " + report.site,
    author: "Olimp’Toiture",
  });
  function header() {
    pdf.setFillColor("#282425");
    pdf.rect(0, 0, 210, 29, "F");
    pdf.addImage(mark, "PNG", 14, 3, 23, 23);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(15);
    pdf.setTextColor("#ffffff");
    pdf.text("OLIMP’TOITURE", 41, 14);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9);
    pdf.text(example ? "Suivi de chantier · Exemple fictif" : title, 41, 21);
    y = 42;
  }
  function next() {
    pdf.addPage();
    header();
  }
  function room(h) {
    if (y + h > 275) next();
  }
  function text(value, size = 11, bold = false) {
    if (!value) return;
    pdf.setFont("helvetica", bold ? "bold" : "normal");
    pdf.setFontSize(size);
    const lines = pdf.splitTextToSize(
      String(value).replace(/[\u202f\u00a0]/g, " "),
      176,
    );
    for (const line of lines) {
      room(size * 0.48 + 1);
      pdf.setFont("helvetica", bold ? "bold" : "normal");
      pdf.setFontSize(size);
      pdf.setTextColor(bold ? "#352824" : "#373536");
      pdf.text(line, 17, y);
      y += size * 0.47;
    }
    y += 2;
  }
  function block(name, body) {
    if (!body) return;
    room(17);
    text(name, 10, true);
    text(body);
    y += 3;
  }
  // Encadré : une mention qui doit sauter aux yeux (points d'attention du
  // dossier, réserves du client) plutôt qu'un paragraphe au fil du texte.
  function encadre(name, body) {
    if (!body) return;
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(10.5);
    const lignes = pdf.splitTextToSize(
      String(body).replace(/[\u202f\u00a0]/g, " "),
      164,
    );
    const hauteur = lignes.length * 5 + 14;
    room(hauteur + 6);
    const haut = y - 5;
    pdf.setFillColor("#fdf3ea");
    pdf.setDrawColor("#c98b5f");
    pdf.setLineWidth(0.4);
    pdf.roundedRect(17, haut, 176, hauteur, 3, 3, "FD");
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(10);
    pdf.setTextColor("#8e431d");
    pdf.text(name, 23, haut + 8);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(10.5);
    pdf.setTextColor("#373536");
    lignes.forEach((ligne, i) => pdf.text(ligne, 23, haut + 15 + i * 5));
    y = haut + hauteur + 6;
  }
  // Photos d'un même ouvrage : quatre vignettes par ligne au plus, comme le
  // bandeau des vues d'en-tête, chacune avec sa légende courte.
  function photosOuvrage(liste) {
    for (let debut = 0; debut < liste.length; debut += 4) {
      const groupe = liste.slice(debut, debut + 4),
        espace = 3,
        largeur = (176 - (groupe.length - 1) * espace) / groupe.length,
        hauteurMax = [80, 62, 46, 34][groupe.length - 1], // moins de photos, plus grandes
        ratios = groupe.map((p) =>
          Math.min(largeur / p.width, hauteurMax / p.height),
        ),
        haut = Math.max(...groupe.map((p, i) => p.height * ratios[i]));
      room(haut + 18);
      groupe.forEach((p, i) =>
        pdf.addImage(
          p.image,
          formatImage(p.image),
          17 + i * (largeur + espace),
          y,
          p.width * ratios[i],
          p.height * ratios[i],
          undefined,
          "FAST",
        ),
      );
      y += haut + 4; // la légende sous la photo, sans la toucher
      let bas = y;
      groupe.forEach((p, i) => {
        if (!p.title) return;
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(7);
        pdf.setTextColor("#373536");
        const lignes = pdf
          .splitTextToSize(String(p.title), largeur)
          .slice(0, 2);
        lignes.forEach((ligne, k) => {
          pdf.text(ligne, 17 + i * (largeur + espace), y + k * 2.8);
          bas = Math.max(bas, y + k * 2.8);
        });
      });
      y = bas + 6;
    }
  }
  // Cadre d'une vue : autour des repères (au moins 45 m de large, pour garder
  // le voisinage), ou autour des seuls pans pour le plan de pose. Sur
  // l'orthophoto, la maison ne fait que quelques dizaines de pixels : la vue
  // entière la réduirait à une vignette illisible.
  function cadrage(plan, ratio, pansSeuls = false) {
    const pts = plan.marks
      .filter((m) => !pansSeuls || m.kind === "area")
      .flatMap((m) => m.points);
    const entier = { x: 0, y: 0, w: plan.width, h: plan.height };
    // Sans échelle, on ne sait pas ce que représente un pixel : la vue entière.
    if (!pts.length || !metresPerPixel(plan.reference)) return entier;
    const x0 = Math.min(...pts.map((p) => p.x)),
      x1 = Math.max(...pts.map((p) => p.x)),
      y0 = Math.min(...pts.map((p) => p.y)),
      y1 = Math.max(...pts.map((p) => p.y));
    const mpp = metresPerPixel(plan.reference);
    const marge = pansSeuls ? 0.16 : 0.5,
      mini = pansSeuls ? 0 : mpp ? 45 / mpp : 0;
    let w = Math.max((x1 - x0) * (1 + 2 * marge), mini, 1),
      h = Math.max((y1 - y0) * (1 + 2 * marge), 1);
    if (w / h < ratio) w = h * ratio;
    else h = w / ratio;
    if (w >= plan.width || h >= plan.height) {
      const k = Math.min(plan.width / w, plan.height / h);
      w *= k;
      h *= k;
    }
    const cx = (x0 + x1) / 2,
      cy = (y0 + y1) / 2;
    return {
      x: Math.min(Math.max(0, cx - w / 2), plan.width - w),
      y: Math.min(Math.max(0, cy - h / 2), plan.height - h),
      w,
      h,
    };
  }
  function quad(q, pos) {
    const [x0, y0] = pos(q[0]);
    pdf.lines(
      q.slice(1).map((pt, i) => {
        const [a, b] = pos(q[i]),
          [c, d] = pos(pt);
        return [c - a, d - b];
      }),
      x0,
      y0,
      [1, 1],
      "FD",
      true,
    );
  }
  function drawPlan(plan, x, top, maxW, maxH, small = false) {
    const c = cadrage(plan, maxW / maxH);
    const scale = Math.min(maxW / c.w, maxH / c.h),
      w = c.w * scale,
      h = c.h * scale,
      left = x + (maxW - w) / 2;
    const pos = (p) => [left + (p.x - c.x) * scale, top + (p.y - c.y) * scale];
    pdf.saveGraphicsState();
    pdf.rect(left, top, w, h, null);
    pdf.clip();
    pdf.discardPath();
    pdf.addImage(plan.image, formatImage(plan.image), left - c.x * scale, top - c.y * scale, plan.width * scale, plan.height * scale, undefined, "FAST");
    for (const m of plan.marks) {
      const pts = m.points.map(pos);
      const ring = m.kind === "area" ? [...pts, pts[0]] : pts;
      const couleur = COULEUR_EQ[m.equipement?.type] || markColors[m.kind];
      pdf.setLineWidth(small ? 0.4 : m.equipement?.type === "ligne-de-vie" ? 1.3 : 0.85);
      pdf.setDrawColor(couleur);
      for (let i = 1; i < ring.length; i++)
        pdf.line(...ring[i - 1], ...ring[i]);
      if (!small && m.equipement?.type === "ligne-de-vie") {
        pdf.setFillColor("#ffffff");
        pdf.setLineWidth(0.4);
        for (const p of positionsSupports(m, plan.reference)) pdf.circle(...pos(p), 1.1, "FD");
        pdf.setFillColor(couleur);
        for (const p of [pts[0], pts[pts.length - 1]]) pdf.rect(p[0] - 1.4, p[1] - 1.4, 2.8, 2.8, "F");
      }
      if (!small && m.equipement?.type === "fenetre") {
        const [fx, fy] = pts[0];
        pdf.setDrawColor(couleur);
        pdf.setLineWidth(0.6);
        pdf.setFillColor("#dbe7f3");
        pdf.roundedRect(fx + 3.6, fy - 4.2, 5.4, 7.6, 0.6, 0.6, "FD");
        pdf.line(fx + 3.6, fy - 0.4, fx + 9, fy - 0.4);
      }
      if (!small && m.equipement?.type === "sortie") {
        const [fx, fy] = pts[0];
        pdf.setDrawColor(couleur);
        pdf.setLineWidth(0.6);
        pdf.setFillColor("#ece6f3");
        if (NATURES[m.equipement.nature]?.rond === false) pdf.rect(fx + 3.4, fy - 6, 6.4, 4.8, "FD");
        else {
          pdf.roundedRect(fx + 3.4, fy - 7, 6.6, 6.6, 1.2, 1.2, "FD");
          pdf.setFillColor("#ffffff");
          pdf.circle(fx + 6.7, fy - 3.7, 1.8, "FD");
        }
      }
      const [cx, cy] = pts[0],
        r = small ? 1.7 : 3;
      pdf.setFillColor(couleur);
      pdf.circle(cx, cy, r, "F");
      pdf.setTextColor("#ffffff");
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(small ? 6 : 9);
      pdf.text(String(m.number), cx, cy + (small ? 0.65 : 1), {
        align: "center",
      });
    }
    pdf.restoreGraphicsState();
    // Une barre d'échelle et une flèche du nord se lisent sans règle : elles
    // restent justes même si le plan est réduit ou photocopié.
    return h + (small ? 0 : drawReperes(plan, left, top + h + 4, w, scale));
  }
  function tableau(head, body, options = {}) {
    // Un tableau qui tient sur une page n'est jamais coupé : il part entier.
    const hauteur = (body.length + 1 + (options.foot?.length || 0)) * 7.2 + 4;
    if (y + hauteur > 275 && hauteur < 225) next();
    autoTable(pdf, {
      startY: y,
      margin: { left: 17, right: 17, top: 42, bottom: 22 },
      head: [head],
      body,
      theme: "plain",
      styles: { font: "helvetica", fontSize: 8.5, cellPadding: { top: 2, bottom: 2, left: 2, right: 2 }, textColor: "#373536" },
      headStyles: { fontStyle: "bold", fontSize: 7, textColor: "#7a736a", fillColor: "#f6f2ec" },
      bodyStyles: { lineColor: "#ece5da", lineWidth: { bottom: 0.15 } },
      rowPageBreak: "avoid",
      willDrawPage: (d) => {
        if (d.pageNumber > 1) header();
      },
      ...options,
    });
    y = pdf.lastAutoTable.finalY + 7;
  }
  function liste(titre, items, coches = false) {
    room(14);
    text(titre, 12, true);
    for (const it of items) {
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(9);
      const lignes = pdf.splitTextToSize(it.replace(/[\u202f\u00a0]/g, " "), 168);
      room(lignes.length * 4.3 + 2);
      if (coches) {
        pdf.setDrawColor("#86401f");
        pdf.setLineWidth(0.3);
        pdf.rect(17.5, y - 2.7, 3, 3, "S");
      } else {
        pdf.setFillColor("#c0622f");
        pdf.circle(18.8, y - 1.1, 0.8, "F");
      }
      pdf.setTextColor("#373536");
      lignes.forEach((l, k) => pdf.text(l, 24, y + k * 4.3));
      y += lignes.length * 4.3 + 1.6;
    }
    y += 3;
  }
  function drawReperes(plan, left, top, width, mmParPixel) {
    const bar = barreEchelle(metresPerPixel(plan.reference), mmParPixel);
    // L'orthophoto IGN est orientée au nord par construction ; un plan importé
    // ne reçoit de flèche que si son orientation a été indiquée.
    const nord = plan.echelleAuto ? 0 : orientationNord(plan.orientation);
    if (!bar && nord === null) return 0;
    pdf.setDrawColor("#352824");
    pdf.setLineWidth(0.25);
    pdf.setFont("helvetica", "normal");
    pdf.setTextColor("#625654");
    if (bar) {
      const demi = bar.mm / 2;
      pdf.setFillColor("#352824");
      pdf.rect(left, top, demi, 2, "F");
      pdf.setFillColor("#ffffff");
      pdf.rect(left + demi, top, demi, 2, "F");
      pdf.rect(left, top, bar.mm, 2, "S");
      pdf.setFontSize(6.5);
      pdf.text(formatMetres(0), left, top + 5.2, { align: "left" });
      pdf.text(formatMetres(bar.demi), left + demi, top + 5.2, {
        align: "center",
      });
      pdf.text(formatMetres(bar.metres), left + bar.mm, top + 5.2, {
        align: "right",
      });
    }
    if (nord !== null) {
      const cx = left + width - 9,
        cy = top + 4.8,
        pointe = pointeNord(nord, 4),
        tx = cx + pointe.x,
        ty = cy + pointe.y,
        rad = ((nord - 90) * Math.PI) / 180,
        ux = Math.cos(rad),
        uy = Math.sin(rad),
        base = 3,
        demi = 1.35;
      // Cercle fin : la flèche se lit comme un nord de carte, même réduite.
      pdf.setLineWidth(0.2);
      pdf.circle(cx, cy, 4.6, "S");
      pdf.setFillColor("#352824");
      pdf.triangle(
        tx,
        ty,
        tx - ux * base - uy * demi,
        ty - uy * base + ux * demi,
        tx - ux * base + uy * demi,
        ty - uy * base - ux * demi,
        "F",
      );
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(6.5);
      pdf.text("N", tx + ux * 2.3, ty + uy * 2.3, {
        align: "center",
        baseline: "middle",
      });
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(6);
      pdf.setTextColor("#625654");
      // À gauche de la boussole, sur la ligne des cotes : la légende reste
      // au-dessus du texte de source qui suit le plan.
      pdf.text(libelleNord(nord), left + width - 15.6, top + 9.6, {
        align: "right",
      });
    }
    return 12;
  }
  // ---------- Page de garde ----------
  const dateLongue = (iso) =>
    iso
      ? new Date(iso + "T12:00:00").toLocaleDateString("fr-FR", {
          weekday: "long",
          day: "numeric",
          month: "long",
          year: "numeric",
        })
      : "";
  function surtitre(t) {
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8);
    pdf.setTextColor("#c0622f");
    pdf.text(t.toLocaleUpperCase("fr-FR"), 17, y, { charSpace: 0.5 });
    y += 7;
  }
  function carteInfo(x, top, w, titre, lignesTexte) {
    const lignes = lignesTexte.filter(Boolean).flatMap((l, i) => {
      pdf.setFont("helvetica", i ? "normal" : "bold");
      pdf.setFontSize(i ? 9 : 10.5);
      return pdf.splitTextToSize(String(l).replace(/[\u202f\u00a0]/g, " "), w - 10).map((t) => [t, i]);
    });
    const h = 13 + lignes.length * 4.8;
    pdf.setFillColor("#f6f2ec");
    pdf.roundedRect(x, top, w, h, 2.5, 2.5, "F");
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(6.5);
    pdf.setTextColor("#7a736a");
    pdf.text(titre.toUpperCase(), x + 5, top + 6.5, { charSpace: 0.3 });
    lignes.forEach(([t, i], k) => {
      pdf.setFont("helvetica", i ? "normal" : "bold");
      pdf.setFontSize(i ? 9 : 10.5);
      pdf.setTextColor(i ? "#4d4740" : "#26415e");
      pdf.text(t, x + 5, top + 12.5 + k * 4.8);
    });
    return h;
  }
  // Un grand titre descend de sa hauteur de capitale sous le surtitre.
  const grandTitre = (t, taille) => {
    y += taille * 0.3;
    text(t, taille, true);
  };
  header();
  surtitre(example ? "Suivi de chantier · exemple fictif" : "Suivi de chantier");
  grandTitre(report.site, 24);
  text([dateLongue(report.date), report.address].filter(Boolean).join(" · "), 10.5);
  y += 2;
  const avecImage = report.views.filter((v) => v.image);
  if (avecImage.length) {
    y += drawPlan(avecImage[0], 17, y, 176, 82, true) + 4;
    if (avecImage.length > 1) {
      const autres = avecImage.slice(1, 4),
        w = (176 - (autres.length - 1) * 3) / autres.length;
      autres.forEach((v, i) => drawPlan(v, 17 + i * (w + 3), y, w, 30, true));
      y += 34;
    }
  }
  const batiments = [...new Set(report.views.map((v) => v.building).filter(Boolean))];
  const h1 = carteInfo(17, y, 86.5, "Donneur d’ordre", [
    report.company,
    report.contact && "À l’attention de " + report.contact,
    report.contactInfo,
  ]);
  const h2 = carteInfo(106.5, y, 86.5, "Chantier", [
    report.site,
    report.address,
    batiments.length + " bâtiment" + (batiments.length > 1 ? "s" : "") + " · " + report.views.length + " vue" + (report.views.length > 1 ? "s" : ""),
  ]);
  y += Math.max(h1, h2) + 6;
  if (report.weather) {
    const m = report.weather.mesures;
    surtitre(
      "Météo de la visite · relevé à " +
        new Date(report.weather.at).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) +
        " · " +
        report.weather.lieu,
    );
    const tuiles = [
      ["Ciel", TEMPS[m.code] || "Relevé"],
      ["Température", mesure(m.temp, "°C", 1), "ressenti " + mesure(m.ressenti, "°C", 1)],
      ["Vent", mesure(m.vent, "km/h"), "rafales " + mesure(m.rafales, "km/h") + (cardinal(m.direction) ? " · " + cardinal(m.direction) : "")],
      ["Pluie", mesure(m.pluie, "mm/h", 1)],
      ["Humidité", mesure(m.humidite, "%")],
    ];
    const w = (176 - 4 * 2.5) / 5;
    tuiles.forEach(([t, v, d], i) => {
      const x = 17 + i * (w + 2.5);
      pdf.setFillColor("#f6f2ec");
      pdf.roundedRect(x, y, w, 19, 2, 2, "F");
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(6);
      pdf.setTextColor("#7a736a");
      pdf.text(t.toUpperCase(), x + 3.5, y + 5.5, { charSpace: 0.3 });
      pdf.setFontSize(10.5);
      pdf.setTextColor("#26415e");
      pdf.text(pdf.splitTextToSize(String(v).replace(/[\u202f\u00a0]/g, " "), w - 6)[0], x + 3.5, y + 12);
      if (d) {
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(6);
        pdf.setTextColor("#625654");
        pdf.text(pdf.splitTextToSize(String(d).replace(/[\u202f\u00a0]/g, " "), w - 6)[0], x + 3.5, y + 16.5);
      }
    });
    y += 25;
  }
  const attentionSurGarde = Boolean(report.warning && y < 230);
  if (attentionSurGarde) encadre("Points d’attention", report.warning);

  // ---------- L'intervention et la synthèse des ouvrages ----------
  next();
  surtitre("L’intervention");
  block("Nature des travaux", report.works);
  block("Accès et contraintes", report.access);
  if (report.warning && !attentionSurGarde) encadre("Points d’attention", report.warning);
  const lignesVues = report.views.map(vueImprimee).map((v, i) => {
    const t = totauxSurfaces(v.marks, v.reference);
    return [
      String(i + 1),
      v.building || "-",
      v.title || "-",
      String(v.marks.length),
      t?.developpes ? fr(t.developpes) + " m²" : "-",
      t?.longueur ? fr(t.longueur) + " m" : "-",
      String((v.photos || []).length),
    ];
  });
  if (lignesVues.length) {
    y += 2;
    text("Les vues du dossier", 12, true);
    tableau(["Vue", "Bâtiment", "Cadrage", "Repères", "Surfaces", "Longueurs", "Photos"], lignesVues, {
      columnStyles: { 0: { cellWidth: 11 }, 3: { halign: "right" }, 4: { halign: "right" }, 5: { halign: "right" }, 6: { halign: "right" } },
    });
  }
  // Tous les ouvrages du dossier, comptés ensemble : de quoi commander.
  const ouvrages = new Map();
  for (const v of report.views.map(vueImprimee)) {
    const echelle = metresPerPixel(v.reference);
    for (const m of v.marks) {
      const cle = m.label.trim().toLowerCase();
      const g = ouvrages.get(cle) || { label: m.label.trim(), nombre: 0, projetes: 0, developpes: 0, longueur: 0, batiments: new Set() };
      g.nombre += 1;
      g.batiments.add(v.building);
      if (echelle && m.kind === "area") {
        const aire = shapeAmount("area", m.points) * echelle ** 2;
        g.projetes += aire;
        g.developpes += aire * (penteValide(m.pente) ? penteFacteur(m.pente) : 1);
      }
      if (echelle && m.kind === "line") g.longueur += shapeAmount("line", m.points) * echelle;
      ouvrages.set(cle, g);
    }
  }
  if (ouvrages.size) {
    text("Synthèse des ouvrages", 12, true);
    tableau(
      ["Ouvrage", "Nombre", "Surface développée", "Longueur", "Bâtiments"],
      [...ouvrages.values()].map((g) => [
        g.label,
        String(g.nombre),
        g.developpes ? fr(g.developpes) + " m²" : "-",
        g.longueur ? fr(g.longueur) + " m" : "-",
        [...g.batiments].filter(Boolean).join(", "),
      ]),
      { columnStyles: { 1: { halign: "right" }, 2: { halign: "right" }, 3: { halign: "right" } } },
    );
    text("Pré-métré sur vue, en projection horizontale corrigée de la pente quand elle est relevée. À confirmer sur site.", 8);
  }

  // ---------- Une section par vue ----------
  for (const [i, brute] of report.views.entries()) {
    // Une vue validée part au client telle qu'elle a été validée : la dernière
    // version figée, jamais les retouches en cours.
    const v = vueImprimee(brute);
    const figeage = derniereVersion(brute);
    next();
    surtitre("Vue " + (i + 1) + " sur " + report.views.length);
    grandTitre(v.building, 19);
    text(v.title, 12);
    if (figeage)
      text("Version validée le " + figeage.le.slice(0, 10).split("-").reverse().join("/"), 9, true);
    y += 1;
    if (v.image) {
      room(112);
      y += drawPlan(v, 17, y, 176, 92) + 3;
      const pied = [
        v.source && "Source · " + v.source,
        v.reference && "Échelle établie sur " + String(v.reference.metres).replace(".", ",") + " m",
        !v.echelleAuto && orientationNord(v.orientation) !== null && "Orientation : " + libelleNord(v.orientation),
      ].filter(Boolean);
      if (pied.length) text(pied.join(" · "), 7.5);
    }
    if (v.marks.length) {
      y += 1;
      text("Ouvrages repérés", 12, true);
      const genre = { point: "Repère", line: "Longueur", area: "Surface" };
      const prixVue = v.marks.map((m) => prixOuvrage(m, v.reference));
      const avecPrix = prixVue.some(Boolean);
      tableau(
        ["N°", "Ouvrage", "Type", "Mesure", ...(avecPrix ? ["Prix HT"] : []), "Photos"],
        v.marks.map((m, i) => [
          String(m.number),
          m.label,
          genre[m.kind] || "-",
          measureText(m, v.reference),
          ...(avecPrix
            ? [
                prixVue[i]
                  ? fr(prixVue[i].total) + " €" +
                    (prixVue[i].fourniture && prixVue[i].mainOeuvre
                      ? "\nfourn. " + fr(prixVue[i].fourniture) + " € · m.-d’œ. " + fr(prixVue[i].mainOeuvre) + " €"
                      : "")
                  : "-",
              ]
            : []),
          String((v.photos || []).filter((x) => x.markId === m.id).length || "-"),
        ]),
        {
          columnStyles: {
            0: { cellWidth: 10, fontStyle: "bold", textColor: "#86401f" },
            ...(avecPrix ? { 4: { halign: "right" }, 5: { halign: "right", cellWidth: 14 } } : { 4: { halign: "right", cellWidth: 14 } }),
          },
        },
      );
      // Récapitulatif par ouvrage : les repères qui portent le même libellé
      // sont comptés ensemble, pour commander sans additionner à la main.
      const echelle = metresPerPixel(v.reference);
      const groupes = new Map();
      for (const m of v.marks) {
        const cle = m.label.trim().toLowerCase();
        const g = groupes.get(cle) || {
          label: m.label.trim(),
          nombre: 0,
          projetes: 0,
          developpes: 0,
          longueur: 0,
        };
        g.nombre += 1;
        if (echelle && m.kind === "area") {
          const aire = shapeAmount("area", m.points) * echelle ** 2;
          g.projetes += aire;
          g.developpes +=
            aire * (penteValide(m.pente) ? penteFacteur(m.pente) : 1);
        }
        if (echelle && m.kind === "line")
          g.longueur += shapeAmount("line", m.points) * echelle;
        groupes.set(cle, g);
      }
      const groupesMultiples = [...groupes.values()].filter(
        (g) => g.nombre > 1,
      );
      if (groupesMultiples.length) {
        text("Récapitulatif par ouvrage", 11, true);
        for (const g of groupesMultiples) {
          let ligne = g.nombre + " × " + g.label;
          if (g.projetes)
            ligne +=
              " · " + fr(g.projetes) + " m² projetés au total";
          if (g.developpes && g.developpes !== g.projetes)
            ligne +=
              " · " + fr(g.developpes) + " m² développés au total";
          if (g.longueur) ligne += " · " + fr(g.longueur) + " m au total";
          text(ligne, 10);
        }
      }
      const chiffre = recapPrix(v.marks, v.reference);
      if (chiffre.chiffres) {
        text("Récapitulatif chiffré", 11, true);
        for (const g of chiffre.groupes.filter((x) => x.chiffres)) {
          let ligne =
            g.nombre + " × " + g.label + " · " + fr(g.total) + " € HT";
          if (g.fourniture && g.mainOeuvre)
            ligne +=
              " (fourniture " +
              fr(g.fourniture) +
              " € · main-d’œuvre " +
              fr(g.mainOeuvre) +
              " €)";
          else if (g.fourniture) ligne += " (fourniture)";
          else if (g.mainOeuvre) ligne += " (main-d’œuvre)";
          text(ligne, 10);
        }
        text("Total chiffré : " + fr(chiffre.total.total) + " € HT", 10, true);
      }
      const totaux = totauxSurfaces(v.marks, v.reference);
      if (totaux) {
        const parts = [];
        if (totaux.projetes) parts.push(fr(totaux.projetes) + " m² projetés");
        if (totaux.developpes) parts.push(fr(totaux.developpes) + " m² développés");
        if (totaux.pans) parts.push(totaux.pans + " pan" + (totaux.pans > 1 ? "s" : ""));
        if (totaux.longueur) parts.push(fr(totaux.longueur) + " ml");
        if (totaux.points) parts.push(totaux.points + " repère" + (totaux.points > 1 ? "s" : ""));
        text("Total de la vue : " + parts.join(" · "), 9.5, true);
      }
      for (const m of v.marks) {
        const liees = (v.photos || []).filter((x) => x.markId === m.id);
        if (!liees.length) continue;
        room(48);
        text(m.number + " · " + m.label, 10, true);
        photosOuvrage(liees);
      }
    }
    const eq = equipementsVue(v, report.date);
    if (eq) {
      room(40);
      text("Équipements de toiture", 12, true);
      const dateFr = (iso) => (iso ? iso.split("-").reverse().join("/") : "-");
      if (eq.lignes.length)
        tableau(
          ["N°", "Ligne de vie", "Système", "Longueur", "Supports", "Utilisateurs", "Prochaine vérification"],
          eq.lignes.map(({ mark, q }) => [
            String(mark.number),
            mark.label,
            q.systeme + "\n" + q.norme,
            q.mesuree ? fr(q.longueur) + " m" : "à mesurer",
            q.extremites + " extrémités, " + q.intermediaires + " intermédiaires" + (q.angles ? ", " + q.angles + " angle" + (q.angles > 1 ? "s" : "") : ""),
            String(q.utilisateurs),
            dateFr(q.prochaineVerification),
          ]),
          {
            columnStyles: {
              0: { cellWidth: 9, fontStyle: "bold", textColor: "#c0622f" },
              3: { halign: "right" },
              5: { halign: "right" },
            },
          },
        );
      if (eq.fenetres.length)
        tableau(
          ["N°", "Fenêtre de toit", "Taille", "Ouverture et commande", "Protections", "Chantier"],
          eq.fenetres.map(({ mark, f }) => [
            String(mark.number),
            mark.label,
            libelleTaille(f.taille),
            lib(OUVERTURES, f.ouverture) + ", " + lib(COMMANDES, f.commande),
            protectionsFenetre(f).join("\n") || "-",
            lib(POSES, f.pose) + "\nraccord " + lib(RACCORDS, f.raccord),
          ]),
          { columnStyles: { 0: { cellWidth: 9, fontStyle: "bold", textColor: "#2f5f8f" } } },
        );
      if (eq.sorties.length)
        tableau(
          ["N°", "Sortie de toit", "Nature et dimension", "Couverture et étanchéité", "Travaux", "Débouché"],
          eq.sorties.map(({ mark, s }) => {
            const d = debouche(s);
            return [
              String(mark.number),
              mark.label,
              (NATURES[s.nature]?.court || s.nature) + "\n" + dimensionSortie(s),
              lib(COUVERTURES, s.couverture) + "\n" + lib(ABERGEMENTS, s.abergement),
              lib(TRAVAUX, s.travaux) + (s.chapeau && NATURES[s.nature]?.fumee ? "\nchapeau en tête" : ""),
              !d || d.requis === null
                ? NATURES[s.nature]?.fumee ? "à relever" : "-"
                : fr(d.requis) + " m demandés" + (d.mesure !== null ? "\n" + fr(d.mesure) + " m relevés" + (d.conforme ? " : conforme" : " : à rehausser") : ""),
            ];
          }),
          {
            columnStyles: { 0: { cellWidth: 9, fontStyle: "bold", textColor: "#6d4f8f" } },
            didParseCell: (c) => {
              if (c.section === "body" && c.column.index === 5 && /rehausser/.test(c.cell.raw)) c.cell.styles.textColor = "#a12b2b";
            },
          },
        );
      const alertes = [
        ...new Set([...eq.fenetres.flatMap(({ f }) => alertesFenetre(f)), ...eq.sorties.flatMap(({ s }) => alertesSortie(s))]),
      ];
      if (eq.sorties.some(({ s }) => NATURES[s.nature]?.fumee))
        alertes.push("Conduit de fumée : ramonage au moins une fois par an par un professionnel, certificat à conserver.");
      if (eq.lignes.length)
        alertes.unshift(
          "Ligne de vie : vérification au moins une fois par an par une personne compétente, et après tout arrêt de chute ; plaque signalétique à l’accès, avec le nombre d’utilisateurs.",
        );
      if (alertes.length) encadre("À prévoir", alertes.join("\n"));
      if (eq.nomenclature.length) {
        if (y + (eq.nomenclature.length + 1) * 7.2 + 14 > 275) next();
        text("Nomenclature", 11, true);
        tableau(
          ["Article", "Précision", "Quantité"],
          eq.nomenclature.map((i) => [i.designation, i.detail || "", fr(i.quantite) + " " + i.unite]),
          { columnStyles: { 2: { halign: "right", fontStyle: "bold" } } },
        );
      }
    }
    block("Constats et travaux", v.notes);
    const libres = (v.photos || []).filter((p) => !(p.markId && v.marks.some((m) => m.id === p.markId)));
    if (libres.length) {
      room(80); // le titre ne part jamais sans sa première photo
      text("Photos de la vue", 12, true);
      // Deux photos par ligne, titre et image toujours sur la même page.
      for (let k = 0; k < libres.length; k += 2) {
        const duo = libres.slice(k, k + 2),
          w = duo.length === 1 ? 176 : 86.5,
          // Une photo seule prend la place qui reste plutôt que de partir seule
          // sur la page suivante, sans descendre sous 55 mm.
          hMax = duo.length === 1 ? Math.max(55, Math.min(95, 275 - y - 14)) : 62;
        const hs = duo.map((p) => Math.min(w / p.width, hMax / p.height) * p.height);
        room(Math.max(...hs) + 12);
        duo.forEach((p, j) => {
          const r = Math.min(w / p.width, hMax / p.height),
            x = 17 + j * (w + 3);
          pdf.addImage(p.image, formatImage(p.image), x, y, p.width * r, p.height * r, undefined, "FAST");
          pdf.setFont("helvetica", "normal");
          pdf.setFontSize(8);
          pdf.setTextColor("#4d4740");
          pdf.text(pdf.splitTextToSize(String(p.title || "Photo de chantier"), w)[0], x, y + p.height * r + 4);
        });
        y += Math.max(...hs) + 10;
      }
    }
  }
  const count = pdf.getNumberOfPages();
  for (let i = 1; i <= count; i++) {
    pdf.setPage(i);
    pdf.setDrawColor("#d2c8bc");
    pdf.line(17, 282, 193, 282);
    pdf.setFont("helvetica", "normal");
    pdf.setTextColor("#625654");
    pdf.setFontSize(9);
    pdf.text("Olimp’Toiture · Montbrison", 17, 289);
    pdf.text("Suivi de chantier · Page " + i + "/" + count, 193, 289, {
      align: "right",
    });
  }
  return pdf.output("blob");
}
