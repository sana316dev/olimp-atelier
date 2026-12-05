// Étude solaire d'une toiture tracée sur la vue : orientation de chaque pan,
// panneaux qui tiennent dedans (calepinage) et production PVGIS pan par pan.
// Tout est en pixels image, y vers le bas ; l'échelle vient de la référence.
// Même calcul que l'outil plans-artisans, qui relit l'export de cette app.

import { metresPerPixel, penteValide, penteFacteur, shapeAmount } from "./roof-measure";

export const PANNEAU = {
  largeur: 1.134,
  hauteur: 1.722,
  wc: 425,
  marge: 0.4,
  joint: 0.02,
};
export const ORIENTATIONS = [
  "nord",
  "nord-est",
  "est",
  "sud-est",
  "sud",
  "sud-ouest",
  "ouest",
  "nord-ouest",
];
// Azimut en degrés depuis le nord, sens horaire.
export const AZIMUT = Object.fromEntries(ORIENTATIONS.map((o, i) => [o, i * 45]));
export const SANS_PANNEAUX = ["nord", "nord-est", "nord-ouest"];

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function projeteSurSegment(p, a, b) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
  return { x: a.x + t * dx, y: a.y + t * dy };
}
const distSegment = (p, a, b) => dist(p, projeteSurSegment(p, a, b));

function distBord(p, poly) {
  let d = Infinity;
  for (let i = 0; i < poly.length; i++)
    d = Math.min(d, distSegment(p, poly[i], poly[(i + 1) % poly.length]));
  return d;
}

export function dedans(p, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i],
      b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x)
      c = !c;
  }
  return c;
}

export function centroide(poly) {
  let a = 0,
    cx = 0,
    cy = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i],
      q = poly[(i + 1) % poly.length],
      k = p.x * q.y - q.x * p.y;
    a += k;
    cx += (p.x + q.x) * k;
    cy += (p.y + q.y) * k;
  }
  if (!a) return poly[0];
  return { x: cx / (3 * a), y: cy / (3 * a) };
}

/**
 * Azimut de la pente de chaque pan (degrés depuis le nord, sens horaire), déduit
 * du faîtage qu'il partage avec un autre pan : l'eau coule du faîtage vers le
 * centre du pan. Renvoie { [id]: azimut } pour les pans déduits.
 * nordDeg : angle du nord sur l'image, sens horaire depuis le haut (0 = nord en haut).
 */
export function orientationsDeduites(marks, reference, nordDeg = 0) {
  const mpp = metresPerPixel(reference);
  if (!mpp) return {};
  const pans = (marks || []).filter((m) => m.kind === "area" && m.points.length >= 3);
  const tol = 0.3 / mpp,
    minLong = 1 / mpp;
  const out = {};
  for (const pan of pans) {
    let faitage = null,
      long = 0;
    for (const autre of pans) {
      if (autre === pan) continue;
      for (let i = 0; i < pan.points.length; i++) {
        const a = pan.points[i],
          b = pan.points[(i + 1) % pan.points.length];
        if (distBord(a, autre.points) <= tol && distBord(b, autre.points) <= tol) {
          const l = dist(a, b);
          if (l > long) {
            long = l;
            faitage = [a, b];
          }
        }
      }
    }
    if (!faitage || long < minLong) continue;
    const c = centroide(pan.points),
      pied = projeteSurSegment(c, faitage[0], faitage[1]);
    const dx = c.x - pied.x,
      dy = pied.y - c.y; // y vers le haut = nord
    if (Math.hypot(dx, dy) * mpp < 0.2) continue;
    out[pan.id] = (((Math.atan2(dx, dy) * 180) / Math.PI - nordDeg) % 360 + 360) % 360;
  }
  return out;
}

export const nomOrientation = (azimut) =>
  ORIENTATIONS[Math.floor((((azimut % 360) + 360) % 360 + 22.5) / 45) % 8];

/** Orientation retenue pour un pan : saisie à la main, sinon déduite. */
export function orientationPan(mark, deduites) {
  if (mark.orientation && AZIMUT[mark.orientation] !== undefined)
    return { nom: mark.orientation, azimut: AZIMUT[mark.orientation], deduite: false };
  const az = deduites?.[mark.id];
  if (az === undefined) return null;
  return { nom: nomOrientation(az), azimut: az, deduite: true };
}

// Distance d'un segment à un rectangle aligné [x0, y0, x1, y1] (0 s'ils se touchent).
function distSegmentRect(a, b, r) {
  const coins = [
    { x: r[0], y: r[1] },
    { x: r[2], y: r[1] },
    { x: r[2], y: r[3] },
    { x: r[0], y: r[3] },
  ];
  const dansR = (p) => p.x >= r[0] && p.x <= r[2] && p.y >= r[1] && p.y <= r[3];
  if (dansR(a) || dansR(b)) return 0;
  const croise = (p, q, s, t) => {
    const o = (u, v, w) => (v.x - u.x) * (w.y - u.y) - (v.y - u.y) * (w.x - u.x);
    return o(p, q, s) * o(p, q, t) < 0 && o(s, t, p) * o(s, t, q) < 0;
  };
  let d = Infinity;
  for (let i = 0; i < 4; i++) {
    const s = coins[i],
      t = coins[(i + 1) % 4];
    if (croise(a, b, s, t)) return 0;
    d = Math.min(d, distSegment(s, a, b), distSegment(a, s, t), distSegment(b, s, t));
  }
  return d;
}

/**
 * Panneaux entiers qui tiennent dans un pan, à distance des bords, posés dans
 * le plan du toit puis ramenés sur l'image. Essaie portrait et paysage et
 * plusieurs départs de grille, garde la pose la plus fournie.
 * Sans orientation connue, la gouttière suit le plus long côté.
 * Renvoie les quadrilatères en pixels image, le sens de pose, le nombre de
 * panneaux de chaque rangée (du faîtage vers l'égout) et la longueur de
 * chaque rangée en mètres.
 */
export function calepinageDetail(points, pente, azimut, reference, panneau = PANNEAU) {
  const vide = { poses: [], lignesPoses: [], sens: null, rangees: [], longueurs: [] };
  const mpp = metresPerPixel(reference);
  if (!mpp || points.length < 3) return vide;
  const pn = { ...PANNEAU, ...panneau };
  const coef = penteValide(pente) ? penteFacteur(pente) : 1;
  // Repère en mètres, y vers le haut (nord).
  const P = points.map((p) => ({ x: p.x * mpp, y: -p.y * mpp }));
  let r, d;
  if (azimut === undefined || azimut === null) {
    let i0 = 0;
    for (let i = 1; i < P.length; i++)
      if (dist(P[i], P[(i + 1) % P.length]) > dist(P[i0], P[(i0 + 1) % P.length])) i0 = i;
    const a = P[i0],
      b = P[(i0 + 1) % P.length],
      l = dist(a, b);
    r = { x: (b.x - a.x) / l, y: (b.y - a.y) / l };
    d = { x: -r.y, y: r.x };
  } else {
    const a = (azimut * Math.PI) / 180;
    d = { x: Math.sin(a), y: Math.cos(a) };
    r = { x: d.y, y: -d.x };
  }
  // Plan du toit : u le long du faîtage, v en vraie grandeur dans la pente.
  const T = P.map((p) => ({ x: p.x * r.x + p.y * r.y, y: (p.x * d.x + p.y * d.y) * coef }));
  const xs = T.map((p) => p.x),
    ys = T.map((p) => p.y);
  const x0 = Math.min(...xs) + pn.marge,
    x1 = Math.max(...xs) - pn.marge,
    y0 = Math.min(...ys) + pn.marge,
    y1 = Math.max(...ys) - pn.marge;
  const tient = (b) => {
    if (!dedans({ x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2 }, T)) return false;
    for (let i = 0; i < T.length; i++)
      if (distSegmentRect(T[i], T[(i + 1) % T.length], b) < pn.marge - 1e-9) return false;
    return true;
  };
  let meilleur = { poses: [], lignes: [], sens: null };
  for (const [w, h, sens] of [
    [pn.largeur, pn.hauteur, "portrait"],
    [pn.hauteur, pn.largeur, "paysage"],
  ]) {
    const pw = w + pn.joint,
      ph = h + pn.joint;
    for (const ox of [0, pw / 3, (2 * pw) / 3])
      for (const oy of [0, ph / 3, (2 * ph) / 3]) {
        const poses = [],
          lignes = [];
        for (let y = y0 + oy; y + h <= y1 + 1e-9; y += ph) {
          const ligne = [];
          for (let x = x0 + ox; x + w <= x1 + 1e-9; x += pw) {
            const b = [x, y, x + w, y + h];
            if (tient(b)) ligne.push(b);
          }
          if (ligne.length) {
            poses.push(...ligne);
            lignes.push(ligne);
          }
        }
        if (poses.length > meilleur.poses.length) meilleur = { poses, lignes, sens };
      }
  }
  // Retour sur l'image : p = u r + (v / coef) d, puis pixels (y vers le bas).
  const versImage = (u, v) => {
    const X = u * r.x + (v / coef) * d.x,
      Y = u * r.y + (v / coef) * d.y;
    return { x: X / mpp, y: -Y / mpp };
  };
  // v croît dans le sens de la pente : les rangées vont du faîtage vers
  // l'égout. Une rangée se compte d'un bloc continu de panneaux, comme ses rails.
  const lignes = meilleur.lignes;
  const quad = (b) => [versImage(b[0], b[1]), versImage(b[2], b[1]), versImage(b[2], b[3]), versImage(b[0], b[3])];
  const lignesPoses = lignes.map((l) => l.map(quad));
  return {
    poses: lignesPoses.flat(),
    lignesPoses,
    sens: meilleur.sens,
    rangees: lignes.map((l) => l.length),
    longueurs: lignes.map((l) => l[l.length - 1][2] - l[0][0]),
    largeurPanneau: meilleur.sens === "paysage" ? pn.hauteur : pn.largeur,
  };
}

export function calepinage(points, pente, azimut, reference, panneau = PANNEAU) {
  return calepinageDetail(points, pente, azimut, reference, panneau).poses;
}

/**
 * Nomenclature indicative d'un système en surimposition sur rails et crochets :
 * deux rails par rangée, un crochet tous les 1,20 m de rail (et un à chaque
 * bout), deux pinces d'extrémité par rail, deux pinces intermédiaires entre
 * panneaux voisins, un micro-onduleur par panneau.
 */
export function nomenclature(pans) {
  let rails = 0,
    crochets = 0,
    extremites = 0,
    intermediaires = 0,
    panneaux = 0;
  for (const p of pans)
    p.rangees.forEach((n, i) => {
      const l = p.longueurs[i] + 0.1; // dépassement de rail de 5 cm à chaque bout
      rails += 2 * l;
      crochets += 2 * (Math.ceil(l / 1.2) + 1);
      extremites += 4;
      intermediaires += 4 * Math.max(0, n - 1);
      panneaux += n;
    });
  return {
    panneaux,
    microOnduleurs: panneaux,
    rails: Math.round(rails * 10) / 10,
    crochets,
    pincesExtremite: extremites,
    pincesIntermediaires: intermediaires,
  };
}

/** Hypothèses économiques par défaut, datées et sourcées : à confirmer avec le client. */
export const HYPOTHESES = {
  consommation: null, // kWh par an, sur la facture du client
  partJour: 0.4, // part de la consommation qui tombe pendant les heures de production
  prixKwh: 0.2001, // € TTC, Tarif Bleu option Base ≤ 6 kVA au 1er août 2026
  rachat: 0.011, // € par kWh de surplus, obligation d'achat depuis le 5 juin 2026
  prixInstallation: null, // € TTC, sur le devis
  puissanceMax: null, // kWc, plafond voulu (9 pour la TVA réduite, par exemple)
};
export const SEUIL_TVA_REDUITE = 9; // kWc
export const SOURCES_HYPOTHESES = [
  "Prix du kWh : Tarif Bleu EDF option Base jusqu’à 6 kVA, 0,2001 € TTC depuis le 1er août 2026.",
  "Rachat du surplus : 1,1 c€/kWh pour les demandes de raccordement déposées depuis le 5 juin 2026 (arrêté du 1er juin 2026), la prime à l’autoconsommation étant supprimée.",
  "TVA à 5,5 % sur la fourniture et la pose jusqu’à 9 kWc, sous conditions, depuis le 1er octobre 2025.",
];

export const PERTE_ANNUELLE = 0.005;
const cumul = (gain, ans) => Array.from({ length: ans }, (_, k) => gain * (1 - PERTE_ANNUELLE) ** k).reduce((a, v) => a + v, 0);
/** Années pour que les gains cumulés couvrent le prix, ou Infinity au-delà de 30 ans. */
function anneesRetour(gain, prix) {
  if (!(gain > 0)) return Infinity;
  let total = 0;
  for (let k = 0; k < 30; k++) {
    const g = gain * (1 - PERTE_ANNUELLE) ** k;
    if (total + g >= prix) return k + (prix - total) / g;
    total += g;
  }
  return Infinity;
}

/**
 * Bilan mois par mois : l'énergie consommée sur place est bornée, chaque mois,
 * par la production et par la consommation de journée. Le reste part en
 * surplus. Consommation répartie à parts égales sur l'année.
 */
export function bilanEconomique(mensuel, hyp = HYPOTHESES) {
  const h = { ...HYPOTHESES, ...hyp };
  if (!mensuel?.length || !(h.consommation > 0)) return null;
  const consoMois = h.consommation / 12,
    jour = consoMois * h.partJour;
  let production = 0,
    autoconsomme = 0;
  const mois = mensuel.map((prod) => {
    const auto = Math.min(prod, jour);
    production += prod;
    autoconsomme += auto;
    return { production: prod, autoconsomme: auto, surplus: prod - auto, consommation: consoMois };
  });
  const surplus = production - autoconsomme;
  const economie = autoconsomme * h.prixKwh,
    vente = surplus * h.rachat,
    total = economie + vente;
  return {
    mois,
    production: Math.round(production),
    autoconsomme: Math.round(autoconsomme),
    surplus: Math.round(surplus),
    tauxAutoconsommation: production ? autoconsomme / production : 0,
    tauxCouverture: autoconsomme / h.consommation,
    economie: Math.round(economie),
    vente: Math.round(vente),
    total: Math.round(total),
    // À prix constants, avec une perte de rendement des panneaux de 0,5 % par
    // an : le gain cumulé et le retour restent prudents et se contredisent pas.
    vingtAns: Math.round(cumul(total, 20)),
    retour: h.prixInstallation > 0 ? anneesRetour(total, h.prixInstallation) : null,
    hypotheses: h,
  };
}

/** Inclinaison en degrés et orientation PVGIS (0 = sud, -90 = est, 90 = ouest). */
export function parametresPVGIS(pente, azimut) {
  const angle = penteValide(pente) ? (Math.atan(Number(pente) / 100) * 180) / Math.PI : 0;
  const aspect = ((((azimut - 180) % 360) + 540) % 360) - 180;
  return { angle: Math.round(angle), aspect: Math.round(aspect) };
}

/**
 * Étude complète d'une vue : un résultat par pan et les totaux.
 * Les relevés PVGIS déjà obtenus sont rangés sur chaque pan (mark.pvgis), avec
 * l'inclinaison et l'orientation pour lesquelles ils valent : un pan modifié
 * depuis perd son relevé au lieu de garder un chiffre faux.
 */
export function etudeSolaire(plan, panneau = PANNEAU) {
  const pn = { ...PANNEAU, ...panneau };
  const mpp = metresPerPixel(plan.reference);
  if (!mpp) return null;
  const nord = plan.echelleAuto || plan.centre ? 0 : plan.orientation;
  const deduites =
    nord === undefined || nord === null ? {} : orientationsDeduites(plan.marks, plan.reference, nord);
  const pans = [];
  for (const m of plan.marks || []) {
    if (m.kind !== "area" || m.points.length < 3) continue;
    const o = orientationPan(m, deduites);
    const det =
      o && SANS_PANNEAUX.includes(o.nom)
        ? { poses: [], lignesPoses: [], sens: null, rangees: [], longueurs: [] }
        : calepinageDetail(m.points, m.pente, o?.azimut, plan.reference, pn);
    det.possible = det.poses.length;
    pans.push({ m, o, det });
  }
  // Puissance plafonnée (9 kWc pour la TVA à 5,5 %, par exemple) : les pans les
  // mieux exposés gardent leurs panneaux, on retire en partant de l'égout.
  const hyp = { ...HYPOTHESES, ...(plan.solaireHyp || {}) };
  const plafond = hyp.puissanceMax > 0 ? Math.floor((hyp.puissanceMax * 1000) / pn.wc + 1e-9) : Infinity;
  const ecartSud = (x) => (x.o ? Math.abs(((x.o.azimut - 180 + 540) % 360) - 180) : 90);
  let reste = plafond;
  for (const x of [...pans].sort((a, b) => ecartSud(a) - ecartSud(b))) {
    const garde = Math.max(0, Math.min(reste, x.det.poses.length));
    reste -= garde;
    if (garde < x.det.poses.length) {
      let n = garde;
      const lignes = [];
      for (const l of x.det.lignesPoses) {
        if (n <= 0) break;
        // Une rangée entamée garde ses panneaux du milieu : la pose reste centrée.
        const k = Math.min(n, l.length),
          debut = Math.floor((l.length - k) / 2);
        lignes.push(l.slice(debut, debut + k));
        n -= l.length;
      }
      x.det = {
        ...x.det,
        lignesPoses: lignes,
        poses: lignes.flat(),
        rangees: lignes.map((l) => l.length),
        longueurs: lignes.map((l, i) =>
          l.length === x.det.rangees[i] ? x.det.longueurs[i] : l.length * x.det.largeurPanneau + (l.length - 1) * pn.joint,
        ),
      };
    }
  }
  const possible = pans.reduce((s, x) => s + (x.det.possible ?? x.det.poses.length), 0);
  const resultats = pans.splice(0);
  for (const { m, o, det } of resultats) {
    const params = o ? parametresPVGIS(m.pente, o.azimut) : null;
    const valide =
      m.pvgis && params && m.pvgis.angle === params.angle && m.pvgis.aspect === params.aspect;
    const kwc = Math.round(det.poses.length * pn.wc) / 1000;
    const projetee = shapeAmount("area", m.points) * mpp ** 2;
    const coef = penteValide(m.pente) ? penteFacteur(m.pente) : 1;
    pans.push({
      id: m.id,
      number: m.number,
      label: m.label,
      orientation: o,
      inclinaison: params?.angle ?? (penteValide(m.pente) ? Math.round((Math.atan(m.pente / 100) * 180) / Math.PI) : 0),
      pente: Number(m.pente) || 0,
      projetee,
      developpee: projetee * coef,
      surfaceCapteurs: det.poses.length * pn.largeur * pn.hauteur,
      poses: det.poses,
      sens: det.sens,
      rangees: det.rangees,
      longueurs: det.longueurs,
      panneaux: det.poses.length,
      kwc,
      params,
      kwhParKwc: valide ? m.pvgis.kwh : null,
      mensuel: valide && m.pvgis.mensuel?.length === 12 ? m.pvgis.mensuel.map((v) => v * kwc) : null,
      production: valide ? Math.round(kwc * m.pvgis.kwh) : null,
      releveLe: valide ? m.pvgis.le : null,
    });
  }
  if (!pans.length) return null;
  const avecPanneaux = pans.filter((p) => p.panneaux);
  const panneaux = pans.reduce((s, p) => s + p.panneaux, 0);
  const complet = avecPanneaux.length > 0 && avecPanneaux.every((p) => p.production);
  const kwc = Math.round(panneaux * pn.wc) / 1000;
  const production = complet ? avecPanneaux.reduce((s, p) => s + p.production, 0) : null;
  // Les mois arrondis de PVGIS ne tombent pas pile sur le total annuel : la
  // série est remise à l'échelle pour que le bilan et le tableau concordent.
  const brut =
    complet && avecPanneaux.every((p) => p.mensuel)
      ? Array.from({ length: 12 }, (_, i) => avecPanneaux.reduce((s, p) => s + p.mensuel[i], 0))
      : null;
  const somme = brut ? brut.reduce((s, v) => s + v, 0) : 0;
  const mensuel = brut && somme ? brut.map((v) => (v * production) / somme) : null;
  return {
    pans,
    panneaux,
    kwc,
    production,
    productible: production && kwc ? production / kwc : null,
    surfaceCapteurs: pans.reduce((s, p) => s + p.surfaceCapteurs, 0),
    developpee: pans.reduce((s, p) => s + p.developpee, 0),
    mensuel,
    nomenclature: nomenclature(avecPanneaux),
    bilan: bilanEconomique(mensuel, plan.solaireHyp),
    aReleverPVGIS: avecPanneaux.filter((p) => p.params && !p.kwhParKwc),
    panneau: pn,
    possible,
    plafonne: possible > panneaux,
  };
}

/**
 * Trois dimensionnements à comparer avec le client : toute la toiture, le
 * seuil de 9 kWc, et la pose ajustée à sa consommation (le plus grand nombre
 * de panneaux dont 70 % de la production reste consommée sur place).
 * Production par kWc : moyenne des pans équipés de l'étude.
 */
export function scenarios(etude, hyp) {
  if (!etude?.mensuel || !etude.kwc || !(hyp?.consommation > 0)) return [];
  const parKwc = etude.mensuel.map((v) => v / etude.kwc),
    wc = etude.panneau.wc;
  const bilanDe = (n) => {
    const kwc = (n * wc) / 1000;
    return { panneaux: n, kwc, bilan: bilanEconomique(parKwc.map((v) => v * kwc), hyp) };
  };
  const max = etude.possible;
  let ajuste = 0;
  for (let n = 1; n <= max; n++) if (bilanDe(n).bilan.tauxAutoconsommation >= 0.7) ajuste = n;
  const seuil = Math.min(max, Math.floor((SEUIL_TVA_REDUITE * 1000) / wc + 1e-9));
  const liste = [
    { nom: "Toute la toiture", ...bilanDe(max) },
    seuil < max && { nom: "Limitée à " + SEUIL_TVA_REDUITE + " kWc", ...bilanDe(seuil) },
    ajuste > 0 && ajuste < Math.min(max, seuil) && { nom: "Ajustée à la consommation", ...bilanDe(ajuste) },
  ].filter(Boolean);
  return liste;
}

/** Relevé PVGIS d'un pan, par la passerelle du serveur (PVGIS refuse les
 * appels directs depuis un navigateur). */
export async function releverPVGIS({ lat, lon }, params, fetcher = fetch) {
  const url =
    "/api/pvgis?lat=" + lat + "&lon=" + lon + "&angle=" + params.angle + "&aspect=" + params.aspect;
  const r = await fetcher(url);
  if (!r.ok) throw Error("PVGIS ne répond pas pour le moment. Réessaie dans un instant.");
  const d = await r.json();
  if (!(d.kwhParKwcAn > 0)) throw Error("Réponse PVGIS illisible.");
  return {
    kwh: d.kwhParKwcAn,
    mensuel: Array.isArray(d.mensuel) && d.mensuel.length === 12 ? d.mensuel : undefined,
    ...params,
    le: new Date().toISOString().slice(0, 10),
  };
}
