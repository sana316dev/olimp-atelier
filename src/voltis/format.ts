export function formatEUR(value: number): string {
  // Intl insère une espace fine insécable (U+202F) comme séparateur de
  // milliers : absente des polices de base de jsPDF, elle s'affiche comme
  // un caractère cassé dans les PDF générés. On la remplace par une espace
  // normale, visuellement identique partout ailleurs.
  return new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: "EUR",
  })
    .format(value)
    .replace(/[  ]/g, " ");
}

export function formatDate(iso: string): string {
  if (!iso) return "";
  return new Intl.DateTimeFormat("fr-FR").format(new Date(iso));
}

export function todayISO(): string {
  const date = new Date();
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

export function addDaysISO(iso: string, days: number): string {
  const date = new Date(iso);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function formatNombre(value: number): string {
  return new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(
    value,
  );
}

export function formatTaille(octets: number): string {
  if (octets < 1024) return `${octets} o`;
  if (octets < 1024 * 1024) return `${(octets / 1024).toFixed(0)} Ko`;
  return `${(octets / (1024 * 1024)).toFixed(1)} Mo`;
}

export function normalise(value: string): string {
  return (
    value
      .toLowerCase()
      // Les ligatures (\u0153, \u00e6) ne sont pas d\u00e9compos\u00e9es par NFD (ce ne sont pas
      // des lettres accentu\u00e9es) : sans ce remplacement explicite, "main
      // d'\u0153uvre" ne matche jamais le mot-cl\u00e9 "main d'oeuvre", ce qui faussait
      // silencieusement la d\u00e9tection de cat\u00e9gorie sur toute donn\u00e9e utilisant
      // la ligature (courant en typographie/OCR fran\u00e7aise).
      .replace(/\u0153/g, "oe")
      .replace(/\u00e6/g, "ae")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
  );
}
