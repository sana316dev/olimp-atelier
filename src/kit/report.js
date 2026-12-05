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
  const serif = await pdf.embedFont(StandardFonts.TimesRoman);
  const italique = await pdf.embedFont(StandardFonts.TimesRomanItalic);
  const encre = rgb(0.125, 0.137, 0.13);
  const gris = rgb(0.36, 0.35, 0.32);
  const marque = rgb(0.6, 0.28, 0.16);
  const filet = rgb(0.8, 0.77, 0.72);
  const fondPhoto = rgb(0.965, 0.952, 0.92);
  const blanc = rgb(1, 1, 1);
  const titre = p.type;
  const marge = 43;
  const largeur = 595 - 2 * marge;
  const logo = image(identite.logo)
    ? await imagePdf(pdf, identite.logo, true)
    : null;
  pdf.setTitle(titre);
  pdf.setAuthor(identite.entreprise || "Olimp’Toiture");

  function propre(texte) {
    return Array.from(
      String(texte ?? "")
        .normalize("NFC")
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

  function trait(x1, y1, x2, y2, color = filet, thickness = 0.65) {
    page.drawLine({
      start: { x: x1, y: y1 },
      end: { x: x2, y: y2 },
      color,
      thickness,
    });
  }
  function droite(texte, x, bas, taille, police = normal, color = gris) {
    const t = propre(texte);
    poser(
      t,
      x - police.widthOfTextAtSize(t, taille),
      bas,
      taille,
      police,
      color,
    );
  }
  function nouvellePage() {
    page = pdf.addPage([595, 842]);
    if (logo) centrerImage(logo, marge, 781, 30, 31);
    const x = marge + (logo ? 39 : 0);
    poser("Olimp’Toiture", x, 799, 15.5, gras);
    poser("Couverture & zinguerie", x, 785, 9, normal, gris);
    droite(
      fictif ? "DOSSIER DE CHANTIER · EXEMPLE FICTIF" : "DOSSIER DE CHANTIER",
      595 - marge,
      802,
      8,
      gras,
    );
    droite(p.date ? afficherDate(p.date) : titre, 595 - marge, 786, 10);
    trait(marge, 769, 595 - marge, 769);
    trait(marge, 769, marge + 85, 769, marque, 1.25);
    y = 744;
  }
  function place(hauteur) {
    if (y - hauteur < 58) nouvellePage();
  }
  function ecrire(
    texte,
    taille,
    {
      police = normal,
      couleur = encre,
      retrait = 0,
      max = largeur - retrait,
      interligne = taille + 4,
    } = {},
  ) {
    for (const ligne of lignes(texte, police, taille, max)) {
      place(interligne);
      poser(ligne, marge + retrait, y, taille, police, couleur);
      y -= interligne;
    }
  }
  function section(label, valeur, parLigne = false) {
    const contenu = Array.isArray(valeur) ? valeur : textes(valeur);
    if (!contenu.length) return;
    const court = label !== "Publication des photos du chantier";
    const decalage = court ? 151 : 0,
      espace = largeur - decalage;
    function entete() {
      trait(marge, y + 4, 595 - marge, y + 4);
      y -= 13;
      if (court) {
        for (const [i, l] of lignes(label, italique, 14, 143).entries())
          poser(
            l,
            marge,
            y - i * 15,
            14,
            italique,
            label === "Réserves" ? marque : encre,
          );
      } else {
        poser(label, marge, y, 14, serif, marque);
        y -= 18;
      }
    }
    place(52);
    entete();
    for (const paragraphe of contenu) {
      // Une seule intervention tient sans puce. Pour une liste, aligner les lignes de suite.
      const puce = parLigne && contenu.length > 1;
      const rows = lignes(paragraphe, normal, 10.8, espace - (puce ? 10 : 0));
      for (const [i, l] of rows.entries()) {
        if (y < 72) {
          nouvellePage();
          entete();
        }
        if (puce && i === 0) poser("•", marge + decalage, y, 9, gras, marque);
        poser(l, marge + decalage + (puce ? 10 : 0), y, 10.8);
        y -= 14.5;
      }
      y -= 2;
    }
    y -= 13;
  }
  // Petit dessin de couverture en rive, composé de lignes vectorielles imprimables.
  function toiture(x, base) {
    const arete = [x + 40, base + 38],
      rive = [x + 109, base + 3];
    trait(x, base + 17, arete[0], arete[1], marque, 1);
    trait(...arete, ...rive, marque, 1);
    trait(x + 109, base + 3, x + 145, base + 21, marque, 1);
    trait(x + 145, base + 21, x + 76, base + 56, marque, 1);
    trait(x + 76, base + 56, ...arete, marque, 1);
    for (let i = 1; i < 8; i++) {
      const dx = (i * 69) / 8,
        dy = (-i * 35) / 8;
      trait(
        arete[0] + dx,
        arete[1] + dy,
        x + 76 + dx,
        base + 56 + dy,
        filet,
        0.6,
      );
    }
    for (let i = 1; i < 5; i++) {
      const dx = (i * 36) / 5,
        dy = (i * 18) / 5;
      trait(
        arete[0] + dx,
        arete[1] + dy,
        rive[0] + dx,
        rive[1] + dy,
        filet,
        0.6,
      );
    }
    trait(x + 7, base + 15, x + 7, base + 1, filet);
    trait(x + 104, base + 4, x + 104, base - 9, filet);
    trait(x + 104, base - 9, x + 136, base + 7, filet);
  }
  const embeds = new Map();
  function chantierImage(source) {
    if (!embeds.has(source)) embeds.set(source, imagePdf(pdf, source));
    return embeds.get(source);
  }
  async function ouverture() {
    const rubrique = type === "dossier" ? titre : "Dossier de chantier";
    const photos = (p.zones || [])
      .flatMap((zone) => zone.photos)
      .filter((ph) => image(ph.data));
    const couverture = photos.find((ph) => ph.type === "apres") || photos[0];
    const debut = y;
    poser(
      propre(rubrique.toLocaleUpperCase("fr-FR")),
      marge,
      y - 4,
      9.5,
      gras,
      marque,
    );
    const bord = 595 - marge;
    if (couverture) {
      const visuel = await chantierImage(couverture.data);
      const x = bord - 157,
        bas = debut - 86,
        haut = debut + 4;
      const {
        pushGraphicsState,
        moveTo,
        lineTo,
        closePath,
        clip,
        endPath,
        popGraphicsState,
      } = PDFLib;
      page.pushOperators(
        pushGraphicsState(),
        moveTo(x, bas),
        lineTo(bord, bas),
        lineTo(bord, haut),
        lineTo(x + 52, haut),
        lineTo(x, haut - 28),
        closePath(),
        clip(),
        endPath(),
      );
      const scale = Math.max(157 / visuel.width, 90 / visuel.height) * 1.22;
      const w = visuel.width * scale,
        h = visuel.height * scale;
      page.drawImage(visuel, {
        x: x + (157 - w) / 2,
        y: bas + (90 - h) / 2,
        width: w,
        height: h,
      });
      page.pushOperators(popGraphicsState());
    } else toiture(bord - 146, y - 49);
    y -= 38;
    const premiere = page;
    const nom = type === "contact" ? "Nos coordonnées à transmettre" : p.nom;
    const rangs = lignes(nom, serif, 36, largeur - 192);
    for (const [i, l] of rangs.entries()) {
      place(39);
      const accent = rangs.length > 1 && i === rangs.length - 1;
      poser(
        l,
        marge,
        y,
        36,
        accent ? italique : serif,
        accent ? marque : encre,
      );
      y -= 38;
    }
    if (page === premiere) y = Math.min(y, debut - 88);
    y -= 17;
    const meta = [
      ["PRÉPARÉ POUR", p.client],
      ["LIEU D’INTERVENTION", p.ref],
    ].filter(([, value]) => value?.trim());
    if (meta.length) {
      const col = largeur / meta.length;
      const colonnes = meta.map(([tag, v]) => ({
        tag,
        rows: lignes(v, normal, 11, col - 28),
      }));
      const n = Math.max(...colonnes.map((c) => c.rows.length));
      if (n > 15) {
        for (const [tag, v] of meta) section(tag, v);
      } else {
        const h = 35 + n * 14;
        place(h + 9);
        page.drawRectangle({
          x: marge,
          y: y - h,
          width: largeur,
          height: h,
          color: fondPhoto,
        });
        colonnes.forEach(({ tag, rows }, i) => {
          const x = marge + col * i + 12;
          if (i) trait(x - 12, y - 9, x - 12, y - h + 9, filet);
          poser(tag, x, y - 16, 8, gras, gris);
          rows.forEach((l, j) => poser(l, x, y - 33 - j * 14, 11));
        });
        y -= h + 20;
      }
    }
    if (p.facture) section("Référence", p.facture);
  }
  function enteteZone(zone) {
    place(zone.photos.length ? 219 : 70);
    poser(
      zone.photos.length ? "RELEVÉ PHOTOGRAPHIQUE" : "RELEVÉ DU CHANTIER",
      marge,
      y,
      8,
      gras,
      marque,
    );
    y -= 23;
    ecrire(zone.name || "Zone du chantier", 22, {
      police: serif,
      interligne: 25,
    });
    for (const t of textes(zone.note))
      ecrire(t, 10.5, { couleur: gris, interligne: 14 });
    y -= 7;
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
    const gap = 12,
      w = (largeur - (photos.length - 1) * gap) / photos.length;
    const h = photos.length === 1 ? 171 : 140;
    const images = await Promise.all(photos.map((p) => chantierImage(p.data)));
    const legendes = photos.map((p) => lignes(p.nom || "", normal, 9.5, w - 4));
    place(h + 50);
    for (const [i, photo] of photos.entries()) {
      const x = marge + i * (w + gap),
        role = mesures[photo.type] || "Détail";
      const couleurRole = photo.type === "apres" ? marque : gris;
      poser(role, x, y, 12, italique, couleurRole);
      trait(
        x + italique.widthOfTextAtSize(role, 12) + 8,
        y + 3,
        x + w,
        y + 3,
        filet,
      );
      page.drawRectangle({
        x,
        y: y - h - 8,
        width: w,
        height: h,
        color: fondPhoto,
      });
      centrerImage(images[i], x, y - h - 8, w, h);
    }
    y -= h + 22;
    for (let j = 0; j < Math.max(...legendes.map((l) => l.length)); j++) {
      place(13);
      legendes.forEach((rows, i) => {
        if (rows[j])
          poser(rows[j], marge + i * (w + gap), y, 9.5, normal, gris);
      });
      y -= 13;
    }
    y -= 10;
  }

  // ---------- Dossier de fin de travaux : couverture, essentiel, relevé, entretien ----------
  const toutesPhotos = (p.zones || []).flatMap((z) => z.photos).filter((ph) => image(ph.data));
  const surtitre = (texte, x = marge) => {
    poser(propre(texte.toLocaleUpperCase("fr-FR")), x, y, 8, gras, marque);
    y -= 16;
  };
  function titreSection(texte, rubrique) {
    place(70);
    if (rubrique) {
      surtitre(rubrique);
      y -= 10;
    }
    for (const l of lignes(texte, serif, 24, largeur)) {
      poser(l, marge, y, 24, serif, encre);
      y -= 27;
    }
    y -= 6;
  }
  // Photo recadrée pour remplir son cadre, comme une photo de magazine.
  async function photoPleine(source, x, bas, l, h) {
    const visuel = await chantierImage(source);
    const { pushGraphicsState, moveTo, lineTo, closePath, clip, endPath, popGraphicsState } = PDFLib;
    page.pushOperators(
      pushGraphicsState(),
      moveTo(x, bas),
      lineTo(x + l, bas),
      lineTo(x + l, bas + h),
      lineTo(x, bas + h),
      closePath(),
      clip(),
      endPath(),
    );
    const k = Math.max(l / visuel.width, h / visuel.height);
    page.drawImage(visuel, {
      x: x + (l - visuel.width * k) / 2,
      y: bas + (h - visuel.height * k) / 2,
      width: visuel.width * k,
      height: visuel.height * k,
    });
    page.pushOperators(popGraphicsState());
  }
  function pastille(texte, x, bas, fond = marque) {
    const t = propre(texte.toLocaleUpperCase("fr-FR"));
    const l = gras.widthOfTextAtSize(t, 7.5) + 14;
    page.drawRectangle({ x, y: bas, width: l, height: 17, color: fond });
    poser(t, x + 7, bas + 5.5, 7.5, gras, blanc);
  }
  function tuiles(items) {
    const n = items.length,
      e = 9,
      w = (largeur - e * (n - 1)) / n,
      h = 62;
    place(h + 12);
    items.forEach(([label, valeur, detail], i) => {
      const x = marge + i * (w + e);
      page.drawRectangle({ x, y: y - h, width: w, height: h, color: fondPhoto });
      page.drawRectangle({ x, y: y - h, width: 2.5, height: h, color: marque });
      poser(propre(label.toLocaleUpperCase("fr-FR")), x + 12, y - 17, 7, gras, gris);
      const v = lignes(valeur, serif, 20, w - 20)[0] || "";
      poser(v, x + 12, y - 40, 20, serif, encre);
      if (detail) poser(lignes(detail, normal, 8, w - 20)[0] || "", x + 12, y - 53, 8, normal, gris);
    });
    y -= h + 22;
  }
  async function couvertureDossier() {
    const hero = toutesPhotos.find((ph) => ph.type === "apres") || toutesPhotos[0];
    const hauteur = 300;
    if (hero) {
      await photoPleine(hero.data, marge, y - hauteur, largeur, hauteur);
      pastille(hero.type === "apres" ? "Après travaux" : mesures[hero.type] || "Chantier", marge + 12, y - hauteur + 12);
    } else {
      page.drawRectangle({ x: marge, y: y - hauteur, width: largeur, height: hauteur, color: fondPhoto });
      toiture(marge + largeur / 2 - 72, y - hauteur / 2 - 20);
    }
    y -= hauteur + 34;
    surtitre(titre || "Dossier de chantier");
    y -= 22;
    const rangs = lignes(p.nom || "Votre chantier", serif, 38, largeur);
    rangs.forEach((l, i) => {
      const accent = rangs.length > 1 && i === rangs.length - 1;
      poser(l, marge, y, 38, accent ? italique : serif, accent ? marque : encre);
      y -= 40;
    });
    y -= 10;
    const meta = [
      ["Préparé pour", p.client],
      ["Lieu d’intervention", p.ref],
      ["Date", p.date ? afficherDate(p.date) : ""],
    ].filter(([, v]) => String(v || "").trim());
    const col = largeur / Math.max(1, meta.length);
    meta.forEach(([tag, v], i) => {
      const x = marge + col * i;
      trait(x, y + 4, x + col - 12, y + 4, filet);
      poser(propre(tag.toLocaleUpperCase("fr-FR")), x, y - 10, 7.5, gras, gris);
      lignes(v, normal, 11, col - 16)
        .slice(0, 3)
        .forEach((l, j) => poser(l, x, y - 26 - j * 14, 11));
    });
    y -= 72;
    // Sommaire : ce que le client va trouver dans le dossier.
    const sommaire = [
      "L’essentiel de l’intervention",
      p.zones?.length && "Relevé photographique · " + p.zones.length + " zone" + (p.zones.length > 1 ? "s" : ""),
      "Entretien de votre toiture",
      "Vos interlocuteurs",
    ].filter(Boolean);
    surtitre("Dans ce dossier");
    sommaire.forEach((t, i) => {
      poser(String(i + 1).padStart(2, "0"), marge, y, 10, gras, marque);
      poser(propre(t), marge + 24, y, 10.5, normal, encre);
      y -= 15;
    });
    if (fictif) {
      y -= 6;
      poser("Exemple fictif de démonstration", marge, y, 8.5, italique, gris);
    }
  }
  async function essentiel() {
    nouvellePage();
    titreSection("L’essentiel de l’intervention", "Synthèse");
    const avant = toutesPhotos.filter((ph) => ph.type === "avant").length,
      apres = toutesPhotos.filter((ph) => ph.type === "apres").length;
    tuiles([
      ["Intervention", p.date ? afficherDate(p.date) : "-", titre],
      ["Zones traitées", String(p.zones?.length || 0), (p.zones || []).map((z) => z.name).filter(Boolean).join(", ")],
      ["Photos", String(toutesPhotos.length), avant + " avant · " + apres + " après"],
      [
        "Réserves",
        textes(p.reserves).length ? String(textes(p.reserves).length) : "Aucune",
        textes(p.reserves).length ? "à lever, voir ci-dessous" : "réception sans réserve",
      ],
    ]);
    section("Constats", p.observations);
    section("Travaux réalisés", p.travaux, true);
    const presta = dossier.prestations || [];
    if (presta.length) {
      place(60);
      trait(marge, y + 4, 595 - marge, y + 4);
      y -= 13;
      poser("Prestations", marge, y, 14, italique, encre);
      const x0 = marge + 151,
        l = largeur - 151;
      poser("DÉSIGNATION", x0, y, 7, gras, gris);
      droite("QUANTITÉ", 595 - marge, y, 7, gras, gris);
      y -= 15;
      for (const ligne of presta) {
        const rows = lignes(ligne.designation, normal, 10.3, l - 90);
        place(rows.length * 13 + 6);
        rows.forEach((r, i) => poser(r, x0, y - i * 13, 10.3));
        droite(ligne.quantite, 595 - marge, y, 10.3, gras, encre);
        y -= rows.length * 13 + 3;
        trait(x0, y + 5, 595 - marge, y + 5, rgb(0.9, 0.88, 0.84), 0.4);
        y -= 4;
      }
      if (dossier.devisNumero)
        poser(propre("Selon le devis n° " + dossier.devisNumero), x0, y - 2, 8.5, italique, gris);
      y -= 24;
    }
    section("Réserves", p.reserves);
    section("Pièces et références", [...new Set([...textes(p.pieces), ...(p.annexes || []).map((a) => a.nom)])], true);
    // Le mot de l'artisan, en bas de la synthèse quand la place le permet.
    if (y > 260) {
      const signataire = String(identite.entreprise || "").split("·").pop().trim();
      y = Math.min(y, 250);
      trait(marge, y + 18, marge + 85, y + 18, marque, 1.25);
      poser("Merci pour", marge, y - 14, 30, serif, encre);
      poser("votre confiance.", marge, y - 48, 30, italique, marque);
      y -= 76;
      ecrire(
        "Ce dossier rassemble ce que nous avons constaté, ce que nous avons fait et ce qu’il faut surveiller. Gardez-le avec votre facture : il vous servira lors d’un prochain entretien, d’une vente ou d’une déclaration à l’assurance.",
        10.5,
        { couleur: gris, interligne: 15, max: largeur - 120 },
      );
      if (signataire) {
        y -= 6;
        poser(propre(signataire), marge, y, 15, italique, encre);
      }
    }
  }
  async function paireAvantApres(av, ap) {
    const gap = 10,
      w = (largeur - gap) / 2,
      h = 205;
    place(h + 48);
    for (const [i, ph] of [av, ap].entries()) {
      const x = marge + i * (w + gap);
      if (!ph) {
        page.drawRectangle({ x, y: y - h, width: w, height: h, color: fondPhoto });
        continue;
      }
      await photoPleine(ph.data, x, y - h, w, h);
      pastille(mesures[ph.type] || "Détail", x + 9, y - h + 9, ph.type === "apres" ? marque : rgb(0.2, 0.2, 0.2));
    }
    y -= h + 15;
    const legendes = [av, ap].map((ph) => (ph?.nom ? lignes(ph.nom, normal, 9.3, w - 4) : []));
    for (let j = 0; j < Math.max(...legendes.map((l) => l.length)); j++) {
      legendes.forEach((rows, i) => {
        if (rows[j]) poser(rows[j], marge + i * (w + gap), y, 9.3, normal, gris);
      });
      y -= 12;
    }
    y -= 14;
  }
  // Une seule paire : les deux photos en pleine largeur, l'une sous l'autre.
  async function empilees(av, ap) {
    const h = Math.min(255, (y - 90 - 2 * 30) / 2);
    for (const ph of [av, ap]) {
      place(h + 30);
      await photoPleine(ph.data, marge, y - h, largeur, h);
      pastille(mesures[ph.type] || "Détail", marge + 12, y - h + 12, ph.type === "apres" ? marque : rgb(0.2, 0.2, 0.2));
      y -= h + 13;
      if (ph.nom) poser(lignes(ph.nom, normal, 9.3, largeur)[0], marge, y, 9.3, normal, gris);
      y -= 17;
    }
  }
  async function releve() {
    nouvellePage();
    titreSection("Relevé photographique", "Avant / après");
    for (const zone of p.zones || []) {
      place(260);
      poser(propre((zone.name || "Zone du chantier").toLocaleUpperCase("fr-FR")), marge, y, 9, gras, marque);
      y -= 18;
      for (const t of textes(zone.note)) ecrire(t, 10.5, { couleur: gris, interligne: 14 });
      y -= 6;
      const avant = zone.photos.filter((x) => x.type === "avant" && image(x.data));
      const apres = zone.photos.filter((x) => x.type === "apres" && image(x.data));
      const paires = Math.max(avant.length, apres.length);
      if (paires === 1 && avant[0] && apres[0]) await empilees(avant[0], apres[0]);
      else for (let i = 0; i < paires; i++) await paireAvantApres(avant[i], apres[i]);
      const details = zone.photos.filter((x) => x.type === "detail" && image(x.data));
      for (let i = 0; i < details.length; i += 2) await photosGroupe(details.slice(i, i + 2));
    }
  }
  function prochaineVisite() {
    if (!p.date) return "";
    const d = new Date(p.date + "T12:00:00");
    d.setFullYear(d.getFullYear() + 1);
    return d.toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
  }
  async function entretien() {
    nouvellePage();
    titreSection("Entretien de votre toiture", "Pour que les travaux durent");
    const conseils = textes(p.entretien).length
      ? textes(p.entretien)
      : [
          "Faire vérifier et nettoyer les gouttières une à deux fois par an, surtout après la chute des feuilles.",
          "Faire contrôler la couverture après un coup de vent violent ou un épisode de grêle.",
          "Surveiller le retour des mousses, en premier sur les versants nord et ombragés.",
          "Élaguer les branches qui touchent ou surplombent le toit.",
          "Ne pas monter sur la toiture vous-même : une tuile se casse vite et le risque de chute est réel.",
        ];
    section("Nos conseils", conseils, true);
    // Conseils propres aux équipements posés, d'après les prestations du devis.
    const poses = (dossier.prestations || []).map((l) => l.designation.toLowerCase());
    const aPose = (mot) => poses.some((d) => d.includes(mot));
    const specifiques = [];
    if (aPose("ligne de vie"))
      specifiques.push(
        "Ligne de vie : elle se fait vérifier au moins une fois par an par une personne compétente, et après tout arrêt de chute. Ne l’utilisez qu’avec un harnais et un équipement compatibles, dans la limite d’utilisateurs indiquée sur la plaque à l’accès." +
          (prochaineVisite() ? " Prochaine vérification : " + prochaineVisite() + "." : ""),
      );
    if (aPose("fenêtre de toit"))
      specifiques.push(
        "Fenêtres de toit : nettoyez le vitrage et le filtre de la barre d’aération, et dégagez feuilles et mousses autour du raccord d’étanchéité pour que l’eau s’écoule.",
      );
    if (aPose("volet") || aPose("store"))
      specifiques.push(
        "Volets et stores : gardez dégagé le capteur solaire des modèles solaires (neige, feuilles) et laissez la batterie se recharger après une longue période sombre.",
      );
    if (aPose("sortie de toit") || aPose("abergement") || aPose("cheminée") || aPose("chapeau"))
      specifiques.push(
        "Conduits et cheminées : faites ramoner le conduit au moins une fois par an par un professionnel, qui vous remet un certificat à garder pour votre assureur ; deux fois, dont une pendant la période de chauffe, si vous chauffez beaucoup au bois. Signalez-nous toute trace d’eau autour du conduit sous la toiture.",
      );
    if (specifiques.length) section("Vos équipements", specifiques, true);
    const visite = prochaineVisite();
    if (visite) {
      place(70);
      page.drawRectangle({ x: marge, y: y - 58, width: largeur, height: 58, color: fondPhoto });
      page.drawRectangle({ x: marge, y: y - 58, width: 2.5, height: 58, color: marque });
      poser("PROCHAINE VISITE CONSEILLÉE", marge + 14, y - 18, 7.5, gras, gris);
      poser(propre(visite.charAt(0).toUpperCase() + visite.slice(1)), marge + 14, y - 42, 20, serif, encre);
      droite("Un contrôle par an prolonge la vie de la couverture.", 595 - marge - 14, y - 38, 9.5, italique, gris);
      y -= 80;
    }
    section("Pour la suite", p.suite);
    const a = dossier.assurance || {};
    if (a.assureur)
      section("Vos garanties", [
        "Nos travaux sont couverts par une assurance de responsabilité civile décennale : " +
          a.assureur +
          (a.numeroPolice ? ", contrat n° " + a.numeroPolice : "") +
          (a.couvertureGeographique ? ", " + a.couvertureGeographique : "") +
          ".",
        "Conservez ce dossier avec la facture : il fait foi de la date et de la nature des travaux.",
      ]);
    if (dossier.photoChoices)
      section("Publication des photos du chantier", [photoPurpose, ...photoDecisions(dossier.photoChoices)]);
    // Carte contact
    place(110);
    y -= 6;
    const h = 92;
    page.drawRectangle({ x: marge, y: y - h, width: largeur, height: h, color: rgb(0.16, 0.14, 0.145) });
    if (logo) centrerImage(logo, marge + 18, y - h + 24, 44, 44);
    const xc = marge + (logo ? 78 : 20);
    poser("VOS INTERLOCUTEURS", xc, y - 24, 7.5, gras, rgb(0.85, 0.6, 0.45));
    poser(propre(identite.entreprise || "Olimp’Toiture"), xc, y - 44, 15, gras, blanc);
    const lignesContact = [identite.telephone, identite.email, identite.adresse].filter(Boolean).join(" · ");
    lignes(lignesContact, normal, 9.5, largeur - (xc - marge) - 20)
      .slice(0, 2)
      .forEach((l, j) => poser(l, xc, y - 62 - j * 12, 9.5, normal, rgb(0.86, 0.84, 0.8)));
    y -= h + 16;
  }

  nouvellePage();
  if (type === "dossier") {
    await couvertureDossier();
    await essentiel();
    if ((p.zones || []).some((z) => z.photos.some((ph) => image(ph.data)))) await releve();
    else for (const zone of p.zones || []) enteteZone(zone);
    await entretien();
  } else await ouverture();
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
  const coordonneesPied = [
    identite.adresse,
    identite.siret && "SIRET " + identite.siret,
    identite.telephone,
    identite.email,
  ]
    .filter(Boolean)
    .join(" · ");
  const pages = pdf.getPages();
  pages.forEach((current, i) => {
    page = current;
    trait(marge, 48, 595 - marge, 48);
    const identiteComplete = propre(identite.entreprise || "Olimp’Toiture");
    const identiteCourte = lignes(
      identiteComplete,
      gras,
      8.2,
      largeur - 100,
    )[0];
    if (identiteCourte) poser(identiteCourte, marge, 35, 8.2, gras, gris);
    for (const [j, l] of lignes(coordonneesPied, normal, 7.7, largeur - 80)
      .slice(0, 2)
      .entries())
      poser(l, marge, 24 - j * 9, 7.7, normal, gris);
    if (contact)
      lienPdf(page, "Prendre contact", contact, 595 - marge - 64, 35, 8);
    droite(i + 1 + " / " + pages.length, 595 - marge, 20, 9, gras);
  });
  return pdf.save();
}
