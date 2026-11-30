// Calcule le prochain numéro à partir des numéros déjà existants plutôt que
// depuis un compteur stocké séparément (et donc modifiable manuellement par
// erreur) : même si quelqu'un modifie ou corrompt un ancien compteur, le
// prochain numéro émis ne pourra jamais entrer en collision avec un numéro
// déjà attribué, puisqu'il est toujours recalculé à partir du maximum réel.
export function calculerProchainNumero(
  numerosExistants: string[],
  prefixe: string,
): number {
  let max = 0;
  for (const numero of numerosExistants) {
    if (!numero.startsWith(prefixe)) continue;
    const n = Number(numero.slice(prefixe.length));
    if (Number.isFinite(n) && n > max) max = n;
  }
  return max + 1;
}

export function formaterNumero(prefixe: string, n: number): string {
  return `${prefixe}${String(n).padStart(4, "0")}`;
}
