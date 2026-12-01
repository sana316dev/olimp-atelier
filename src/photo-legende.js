// Deux règles pures pour les photos de chantier : une légende horodatée, qui
// ne dépend pas du nom de fichier du téléphone, et un seuil d'alerte quand le
// stockage de l'appareil approche de sa limite.

export function legendePrise(date = new Date()) {
  const deux = (n) => String(n).padStart(2, "0");
  return (
    "Prise le " +
    date.toLocaleDateString("fr-FR") +
    " à " +
    deux(date.getHours()) +
    " h " +
    deux(date.getMinutes())
  );
}

/** Poids approximatif des photos d'une vue, en octets (data URL base64). */
export function poidsPhotos(photos) {
  let octets = 0;
  for (const photo of photos || []) {
    const data = photo?.image;
    if (typeof data !== "string") continue;
    const virgule = data.indexOf(",");
    if (virgule < 0) continue;
    octets += Math.round(((data.length - virgule - 1) * 3) / 4);
  }
  return octets;
}

/** usage et quota en octets, tels que fournis par navigator.storage.estimate(). */
export function alerteStockage(usage, quota, seuil = 0.8) {
  if (!(quota > 0) || !Number.isFinite(usage) || usage < 0) return null;
  const part = Math.min(1, usage / quota);
  return {
    part,
    pourcentage: Math.round(part * 100),
    alerte: part >= seuil,
  };
}
