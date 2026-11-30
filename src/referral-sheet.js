import { jsPDF } from "jspdf";
import QRCode from "qrcode";
import tiles from "../assets/tuiles-terre-cuite-impression.jpg";

export function safeReview(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password
      ? url.href
      : "";
  } catch {
    return "";
  }
}

const plain = (value) =>
  String(value ?? "")
    .replace(/\s+/gu, " ")
    .trim();
const escapeCard = (value) =>
  plain(value).replace(/[\\,;]/g, (char) => "\\" + char);

function contactCard(company) {
  const field = (key) => escapeCard(company[key]);
  const name = field("nom") || "Olimp’Toitures";
  return [
    "BEGIN:VCARD",
    "VERSION:3.0",
    "FN:" + name,
    "N:;" + name + ";;;",
    field("telephone") && "TEL;TYPE=WORK:" + field("telephone"),
    field("email") && "EMAIL;TYPE=WORK:" + field("email"),
    [company.adresse, company.codePostal, company.ville].some(Boolean) &&
      "ADR;TYPE=WORK:;;" +
        [field("adresse"), field("ville"), "", field("codePostal"), ""].join(
          ";",
        ),
    "END:VCARD",
  ]
    .filter(Boolean)
    .join("\r\n");
}

// Keep four light modules on all sides and enough ink per module for a desk printer.
function printableCode(payload, side) {
  if (!payload || payload.length > 2500) return null;
  try {
    const { modules } = QRCode.create(payload, { errorCorrectionLevel: "M" });
    return side / (modules.size + 8) >= 0.38 ? modules : null;
  } catch {
    return null;
  }
}
function drawCode(pdf, matrix, x, y, side) {
  const module = side / (matrix.size + 8);
  pdf.setFillColor("#ffffff");
  pdf.rect(x, y, side, side, "F");
  pdf.setFillColor("#17191b");
  for (let row = 0; row < matrix.size; row++) {
    let col = 0;
    while (col < matrix.size) {
      if (!matrix.get(row, col)) {
        col++;
        continue;
      }
      const start = col;
      while (col < matrix.size && matrix.get(row, col)) col++;
      pdf.rect(
        x + (start + 4) * module,
        y + (row + 4) * module,
        (col - start) * module,
        module,
        "F",
      );
    }
  }
}

const ink = "#202321",
  rust = "#9a482a",
  muted = "#605d55",
  line = "#cfc7b9",
  paper = "#f6f3eb";
export function referralFile(settings, job, example) {
  const pdf = new jsPDF({
    unit: "mm",
    format: "a4",
    compress: true,
    precision: 5,
  });
  const company = settings.entreprise,
    review = safeReview(settings.review);
  const reviewQr = printableCode(review, 34);
  const cardQr =
    printableCode(contactCard(company), 38) ||
    printableCode(
      contactCard({
        nom: plain(company.nom).slice(0, 90),
        telephone: plain(company.telephone).slice(0, 35),
        email: plain(company.email).length <= 140 ? company.email : "",
      }),
      38,
    );
  const title = plain(job.title);
  pdf.setProperties({
    title: "Après votre chantier · " + title,
    author: company.nom,
    subject: "Remerciements et carte de contact à transmettre",
  });
  function font(family, style, size, color) {
    pdf.setFont(family, style);
    pdf.setFontSize(size);
    pdf.setTextColor(color);
  }
  function text(
    str,
    x,
    y,
    size = 11,
    {
      family = "helvetica",
      style = "normal",
      color = ink,
      align = "left",
    } = {},
  ) {
    font(family, style, size, color);
    pdf.text(str, x, y, { align });
  }
  function rule(x1, x2, y, color = line) {
    pdf.setDrawColor(color);
    pdf.setLineWidth(0.28);
    pdf.line(x1, y, x2, y);
  }
  function paragraph(str, x, y, width, size = 11, leading = 5) {
    font("helvetica", "normal", size, ink);
    const rows = pdf.splitTextToSize(str, width);
    rows.forEach((row, i) => pdf.text(row, x, y + i * leading));
    return y + rows.length * leading;
  }
  function label(str, x, y, align = "left") {
    font("helvetica", "bold", 8, muted);
    pdf.text(str, x, y, { charSpace: 0.32, align });
  }
  function bounded(
    str,
    x,
    y,
    width,
    size,
    maxLines,
    leading,
    style = "normal",
  ) {
    if (!str) return y;
    font("helvetica", style, size, ink);
    let rows = pdf.splitTextToSize(str, width);
    if (rows.length > maxLines) {
      pdf.setFontSize(size - 1);
      rows = pdf.splitTextToSize(str, width);
      if (rows.length > maxLines) {
        rows = rows.slice(0, maxLines);
        let last = rows.at(-1);
        while (last && pdf.getTextWidth(last + "…") > width)
          last = last.slice(0, -1);
        rows[maxLines - 1] = last + "…";
      }
    }
    for (const row of rows) {
      pdf.text(row, x, y);
      y += leading;
    }
    return y;
  }
  function linkLabel(str, x, y, url) {
    font("helvetica", "bold", 10, rust);
    pdf.textWithLink(str, x, y, { url });
    rule(x, x + pdf.getTextWidth(str), y + 1.35, rust);
  }
  if (company.logoDataUrl) pdf.addImage(company.logoDataUrl, 14, 11, 12, 12);
  const brandX = company.logoDataUrl ? 29 : 14;
  text("Olimp’Toitures", brandX, 17.2, 17, { style: "bold" });
  text("Couverture & zinguerie", brandX, 22.5, 9, { color: muted });
  label("FIN DE CHANTIER", 196, 17, "right");
  text("Montbrison · Forez", 196, 22.5, 10, { align: "right", color: muted });
  rule(14, 196, 28);
  rule(14, 47, 28, rust);

  label("LE MOT D’OLIMPIO", 14, 42);
  text("Merci pour", 14, 61, 41, { family: "times" });
  text("votre confiance.", 14, 77, 39, {
    family: "times",
    style: "italic",
    color: rust,
  });
  paragraph(
    "Voici le détail des travaux réalisés sur votre toiture. Gardez ce rapport à portée de main pour son prochain entretien.",
    14,
    90,
    95,
    11.5,
    5.3,
  );
  text("Olimpio De Azevedo", 14, 115, 16, { family: "times", style: "italic" });

  // The sloping edge echoes a roof pitch. The photo illustrates the trade, independently of the job.
  pdf.saveGraphicsState();
  pdf
    .path([
      { op: "m", c: [117, 54] },
      { op: "l", c: [150, 36] },
      { op: "l", c: [196, 36] },
      { op: "l", c: [196, 116] },
      { op: "l", c: [117, 116] },
      { op: "h", c: [] },
    ])
    .clip()
    .discardPath();
  pdf.addImage(tiles, "JPEG", 87, 36, 142.2, 80);
  pdf.restoreGraphicsState();
  text("Détail de couverture en terre cuite", 196, 121, 8.5, {
    align: "right",
    color: muted,
  });

  rule(14, 196, 127);
  label("VOTRE CHANTIER", 14, 135);
  bounded(title, 56, 135.2, 140, 10.5, 2, 4.2, "bold");

  pdf.setFillColor(paper);
  pdf.roundedRect(14, 146, 182, 54, 2, 2, "F");
  label("VOTRE AVIS", 20, 156);
  text("Comment se sont passés les travaux ?", 20, 167, 19, {
    family: "times",
  });
  paragraph(
    "Un détail que vous avez apprécié, un point à améliorer ? Votre retour m’aide à soigner les prochains chantiers.",
    20,
    176,
    reviewQr ? 126 : 165,
    10.8,
    4.7,
  );
  if (review) {
    linkLabel("Partager votre avis sur Google", 20, 194, review);
    if (reviewQr) {
      drawCode(pdf, reviewQr, 155, 150, 34);
      text("Scanner pour un avis", 172, 191, 8.7, {
        align: "center",
        color: muted,
      });
      pdf.link(155, 150, 34, 34, { url: review });
    } else {
      text(
        "Sur papier, recherchez Olimp’Toitures sur Google Maps.",
        20,
        187.5,
        9.3,
        { color: muted },
      );
    }
  } else if (company.email) {
    linkLabel("Écrire à Olimpio", 20, 194, "mailto:" + plain(company.email));
  } else {
    text(
      "Vous pouvez me faire part de vos impressions directement.",
      20,
      194,
      10.2,
      { color: rust },
    );
  }

  pdf.setLineDashPattern([1.35, 1.55], 0);
  rule(14, 196, 211);
  pdf.setLineDashPattern([], 0);
  pdf.setFillColor("#ffffff");
  pdf.rect(63, 207, 84, 8, "F");
  label("CARTE À DÉTACHER ET À TRANSMETTRE", 105, 212, "center");
  pdf.setDrawColor(line);
  pdf.roundedRect(14, 219, 182, 64, 2, 2, "S");
  label("OLIMP’TOITURES  /  COUVERTURE & ZINGUERIE", 20, 229);
  text("Un proche cherche un couvreur ?", 20, 240, 20, { family: "times" });
  text(
    "Vous pouvez lui donner cette carte ou lui envoyer ma fiche contact.",
    20,
    248,
    10,
  );
  const right = cardQr ? 146 : 190;
  let y = bounded(
    plain(company.nom) || "Olimp’Toitures",
    20,
    258,
    right - 20,
    10.4,
    2,
    3.9,
    "bold",
  );
  for (const [value, target] of [
    [company.telephone, "tel:"],
    [company.email, "mailto:"],
  ]) {
    if (!plain(value)) continue;
    const start = y;
    y = bounded(plain(value), 20, y, right - 20, 9.6, 1, 4);
    pdf.link(20, start - 3, right - 20, 4, {
      url:
        target +
        (target === "tel:"
          ? plain(value).replace(/[^+0-9]/g, "")
          : plain(value)),
    });
  }
  bounded(
    [
      plain(company.adresse),
      [plain(company.codePostal), plain(company.ville)]
        .filter(Boolean)
        .join(" "),
    ]
      .filter(Boolean)
      .join(" · "),
    20,
    y,
    right - 20,
    9.5,
    2,
    3.8,
  );
  if (cardQr) {
    drawCode(pdf, cardQr, 152, 228, 38);
    text("Enregistrer le contact", 171, 273, 9, {
      align: "center",
      style: "bold",
    });
  }
  if (example)
    text("Exemple fictif de démonstration", 196, 290, 8, {
      align: "right",
      color: muted,
    });
  return pdf.output("blob");
}
