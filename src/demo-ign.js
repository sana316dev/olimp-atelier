/* Démonstration du relevé sur orthophoto IGN.

   La démo ne peut pas embarquer une orthophoto toute faite : l'image se charge
   à l'ouverture, depuis la Géoplateforme, comme dans l'atelier réel. Le
   chantier d'exemple n'apparaît qu'une fois l'image reçue ; sans réseau, la
   démo reste complète sans lui.

   Le toit relevé est celui d'un bâtiment public du centre de Montbrison, vu du
   ciel : aucun client réel, aucune donnée personnelle. */

import { orthophoto } from "./orthophoto";
import { clientBlank, jobBlank, kinds, uid } from "./model";
import { todayISO } from "./voltis/format";

export const IGN_DEMO = { lon: 4.06304, lat: 45.607409 };

/** Repères posés sur la mosaïque de 512 px centrée sur IGN_DEMO. */
const reperes = () => [
  {
    id: uid(),
    number: 1,
    kind: "area",
    label: "Couverture tuiles · aile ouest",
    points: [
      { x: 136, y: 166 },
      { x: 292, y: 128 },
      { x: 304, y: 185 },
      { x: 161, y: 226 },
    ],
    pente: 60,
    prix: { fournitureHT: 38, mainOeuvreHT: 34, achatHT: 21 },
  },
  {
    id: uid(),
    number: 2,
    kind: "line",
    label: "Faîtage de l’aile ouest",
    points: [
      { x: 149, y: 196 },
      { x: 298, y: 157 },
    ],
    prix: { fournitureHT: 14, mainOeuvreHT: 22, achatHT: 8 },
  },
  {
    id: uid(),
    number: 3,
    kind: "point",
    label: "Fenêtres de toit à contrôler",
    points: [{ x: 228, y: 168 }],
  },
  {
    id: uid(),
    number: 4,
    kind: "area",
    label: "Toiture-terrasse de la salle",
    points: [
      { x: 182, y: 320 },
      { x: 345, y: 288 },
      { x: 355, y: 372 },
      { x: 205, y: 400 },
    ],
  },
];

/** Charge l'orthophoto et rend le client, le chantier et le suivi d'exemple. */
export async function releveIgnDemo() {
  const photo = await orthophoto(IGN_DEMO);
  const metres = Number((photo.width * photo.metresParPixel).toFixed(1));
  const client = {
    ...clientBlank(),
    nom: "Exemple · relevé à distance",
    ville: "Montbrison",
  };
  const job = {
    ...jobBlank(client.id),
    title: "Toit relevé sur la vue IGN",
    demoKey: "ign",
    address: "Centre de Montbrison (vue IGN d’exemple)",
    kind: kinds[4],
    status: "À chiffrer",
    segment: "pro",
    notes:
      "Relevé fait sans se déplacer : l’orthophoto IGN donne l’échelle, les pans se tracent et se mesurent directement.",
  };
  const vue = {
    id: uid(),
    building: "Bâtiment public (exemple)",
    title: "Relevé sur l’orthophoto IGN",
    source:
      photo.attribution +
      " · Centre de Montbrison · " +
      metres.toFixed(0) +
      " m de large",
    image: photo.image,
    width: photo.width,
    height: photo.height,
    adresse: "Place de l’Hôtel de Ville, 42600 Montbrison",
    reference: {
      points: [
        { x: 0, y: Math.round(photo.height / 2) },
        { x: photo.width, y: Math.round(photo.height / 2) },
      ],
      metres,
    },
    echelleAuto: true,
    centre: { ...IGN_DEMO },
    origine: { ...IGN_DEMO },
    decalage: { dx: 0, dy: 0 },
    notes:
      "Aile ouest en tuiles mécaniques, pente estimée à 60 % : la surface développée se déduit de la surface au sol. La toiture-terrasse de la salle est mesurée pour un contrôle d’étanchéité.",
    marks: reperes(),
    photos: [],
  };
  const report = {
    id: uid(),
    jobId: job.id,
    date: todayISO(),
    site: job.title,
    address: job.address,
    company: client.nom,
    contact: "Exemple de démonstration",
    contactInfo: "",
    works:
      "Estimation de la réfection de l’aile ouest et contrôle de la toiture-terrasse, à partir de la vue aérienne, avant la visite.",
    access: "À confirmer lors de la visite.",
    warning: "Exemple : vue aérienne publique, aucune donnée client.",
    views: [vue],
    saved: true,
  };
  return { client, job, report };
}

/** Ajoute l'exemple aux données de la démo, une seule fois. */
export function avecReleveIgn(data, { client, job, report }) {
  if (data.jobs.some((j) => j.demoKey === "ign")) return data;
  return {
    ...data,
    clients: [...data.clients, client],
    jobs: [...data.jobs, job],
    proReports: [...(data.proReports || []), report],
  };
}
