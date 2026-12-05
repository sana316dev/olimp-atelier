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
import { PANNEAU, etudeSolaire } from "./solaire";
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
  function drawPlan(plan, x, top, maxW, maxH, small = false) {
    const scale = Math.min(maxW / plan.width, maxH / plan.height),
      w = plan.width * scale,
      h = plan.height * scale,
      left = x + (maxW - w) / 2;
    pdf.addImage(plan.image, "JPEG", left, top, w, h, undefined, "FAST");
    const pos = (p) => [left + p.x * scale, top + p.y * scale];
    // Panneaux posés par l'étude solaire, sous les tracés des pans.
    const etude = plan.solaire ? etudeSolaire(plan) : null;
    if (etude && !small) {
      pdf.setFillColor("#26415e");
      pdf.setDrawColor("#cfe0f0");
      pdf.setLineWidth(0.12);
      for (const p of etude.pans)
        for (const q of p.poses) {
          const [x0, y0] = pos(q[0]);
          const segments = q.slice(1).map((pt, i) => {
            const [a, b] = pos(q[i]), [c, d] = pos(pt);
            return [c - a, d - b];
          });
          pdf.lines(segments, x0, y0, [1, 1], "FD", true);
        }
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
    // Une barre d'échelle et une flèche du nord se lisent sans règle : elles
    // restent justes même si le plan est réduit ou photocopié.
    return h + (small ? 0 : drawReperes(plan, left, top + h + 4, w, scale));
  }
  // Plan de pose : la toiture recadrée et agrandie, pans et panneaux par-dessus.
  function drawPose(plan, etude, maxW, maxH) {
    const pts = plan.marks.filter((m) => m.kind === "area").flatMap((m) => m.points);
    if (!pts.length || !plan.image) return 0;
    let x0 = Math.min(...pts.map((p) => p.x)), x1 = Math.max(...pts.map((p) => p.x));
    let y0 = Math.min(...pts.map((p) => p.y)), y1 = Math.max(...pts.map((p) => p.y));
    const m = Math.max(x1 - x0, y1 - y0) * 0.12;
    x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m);
    x1 = Math.min(plan.width, x1 + m); y1 = Math.min(plan.height, y1 + m);
    const scale = Math.min(maxW / (x1 - x0), maxH / (y1 - y0)),
      w = (x1 - x0) * scale, h = (y1 - y0) * scale,
      left = 17 + (maxW - w) / 2, top = y;
    const pos = (p) => [left + (p.x - x0) * scale, top + (p.y - y0) * scale];
    pdf.saveGraphicsState();
    pdf.rect(left, top, w, h, null);
    pdf.clip();
    pdf.discardPath();
    pdf.addImage(plan.image, "JPEG", left - x0 * scale, top - y0 * scale, plan.width * scale, plan.height * scale, undefined, "FAST");
    pdf.setFillColor("#26415e");
    pdf.setDrawColor("#cfe0f0");
    pdf.setLineWidth(0.2);
    for (const p of etude.pans)
      for (const q of p.poses) {
        const [qx, qy] = pos(q[0]);
        pdf.lines(q.slice(1).map((pt, i) => { const [a, b] = pos(q[i]), [c, d] = pos(pt); return [c - a, d - b]; }), qx, qy, [1, 1], "FD", true);
      }
    pdf.setDrawColor(markColors.area);
    pdf.setLineWidth(0.6);
    for (const mk of plan.marks.filter((m) => m.kind === "area")) {
      const ring = [...mk.points, mk.points[0]].map(pos);
      for (let i = 1; i < ring.length; i++) pdf.line(...ring[i - 1], ...ring[i]);
      const c = mk.points.reduce((a, p) => ({ x: a.x + p.x / mk.points.length, y: a.y + p.y / mk.points.length }), { x: 0, y: 0 });
      const [cx, cy] = pos(c);
      pdf.setFillColor(markColors.area);
      pdf.circle(cx, cy, 2.6, "F");
      pdf.setTextColor("#ffffff");
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(8);
      pdf.text(String(mk.number), cx, cy + 0.9, { align: "center" });
    }
    pdf.restoreGraphicsState();
    pdf.setDrawColor("#d2c8bc");
    pdf.setLineWidth(0.25);
    pdf.rect(left, top, w, h, "S");
    const bar = barreEchelle(metresPerPixel(plan.reference), scale);
    if (bar) {
      pdf.setFillColor("#352824");
      pdf.rect(left, top + h + 3, bar.mm, 1.6, "F");
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(6.5);
      pdf.setTextColor("#625654");
      pdf.text(formatMetres(bar.metres), left + bar.mm + 2, top + h + 4.5);
    }
    return h + 9;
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
  header();
  text(report.site, 23, true);
  text(report.date.split("-").reverse().join("/"), 11);
  y += 4;
  block(
    "Donneur d’ordre",
    [
      report.company,
      report.contact && "À l’attention de " + report.contact,
      report.contactInfo,
    ]
      .filter(Boolean)
      .join("\n"),
  );
  block("Adresse du chantier", report.address);
  if (report.weather) {
    const m = report.weather.mesures;
    block(
      "Météo de la visite",
      [
        TEMPS[m.code] || "Conditions relevées",
        mesure(m.temp, "°C", 1) +
          " (ressenti " +
          mesure(m.ressenti, "°C", 1) +
          ")",
        "vent " +
          mesure(m.vent, "km/h") +
          " · rafales " +
          mesure(m.rafales, "km/h") +
          (cardinal(m.direction) ? " · " + cardinal(m.direction) : ""),
        "pluie " +
          mesure(m.pluie, "mm/h", 1) +
          " · humidité " +
          mesure(m.humidite, "%"),
        "Relevé à " +
          new Date(report.weather.at).toLocaleTimeString("fr-FR", {
            hour: "2-digit",
            minute: "2-digit",
          }) +
          " · " +
          report.weather.lieu,
      ]
        .filter(Boolean)
        .join("\n"),
    );
  }
  block(
    "Bâtiments concernés",
    [...new Set(report.views.map((v) => v.building))].join(" · "),
  );
  const images = report.views.filter((v) => v.image).slice(0, 3);
  if (images.length) {
    room(54);
    const w = (176 - (images.length - 1) * 3) / images.length;
    images.forEach((v, i) => drawPlan(v, 17 + i * (w + 3), y, w, 47, true));
    y += 52;
  }
  block("Nature des travaux", report.works);
  block("Accès et contraintes", report.access);
  encadre("Points d’attention", report.warning);
  for (const [i, v] of report.views.entries()) {
    next();
    text(v.building, 19, true);
    text("Vue " + (i + 1) + " · " + v.title, 13, true);
    if (v.image) {
      // 88 mm d'image + 4 mm de marge + 14 mm d'échelle et de nord.
      room(112);
      y += drawPlan(v, 17, y, 176, 88) + 5;
      // Attribution juste sous l'image : la mention brûlée dans l'orthophoto
      // devient trop petite une fois la vue réduite à la largeur de la page.
      if (v.source) {
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(8);
        pdf.setTextColor("#625654");
        for (const ligne of pdf.splitTextToSize(
          ("Source du plan · " + v.source).replace(/[\u202f\u00a0]/g, " "),
          176,
        )) {
          room(5);
          pdf.setFont("helvetica", "normal");
          pdf.setFontSize(8);
          pdf.setTextColor("#625654");
          pdf.text(ligne, 17, y);
          y += 3.4;
        }
        y += 4;
      }
    }
    if (v.reference)
      text(
        "Échelle établie sur une distance horizontale de " +
          String(v.reference.metres).replace(".", ",") +
          " m.",
        9,
      );
    if (!v.echelleAuto && orientationNord(v.orientation) !== null)
      text(
        "Orientation du plan : " +
          libelleNord(v.orientation) +
          " (degrés dans le sens horaire depuis le haut de l’image).",
        9,
      );
    if (v.marks.length) {
      text("Ouvrages repérés", 13, true);
      v.marks.forEach((m) => {
        text(
          m.number + " · " + m.label + "  /  " + measureText(m, v.reference),
        );
        photosOuvrage(
          (v.photos || []).filter((x) => x.markId === m.id),
        );
      });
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
      const totaux = totauxSurfaces(v.marks, v.reference);
      if (totaux) {
        const parts = [];
        if (totaux.projetes) parts.push(fr(totaux.projetes) + " m² projetés");
        if (totaux.developpes)
          parts.push(fr(totaux.developpes) + " m² développés");
        if (totaux.pans)
          parts.push(totaux.pans + " pan" + (totaux.pans > 1 ? "s" : ""));
        if (totaux.longueur)
          parts.push(fr(totaux.longueur) + " ml");
        if (totaux.points)
          parts.push(
            totaux.points + " repère" + (totaux.points > 1 ? "s" : ""),
          );
        text("Total : " + parts.join(" · "), 10, true);
      }
      text(
        "Pré-métré en projection horizontale. Vérifier les cotes et la pente sur site.",
        9,
      );
    }
    const etude = v.solaire ? etudeSolaire(v) : null;
    if (etude) {
      // Le titre ne reste jamais seul en bas de page, séparé de son plan de pose.
      room(etude.panneaux ? 105 : 30);
      text("Étude solaire", 13, true);
      if (etude.panneaux) y += drawPose(v, etude, 176, 80);
      for (const p of etude.pans) {
        let ligne =
          p.number + " · " + p.label + "  /  " +
          (p.orientation
            ? p.orientation.nom + (p.orientation.deduite ? " (déduite du faîtage)" : "")
            : "orientation à vérifier");
        ligne += p.panneaux
          ? " · " + p.panneaux + " panneaux, " + fr(p.kwc) + " kWc"
          : " · pas de panneaux";
        if (p.production)
          ligne += " · " + fr(p.production) + " kWh/an (" + fr(p.kwhParKwc) + " kWh/kWc)";
        text(ligne, 10);
      }
      text(
        "Total : " + etude.panneaux + " panneaux · " + fr(etude.kwc) + " kWc" +
          (etude.production ? " · environ " + fr(etude.production) + " kWh par an" : ""),
        10,
        true,
      );
      text(
        "Panneaux de " + fr(PANNEAU.largeur) + " × " + fr(PANNEAU.hauteur) + " m et " + PANNEAU.wc +
          " Wc, posés entiers à " + fr(PANNEAU.marge) + " m des bords ; pans nord laissés libres. " +
          (etude.production
            ? "Production estimée avec PVGIS (Commission européenne), selon la pente et l’orientation de chaque pan, pertes système 14 %. "
            : "Production non calculée : relevé PVGIS à faire depuis la vue. ") +
          "Étude indicative, à confirmer à la visite technique : fenêtres de toit, cheminée, ombres portées, état de la charpente.",
        9,
      );
    }
    block("Constats et travaux", v.notes);
    for (const p of v.photos || []) {
      // Les photos liées à un ouvrage sont déjà imprimées sous son repère.
      if (p.markId && v.marks.some((m) => m.id === p.markId)) continue;
      room(20);
      text(p.title || "Photo de chantier", 10, true);
      room(76);
      const ratio = Math.min(176 / p.width, 70 / p.height);
      pdf.addImage(
        p.image,
        "JPEG",
        17,
        y,
        p.width * ratio,
        p.height * ratio,
        undefined,
        "FAST",
      );
      y += p.height * ratio + 6;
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
