/* Zoom et déplacement d'un plan. Le tracé reste exprimé en pixels de l'image :
   la vue ne fait que choisir la fenêtre affichée, donc le métré ne bouge pas. */

export const ZOOM_MIN = 1;
export const ZOOM_MAX = 8;

const borner = (valeur, min, max) =>
  Math.min(max, Math.max(min, Number.isFinite(valeur) ? valeur : min));

/** Ramène une vue dans les limites du plan (facteur et bords). */
export function bornerVue(vue, width, height) {
  const z = borner(vue.z, ZOOM_MIN, ZOOM_MAX);
  return {
    z,
    x: borner(vue.x, 0, Math.max(0, width - width / z)),
    y: borner(vue.y, 0, Math.max(0, height - height / z)),
  };
}

/** Fenêtre visible en pixels image : origine, taille et facteur. */
export function fenetre(vue, width, height) {
  const v = bornerVue(vue, width, height);
  return {
    x: v.x,
    y: v.y,
    width: width / v.z,
    height: height / v.z,
    z: v.z,
  };
}

/** Zoom autour d'un point donné en fraction (0 à 1) de la fenêtre visible. */
export function zoomerVue(vue, facteur, fx = 0.5, fy = 0.5, width, height) {
  const v = bornerVue(vue, width, height);
  const z = borner(v.z * facteur, ZOOM_MIN, ZOOM_MAX);
  const largeur = width / v.z,
    hauteur = height / v.z;
  const ax = v.x + fx * largeur,
    ay = v.y + fy * hauteur;
  return bornerVue(
    {
      z,
      x: ax - fx * (width / z),
      y: ay - fy * (height / z),
    },
    width,
    height,
  );
}

/** Déplace la vue de dx, dy pixels image (le signe suit le geste). */
export function deplacerVue(vue, dx, dy, width, height) {
  return bornerVue({ ...vue, x: vue.x + dx, y: vue.y + dy }, width, height);
}

/** Coordonnée image d'un point client (souris, doigt) dans le SVG. */
export function pointImage(client, box, vue, width, height) {
  const f = fenetre(vue, width, height);
  return {
    x: Math.round(f.x + ((client.x - box.left) / box.width) * f.width),
    y: Math.round(f.y + ((client.y - box.top) / box.height) * f.height),
  };
}
