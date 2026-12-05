import jsPDF from "jspdf";
import autoTable, { type RowInput } from "jspdf-autotable";
import type { Client, Devis, Facture, LigneDocument, Settings } from "./types";
import { LABELS_MODE_PAIEMENT, totalLigneHT, totauxDocument } from "./types";
import { formatDate, formatEUR, formatNombre } from "./format";
import {
  ACCENT,
  ACCENT_FONCE,
  ACCENT_TRES_CLAIR,
  BORDURE,
  GRIS_TEXTE,
  LARGEUR_UTILE,
  MARGE,
  paginer,
} from "./pdf-theme";

export { pdfVersBlobUrl } from "./pdf-theme";

function formatImageDepuisDataUrl(dataUrl: string): string {
  const match = /^data:image\/(png|jpe?g|webp)/i.exec(dataUrl);
  const type = match?.[1]?.toLowerCase();
  if (type === "jpg" || type === "jpeg") return "JPEG";
  if (type === "webp") return "WEBP";
  return "PNG";
}

// Hauteur approximative (mm) d'une ligne de texte à 8.5pt — utilisée pour
// calculer où se termine le bloc entreprise, quel que soit le nombre de
// lignes (logo présent/absent, SIRET/RM renseignés ou non...).
const HAUTEUR_LIGNE_ENTETE = 4.2;

// En-tête en bandeau sombre, le même que les rapports de chantier : logo,
// raison sociale et coordonnées à gauche, nature et numéro du document à droite.
const BANDEAU: [number, number, number] = [40, 36, 37];
const ORANGE: [number, number, number] = [192, 98, 47];
function enTete(
  doc: jsPDF,
  titre: string,
  numero: string,
  dates: { label: string; value: string }[],
  settings: Settings,
): number {
  const { entreprise } = settings;
  const lignesEntreprise = [
    [entreprise.adresse, `${entreprise.codePostal} ${entreprise.ville}`.trim()].filter(Boolean).join(", "),
    [entreprise.siret ? `SIRET ${entreprise.siret}` : "", entreprise.rcsRm].filter(Boolean).join(" · "),
    [entreprise.telephone, entreprise.email].filter(Boolean).join(" · "),
  ].filter(Boolean);
  const hauteur = Math.max(38, 22 + lignesEntreprise.length * 4.2 + 4);
  doc.setFillColor(...BANDEAU);
  doc.rect(0, 0, 210, hauteur, "F");

  let xTexte = MARGE;
  if (entreprise.logoDataUrl) {
    const ratio = entreprise.logoRatio && entreprise.logoRatio > 0 ? entreprise.logoRatio : 1;
    let h = 22,
      l = h * ratio;
    if (l > 46) {
      l = 46;
      h = l / ratio;
    }
    try {
      doc.addImage(entreprise.logoDataUrl, formatImageDepuisDataUrl(entreprise.logoDataUrl), MARGE, (hauteur - h) / 2, l, h);
      xTexte = MARGE + l + 5;
    } catch {
      // Logo illisible : on continue sans bloquer la génération du document.
    }
  }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.setTextColor(255);
  const nom = doc.splitTextToSize(entreprise.nom || "Olimp’Toiture", 196 - 62 - xTexte) as string[];
  doc.text(nom[0], xTexte, 16);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(214, 207, 198);
  lignesEntreprise.forEach((l, i) => doc.text(l, xTexte, 22.5 + i * 4.2));

  doc.setFont("helvetica", "bold");
  doc.setFontSize(titre.length > 14 ? 13 : 19);
  doc.setTextColor(255);
  doc.text(titre, 196, 16, { align: "right" });
  doc.setFontSize(9.5);
  doc.setTextColor(...ORANGE);
  doc.text(`N° ${numero}`, 196, 23, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(214, 207, 198);
  dates.forEach((d, i) => {
    if (d.value) doc.text(`${d.label} : ${formatDate(d.value)}`, 196, 28.5 + i * 4.2, { align: "right" });
  });
  doc.setTextColor(0);
  return hauteur + 10;
}

// Trois repères lus d'un coup d'œil avant le détail : montant, date clé, objet.
function recapitulatif(doc: jsPDF, tuiles: [string, string, string?][], y: number): number {
  const e = 3,
    w = (LARGEUR_UTILE - e * (tuiles.length - 1)) / tuiles.length,
    h = 19;
  tuiles.forEach(([label, valeur, detail], i) => {
    const x = MARGE + i * (w + e);
    doc.setFillColor(...(i === 0 ? BANDEAU : ACCENT_TRES_CLAIR));
    doc.roundedRect(x, y, w, h, 2, 2, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(6.5);
    doc.setTextColor(...(i === 0 ? ([214, 207, 198] as [number, number, number]) : GRIS_TEXTE));
    doc.text(label.toUpperCase(), x + 4, y + 6, { charSpace: 0.3 });
    doc.setFontSize(12);
    doc.setTextColor(...(i === 0 ? ([255, 255, 255] as [number, number, number]) : ([25, 36, 52] as [number, number, number])));
    doc.text((doc.splitTextToSize(valeur, w - 8) as string[])[0], x + 4, y + 12.5);
    if (detail) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7);
      doc.setTextColor(...(i === 0 ? ([214, 207, 198] as [number, number, number]) : GRIS_TEXTE));
      doc.text((doc.splitTextToSize(detail, w - 8) as string[])[0], x + 4, y + 16.5);
    }
  });
  doc.setTextColor(0);
  return y + h + 7;
}

function blocDestinataires(
  doc: jsPDF,
  client: Client | undefined,
  chantier: { nom: string; adresse: string } | undefined,
  y: number,
) {
  function colonne(label: string, x: number, titre: string, details: string[]) {
    doc.setFontSize(8);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...ACCENT);
    doc.text(label, x, y);
    doc.setDrawColor(...BORDURE);
    doc.setLineWidth(0.3);
    doc.line(x, y + 2, x + 82, y + 2);
    let ligne = y + 8;
    doc.setFontSize(10);
    doc.setTextColor(25, 36, 52);
    for (const t of doc.splitTextToSize(titre, 82)) {
      doc.text(t, x, ligne);
      ligne += 4.7;
    }
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    for (const detail of details.filter(Boolean)) {
      for (const t of doc.splitTextToSize(detail, 82)) {
        doc.text(t, x, ligne);
        ligne += 4.2;
      }
    }
    return ligne;
  }
  const bas = colonne("CLIENT", MARGE, client?.nom || "Client à renseigner", [
    client?.siret ? "SIRET " + client.siret : "",
    client?.adresse || "",
    [client?.codePostal, client?.ville].filter(Boolean).join(" "),
    client?.telephone || "",
    client?.email || "",
  ]);
  return chantier
    ? Math.max(bas, colonne("CHANTIER", 111, chantier.nom, [chantier.adresse]))
    : bas;
}

const GROUPES_LIGNES: { type: LigneDocument["type"]; label: string }[] = [
  { type: "main_oeuvre", label: "Main-d’œuvre" },
  { type: "materiel", label: "Matériaux et fournitures" },
  { type: "frais", label: "Frais annexes" },
];

function ligneDesignation(l: LigneDocument): string {
  return l.reference ? `${l.designation} (${l.reference})` : l.designation;
}

function tableauLignesGroupees(
  doc: jsPDF,
  lignes: LigneDocument[],
  startY: number,
): number {
  const body: RowInput[] = [];
  const markers = new Map<number, LigneDocument["type"]>();
  const colors: Record<LigneDocument["type"], [number, number, number]> = {
    materiel: [222, 238, 255],
    main_oeuvre: [255, 237, 215],
    frais: [235, 231, 246],
  };

  for (const groupe of GROUPES_LIGNES) {
    const lignesGroupe = lignes.filter((l) => l.type === groupe.type);
    if (lignesGroupe.length === 0) continue;

    markers.set(body.length, groupe.type);
    body.push([
      {
        content: groupe.label,
        colSpan: 6,
        styles: {
          fillColor: colors[groupe.type],
          cellPadding: { top: 2, bottom: 2, left: 9, right: 2 },
          textColor: ACCENT_FONCE,
          fontStyle: "bold",
          fontSize: 9,
        },
      },
    ]);

    for (const l of lignesGroupe) {
      body.push([
        ligneDesignation(l),
        formatNombre(l.quantite),
        l.unite,
        formatEUR(l.prixUnitaireHT),
        l.remisePourcent ? `${formatNombre(l.remisePourcent)}%` : "-",
        formatEUR(totalLigneHT(l)),
      ]);
    }

    const sousTotal = lignesGroupe.reduce((s, l) => s + totalLigneHT(l), 0);
    body.push([
      {
        content: `Sous-total ${groupe.label.toLowerCase()} : ${formatEUR(sousTotal)}`,
        colSpan: 6,
        styles: {
          fillColor: ACCENT_TRES_CLAIR,
          textColor: ACCENT_FONCE,
          fontStyle: "bold",
          fontSize: 8,
          halign: "right",
        },
      },
    ]);
  }

  if (body.length === 0) {
    body.push([
      {
        content: "Aucune ligne.",
        colSpan: 6,
        styles: { halign: "center", textColor: GRIS_TEXTE },
      },
    ]);
  }

  autoTable(doc, {
    startY,
    head: [["Désignation", "Qté", "Unité", "Prix u. HT", "Remise", "Total HT"]],
    body,
    styles: {
      fontSize: 8.5,
      cellPadding: 1.8,
      lineColor: BORDURE,
      lineWidth: 0.1,
    },
    headStyles: { fillColor: ACCENT, textColor: 255, fontStyle: "bold" },
    didDrawCell: ({ section, row, cell }) => {
      const type = markers.get(row.index);
      if (section !== "body" || !type || cell.colSpan !== 6) return;
      const x = cell.x + 4.6,
        y = cell.y + cell.height / 2;
      doc.setDrawColor(45, 62, 86);
      doc.setLineWidth(0.27);
      if (type === "materiel") {
        doc.lines(
          [
            [1.65, -0.85],
            [1.65, 0.85],
            [0, 1.9],
            [-1.65, 0.85],
            [-1.65, -0.85],
            [0, -1.9],
          ],
          x - 1.65,
          y - 0.48,
        );
        doc.line(x - 1.65, y - 0.48, x, y + 0.4);
        doc.line(x, y + 0.4, x + 1.65, y - 0.48);
        doc.line(x, y + 0.4, x, y + 2);
      } else if (type === "main_oeuvre") {
        doc.ellipse(x, y, 1.58, 1.25, "S");
        doc.setFillColor(...colors[type]);
        doc.rect(x - 1.9, y + 0.1, 3.8, 1, "FD");
        doc.line(x, y - 1.65, x, y - 0.4);
      } else {
        doc.rect(x - 1.25, y - 1.6, 2.5, 3.3);
        doc.line(x - 0.8, y - 0.65, x + 0.8, y - 0.65);
        doc.line(x - 0.8, y + 0.2, x + 0.55, y + 0.2);
      }
    },
    columnStyles: {
      1: { halign: "right" },
      2: { halign: "center" },
      3: { halign: "right" },
      4: { halign: "right" },
      5: { halign: "right" },
    },
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (doc as any).lastAutoTable.finalY as number;
}

function blocPaiementEtTotaux(
  doc: jsPDF,
  opts: {
    lignes: LigneDocument[];
    tvaApplicable: boolean;
    tauxTVA: number;
    mentionTVA: string;
    y: number;
    conditionsPaiement?: string;
    modePaiementLabel?: string;
    iban?: string;
    bic?: string;
    acompteVerse?: number;
    avoir?: boolean;
  },
): number {
  const {
    lignes,
    tvaApplicable,
    tauxTVA,
    mentionTVA,
    conditionsPaiement,
    modePaiementLabel,
    iban,
    bic,
    acompteVerse = 0,
  } = opts;
  const totaux = totauxDocument(lignes, tvaApplicable, tauxTVA);

  const xGauche = MARGE;
  const largeurGauche = 84;
  const xDroite = MARGE + largeurGauche + 6;
  const largeurDroite = LARGEUR_UTILE - largeurGauche - 6;
  const left = [
    modePaiementLabel && "Mode : " + modePaiementLabel,
    iban && "IBAN : " + iban,
    bic && "BIC : " + bic,
    conditionsPaiement,
  ]
    .filter(Boolean)
    .join("\n");
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  const wrapped = doc.splitTextToSize(left, largeurGauche - 8) as string[];
  const hauteurBox = Math.max(
    acompteVerse ? 41 : 36,
    16 + wrapped.length * 3.8,
  );
  let yDepart = opts.y + 6;
  if (yDepart + hauteurBox > 277) {
    doc.addPage();
    yDepart = 20;
  }

  doc.setDrawColor(...BORDURE);
  doc.setLineWidth(0.3);
  doc.rect(xGauche, yDepart, largeurGauche, hauteurBox);
  doc.rect(xDroite, yDepart, largeurDroite, hauteurBox);
  doc.setDrawColor(0);
  doc.setLineWidth(0.2);

  // --- Colonne gauche : règlement ---
  let yG = yDepart + 7;
  doc.setFontSize(8);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...ACCENT_FONCE);
  doc.text(opts.avoir ? "AVOIR INTÉGRAL" : "RÈGLEMENT", xGauche + 4, yG);
  yG += 5.5;

  doc.setFont("helvetica", "normal");
  doc.setTextColor(0);
  doc.setFontSize(8.5);
  const lignesGauche: string[] = [];
  if (modePaiementLabel) lignesGauche.push(`Mode : ${modePaiementLabel}`);
  if (iban) lignesGauche.push(`IBAN : ${iban}`);
  if (bic) lignesGauche.push(`BIC : ${bic}`);
  if (conditionsPaiement) lignesGauche.push(conditionsPaiement);
  const texteGauche = doc.splitTextToSize(
    lignesGauche.join("\n"),
    largeurGauche - 8,
  ) as string[];
  doc.text(texteGauche, xGauche + 4, yG);

  // --- Colonne droite : totaux ---
  let yD = yDepart + 7;
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(0);
  doc.text("Total HT", xDroite + 4, yD);
  doc.text(formatEUR(totaux.totalHT), xDroite + largeurDroite - 4, yD, {
    align: "right",
  });
  yD += 6;

  if (tvaApplicable) {
    doc.text(`TVA (${tauxTVA}%)`, xDroite + 4, yD);
    doc.text(formatEUR(totaux.totalTVA), xDroite + largeurDroite - 4, yD, {
      align: "right",
    });
    yD += 6;
  } else {
    doc.setFontSize(7);
    doc.setTextColor(...GRIS_TEXTE);
    const texteTVA = doc.splitTextToSize(
      mentionTVA,
      largeurDroite - 8,
    ) as string[];
    doc.text(texteTVA, xDroite + 4, yD);
    yD += texteTVA.length * 3.2 + 2;
    doc.setTextColor(0);
    doc.setFontSize(9);
  }

  doc.setDrawColor(...BORDURE);
  doc.line(xDroite + 4, yD, xDroite + largeurDroite - 4, yD);
  doc.setDrawColor(0);
  yD += 5;
  doc.setFont("helvetica", "bold");
  doc.text("Total TTC", xDroite + 4, yD);
  doc.text(formatEUR(totaux.totalTTC), xDroite + largeurDroite - 4, yD, {
    align: "right",
  });
  yD += 6.5;

  if (acompteVerse > 0) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.text("Acompte déjà versé", xDroite + 4, yD);
    doc.text(`- ${formatEUR(acompteVerse)}`, xDroite + largeurDroite - 4, yD, {
      align: "right",
    });
    yD += 6.5;
  }

  const hauteurBarre = 8;
  const yBarre = yDepart + hauteurBox - hauteurBarre;
  doc.setFillColor(...ACCENT);
  doc.rect(xDroite, yBarre, largeurDroite, hauteurBarre, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(255);
  doc.text(
    opts.avoir ? "Montant de l’avoir" : "Net à payer",
    xDroite + 4,
    yBarre + 5.5,
  );
  doc.text(
    formatEUR(totaux.totalTTC - acompteVerse),
    xDroite + largeurDroite - 4,
    yBarre + 5.5,
    {
      align: "right",
    },
  );
  doc.setTextColor(0);

  return yDepart + hauteurBox;
}

function blocSignature(doc: jsPDF, y: number, entreprise = ""): number {
  const hauteur = 30;
  if (y + hauteur > 277) {
    doc.addPage();
    y = 20;
  }
  const l = (LARGEUR_UTILE - 6) / 2;
  [
    ["L’ENTREPRISE", entreprise],
    ["LE CLIENT", "Mention « Bon pour accord », date et signature"],
  ].forEach(([titre, sous], i) => {
    const x = MARGE + i * (l + 6);
    doc.setDrawColor(...BORDURE);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, y, l, hauteur, 2, 2, "S");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(...ACCENT_FONCE);
    doc.text(titre, x + 4, y + 6);
    doc.setFont("helvetica", "italic");
    doc.setFontSize(8);
    doc.setTextColor(...GRIS_TEXTE);
    doc.text((doc.splitTextToSize(sous, l - 8) as string[])[0] || "", x + 4, y + 11);
  });
  doc.setDrawColor(0);
  doc.setLineWidth(0.2);
  doc.setTextColor(0);
  return y + hauteur;
}

// Identité de l'entreprise en pied de chaque page, à côté de la pagination.
function piedIdentite(doc: jsPDF, settings: Settings) {
  const e = settings.entreprise;
  const texte = [e.nom, e.siret && "SIRET " + e.siret, [e.adresse, e.codePostal, e.ville].filter(Boolean).join(" ")]
    .filter(Boolean)
    .join(" · ");
  for (let i = 1; i <= doc.getNumberOfPages(); i++) {
    doc.setPage(i);
    doc.setDrawColor(...BORDURE);
    doc.setLineWidth(0.2);
    doc.line(MARGE, 287, 196, 287);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(...GRIS_TEXTE);
    doc.text((doc.splitTextToSize(texte, 150) as string[])[0], MARGE, 292);
  }
  doc.setTextColor(0);
}

function mentionsObligatoires(settings: Settings): string {
  const { assuranceDecennale, mediateur } = settings;
  const lignes: string[] = [];

  if (assuranceDecennale.assureur) {
    lignes.push(
      `Assurance responsabilité civile professionnelle et décennale : ${assuranceDecennale.assureur}` +
        (assuranceDecennale.numeroPolice
          ? ` (n° de police ${assuranceDecennale.numeroPolice})`
          : "") +
        ` — couverture : ${assuranceDecennale.couvertureGeographique || "à renseigner"}.`,
    );
  }

  if (mediateur.nom) {
    lignes.push(
      `Médiation de la consommation : en cas de litige, le client peut recourir gratuitement au médiateur ${mediateur.nom}` +
        (mediateur.siteWeb ? ` (${mediateur.siteWeb})` : "") +
        ".",
    );
  }

  return lignes.join("\n");
}

function piedDePage(doc: jsPDF, blocs: string[], yContenu: number) {
  const texte = blocs.filter(Boolean).join("\n");
  doc.setFontSize(8);
  doc.setFont("helvetica", "normal");
  const lignes = doc.splitTextToSize(texte, LARGEUR_UTILE) as string[];
  const hauteur = lignes.length * 3.5;
  let y = 283 - hauteur;
  if (y < yContenu + 6) {
    doc.addPage();
    y = 20;
  }
  doc.setTextColor(...GRIS_TEXTE);
  doc.text(lignes, MARGE, y);
  doc.setTextColor(0);
}

function notesDocument(doc: jsPDF, texte: string, y: number): number {
  if (!texte) return y;
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  y += 6;
  for (const ligne of doc.splitTextToSize(texte, LARGEUR_UTILE) as string[]) {
    if (y > 277) {
      doc.addPage();
      y = 20;
    }
    doc.text(ligne, MARGE, y);
    y += 4;
  }
  return y;
}

export function genererPdfDevis(
  devis: Devis,
  client: Client | undefined,
  settings: Settings,
): jsPDF {
  const doc = new jsPDF();
  const yApresEntete = enTete(
    doc,
    devis.statut === "brouillon" ? "PROJET DE DEVIS" : "DEVIS",
    devis.numero,
    [
      { label: "Date", value: devis.dateCreation },
      { label: "Valable jusqu'au", value: devis.dateValidite },
    ],
    settings,
  );
  let y = blocDestinataires(doc, client, devis.chantier, yApresEntete);
  const totauxDevis = totauxDocument(devis.lignes, devis.tvaApplicable, devis.tauxTVA);
  y = recapitulatif(
    doc,
    [
      ["Montant TTC", formatEUR(totauxDevis.totalTTC), devis.tvaApplicable ? `dont TVA ${devis.tauxTVA} %` : "TVA non applicable"],
      ["Valable jusqu’au", formatDate(devis.dateValidite) || "-", "durée de validité de l’offre"],
      ["Prestations", String(devis.lignes.length), devis.chantier?.nom || ""],
    ],
    y + 4,
  );
  y = tableauLignesGroupees(doc, devis.lignes, y);
  y = blocPaiementEtTotaux(doc, {
    lignes: devis.lignes,
    tvaApplicable: devis.tvaApplicable,
    tauxTVA: devis.tauxTVA,
    mentionTVA: settings.tva.mentionNonApplicable,
    y,
    conditionsPaiement: settings.defauts.conditionsPaiement,
    iban: settings.entreprise.iban,
    bic: settings.entreprise.bic,
  });
  y = blocSignature(doc, y + 5, settings.entreprise.nom);
  y = notesDocument(doc, devis.notes, y);
  piedDePage(
    doc,
    [
      settings.defauts.mentionEscompte,
      settings.defauts.mentionsPiedPage,
      mentionsObligatoires(settings),
    ],
    y,
  );
  piedIdentite(doc, settings);
  paginer(doc);
  return doc;
}

export function genererPdfFacture(
  facture: Facture,
  client: Client | undefined,
  settings: Settings,
): jsPDF {
  const doc = new jsPDF();
  const yApresEntete = enTete(
    doc,
    facture.statut === "brouillon"
      ? "BROUILLON"
      : facture.subtype === "avoir"
        ? "AVOIR"
        : facture.subtype === "acompte"
          ? "FACTURE D’ACOMPTE"
          : facture.subtype === "solde"
            ? "FACTURE DE SOLDE"
            : "FACTURE",
    facture.numero,
    [
      { label: "Date d'émission", value: facture.dateEmission },
      { label: "Échéance", value: facture.dateEcheance },
    ],
    settings,
  );
  let y = blocDestinataires(doc, client, facture.chantier, yApresEntete);
  const totauxFacture = totauxDocument(facture.lignes, facture.tvaApplicable, facture.tauxTVA);
  const net = totauxFacture.totalTTC - (facture.acompteVerse || 0);
  y = recapitulatif(
    doc,
    [
      [facture.subtype === "avoir" ? "Montant de l’avoir" : "Net à payer", formatEUR(net), facture.tvaApplicable ? `dont TVA ${facture.tauxTVA} %` : "TVA non applicable"],
      facture.subtype === "avoir"
        ? ["Émis le", formatDate(facture.dateEmission) || "-", ""]
        : ["Échéance", formatDate(facture.dateEcheance) || "-", LABELS_MODE_PAIEMENT[facture.modePaiement] || ""],
      ["Chantier", facture.chantier?.nom || "-", facture.chantier?.adresse || ""],
    ],
    y + 4,
  );
  y = tableauLignesGroupees(doc, facture.lignes, y);
  y = blocPaiementEtTotaux(doc, {
    lignes: facture.lignes,
    tvaApplicable: facture.tvaApplicable,
    tauxTVA: facture.tauxTVA,
    mentionTVA: settings.tva.mentionNonApplicable,
    y,
    modePaiementLabel:
      facture.subtype === "avoir"
        ? undefined
        : LABELS_MODE_PAIEMENT[facture.modePaiement],
    iban:
      facture.subtype !== "avoir" && facture.modePaiement === "virement"
        ? settings.entreprise.iban || undefined
        : undefined,
    bic:
      facture.subtype !== "avoir" && facture.modePaiement === "virement"
        ? settings.entreprise.bic || undefined
        : undefined,
    acompteVerse: facture.acompteVerse,
    avoir: facture.subtype === "avoir",
    conditionsPaiement:
      facture.subtype === "avoir" ? "" : settings.defauts.conditionsPaiement,
  });
  y = notesDocument(doc, facture.notes, y);
  piedDePage(
    doc,
    [
      settings.defauts.mentionEscompte,
      settings.defauts.mentionsPiedPage,
      mentionsObligatoires(settings),
    ],
    y,
  );
  piedIdentite(doc, settings);
  paginer(doc);
  return doc;
}
