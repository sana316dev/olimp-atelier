import stamp from "../assets/sceau.png";
import avant from "../assets/05-demoussage-avant.webp";
import apres from "../assets/05-demoussage-apres.webp";
// Photos de chantiers d'Olimp'Toiture, pour l'exemple.
import poeleVue from "../assets/10-sortie-poele-vue.webp";
import poeleAbergement from "../assets/11-sortie-poele-abergement.webp";
import fenetreVolet from "../assets/12-fenetre-volet-solaire.webp";
import fenetreZinc from "../assets/13-fenetre-abergement-zinc.webp";
import fenetrePose from "../assets/14-fenetre-pose-neuve.webp";
import terrasse from "../assets/15-terrasse-gravillons.webp";
import terrasseMembrane from "../assets/16-terrasse-membrane.webp";
import planEntrepot from "../assets/17-plan-entrepot-fictif.webp";
import { todayISO, addDaysISO, normalise } from "./voltis/format";
import { SEUILS_METEO } from "./weather";
import { validerVue } from "./verrou";
export {
  formatEUR as euro,
  formatDate as dateFr,
  todayISO as today,
  normalise,
} from "./voltis/format";
export { totauxDocument } from "./voltis/types";

export const uid = () => crypto.randomUUID();
export const kinds = [
  "Recherche de fuite",
  "Réparation de couverture",
  "Entretien et démoussage",
  "Zinguerie",
  "Rénovation de toiture",
  "Fenêtres de toit, stores et volets",
  "Ligne de vie et sécurité de toiture",
  "Sorties de toit, cheminées et conduits",
];
const articles = [
  [
    "Diagnostic",
    "Recherche de fuite",
    "forfait",
    "fuite infiltration diagnostic",
  ],
  [
    "Diagnostic",
    "Mise hors d’eau provisoire",
    "m²",
    "bachage bache protection provisoire",
  ],
  ["Couverture", "Dépose de couverture", "m²", "depose"],
  [
    "Couverture",
    "Remplacement de tuiles",
    "u",
    "remplacement reparation tuile",
  ],
  [
    "Couverture",
    "Fourniture de tuiles en terre cuite",
    "u",
    "fourniture terre cuite",
    "materiel",
  ],
  ["Couverture", "Reprise de faîtage", "ml", "faitage faitiere"],
  ["Couverture", "Pose d’ardoises", "m²", "ardoise"],
  ["Zinguerie", "Pose de gouttière en zinc", "ml", "gouttiere"],
  ["Zinguerie", "Pose de descente d’eaux pluviales", "u", "descente"],
  ["Zinguerie", "Réfection de solin", "ml", "solin raccord cheminee"],
  ["Zinguerie", "Reprise de noue en zinc", "ml", "noue"],
  ["Entretien", "Démoussage de la couverture", "m²", "demoussage mousse"],
  ["Entretien", "Nettoyage des gouttières", "ml", "nettoyage curage"],
  [
    "Accès et frais",
    "Mise en sécurité et accès",
    "forfait",
    "securite echafaudage",
  ],
  ["Accès et frais", "Déplacement", "forfait", "deplacement trajet", "frais"],
  [
    "Accès et frais",
    "Évacuation des gravats",
    "forfait",
    "evacuation gravats",
    "frais",
  ],
  // Ajoutés en fin de liste : les modèles existants désignent les articles
  // par leur rang, qui ne doit pas bouger.
  ["Lignes de vie", "Pose de ligne de vie sur rail", "ml", "ligne vie rail"],
  ["Lignes de vie", "Pose de ligne de vie sur câble", "ml", "ligne vie cable"],
  ["Lignes de vie", "Ancrage d’extrémité de ligne de vie", "u", "ancrage extremite", "materiel"],
  ["Lignes de vie", "Support intermédiaire de ligne de vie", "u", "support intermediaire", "materiel"],
  ["Lignes de vie", "Pièce d’angle de ligne de vie", "u", "angle", "materiel"],
  ["Lignes de vie", "Absorbeur d’énergie", "u", "absorbeur", "materiel"],
  ["Lignes de vie", "Tendeur de câble", "u", "tendeur", "materiel"],
  ["Lignes de vie", "Chariot coulissant", "u", "chariot", "materiel"],
  ["Lignes de vie", "Coulisseau de câble", "u", "coulisseau", "materiel"],
  ["Lignes de vie", "Plaque signalétique de ligne de vie", "u", "plaque signaletique", "materiel"],
  ["Lignes de vie", "Vérification annuelle de ligne de vie", "forfait", "verification controle annuel"],
  ["Fenêtres de toit", "Pose de fenêtre de toit (création d’ouverture)", "u", "creation chevetre ouverture"],
  ["Fenêtres de toit", "Remplacement de fenêtre de toit", "u", "remplacement fenetre velux"],
  ["Fenêtres de toit", "Fourniture de fenêtre de toit", "u", "fourniture fenetre velux", "materiel"],
  ["Fenêtres de toit", "Raccord d’étanchéité", "u", "raccord etancheite", "materiel"],
  ["Fenêtres de toit", "Motorisation de fenêtre de toit", "u", "motorisation moteur", "materiel"],
  ["Stores et volets", "Volet roulant de fenêtre de toit", "u", "volet roulant", "materiel"],
  ["Stores et volets", "Store intérieur de fenêtre de toit", "u", "store occultant tamisant interieur", "materiel"],
  ["Stores et volets", "Store extérieur pare-soleil", "u", "pare soleil exterieur", "materiel"],
  ["Stores et volets", "Pose de store ou de volet", "u", "pose store volet"],
  ["Sorties de toit", "Création de sortie de toit", "u", "sortie toit conduit poele cheminee vmc traversee"],
  ["Sorties de toit", "Reprise d’étanchéité de sortie de toit", "u", "reprise etancheite conduit cheminee fuite"],
  ["Sorties de toit", "Remplacement d’abergement de sortie de toit", "u", "remplacement abergement conduit"],
  ["Sorties de toit", "Abergement de conduit", "u", "abergement zinc conduit embase", "materiel"],
  ["Sorties de toit", "Abergement de souche de cheminée", "u", "abergement souche cheminee besace bavette", "materiel"],
  ["Sorties de toit", "Collet de solin", "u", "collet solin conduit", "materiel"],
  ["Sorties de toit", "Chapeau pare-pluie", "u", "chapeau pare pluie conduit", "materiel"],
  ["Sorties de toit", "Chapeau de cheminée", "u", "chapeau cheminee", "materiel"],
  ["Sorties de toit", "Rehausse de conduit", "u", "rehausse conduit debouche", "materiel"],
];

/** Ajoute au catalogue d'un dossier existant les articles apparus depuis,
 * sans toucher à ceux qu'il a déjà (prix, désignations retouchées). */
export function completerCatalogue(data) {
  const connus = new Set((data.catalog || []).map((c) => c.designation));
  const ids = new Set((data.catalog || []).map((c) => c.id));
  articles.forEach(([group, designation, unite, keywords, type], i) => {
    if (connus.has(designation)) return;
    let id = "p" + i;
    while (ids.has(id)) id += "b";
    ids.add(id);
    data.catalog.push({ id, group, designation, unite, keywords, type: type || "main_oeuvre", prixUnitaireHT: "" });
  });
  return data;
}
export function line(item = {}) {
  const type = item.type || "main_oeuvre",
    prix = item.prixUnitaireHT ?? "";
  // Le prix se saisit en deux parts : ce qui est fourni et ce qui est posé.
  // Une ligne de matériau partie du catalogue arrive avec sa part fourniture,
  // une ligne de pose avec sa part main-d'œuvre ; l'utilisateur répartit
  // ensuite librement quand une prestation mélange les deux.
  return {
    id: uid(),
    type,
    designation: item.designation || "",
    reference: item.reference || "",
    unite: item.unite || "forfait",
    quantite: 1,
    prixUnitaireHT: prix,
    fournitureHT: type === "materiel" ? prix : "",
    mainOeuvreHT: type === "materiel" ? "" : prix,
    achatHT: item.prixAchatHT ?? "",
    fournitureClient: false,
    remisePourcent: 0,
  };
}
export function blank() {
  const catalog = articles.map(
    ([group, designation, unite, keywords, type], i) => ({
      id: "p" + i,
      group,
      designation,
      unite,
      keywords,
      type: type || "main_oeuvre",
      prixUnitaireHT: "",
    }),
  );
  return {
    schema: 1,
    appointments: [],
    proReports: [],
    followups: [],
    photos: [],
    clients: [],
    jobs: [],
    docs: [],
    reports: [],
    catalog,
    templates: [
      ["Recherche de fuite", [0, 14]],
      ["Réparation en tuiles", [13, 3, 4]],
      ["Zinguerie", [7, 8]],
      ["Entretien de toiture", [11, 12]],
      ["Ligne de vie sur rail", [16, 18, 19, 23, 25, 26]],
      ["Fenêtre de toit", [28, 29, 30, 32, 35]],
      ["Sortie de poêle", [36, 39, 41, 42]],
    ].map(([name, items]) => ({
      id: uid(),
      name,
      items: items.map((i) => catalog[i].id),
    })),
    settings: {
      entreprise: {
        nom: "Olimp’Toiture · Olimpio De Azevedo",
        logoDataUrl: stamp,
        logoRatio: 1,
        siret: "493 128 300 00024",
        adresse: "21 rue des Meuniers",
        codePostal: "42600",
        ville: "Montbrison",
        telephone: "",
        email: "",
        iban: "",
        bic: "",
        rcsRm: "",
      },
      assuranceDecennale: {
        assureur: "",
        numeroPolice: "",
        couvertureGeographique: "",
      },
      mediateur: { nom: "", siteWeb: "" },
      tva: { mentionNonApplicable: "" },
      defauts: {
        conditionsPaiement: "",
        mentionsPiedPage: "",
        mentionEscompte: "",
      },
      meteo: { ...SEUILS_METEO },
      review: "",
    },
  };
}
export const clientBlank = () => ({
  id: uid(),
  nom: "",
  adresse: "",
  codePostal: "",
  ville: "",
  email: "",
  telephone: "",
  // Professionnel par défaut : c'est la clientèle d'Olimpio. Le SIRET se
  // complète quand il l'a, jamais à la création.
  categorie: "pro",
  siret: "",
  notes: "",
});
export const jobBlank = (clientId = "") => ({
  id: uid(),
  clientId,
  title: "",
  address: "",
  kind: kinds[0],
  status: "À visiter",
  notes: "",
  date: todayISO(),
});
export const reportBlank = (jobId) => ({
  id: uid(),
  jobId,
  type: "Diagnostic de fuite",
  date: todayISO(),
  observations: "",
  travaux: "",
  reserves: "",
  suite: "",
  zones: [],
  annexes: [],
  remis: "",
});
export const zoneBlank = () => ({ id: uid(), name: "", note: "", photos: [] });
export function quoteBlank(job) {
  return {
    id: uid(),
    jobId: job.id,
    clientId: job.clientId,
    kind: "devis",
    numero:
      "D-" + todayISO().slice(0, 4) + "-" + uid().slice(0, 8).toUpperCase(),
    statut: "brouillon",
    dateCreation: todayISO(),
    dateValidite: addDaysISO(todayISO(), 30),
    lignes: [],
    tax: "",
    notes: "",
    conditions: "",
  };
}
export function invoice(quote) {
  return {
    ...structuredClone(quote),
    signature: undefined,
    id: uid(),
    kind: "facture",
    numero: "PROVISOIRE",
    statut: "brouillon",
    devisId: quote.id,
    dateEmission: todayISO(),
    dateEcheance: addDaysISO(todayISO(), 30),
    acompteVerse: 0,
    modePaiement: "virement",
  };
}
export function taxValues(doc) {
  return {
    tauxTVA: Number(doc.tax) || 0,
    tvaApplicable: doc.tax !== "" && doc.tax !== "exonere",
  };
}
export function demo() {
  const idFenetreAcces = uid(),
    idFenetreBureau = uid(),
    idPoele = uid(),
    idCrosse = uid();
  const data = blank(),
    c = { ...clientBlank(), nom: "Camille Rivière", ville: "Montbrison" },
    // Tarifs d'exemple, pour que la démo montre un catalogue rempli. Ce ne sont
    // pas les prix d'Olimp : l'atelier réel démarre avec des tarifs vides.
    tarifsExemple = [120, 25, 18, 58, 6, 42, 75, 48, 95, 55, 68, 15, 6, 150, 60, 90,
      95, 65, 85, 35, 45, 70, 40, 55, 30, 25, 180, 650, 420, 480, 95, 260,
      390, 120, 210, 90, 480, 220, 260, 140, 320, 45, 65, 85, 110],
    j = {
      ...jobBlank(c.id),
      title: "La maison des Tilleuls",
      address: "Montbrison · secteur de Moingt",
      kind: kinds[2],
      status: "En travaux",
      notes: "Contrôler les évacuations après le nettoyage du versant cour.",
    };
  data.catalog.forEach((article, i) => {
    if (tarifsExemple[i] !== undefined) article.prixUnitaireHT = tarifsExemple[i];
  });
  const q = quoteBlank(j);
  Object.assign(q, {
    numero: "D-" + todayISO().slice(0, 4) + "-0048",
    tax: "10",
    statut: "accepte",
    conditions: "Règlement à réception.",
    lignes: [
      { ...line(data.catalog[11]), quantite: 85, prixUnitaireHT: 15 },
      {
        ...line(),
        type: "materiel",
        designation: "Crochets et fixations de gouttière",
        unite: "u",
        quantite: 6,
        prixUnitaireHT: 22,
        fournitureHT: 22,
        mainOeuvreHT: 0,
        achatHT: 12,
      },
      { ...line(data.catalog[14]), quantite: 1, prixUnitaireHT: 60 },
    ],
  });
  const r = {
    ...reportBlank(j.id),
    type: "Fin de travaux",
    observations: "Présence de mousses sur le versant cour.",
    travaux: "Nettoyage de la couverture et vérification des écoulements.",
    zones: [
      {
        ...zoneBlank(),
        name: "Versant cour",
        note: "Vue générale depuis le jardin.",
        photos: [
          { id: uid(), type: "avant", nom: "Avant nettoyage", data: avant },
          { id: uid(), type: "apres", nom: "Après nettoyage", data: apres },
        ],
      },
    ],
  };
  const second = {
    ...jobBlank(c.id),
    title: "Le garage côté cour",
    address: "Montbrison · quartier de la gare",
    kind: kinds[1],
    status: "À chiffrer",
  };
  const sent = {
    ...quoteBlank(second),
    numero: "D-" + todayISO().slice(0, 4) + "-0049",
    dateCreation: addDaysISO(todayISO(), -12),
    sentOn: addDaysISO(todayISO(), -10),
    statut: "envoye",
    conditions: "Règlement à réception.",
    tax: "10",
    lignes: [{ ...line(data.catalog[3]), quantite: 6, prixUnitaireHT: 58 }],
  };
  const billed = {
    ...invoice({ ...q, jobId: second.id }),
    devisId: undefined,
    numero: "EX-FACT-0037",
    dateEmission: addDaysISO(todayISO(), -38),
    dateEcheance: addDaysISO(todayISO(), -8),
    statut: "envoyee",
    lignes: [
      { ...line(data.catalog[0]), quantite: 1, prixUnitaireHT: 120 },
      { ...line(data.catalog[4]), quantite: 6, prixUnitaireHT: 6 },
      { ...line(data.catalog[14]), quantite: 1, prixUnitaireHT: 30 },
    ],
    payments: [{ id: uid(), date: addDaysISO(todayISO(), -14), amount: 50 }],
  };
  /* Un dossier professionnel fictif : deux bâtiments, deux vues annotées.
     Aucune donnée client réelle, conformément au dossier de transmission. */
  const proClient = {
    ...clientBlank(),
    nom: "SCI du Pontet (exemple fictif)",
    ville: "Montbrison",
    telephone: "04 77 00 00 00",
    email: "contact@exemple.invalid",
  };
  const proJob = {
    ...jobBlank(proClient.id),
    title: "Dépôt du Pontet",
    demoKey: "pontet",
    address: "Montbrison · zone du Pontet",
    kind: kinds[2],
    status: "En travaux",
    segment: "pro",
    notes: "Deux bâtiments : atelier de conditionnement et dépôt couvert.",
  };
  const proWeather = {
    at: todayISO() + "T09:40:00",
    lieu: "Montbrison",
    mesures: {
      temp: 7.2,
      ressenti: 5.4,
      humidite: 82,
      pluie: 0,
      code: 3,
      nuages: 88,
      pression: 1021,
      vent: 12,
      rafales: 24,
      direction: 220,
      visibilite: 14000,
    },
  };
  const proReport = {
    id: uid(),
    jobId: proJob.id,
    date: todayISO(),
    site: proJob.title,
    address: proJob.address,
    company: proClient.nom,
    contact: "Service technique (exemple)",
    contactInfo: "04 77 00 00 00",
    works:
      "Curage des caniveaux du bâtiment A et reprise de la descente côté est.",
    access:
      "Accès par la cour nord, activité maintenue pendant l’intervention.",
    warning: "Exemple fictif : aucune donnée client réelle.",
    weather: proWeather,
    views: [
      {
        id: uid(),
        building: "Bâtiment A · atelier de conditionnement",
        title: "Vue aérienne, versant sud",
        source: "Vue fournie par le client (exemple fictif)",
        image: avant,
        width: 1365,
        height: 768,
        notes: "Deux caniveaux à curer, une descente à reprendre côté est.",
        marks: [
          {
            id: uid(),
            number: 1,
            kind: "point",
            label: "Caniveau à curer",
            points: [{ x: 420, y: 470 }],
            prix: { fournitureHT: 0, mainOeuvreHT: 45, achatHT: 0 },
          },
          {
            id: uid(),
            number: 2,
            kind: "point",
            label: "Descente à reprendre",
            points: [{ x: 980, y: 300 }],
            prix: { fournitureHT: 60, mainOeuvreHT: 40, achatHT: 38 },
          },
        ],
        photos: [
          {
            id: uid(),
            image: apres,
            width: 1365,
            height: 768,
            title: "Après curage (exemple)",
          },
        ],
      },
      {
        id: uid(),
        building: "Bâtiment B · dépôt couvert",
        title: "Vue aérienne, toiture bac acier",
        source: "Vue fournie par le client (exemple fictif)",
        image: apres,
        width: 1365,
        height: 768,
        notes: "Relevés à contrôler autour des plaques translucides.",
        marks: [
          {
            id: uid(),
            number: 1,
            kind: "point",
            label: "Plaque translucide",
            points: [{ x: 660, y: 250 }],
            prix: { fournitureHT: 120, mainOeuvreHT: 80, achatHT: 95 },
          },
          // Repéré sur le plan mais pas encore repris au devis : c'est lui qui
          // alimente la part « relevés » du bilan du chantier.
          {
            id: uid(),
            number: 2,
            kind: "point",
            label: "Trop-plein à vérifier",
            points: [{ x: 320, y: 620 }],
            prix: { fournitureHT: 0, mainOeuvreHT: 30, achatHT: 0 },
          },
        ],
        photos: [],
      },
      {
        id: uid(),
        building: "Bâtiment A · atelier de conditionnement",
        title: "Versant nord, accès et fenêtres de toit",
        source: "Vue fournie par le client (exemple fictif)",
        image: apres,
        width: 1365,
        height: 768,
        reference: {
          points: [
            { x: 0, y: 384 },
            { x: 1365, y: 384 },
          ],
          metres: 14,
        },
        notes:
          "Ligne de vie sur rail à poser le long du faîtage, accès par la fenêtre de toit nord. Deux fenêtres à équiper.",
        marks: [
          {
            id: uid(),
            number: 1,
            kind: "line",
            label: "Ligne de vie du faîtage",
            points: [
              { x: 140, y: 250 },
              { x: 820, y: 232 },
              { x: 1220, y: 330 },
            ],
            equipement: { type: "ligne-de-vie", systeme: "rail", support: "charpente", utilisateurs: 2, ecartMax: null, pose: "" },
          },
          {
            id: idFenetreAcces,
            number: 2,
            kind: "point",
            label: "Fenêtre d’accès",
            points: [{ x: 480, y: 520 }],
            equipement: { type: "fenetre", taille: "MK06", ouverture: "projection", commande: "solaire", pose: "remplacement", raccord: "tuiles", interieur: "", interieurCommande: "manuelle", exterieur: "volet", exterieurCommande: "solaire" },
          },
          {
            id: idFenetreBureau,
            number: 3,
            kind: "point",
            label: "Fenêtre du bureau",
            points: [{ x: 930, y: 560 }],
            equipement: { type: "fenetre", taille: "SK06", ouverture: "rotation", commande: "electrique", pose: "neuve", raccord: "tuiles", interieur: "occultant", interieurCommande: "electrique", exterieur: "", exterieurCommande: "solaire" },
          },
        ],
        photos: [
          { id: uid(), markId: idFenetreAcces, image: fenetreVolet, width: 1000, height: 750, title: "Volet roulant solaire posé, abergement en zinc soudé" },
          { id: uid(), markId: idFenetreAcces, image: fenetreZinc, width: 1000, height: 750, title: "Raccord latéral : bande de zinc façonnée et soudée" },
          { id: uid(), markId: idFenetreBureau, image: fenetrePose, width: 750, height: 1000, title: "Pose neuve : dormant fixé, abergement en cours" },
        ],
      },
      {
        id: uid(),
        building: "Bâtiment A · atelier de conditionnement",
        title: "Versant sud, sortie du poêle",
        source: "Photo de chantier (exemple)",
        image: poeleVue,
        width: 750,
        height: 1000,
        notes:
          "Traversée du conduit de poêle en tuiles canal : abergement en zinc façonné et soudé, chapeau pare-pluie. Débouché relevé conforme.",
        marks: [
          {
            id: idPoele,
            number: 1,
            kind: "point",
            label: "Poêle de l’atelier",
            points: [{ x: 400, y: 470 }],
            equipement: { type: "sortie", nature: "poele", diametre: 200, largeur: 60, profondeur: 40, couverture: "canal", abergement: "zinc", travaux: "creation", chapeau: true, pente: 35, distanceFaitage: 2.5, hauteurHorsToit: 1.4, acrotere: null },
          },
        ],
        photos: [
          { id: uid(), markId: idPoele, image: poeleAbergement, width: 750, height: 1000, title: "Embase en zinc soudée au conduit, ondes reprises sur les tuiles" },
        ],
      },
      {
        id: uid(),
        building: "Bâtiment C · local technique",
        title: "Toiture-terrasse gravillonnée",
        source: "Photo de chantier (exemple)",
        image: terrasse,
        width: 1000,
        height: 750,
        notes: "Membrane et relevés en bon état. Crosse de câbles à contrôler, gravillons à remettre en place au pied de l’acrotère.",
        marks: [
          {
            id: idCrosse,
            number: 1,
            kind: "point",
            label: "Crosse des câbles",
            points: [{ x: 549, y: 318 }],
            equipement: { type: "sortie", nature: "crosse", diametre: 80, largeur: 60, profondeur: 40, couverture: "terrasse", abergement: "membrane", travaux: "controle", chapeau: false, pente: null, distanceFaitage: null, hauteurHorsToit: null, acrotere: null },
          },
        ],
        photos: [
          { id: uid(), image: terrasseMembrane, width: 1000, height: 750, title: "Terrasse voisine en membrane, couvertines d’acrotère et extracteur" },
        ],
      },
    ],
    saved: true,
  };
  /* Un site industriel fictif (8 décembre 2026) : toiture haute en bac acier
     et toiture basse en bitume, sur un plan schématique dessiné pour la démo.
     Nom et adresse inventés. Le relevé sur orthophoto IGN se montre en direct
     avec « Nouveau suivi », sur l'adresse de son choix. */
  const agriClient = {
    ...clientBlank(),
    nom: "Logistique Bellevue (exemple fictif)",
    ville: "Saint-Chamond",
    telephone: "04 77 00 00 00",
    email: "contact@exemple.invalid",
  };
  const agriJob = {
    ...jobBlank(agriClient.id),
    title: "Entrepôt Bellevue",
    demoKey: "bellevue",
    address: "Zone d’activités (exemple), 42400 Saint-Chamond",
    kind: kinds[2],
    status: "En travaux",
    segment: "pro",
    notes:
      "Toiture haute et toiture basse : cinq translucides, caniveau, étanchéité bitume.",
  };
  const idCaniveau = uid(),
    idDescente = uid(),
    idPatelage = uid(),
    idReprise = uid(),
    idLanterneau = uid(),
    idsTranslucides = [uid(), uid(), uid(), uid(), uid()];
  // La vue de l'étanchéité est validée : elle se relit comme le PDF remis au
  // client, photos liées aux repères. Celle des translucides reste ouverte.
  const vueEtancheite = validerVue(
    {
      id: uid(),
      building: "Toiture basse · étanchéité bitume",
      title: "Étanchéité et descente",
      source: "Plan schématique (exemple fictif)",
      image: planEntrepot,
      width: 1365,
      height: 768,
      reference: { points: [{ x: 120, y: 560 }, { x: 760, y: 560 }], metres: 32 },
      notes:
        "Cloquage de la membrane autour de l’édicule : reprise conservatoire en attendant une réfection. Descente déboîtée à l’angle sud-est, remise en place.",
      marks: [
        { id: idReprise, number: 1, kind: "area", label: "Reprise conservatoire de l’étanchéité", points: [{ x: 860, y: 260 }, { x: 1010, y: 260 }, { x: 1010, y: 390 }, { x: 860, y: 390 }] },
        { id: idDescente, number: 2, kind: "point", label: "Descente à remettre en place", points: [{ x: 1210, y: 515 }] },
        { id: idLanterneau, number: 3, kind: "point", label: "Lanterneau à contrôler", points: [{ x: 1082, y: 422 }], prix: { fournitureHT: "", mainOeuvreHT: 45, achatHT: "" } },
      ],
      photos: [
        { id: uid(), markId: idReprise, image: terrasseMembrane, width: 1000, height: 750, title: "Membrane bitume et relevés en pied d’acrotère (exemple)" },
        { id: uid(), markId: idReprise, image: terrasse, width: 1000, height: 750, title: "Gravillons déplacés au pied de l’acrotère (exemple)" },
      ],
    },
    todayISO() + "T09:30",
  );
  const agriReport = {
    id: uid(),
    jobId: agriJob.id,
    date: todayISO(),
    site: agriJob.title,
    address: agriJob.address,
    company: agriClient.nom,
    contact: "Service technique (exemple)",
    contactInfo: "04 77 00 00 00",
    works:
      "Nettoyage du caniveau entre les deux toitures. Remplacement de cinq translucides détériorés, avec pose d’un patelage pour l’accès à la toiture haute. Reprise conservatoire de l’étanchéité bitume. Remise en place d’une descente.",
    access: "Accès par la cour de livraison, activité maintenue pendant l’intervention.",
    warning: "Exemple fictif : aucune donnée client réelle.",
    weather: { ...proWeather },
    views: [
      vueEtancheite,
      {
        id: uid(),
        building: "Toiture haute · bac acier",
        title: "Translucides et caniveau",
        source: "Plan schématique (exemple fictif)",
        image: planEntrepot,
        width: 1365,
        height: 768,
        reference: { points: [{ x: 120, y: 560 }, { x: 760, y: 560 }], metres: 32 },
        notes:
          "Cinq translucides fendus à remplacer. Patelage posé du faîtage aux plaques pour circuler sans marcher sur les translucides. Caniveau encombré sur toute sa longueur.",
        marks: [
          ...[
            [198, 195],
            [348, 195],
            [498, 195],
            [273, 395],
            [578, 395],
          ].map(([x, y], i) => ({
            id: idsTranslucides[i],
            number: i + 1,
            kind: "point",
            label: "Translucide fendu",
            points: [{ x, y }],
          })),
          { id: idCaniveau, number: 6, kind: "line", label: "Caniveau à curer", points: [{ x: 760, y: 95 }, { x: 760, y: 525 }] },
          { id: idPatelage, number: 7, kind: "line", label: "Patelage d’accès", points: [{ x: 140, y: 300 }, { x: 740, y: 300 }] },
        ],
        photos: [],
      },
    ],
    saved: true,
  };
  // Le devis de l'entrepôt : chaque ligne vient d'un repère du plan, avec sa
  // part fourniture, sa part main-d'œuvre et le prix d'achat, d'où la marge.
  const vueTranslucides = agriReport.views[1];
  const depuis = (vue, markId) => ({ reportId: agriReport.id, vueId: vue.id, markId });
  const agriQuote = {
    ...quoteBlank(agriJob),
    numero: "D-" + todayISO().slice(0, 4) + "-0052",
    dateCreation: addDaysISO(todayISO(), -2),
    sentOn: addDaysISO(todayISO(), -1),
    statut: "envoye",
    tax: "20",
    conditions: "Acompte de 30 % à la commande, solde à réception des travaux.",
    lignes: [
      { ...line({ type: "materiel" }), designation: "Remplacement de translucide (bac acier)", unite: "u", quantite: 5, prixUnitaireHT: 200, fournitureHT: 140, mainOeuvreHT: 60, achatHT: 85, origine: depuis(vueTranslucides, idsTranslucides[0]) },
      { ...line(), designation: "Curage du caniveau", unite: "ml", quantite: 21.5, prixUnitaireHT: 9, fournitureHT: 0, mainOeuvreHT: 9, achatHT: 0, origine: depuis(vueTranslucides, idCaniveau) },
      { ...line({ type: "materiel" }), designation: "Patelage d’accès", unite: "ml", quantite: 30, prixUnitaireHT: 36, fournitureHT: 22, mainOeuvreHT: 14, achatHT: 12, origine: depuis(vueTranslucides, idPatelage) },
      { ...line({ type: "materiel" }), designation: "Reprise conservatoire de l’étanchéité bitume", unite: "m²", quantite: 48.75, prixUnitaireHT: 42, fournitureHT: 18, mainOeuvreHT: 24, achatHT: 8, origine: depuis(vueEtancheite, idReprise) },
      { ...line(), designation: "Remise en place de la descente EP", unite: "u", quantite: 1, prixUnitaireHT: 85, fournitureHT: 0, mainOeuvreHT: 85, achatHT: 0, origine: depuis(vueEtancheite, idDescente) },
    ],
  };
  /* Un brouillon sur le dépôt du Pontet : chacune de ses lignes pointe le
     repère du plan dont elle vient, pour que le survol du devis allume le pan
     correspondant (et inversement). */
  const proQuote = {
    ...quoteBlank(proJob),
    numero: "D-" + todayISO().slice(0, 4) + "-0051",
    tax: "10",
    statut: "brouillon",
    conditions: "Règlement à réception.",
    lignes: [
      {
        ...line(),
        designation: "Curage des caniveaux",
        unite: "ml",
        quantite: 12,
        prixUnitaireHT: 45,
        fournitureHT: 0,
        mainOeuvreHT: 45,
        achatHT: 0,
        origine: {
          reportId: proReport.id,
          vueId: proReport.views[0].id,
          markId: proReport.views[0].marks[0].id,
        },
      },
      {
        ...line(),
        designation: "Reprise de la descente EP",
        unite: "u",
        quantite: 1,
        prixUnitaireHT: 100,
        fournitureHT: 60,
        mainOeuvreHT: 40,
        achatHT: 38,
        origine: {
          reportId: proReport.id,
          vueId: proReport.views[0].id,
          markId: proReport.views[0].marks[1].id,
        },
      },
      {
        ...line({ type: "materiel" }),
        designation: "Plaque translucide",
        unite: "u",
        quantite: 2,
        prixUnitaireHT: 200,
        fournitureHT: 120,
        mainOeuvreHT: 80,
        achatHT: 95,
        origine: {
          reportId: proReport.id,
          vueId: proReport.views[1].id,
          markId: proReport.views[1].marks[0].id,
        },
      },
    ],
  };
  Object.assign(data, {
    clients: [{ ...c, categorie: "particulier" }, { ...proClient, categorie: "pro" }, { ...agriClient, categorie: "pro" }],
    jobs: [j, second, proJob, agriJob],
    proReports: [proReport, agriReport],
    docs: [q, sent, billed, proQuote, agriQuote],
    photos: r.zones[0].photos.map((p) => ({
      ...p,
      jobId: j.id,
      date: todayISO(),
      zone: r.zones[0].name,
    })),
    reports: [r],
  });
  return data;
}
export function put(list, item) {
  return list.some((x) => x.id === item.id)
    ? list.map((x) => (x.id === item.id ? item : x))
    : [item, ...list];
}
const numbers = {
  un: 1,
  une: 1,
  deux: 2,
  trois: 3,
  quatre: 4,
  cinq: 5,
  six: 6,
  sept: 7,
  huit: 8,
  neuf: 9,
  dix: 10,
  douze: 12,
  quinze: 15,
  vingt: 20,
  trente: 30,
  cinquante: 50,
  cent: 100,
};
export function parseLines(text, catalog) {
  return normalise(text)
    .split(/\s+et\s+|[;\n]/)
    .filter(Boolean)
    .map((phrase) => {
      const words = phrase.match(/[a-z]+|\d+(?:[,.]\d+)?/g) || [];
      const scores = catalog
        .map((item) => ({
          item,
          score: (item.keywords || normalise(item.designation))
            .split(" ")
            .filter(
              (k) =>
                k.length > 2 && words.some((w) => w === k || w === k + "s"),
            ).length,
        }))
        .sort((a, b) => b.score - a.score);
      const num = words.find((w) => Object.hasOwn(numbers, w) || /^\d/.test(w));
      return {
        ...line(scores[0]?.score ? scores[0].item : { designation: phrase }),
        quantite: num ? numbers[num] || Number(num.replace(",", ".")) : 1,
      };
    });
}
export function parseClient(text) {
  const result = {},
    labels = {
      nom: "nom",
      adresse: "adresse",
      "code postal": "codePostal",
      ville: "ville",
      téléphone: "telephone",
      "téléphone portable": "telephone",
      email: "email",
      courriel: "email",
      notes: "notes",
    };
  const parts = text
    .trim()
    .split(
      /\b(téléphone portable|code postal|téléphone|adresse|ville|email|courriel|notes|nom)\s*[:]?\s*/i,
    );
  if (parts[0].trim()) result.nom = parts[0].trim().replace(/[,;.]$/, "");
  for (let i = 1; i < parts.length; i += 2) {
    const value = parts[i + 1]?.trim().replace(/[,;.]$/, "");
    if (value) result[labels[parts[i].toLowerCase()]] = value;
  }
  return result;
}
