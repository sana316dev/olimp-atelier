export type StatutDevis =
  | "brouillon"
  | "a_valider"
  | "envoye"
  | "accepte"
  | "refuse"
  | "facture";
export type StatutFacture = "brouillon" | "envoyee" | "payee" | "en_retard";
export type StatutClient =
  | "a_contacter"
  | "devis_envoye"
  | "en_cours"
  | "termine"
  | "sans_suite";

export const LABELS_STATUT_CLIENT: Record<StatutClient, string> = {
  a_contacter: "À contacter",
  devis_envoye: "Devis envoyé",
  en_cours: "En cours",
  termine: "Terminé",
  sans_suite: "Sans suite",
};

export const LABELS_STATUT_DEVIS: Record<StatutDevis, string> = {
  brouillon: "Brouillon",
  a_valider: "À valider",
  envoye: "Envoyé",
  accepte: "Accepté",
  refuse: "Refusé",
  facture: "Facturé",
};

export const LABELS_STATUT_FACTURE: Record<StatutFacture, string> = {
  brouillon: "Brouillon",
  envoyee: "Envoyée",
  payee: "Payée",
  en_retard: "En retard",
};

export type ModePaiement =
  | "virement"
  | "cheque"
  | "especes"
  | "carte"
  | "prelevement";

export const LABELS_MODE_PAIEMENT: Record<ModePaiement, string> = {
  virement: "Virement",
  cheque: "Chèque",
  especes: "Espèces",
  carte: "Carte bancaire",
  prelevement: "Prélèvement",
};

// Code UNTDID 4461 (moyen de paiement) requis par la norme de facturation
// électronique (Factur-X / EN 16931) pour chaque mode de paiement.
export const CODE_UNTDID_MODE_PAIEMENT: Record<ModePaiement, string> = {
  especes: "10",
  cheque: "20",
  virement: "30",
  carte: "48",
  prelevement: "49",
};

export interface Settings {
  id: "settings";
  entreprise: {
    nom: string;
    siret: string;
    adresse: string;
    codePostal: string;
    ville: string;
    telephone: string;
    email: string;
    iban: string;
    bic: string;
    rcsRm: string;
    logoDataUrl?: string;
    logoRatio?: number;
  };
  assuranceDecennale: {
    assureur: string;
    numeroPolice: string;
    couvertureGeographique: string;
  };
  mediateur: {
    nom: string;
    siteWeb: string;
  };
  mainOeuvre: {
    tauxHoraireDefaut: number;
    forfaitDeplacementDefaut: number;
    ajouterForfaitDeplacementAuto: boolean;
  };
  tva: {
    applicable: boolean;
    taux: number;
    mentionNonApplicable: string;
  };
  numerotation: {
    prefixeDevis: string;
    prochainNumeroDevis: number;
    prefixeFacture: string;
    prochainNumeroFacture: number;
  };
  defauts: {
    validiteDevisJours: number;
    delaiPaiementJours: number;
    conditionsPaiement: string;
    mentionsPiedPage: string;
    mentionEscompte: string;
  };
  // Date (ISO) du dernier export manuel déclenché depuis Réglages — sert
  // uniquement à rappeler à l'utilisateur de l'effectuer régulièrement
  // (seul export qui inclut les fichiers joints et peut être mis en lieu
  // sûr hors de l'appareil).
  derniereExportManuelle?: string;
}

// Sauvegarde automatique périodique, stockée localement (voir
// src/lib/backup.ts) : un instantané léger des données structurées, sans
// les fichiers joints, pour permettre d'annuler rapidement une
// modification accidentelle.
export interface SnapshotSauvegarde {
  id: string;
  creeLe: string;
  donnees: string;
}

// Trame de devis réutilisable (lignes types + notes + réglages TVA), sans
// client ni dates — appliquée à un devis pour démarrer plus vite sur une
// prestation récurrente (voir src/lib/devis.ts).
export interface ModeleDevis {
  id: string;
  nom: string;
  lignes: LigneDocument[];
  notes: string;
  tvaApplicable: boolean;
  tauxTVA: number;
  creeLe: string;
}

export interface Client {
  id: string;
  nom: string;
  siret: string;
  adresse: string;
  codePostal: string;
  ville: string;
  telephone: string;
  email: string;
  notes: string;
  statut: StatutClient;
  creeLe: string;
}

export interface ClientFichier {
  id: string;
  clientId: string;
  nom: string;
  type: string;
  taille: number;
  donnee: Blob;
  ajouteLe: string;
}

export interface CatalogueItem {
  id: string;
  reference: string;
  designation: string;
  unite: string;
  prixUnitaireHT: number;
  prixAchatHT: number;
  stock: number;
  categorie: string;
  source: "batiprix" | "perso";
  // Nom + édition du catalogue papier d'origine (ex. "Batichiffrage 2021",
  // "Batiprix 2026"), affiché comme repère visuel dans la liste — distinct
  // de `source` (qui ne fait que la distinction interne import/saisie
  // manuelle). Vide pour un article saisi à la main.
  origineCatalogue?: string;
  motsClefs: string;
  creeLe: string;
}

export type TypeLigne = "materiel" | "main_oeuvre" | "frais";

export const LABELS_TYPE_LIGNE: Record<TypeLigne, string> = {
  materiel: "Fournitures et matériel",
  main_oeuvre: "Main d'œuvre",
  frais: "Frais annexes",
};

export interface LigneDocument {
  id: string;
  catalogueItemId?: string;
  type: TypeLigne;
  reference: string;
  designation: string;
  unite: string;
  quantite: number;
  prixUnitaireHT: number;
  remisePourcent: number;
}

export interface Devis {
  chantier?: { nom: string; adresse: string };
  id: string;
  numero: string;
  statut: StatutDevis;
  clientId: string;
  dateCreation: string;
  dateValidite: string;
  lignes: LigneDocument[];
  tvaApplicable: boolean;
  tauxTVA: number;
  notes: string;
  factureId?: string;
  // Créneau envisagé pour le chantier (page Chantiers). Renseigné
  // manuellement, indépendant du statut du devis.
  dateDebutChantier?: string;
  dateFinChantier?: string;
}

export interface Facture {
  chantier?: { nom: string; adresse: string };
  subtype?: "standard" | "acompte" | "solde" | "avoir";
  linkedNumber?: string;
  id: string;
  numero: string;
  statut: StatutFacture;
  clientId: string;
  devisId?: string;
  dateEmission: string;
  dateEcheance: string;
  lignes: LigneDocument[];
  tvaApplicable: boolean;
  tauxTVA: number;
  notes: string;
  acompteVerse: number;
  modePaiement: ModePaiement;
}

// Cycle de vie complet d'un article, du besoin identifié jusqu'à la pose —
// partagé entre la page Panier (sourcing/commande) et la page Chantiers
// (réception/pose), pour que les deux restent toujours synchronisées.
export type StatutPanierLigne =
  | "a_chercher"
  | "trouve"
  | "commande"
  | "receptionne"
  | "sur_chantier";

export const LABELS_STATUT_PANIER_LIGNE: Record<StatutPanierLigne, string> = {
  a_chercher: "À chercher",
  trouve: "Trouvé",
  commande: "Commandé",
  receptionne: "Réceptionné",
  sur_chantier: "Posé / sur chantier",
};

export interface PanierLigne {
  id: string;
  devisLigneId?: string;
  designation: string;
  quantite: number;
  reference?: string;
  statut: StatutPanierLigne;
  fournisseur?: string;
  produitTitre?: string;
  produitLien?: string;
  produitPrix?: number;
  produitImage?: string;
}

export interface Panier {
  id: string;
  devisId: string;
  lignes: PanierLigne[];
  creeLe: string;
}

// Qui a réalisé le temps saisi : utile pour distinguer le travail propre de
// la sous-traitance dans le suivi de chantier (coûts, marge réelle).
export type TypeSaisieTemps = "main_oeuvre" | "sous_traitance";

export const LABELS_TYPE_SAISIE_TEMPS: Record<TypeSaisieTemps, string> = {
  main_oeuvre: "Main d'œuvre propre",
  sous_traitance: "Sous-traitance",
};

// Pointage réel du temps passé sur un chantier (page Chantiers), à
// comparer au prévisionnel du devis (lignes de type "main_oeuvre").
export interface SaisieTempsChantier {
  id: string;
  devisId: string;
  date: string;
  type: TypeSaisieTemps;
  description: string;
  heures: number;
  coutHoraire?: number;
  commentaire?: string;
}

// Pièce jointe liée à un chantier (facture fournisseur, photo, bon de
// livraison...) — même principe que ClientFichier, mais rattaché au devis.
export interface ChantierFichier {
  id: string;
  devisId: string;
  nom: string;
  type: string;
  taille: number;
  donnee: Blob;
  ajouteLe: string;
}

export function totalLigneHT(ligne: LigneDocument): number {
  const brut = ligne.quantite * ligne.prixUnitaireHT;
  return (
    Math.round(
      (brut * (1 - ligne.remisePourcent / 100) + Number.EPSILON) * 100,
    ) / 100
  );
}

export function totauxDocument(
  lignes: LigneDocument[],
  tvaApplicable: boolean,
  tauxTVA: number,
) {
  const totalHT =
    lignes.reduce((sum, l) => sum + Math.round(totalLigneHT(l) * 100), 0) / 100;
  const totalTVA = tvaApplicable
    ? Math.round(((totalHT * tauxTVA) / 100 + Number.EPSILON) * 100) / 100
    : 0;
  const totalTTC = Math.round((totalHT + totalTVA) * 100) / 100;
  return { totalHT, totalTVA, totalTTC };
}

// "En retard" n'est jamais choisi à la main : c'est l'échéance dépassée sur
// une facture encore envoyée (non payée) qui le détermine, pour ne pas
// dépendre d'un oubli de mise à jour manuelle du statut.
export function factureEnRetard(
  facture: Facture,
  aujourdHuiISO: string,
): boolean {
  return facture.statut === "envoyee" && facture.dateEcheance < aujourdHuiISO;
}

export function statutAffiche(
  facture: Facture,
  aujourdHuiISO: string,
): StatutFacture {
  return factureEnRetard(facture, aujourdHuiISO) ? "en_retard" : facture.statut;
}

// Une fois envoyée (ou payée), le contenu d'une facture (lignes, montants,
// client, dates) ne doit plus pouvoir être modifié par erreur : c'est le
// document légal qui a été transmis. Seul un brouillon reste librement
// modifiable. Le statut lui-même, l'acompte et le mode de paiement restent
// éditables même verrouillée (suivi normal après envoi).
export function estFactureVerrouillee(statut: StatutFacture): boolean {
  return statut !== "brouillon";
}
