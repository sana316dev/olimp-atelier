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
import {
  barreEchelle,
  formatMetres,
  libelleNord,
  orientationNord,
  pointeNord,
} from "./plan-echelle";
import { TEMPS, cardinal, mesure } from "./weather";
import autoTable from "jspdf-autotable";
import { SEUIL_TVA_REDUITE, SOURCES_HYPOTHESES, etudeSolaire, scenarios } from "./solaire";
import mark from "../assets/sceau.png";

const fr = (value) =>
  new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 })
    .format(value)
    .replace(/[\u202f\u00a0]/g, " ");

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
        hauteurMax = 34,
        ratios = groupe.map((p) =>
          Math.min(largeur / p.width, hauteurMax / p.height),
        ),
        haut = Math.max(...groupe.map((p, i) => p.height * ratios[i]));
      room(haut + 18);
      groupe.forEach((p, i) =>
        pdf.addImage(
          p.image,
          "JPEG",
          17 + i * (largeur + espace),
          y,
          p.width * ratios[i],
          p.height * ratios[i],
          undefined,
          "FAST",
        ),
      );
      y += haut + 2;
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
    pdf.addImage(plan.image, "JPEG", left - c.x * scale, top - c.y * scale, plan.width * scale, plan.height * scale, undefined, "FAST");
    // Panneaux posés par l'étude solaire, sous les tracés des pans.
    const etude = plan.solaire ? etudeSolaire(plan) : null;
    if (etude && !small) {
      pdf.setFillColor("#26415e");
      pdf.setDrawColor("#cfe0f0");
      pdf.setLineWidth(0.12);
      for (const p of etude.pans) for (const q of p.poses) quad(q, pos);
    }
    for (const m of plan.marks) {
      const pts = m.points.map(pos);
      const ring = m.kind === "area" ? [...pts, pts[0]] : pts;
      pdf.setLineWidth(small ? 0.4 : 0.85);
      pdf.setDrawColor(markColors[m.kind]);
      for (let i = 1; i < ring.length; i++)
        pdf.line(...ring[i - 1], ...ring[i]);
      const [cx, cy] = pts[0],
        r = small ? 1.7 : 3;
      pdf.setFillColor(markColors[m.kind]);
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
  // Plan de pose : la toiture recadrée et agrandie, pans et panneaux par-dessus.
  function drawPose(plan, etude, maxW, maxH) {
    const c = cadrage(plan, maxW / maxH, true);
    const scale = Math.min(maxW / c.w, maxH / c.h),
      w = c.w * scale,
      h = c.h * scale,
      left = 17 + (maxW - w) / 2,
      top = y;
    const pos = (p) => [left + (p.x - c.x) * scale, top + (p.y - c.y) * scale];
    pdf.saveGraphicsState();
    pdf.rect(left, top, w, h, null);
    pdf.clip();
    pdf.discardPath();
    pdf.addImage(plan.image, "JPEG", left - c.x * scale, top - c.y * scale, plan.width * scale, plan.height * scale, undefined, "FAST");
    // Voile clair : les panneaux et les cotes se lisent mieux que la photo.
    pdf.setGState(new pdf.GState({ opacity: 0.35 }));
    pdf.setFillColor("#ffffff");
    pdf.rect(left, top, w, h, "F");
    pdf.setGState(new pdf.GState({ opacity: 1 }));
    pdf.setFillColor("#26415e");
    pdf.setDrawColor("#dbe7f3");
    pdf.setLineWidth(0.25);
    for (const p of etude.pans) for (const q of p.poses) quad(q, pos);
    pdf.setDrawColor("#2f6b4f");
    pdf.setLineWidth(0.7);
    for (const mk of plan.marks.filter((m) => m.kind === "area")) {
      const ring = [...mk.points, mk.points[0]].map(pos);
      for (let i = 1; i < ring.length; i++) pdf.line(...ring[i - 1], ...ring[i]);
    }
    for (const p of etude.pans) {
      const mk = plan.marks.find((m) => m.id === p.id);
      const ctr = mk.points.reduce(
        (a, q) => ({ x: a.x + q.x / mk.points.length, y: a.y + q.y / mk.points.length }),
        { x: 0, y: 0 },
      );
      const [cx, cy] = pos(ctr);
      pdf.setFillColor("#ffffff");
      pdf.setDrawColor("#2f6b4f");
      pdf.setLineWidth(0.5);
      pdf.circle(cx, cy, 3.4, "FD");
      pdf.setTextColor("#2f6b4f");
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(10);
      pdf.text(String(p.number), cx, cy + 1.2, { align: "center" });
    }
    pdf.restoreGraphicsState();
    pdf.setDrawColor("#d2c8bc");
    pdf.setLineWidth(0.25);
    pdf.rect(left, top, w, h, "S");
    return h + drawReperes(plan, left, top + h + 4, w, scale) + 4;
  }
  function cartes(items) {
    const n = items.length,
      e = 3,
      w = (176 - e * (n - 1)) / n,
      h = 25;
    room(h + 4);
    items.forEach(([titre, valeur, detail, accent], i) => {
      const x = 17 + i * (w + e);
      pdf.setFillColor(accent ? "#26415e" : "#f6f2ec");
      pdf.roundedRect(x, y, w, h, 2.5, 2.5, "F");
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(6.5);
      pdf.setTextColor(accent ? "#bcd0e4" : "#7a736a");
      pdf.text(titre.toUpperCase(), x + 4, y + 6.5, { charSpace: 0.3 });
      pdf.setFontSize(15);
      pdf.setTextColor(accent ? "#ffffff" : "#26415e");
      pdf.text(valeur, x + 4, y + 15);
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(7);
      pdf.setTextColor(accent ? "#dbe7f3" : "#625654");
      pdf.text(pdf.splitTextToSize(detail, w - 8)[0], x + 4, y + 21);
    });
    y += h + 6;
  }
  function graphiqueMensuel(etude) {
    const m = etude.mensuel,
      b = etude.bilan;
    if (!m) return;
    room(70);
    text("Production mois par mois", 12, true);
    const L = 176,
      H = 52,
      x0 = 17 + 14,
      bas = y + H - 7,
      haut = y + 3,
      pas = (L - 14) / 12,
      larg = pas * 0.6;
    const max = Math.ceil(Math.max(...m) / 100) * 100;
    const yv = (v) => bas - ((bas - haut) * v) / max;
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(6.5);
    pdf.setTextColor("#7a736a");
    for (const k of [0, 0.5, 1]) {
      const v = max * k;
      pdf.setDrawColor("#e4ddd2");
      pdf.setLineWidth(0.15);
      pdf.line(x0, yv(v), 17 + L, yv(v));
      pdf.text(fr(Math.round(v)), x0 - 2, yv(v) + 1, { align: "right" });
    }
    const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
    m.forEach((v, i) => {
      const x = x0 + i * pas + (pas - larg) / 2;
      pdf.setFillColor("#f0b35a");
      pdf.roundedRect(x, yv(v), larg, bas - yv(v), 0.8, 0.8, "F");
      if (b) {
        const a = b.mois[i].autoconsomme;
        pdf.setFillColor("#c0622f");
        pdf.roundedRect(x, yv(a), larg, bas - yv(a), 0.8, 0.8, "F");
      }
      pdf.setTextColor("#575b60");
      pdf.setFontSize(6.5);
      pdf.text(MOIS[i], x + larg / 2, bas + 4, { align: "center" });
      pdf.setFontSize(6);
      pdf.setTextColor("#26415e");
      pdf.text(fr(Math.round(v)), x + larg / 2, yv(v) - 1.2, { align: "center" });
    });
    y = bas + 8;
    pdf.setFillColor("#f0b35a");
    pdf.rect(17, y - 2.4, 3, 3, "F");
    pdf.setFontSize(7.5);
    pdf.setTextColor("#373536");
    pdf.text("Production (kWh)", 21.5, y);
    if (b) {
      pdf.setFillColor("#c0622f");
      pdf.rect(52, y - 2.4, 3, 3, "F");
      pdf.text("dont consommée sur place", 56.5, y);
    }
    y += 7;
  }
  function tableau(head, body, options = {}) {
    autoTable(pdf, {
      startY: y,
      margin: { left: 17, right: 17, top: 42, bottom: 22 },
      head: [head],
      body,
      theme: "plain",
      styles: { font: "helvetica", fontSize: 8.5, cellPadding: { top: 2, bottom: 2, left: 2, right: 2 }, textColor: "#373536" },
      headStyles: { fontStyle: "bold", fontSize: 7, textColor: "#7a736a", fillColor: "#f6f2ec" },
      bodyStyles: { lineColor: "#ece5da", lineWidth: { bottom: 0.15 } },
      pageBreak: "avoid",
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
  function pagesSolaires(v) {
    const e = etudeSolaire(v);
    if (!e) return;
    const b = e.bilan,
      pv = (n, d = 0) =>
        new Intl.NumberFormat("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d })
          .format(n)
          .replace(/[\u202f\u00a0]/g, " ");
    next();
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8);
    pdf.setTextColor("#c0622f");
    pdf.text("PRÉ-ÉTUDE PHOTOVOLTAÏQUE", 17, y, { charSpace: 0.5 });
    y += 7;
    y += 19 * 0.3;
    text("Étude solaire · " + v.building, 19, true);
    text([v.title, v.adresse || report.address].filter(Boolean).join(" · "), 10);
    y += 2;
    cartes([
      ["Puissance", pv(e.kwc, 2) + " kWc", e.panneaux + " panneaux de " + e.panneau.wc + " Wc", true],
      [
        "Production",
        e.production ? pv(e.production) + " kWh" : "à calculer",
        e.production ? "par an, " + pv(e.productible) + " kWh par kWc" : "relevé PVGIS à faire",
      ],
      [
        "Gain 1re année",
        b ? pv(b.total) + " €" : "à estimer",
        b ? pv(b.tauxCouverture * 100) + " % des besoins couverts" : "consommation à saisir",
      ],
      ["Capteurs", pv(e.surfaceCapteurs, 1) + " m²", "sur " + pv(e.developpee, 1) + " m² de couverture"],
    ]);
    if (e.kwc > SEUIL_TVA_REDUITE)
      encadre(
        "Puissance au-delà de " + SEUIL_TVA_REDUITE + " kWc",
        "La TVA réduite à 5,5 % ne s’applique que jusqu’à " +
          SEUIL_TVA_REDUITE +
          " kWc. Une pose limitée à " +
          Math.floor((SEUIL_TVA_REDUITE * 1000) / e.panneau.wc) +
          " panneaux reste sous ce seuil.",
      );
    if (e.plafonne)
      text(
        e.panneaux + " panneaux posés sur " + e.possible + " possibles, pour rester sous la puissance demandée.",
        9,
      );
    if (e.panneaux) {
      // Le plan prend la place qui reste, le tableau des pans tenant en dessous.
      const tableauH = 22 + e.pans.length * 7.5 + (e.pans.some((p) => p.orientation?.deduite) ? 6 : 0);
      const hauteur = Math.max(70, Math.min(110, 270 - y - tableauH - 26));
      text("Plan de pose", 12, true);
      y += drawPose(v, e, 176, hauteur);
    }
    tableau(
      ["Pan", "Orientation", "Inclinaison", "Couverture", "Pose", "Panneaux", "kWc", "kWh/kWc", "Production"],
      e.pans.map((p) => [
        p.number + " · " + p.label,
        p.orientation ? p.orientation.nom + (p.orientation.deduite ? " *" : "") : "à vérifier",
        p.inclinaison + "°",
        pv(p.developpee, 1) + " m²",
        p.panneaux ? p.rangees.length + " × " + Math.max(...p.rangees) + ", " + p.sens : "libre",
        String(p.panneaux),
        p.panneaux ? pv(p.kwc, 2) : "-",
        p.kwhParKwc ? pv(p.kwhParKwc) : "-",
        p.production ? pv(p.production) + " kWh" : "-",
      ]),
      {
        columnStyles: {
          2: { halign: "right" },
          3: { halign: "right" },
          5: { halign: "right" },
          6: { halign: "right" },
          7: { halign: "right" },
          8: { halign: "right", fontStyle: "bold" },
        },
        foot: [
          [
            "Total",
            "",
            "",
            pv(e.developpee, 1) + " m²",
            "",
            String(e.panneaux),
            pv(e.kwc, 2),
            e.productible ? pv(e.productible) : "-",
            e.production ? pv(e.production) + " kWh" : "-",
          ],
        ],
        footStyles: { fontStyle: "bold", fillColor: "#f6f2ec", textColor: "#26415e", halign: "right" },
      },
    );
    if (e.pans.some((p) => p.orientation?.deduite))
      text("* Orientation déduite du faîtage commun, à confirmer sur place.", 8);
    if (e.mensuel || b) {
      next();
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(8);
      pdf.setTextColor("#c0622f");
      pdf.text("PRODUCTION ET RENTABILITÉ", 17, y, { charSpace: 0.5 });
      y += 8;
    }
    graphiqueMensuel(e);
    if (b) {
      y += 3;
      text("Bilan de la première année", 12, true);
      tableau(
        ["Poste", "Énergie", "Montant"],
        [
          ["Production solaire", pv(b.production) + " kWh", ""],
          ["Consommée sur place (" + pv(b.tauxAutoconsommation * 100) + " % de la production)", pv(b.autoconsomme) + " kWh", pv(b.economie) + " € économisés"],
          ["Surplus injecté sur le réseau", pv(b.surplus) + " kWh", pv(b.vente) + " € de vente"],
          ["Besoins du foyer couverts", pv(b.tauxCouverture * 100) + " %", ""],
        ],
        {
          columnStyles: { 1: { halign: "right" }, 2: { halign: "right" } },
          foot: [
            ["Gain total de la première année", "", pv(b.total) + " €"],
            ["Gain cumulé sur 20 ans (durée du contrat d’achat)", "", pv(b.vingtAns) + " €"],
          ],
          footStyles: { fontStyle: "bold", fillColor: "#26415e", textColor: "#ffffff", halign: "right" },
          didParseCell: (d) => {
            if (d.section === "foot" && d.column.index === 0) d.cell.styles.halign = "left";
          },
        },
      );
      if (b.retour)
        text(
          "Retour sur investissement : " +
            (Number.isFinite(b.retour) ? "environ " + pv(b.retour, 1) + " ans" : "au-delà de 30 ans") +
            " pour une installation à " +
            pv(b.hypotheses.prixInstallation) +
            " € TTC, à prix de l’électricité constant.",
          9.5,
          true,
        );
      const options = scenarios(e, b.hypotheses);
      if (options.length > 1) {
        y += 2;
        text("Dimensionnements comparés", 12, true);
        tableau(
          ["Option", "Panneaux", "Puissance", "Production", "Consommée sur place", "Besoins couverts", "Gain 1re année"],
          options.map((o) => [
            o.nom,
            String(o.panneaux),
            pv(o.kwc, 2) + " kWc",
            pv(o.bilan.production) + " kWh",
            pv(o.bilan.tauxAutoconsommation * 100) + " %",
            pv(o.bilan.tauxCouverture * 100) + " %",
            pv(o.bilan.total) + " €",
          ]),
          {
            columnStyles: {
              1: { halign: "right" },
              2: { halign: "right" },
              3: { halign: "right" },
              4: { halign: "right" },
              5: { halign: "right" },
              6: { halign: "right", fontStyle: "bold" },
            },
          },
        );
        text(
          "Avec un tarif de rachat du surplus très bas, chaque kWh compte surtout s’il est consommé sur place : une pose ajustée rapporte plus par panneau, une pose complète couvre davantage de besoins. Le prix de chaque option se chiffre au devis.",
          8.5,
        );
      }
      text(
        "Hypothèses : " +
          pv(b.hypotheses.consommation) +
          " kWh consommés par an, dont " +
          pv(b.hypotheses.partJour * 100) +
          " % en journée, répartis à parts égales sur l’année ; kWh acheté " +
          pv(b.hypotheses.prixKwh, 4) +
          " € TTC ; surplus vendu " +
          pv(b.hypotheses.rachat, 3) +
          " € le kWh. Sur 20 ans : prix constants, perte de rendement des panneaux de 0,5 % par an.",
        8.5,
      );
    }
    const n = e.nomenclature;
    next();
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8);
    pdf.setTextColor("#c0622f");
    pdf.text("MISE EN ŒUVRE", 17, y, { charSpace: 0.5 });
    y += 8;
    if (n.panneaux) {
      text("Matériel à prévoir (estimation)", 12, true);
      tableau(
        ["Élément", "Quantité", "Base du calcul"],
        [
          ["Panneaux " + e.panneau.wc + " Wc (" + pv(e.panneau.largeur, 2) + " × " + pv(e.panneau.hauteur, 2) + " m)", String(n.panneaux), "calepinage ci-dessus"],
          ["Micro-onduleurs", String(n.microOnduleurs), "un par panneau"],
          ["Rails de fixation", pv(n.rails, 1) + " m", "deux rails par rangée, 5 cm de débord"],
          ["Crochets de toit", String(n.crochets), "un tous les 1,20 m de rail, plus un à chaque bout"],
          ["Pinces intermédiaires", String(n.pincesIntermediaires), "deux par rail entre panneaux voisins"],
          ["Pinces d’extrémité", String(n.pincesExtremite), "deux par rail"],
        ],
        { columnStyles: { 1: { halign: "right", fontStyle: "bold" } } },
      );
      text("Système en surimposition sur rails et crochets. Les entraxes réels dépendent de la charpente et du fabricant.", 8);
    }
    liste(
      "À vérifier à la visite technique",
      [
        "Type et état de la couverture, tuiles de rechange disponibles.",
        "Charpente : section et entraxe des chevrons, capacité à porter la surcharge.",
        "Ombres portées : arbres, cheminée, bâtiments voisins, relief.",
        "Fenêtres de toit, sorties de toit et ventilations à contourner.",
        "Emplacement du coffret de protection, distance au tableau électrique.",
        "Accès et sécurité du chantier : échafaudage, protections collectives.",
      ],
      true,
    );
    liste("Démarches", [
      "Déclaration préalable de travaux en mairie (modification de l’aspect extérieur), avec l’avis de l’architecte des Bâtiments de France en secteur protégé.",
      "Demande de raccordement à Enedis pour l’autoconsommation avec vente du surplus.",
      "Attestation de conformité Consuel avant la mise en service.",
      "Contrat d’obligation d’achat du surplus (EDF OA ou acheteur agréé), conclu pour 20 ans.",
    ]);
    text(
      "Sources : production PVGIS v5.3 (Commission européenne) pour la position du bâtiment, la pente et l’orientation de chaque pan, pertes système 14 %" +
        (e.pans.find((p) => p.releveLe) ? ", relevé du " + e.pans.find((p) => p.releveLe).releveLe.split("-").reverse().join("/") : "") +
        ". " +
        SOURCES_HYPOTHESES.join(" ") +
        " Pré-étude indicative, établie à partir de l’orthophoto : elle ne remplace pas la visite technique.",
      7.5,
    );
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
  const lignesVues = report.views.map((v, i) => {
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
  for (const v of report.views) {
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
  for (const [i, v] of report.views.entries()) {
    next();
    surtitre("Vue " + (i + 1) + " sur " + report.views.length);
    grandTitre(v.building, 19);
    text(v.title, 12);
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
      tableau(
        ["N°", "Ouvrage", "Type", "Mesure", "Photos"],
        v.marks.map((m) => [
          String(m.number),
          m.label,
          genre[m.kind] || "-",
          measureText(m, v.reference),
          String((v.photos || []).filter((x) => x.markId === m.id).length || "-"),
        ]),
        { columnStyles: { 0: { cellWidth: 10, fontStyle: "bold", textColor: "#86401f" }, 4: { halign: "right", cellWidth: 14 } } },
      );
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
          pdf.addImage(p.image, "JPEG", x, y, p.width * r, p.height * r, undefined, "FAST");
          pdf.setFont("helvetica", "normal");
          pdf.setFontSize(8);
          pdf.setTextColor("#4d4740");
          pdf.text(pdf.splitTextToSize(String(p.title || "Photo de chantier"), w)[0], x, y + p.height * r + 4);
        });
        y += Math.max(...hs) + 10;
      }
    }
    if (v.solaire) pagesSolaires(v);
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
