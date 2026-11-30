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

function enTete(
  doc: jsPDF,
  titre: string,
  numero: string,
  dates: { label: string; value: string }[],
  settings: Settings,
): number {
  const { entreprise } = settings;

  let xTexte = MARGE;
  let basLogo = 0;
  if (entreprise.logoDataUrl) {
    const ratio =
      entreprise.logoRatio && entreprise.logoRatio > 0
        ? entreprise.logoRatio
        : 1;
    const hauteurMax = 24;
    const largeurMax = 52;
    let largeur = hauteurMax * ratio;
    let hauteur = hauteurMax;
    if (largeur > largeurMax) {
      largeur = largeurMax;
      hauteur = largeurMax / ratio;
    }
    try {
      doc.addImage(
        entreprise.logoDataUrl,
        formatImageDepuisDataUrl(entreprise.logoDataUrl),
        MARGE,
        8,
        largeur,
        hauteur,
      );
      xTexte = MARGE + largeur + 5;
      basLogo = 8 + hauteur;
    } catch {
      // Logo illisible : on continue sans bloquer la génération du document.
    }
  }

  doc.setFontSize(16);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(0);
  doc.text(entreprise.nom || "Olimp’Toitures", xTexte, 18);

  doc.setFontSize(8.5);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(...GRIS_TEXTE);
  const lignesEntreprise = [
    entreprise.adresse,
    `${entreprise.codePostal} ${entreprise.ville}`.trim(),
    entreprise.siret ? `SIRET : ${entreprise.siret}` : "",
    entreprise.rcsRm,
    entreprise.telephone,
    entreprise.email,
  ].filter(Boolean);
  const yEntrepriseDebut = 25;
  doc.text(lignesEntreprise, xTexte, yEntrepriseDebut);
  doc.setTextColor(0);
  const basEntreprise =
    yEntrepriseDebut + (lignesEntreprise.length - 1) * HAUTEUR_LIGNE_ENTETE;

  doc.setFontSize(titre.length > 14 ? 14 : 20);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...ACCENT);
  doc.text(titre, 196, 20, { align: "right" });

  doc.setFontSize(9.5);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(0);
  doc.text(`N° ${numero}`, 196, 27, { align: "right" });
  doc.setTextColor(...GRIS_TEXTE);
  dates.forEach((d, i) => {
    doc.text(`${d.label} : ${formatDate(d.value)}`, 196, 33 + i * 5, {
      align: "right",
    });
  });
  doc.setTextColor(0);
  const basDroite = 33 + Math.max(0, dates.length - 1) * 5;

  const yRegle = Math.max(basEntreprise, basLogo, basDroite) + 4;
  doc.setDrawColor(...ACCENT);
  doc.setLineWidth(0.6);
  doc.line(MARGE, yRegle, 196, yRegle);
  doc.setDrawColor(0);
  doc.setLineWidth(0.2);

  return yRegle + 8;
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

function blocSignature(doc: jsPDF, y: number): number {
  const hauteur = 16;
  if (y + hauteur > 277) {
    doc.addPage();
    y = 20;
  }
  doc.setDrawColor(...BORDURE);
  doc.setLineWidth(0.3);
  doc.rect(MARGE, y, LARGEUR_UTILE, hauteur);
  doc.setDrawColor(0);
  doc.setLineWidth(0.2);
  doc.setFontSize(8.5);
  doc.setFont("helvetica", "italic");
  doc.setTextColor(...GRIS_TEXTE);
  doc.text("Bon pour accord — date et signature du client :", MARGE + 4, y + 7);
  doc.setTextColor(0);
  return y + hauteur;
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
  let y = 290 - hauteur;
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
  y = tableauLignesGroupees(doc, devis.lignes, y + 4);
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
  y = blocSignature(doc, y + 4);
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
  y = tableauLignesGroupees(doc, facture.lignes, y + 4);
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
  paginer(doc);
  return doc;
}
