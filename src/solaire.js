// Étude solaire d'une toiture tracée sur la vue : orientation de chaque pan,
// panneaux qui tiennent dedans (calepinage) et production PVGIS pan par pan.
// Tout est en pixels image, y vers le bas ; l'échelle vient de la référence.
// Même calcul que l'outil plans-artisans, qui relit l'export de cette app.

import { metresPerPixel, penteValide, penteFacteur } from "./roof-measure";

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
 * Renvoie une liste de quadrilatères en pixels image.
 */
export function calepinage(points, pente, azimut, reference, panneau = PANNEAU) {
  const mpp = metresPerPixel(reference);
  if (!mpp || points.length < 3) return [];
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
  let meilleur = [];
  for (const [w, h] of [
    [pn.largeur, pn.hauteur],
    [pn.hauteur, pn.largeur],
  ]) {
    const pw = w + pn.joint,
      ph = h + pn.joint;
    for (const ox of [0, pw / 3, (2 * pw) / 3])
      for (const oy of [0, ph / 3, (2 * ph) / 3]) {
        const poses = [];
        for (let y = y0 + oy; y + h <= y1 + 1e-9; y += ph)
          for (let x = x0 + ox; x + w <= x1 + 1e-9; x += pw) {
            const b = [x, y, x + w, y + h];
            if (tient(b)) poses.push(b);
          }
        if (poses.length > meilleur.length) meilleur = poses;
      }
  }
  // Retour sur l'image : p = u r + (v / coef) d, puis pixels (y vers le bas).
  const versImage = (u, v) => {
    const X = u * r.x + (v / coef) * d.x,
      Y = u * r.y + (v / coef) * d.y;
    return { x: X / mpp, y: -Y / mpp };
  };
  return meilleur.map((b) => [
    versImage(b[0], b[1]),
    versImage(b[2], b[1]),
    versImage(b[2], b[3]),
    versImage(b[0], b[3]),
  ]);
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
  if (!metresPerPixel(plan.reference)) return null;
  const nord = plan.echelleAuto || plan.centre ? 0 : plan.orientation;
  const deduites = nord === undefined || nord === null ? {} : orientationsDeduites(plan.marks, plan.reference, nord);
  const pans = [];
  for (const m of plan.marks || []) {
    if (m.kind !== "area" || m.points.length < 3) continue;
    const o = orientationPan(m, deduites);
    const poses =
      o && SANS_PANNEAUX.includes(o.nom) ? [] : calepinage(m.points, m.pente, o?.azimut, plan.reference, pn);
    const params = o ? parametresPVGIS(m.pente, o.azimut) : null;
    const releve =
      m.pvgis && params && m.pvgis.angle === params.angle && m.pvgis.aspect === params.aspect
        ? m.pvgis.kwh
        : null;
    const kwc = (poses.length * pn.wc) / 1000;
    pans.push({
      id: m.id,
      number: m.number,
      label: m.label,
      orientation: o,
      poses,
      panneaux: poses.length,
      kwc,
      params,
      kwhParKwc: releve,
      production: releve ? Math.round(kwc * releve) : null,
    });
  }
  if (!pans.length) return null;
  const avecPanneaux = pans.filter((p) => p.panneaux);
  const panneaux = pans.reduce((s, p) => s + p.panneaux, 0);
  return {
    pans,
    panneaux,
    kwc: Math.round(panneaux * pn.wc) / 1000,
    production:
      avecPanneaux.length && avecPanneaux.every((p) => p.production)
        ? avecPanneaux.reduce((s, p) => s + p.production, 0)
        : null,
    aReleverPVGIS: avecPanneaux.filter((p) => p.params && !p.kwhParKwc),
  };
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
  return { kwh: d.kwhParKwcAn, ...params, le: new Date().toISOString().slice(0, 10) };
}
