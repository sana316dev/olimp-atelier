// Moteur de remise du Kit Flash Chantier, 44d1e3f. Adaptation des zones et des légendes.
import { photoPurpose, photoDecisions } from "../photo-permissions";
import * as PDFLib from "pdf-lib";
import { un64 } from "../vault";
const textes = (v) =>
  String(v || "")
    .split(/\n+/)
    .map((x) => x.trim())
    .filter(Boolean);
const image = (v) => typeof v === "string" && v.startsWith("data:image/");
const couleur = () => "#c4673a";
const web = (v) => v || "";
const afficherDate = (v) =>
  new Date(v + "T12:00:00").toLocaleDateString("fr-FR");
const mesures = { avant: "Avant", apres: "Après", detail: "Détail" };
function blobDonnees(v) {
  return new Blob([un64(v.split(",")[1])], {
    type: v.slice(5, v.indexOf(";")),
  });
}
async function imagePdf(pdf, source, logo = false) {
  const bitmap = await createImageBitmap(blobDonnees(source));
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 1800 / Math.max(bitmap.width, bitmap.height));
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d");
  if (!logo) {
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  try {
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  } finally {
    bitmap.close();
  }
  const mime = logo ? "image/png" : "image/jpeg";
  const image = await new Promise((resolve) =>
    canvas.toBlob(resolve, mime, 0.89),
  );
  if (!image) throw new Error("Image illisible");
  return logo
    ? pdf.embedPng(await image.arrayBuffer())
    : pdf.embedJpg(await image.arrayBuffer());
}

export async function creerPdfRemise(dossier, type) {
  const { PDFDocument, PDFString, StandardFonts, rgb } = PDFLib;
  const { p, identite, fictif } = dossier;
  const pdf = await PDFDocument.create();
  const normal = await pdf.embedFont(StandardFonts.Helvetica);
  const gras = await pdf.embedFont(StandardFonts.HelveticaBold);
  const encre = rgb(0.086, 0.098, 0.114);
  const gris = rgb(0.27, 0.33, 0.36);
  const fondPhoto = rgb(0.96, 0.96, 0.94);
  const hex = couleur(identite.couleur);
  const marque = rgb(
    ...[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255),
  );
  const titre = p.type;
  const marge = 43;
  const largeur = 595 - 2 * marge;
  const logo = image(identite.logo)
    ? await imagePdf(pdf, identite.logo, true)
    : null;
  pdf.setTitle(titre);
  pdf.setAuthor(identite.entreprise || "KOZUKA");

  function propre(texte) {
    return Array.from(
      String(texte ?? "")
        .normalize("NFKC")
        .replace(/\s/g, " "),
      (caractere) => {
        try {
          normal.encodeText(caractere);
          return caractere;
        } catch {
          return "";
        }
      },
    ).join("");
  }

  function lignes(texte, police, taille, max) {
    const resultat = [];
    let ligne = "";
    const tient = (v) => police.widthOfTextAtSize(v, taille) <= max;
    for (const mot of propre(texte).split(/ +/).filter(Boolean)) {
      const candidat = ligne ? `${ligne} ${mot}` : mot;
      if (tient(candidat)) {
        ligne = candidat;
        continue;
      }
      if (ligne) resultat.push(ligne);
      ligne = "";
      for (const c of mot) {
        if (!tient(ligne + c)) {
          resultat.push(ligne);
          ligne = "";
        }
        ligne += c;
      }
    }
    if (ligne) resultat.push(ligne);
    return resultat;
  }

  let page, y;
  function poser(texte, x, bas, taille, police = normal, color = encre) {
    page.drawText(texte, { x, y: bas, size: taille, font: police, color });
  }

  function centrerImage(visuel, x, bas, l, h) {
    const ratio = Math.min(l / visuel.width, h / visuel.height);
    const width = visuel.width * ratio,
      height = visuel.height * ratio;
    page.drawImage(visuel, {
      x: x + (l - width) / 2,
      y: bas + (h - height) / 2,
      width,
      height,
    });
  }

  function nouvellePage() {
    page = pdf.addPage([595, 842]);
    page.drawRectangle({ x: 0, y: 832, width: 595, height: 10, color: marque });
    if (logo) centrerImage(logo, marge, 765, 74, 46);
    const x = marge + (logo ? 91 : 0);
    let haut = 803;
    for (const ligne of lignes(
      identite.entreprise || "Votre entreprise",
      gras,
      12,
      595 - marge - x,
    ).slice(0, 3)) {
      poser(ligne, x, haut, 12, gras);
      haut -= 14;
    }
    poser(
      propre(`${titre}${fictif ? " · Exemple fictif" : ""}`),
      x,
      haut - 3,
      10,
      normal,
      gris,
    );
    page.drawLine({
      start: { x: marge, y: 748 },
      end: { x: 595 - marge, y: 748 },
      thickness: 1,
      color: fondPhoto,
    });
    y = 720;
  }
  function place(hauteur) {
    if (y - hauteur < 56) nouvellePage();
  }
  function ecrire(
    texte,
    taille,
    { police = normal, couleur = encre, retrait = 0, puce = false } = {},
  ) {
    for (const [i, ligne] of lignes(
      texte,
      police,
      taille,
      largeur - retrait,
    ).entries()) {
      place(taille + 5);
      if (puce && i === 0) poser("•", marge, y, taille, police, couleur);
      poser(ligne, marge + retrait, y, taille, police, couleur);
      y -= taille + 5;
    }
  }
  function section(label, valeur, parLigne = false) {
    const contenu = Array.isArray(valeur) ? valeur : textes(valeur);
    if (!contenu.length) return;
    place(54);
    y -= 13;
    ecrire(label, 13, { police: gras });
    for (const ligne of contenu)
      ecrire(ligne, 11, parLigne ? { retrait: 13, puce: true } : {});
  }
  function lienPdf(cible, libelle, href, x, y, taille) {
    const lien = pdf.context.obj({
      Type: "Annot",
      Subtype: "Link",
      Border: [0, 0, 0],
      Rect: [x, y - 3, x + gras.widthOfTextAtSize(libelle, taille), y + taille],
      A: {
        Type: "Action",
        S: "URI",
        URI: PDFString.of(
          href.replace(/[()\\]/g, (c) =>
            encodeURIComponent(c).replaceAll("(", "%28").replaceAll(")", "%29"),
          ),
        ),
      },
    });
    cible.node.addAnnot(pdf.context.register(lien));
    cible.drawText(libelle, {
      x,
      y,
      size: taille,
      font: gras,
      color: rgb(0.5, 0.24, 0.13),
    });
  }
  async function photosGroupe(photos) {
    const gap = 12;
    const w = photos.length === 1 ? largeur : (largeur - gap) / 2;
    const h = photos.length === 1 ? 160 : 143;
    const images = await Promise.all(
      photos.map((photo) => imagePdf(pdf, photo.data)),
    );
    const legendes = photos.map((p) =>
      lignes(
        p.nom
          ? `${mesures[p.type]} · ${p.nom}`
          : p.type === "detail"
            ? "Photo du chantier"
            : mesures[p.type],
        normal,
        9,
        w - 16,
      ),
    );
    const hauteurLegende =
      Math.max(1, ...legendes.map((l) => l.length)) * 12 + 10;
    place(h + hauteurLegende + 11);
    for (let i = 0; i < images.length; i++) {
      const x = marge + i * (w + gap);
      page.drawRectangle({
        x,
        y: y - h - hauteurLegende,
        width: w,
        height: h + hauteurLegende,
        color: fondPhoto,
      });
      centrerImage(images[i], x + 5, y - h + 4, w - 10, h - 8);
      for (const [j, ligne] of legendes[i].entries())
        poser(ligne, x + 8, y - h - 12 - 12 * j, 9, normal, gris);
    }
    y -= h + hauteurLegende + 11;
  }

  nouvellePage();
  ecrire(type === "contact" ? "Nos coordonnées à transmettre" : p.nom, 23, {
    police: gras,
  });
  if (type !== "contact" && p.client.trim())
    ecrire(`Préparé pour ${p.client}`, 12, { police: gras });
  if (type === "dossier") {
    ecrire(
      [
        afficherDate(p.date),
        p.ref,
        p.facture && `Facture ou devis ${p.facture}`,
      ]
        .filter(Boolean)
        .join(" · "),
      10,
      { couleur: gris },
    );
    section("Constats", p.observations);
    section("Travaux réalisés", p.travaux, true);
    section("Réserves", p.reserves);
    section("Conseils d’entretien", p.entretien);
    section("Pour la suite", p.suite);
    section(
      "Pièces et références",
      [...new Set([...textes(p.pieces), ...p.annexes.map((a) => a.nom)])],
      true,
    );
    for (const zone of p.zones) {
      place(zone.photos.length ? 235 : 60);
      section(zone.name || "Zone du chantier", zone.note || [" "]);
      const details = zone.photos.filter((x) => x.type === "detail");
      for (let i = 0; i < details.length; i += 2)
        await photosGroupe(details.slice(i, i + 2));
      const avant = zone.photos.filter((x) => x.type === "avant");
      const apres = zone.photos.filter((x) => x.type === "apres");
      for (let i = 0; i < Math.max(avant.length, apres.length); i++)
        await photosGroupe([avant[i], apres[i]].filter(Boolean));
    }
    if (dossier.photoChoices)
      section("Publication des photos du chantier", [
        photoPurpose,
        ...photoDecisions(dossier.photoChoices),
      ]);
  }
  if (type === "entretien") section("Conseils d’entretien", p.entretien);
  const coordonnees = [
    identite.telephone,
    identite.email,
    web(identite.site),
  ].filter(Boolean);
  if (type === "contact")
    section(
      "Votre interlocuteur",
      [identite.specialite, identite.zone].filter(Boolean),
    );
  if (type !== "dossier") section("Nous contacter", coordonnees);
  const contact = identite.email ? "mailto:" + identite.email : "";
  const lienAvis = "";
  const coordonneesPied = [
    identite.adresse,
    identite.siret && "SIRET " + identite.siret,
    identite.telephone,
    identite.email,
  ]
    .filter(Boolean)
    .join(" · ");
  const pages = pdf.getPages();
  pages.forEach((p, i) => {
    p.drawLine({
      start: { x: marge, y: 48 },
      end: { x: 595 - marge, y: 48 },
      thickness: 1,
      color: fondPhoto,
    });
    const pied = lignes(coordonneesPied, normal, 9, largeur)[0];
    if (pied)
      p.drawText(pied, { x: marge, y: 34, size: 9, font: normal, color: gris });
    if (contact) lienPdf(p, "Prendre contact", contact, marge, 21, 9);
    if (lienAvis)
      lienPdf(
        p,
        "Partager votre expérience sur Google",
        lienAvis,
        contact ? marge + 100 : marge,
        21,
        9,
      );
    p.drawText(`${i + 1} / ${pages.length}`, {
      x: 515,
      y: 21,
      size: 9,
      font: normal,
      color: gris,
    });
  });
  return pdf.save();
}
