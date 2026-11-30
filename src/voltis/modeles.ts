const uuid = () => crypto.randomUUID();

import { addDaysISO } from "./format";
import type { Devis, LigneDocument, ModeleDevis } from "./types";

function dupliquerLignes(
  lignes: LigneDocument[],
  genererId: () => string,
): LigneDocument[] {
  // De nouveaux identifiants de ligne : deux documents distincts ne doivent
  // jamais partager l'id d'une même ligne (clés React, futures références
  // depuis le panier matériel ou le suivi de chantier).
  return lignes.map((l) => ({ ...l, id: genererId() }));
}

// Duplique le contenu (client, lignes, TVA, notes) d'un devis existant dans
// un nouveau devis brouillon, avec son propre numéro et ses propres dates —
// jamais le statut, les dates de chantier prévisionnelles ni le lien vers
// une éventuelle facture (un doublon est un document indépendant, pas une
// variante du devis d'origine).
export function dupliquerDevis(
  original: Devis,
  params: {
    nouvelId: string;
    nouveauNumero: string;
    aujourdHui: string;
    validiteJours: number;
    genererLigneId?: () => string;
  },
): Devis {
  return {
    id: params.nouvelId,
    numero: params.nouveauNumero,
    statut: "brouillon",
    clientId: original.clientId,
    dateCreation: params.aujourdHui,
    dateValidite: addDaysISO(params.aujourdHui, params.validiteJours),
    lignes: dupliquerLignes(original.lignes, params.genererLigneId ?? uuid),
    tvaApplicable: original.tvaApplicable,
    tauxTVA: original.tauxTVA,
    notes: original.notes,
  };
}

type ContenuReutilisable = Pick<
  Devis,
  "lignes" | "notes" | "tvaApplicable" | "tauxTVA"
>;

export function creerModeleDepuisContenu(
  nom: string,
  contenu: ContenuReutilisable,
  params: { id: string; creeLe: string; genererLigneId?: () => string },
): ModeleDevis {
  return {
    id: params.id,
    nom,
    lignes: dupliquerLignes(contenu.lignes, params.genererLigneId ?? uuid),
    notes: contenu.notes,
    tvaApplicable: contenu.tvaApplicable,
    tauxTVA: contenu.tauxTVA,
    creeLe: params.creeLe,
  };
}

export function appliquerModele(
  modele: ModeleDevis,
  genererLigneId?: () => string,
): ContenuReutilisable {
  return {
    lignes: dupliquerLignes(modele.lignes, genererLigneId ?? uuid),
    notes: modele.notes,
    tvaApplicable: modele.tvaApplicable,
    tauxTVA: modele.tauxTVA,
  };
}
