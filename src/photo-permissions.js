export const photoPurpose =
  "J’autorise Olimp’Toitures à publier des photos des travaux réalisés sur ce chantier pour présenter ses réalisations, sur les supports que je coche.";
export const photoChannels = [
  { key: "web", label: "Site internet d’Olimp’Toitures" },
  { key: "social", label: "Réseaux sociaux d’Olimp’Toitures" },
];

export function photoDecisions(choices) {
  return photoChannels.map(
    ({ key, label }) =>
      label +
      " · " +
      (choices[key] === true
        ? "Publication autorisée"
        : "Publication non autorisée"),
  );
}
