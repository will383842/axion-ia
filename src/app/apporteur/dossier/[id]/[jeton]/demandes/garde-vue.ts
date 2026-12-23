// Vue d'une offre de priorité : tout ce que la carte affiche, calculé ici, sans base ni horloge
// (`maintenant` est un paramètre). L'état vient de `etatGardeDepuisLigne` (dépôt de la garde).
import { finReservation } from "@/features/apporteurs-reseau/regle-attribution";
import {
  etatGardeDepuisLigne,
  MOTIF_DOUBLON_CLOS,
  type EtatGarde,
  type LigneGarde,
} from "@/server/equipe/demandes/garde-repository";

import { hhmm, jjmm, jourRelatif, numeroJourParis } from "./format";

export const JOURS_RESERVATION = 60;

/** Ce que la lecture rend pour une demande du régime (jamais pour un autre régime). */
export type GardeEspace = LigneGarde & {
  /** Doublon : réception de la demande d'origine (même entreprise, même apporteur), si on la retrouve. */
  origineRecueAt?: Date | null;
};

export interface VueCarteGarde {
  etat: EtatGarde;
  /** « 18 h 00 » (même jour) ou « jeudi 11 h 00 ». Seulement pendant l'offre. */
  limite: string | null;
  /** Point courant de la frise (0 à 2), `null` si la frise ne s'applique pas. */
  pointFrise: number | null;
  /** Le bouton ne s'affiche que pendant l'offre, avant l'heure, pour l'apporteur (pas en console), jamais sur un doublon. */
  boutons: boolean;
  reserveeJusqua: Date | null;
  /** Acceptée mais SIRET pas encore trouvé : jamais « réservée » avant l'identification. */
  siretATrouver: boolean;
  /** Acceptée, entreprise identifiée, mais la réservation existe déjà pour cet apporteur (demande en double). */
  dejaReservee: boolean;
  /**
   * DOUBLON (même entreprise qu'une offre en cours ou une réservation de l'apporteur, sans promesse client) : ni offre ni
   * prise en charge. Pendant comme après la fermeture : « rien de plus à faire », jamais « Offre terminée ».
   */
  doublon: boolean;
}

/** Doublon : jamais accepté, sans promesse client, offre en cours OU fermé avec le motif du doublon. */
export function estDoublon(g: LigneGarde, etat: EtatGarde = etatGardeDepuisLigne(g)): boolean {
  if (etat === "RESERVEE" || g.promesseClientAt !== null) return false;
  return etat === "GARDEE" || (etat === "REPRISE" && g.repriseMotif === MOTIF_DOUBLON_CLOS);
}

export function dansJours(d: Date, jours: number): Date {
  return new Date(d.getTime() + jours * 86_400_000);
}

/** « 18 h 00 » le jour même, sinon « jeudi 11 h 00 ». */
export function limiteOffre(fin: Date, maintenant: Date): string {
  return numeroJourParis(fin) === numeroJourParis(maintenant)
    ? hhmm(fin)
    : `${jourRelatif(fin, maintenant)} ${hhmm(fin)}`;
}

export function vueCarteGarde(
  g: GardeEspace,
  creeAt: Date,
  maintenant: Date,
  peutAgir: boolean,
): VueCarteGarde {
  const etat = etatGardeDepuisLigne(g);
  const fin = g.gardeJusquAt;
  const enCours = etat === "GARDEE" && fin !== null && fin.getTime() > maintenant.getTime();
  // Un doublon (sans promesse client) n'a ni heure limite ni bouton : son e-mail dit « rien de plus à faire ».
  const offrePrenable = enCours && g.promesseClientAt !== null;
  const doublon = estDoublon(g, etat);
  return {
    etat,
    doublon,
    limite: offrePrenable && fin ? limiteOffre(fin, maintenant) : null,
    pointFrise: doublon ? null : etat === "GARDEE" ? 1 : etat === "RESERVEE" ? 2 : null,
    boutons: offrePrenable && peutAgir,
    // Verdict n° 2 (B2) : « SIRET à trouver » se déduit de l'absence de SIREN, JAMAIS de l'absence de présentation
    // (une demande en double sur une entreprise déjà réservée par l'apporteur n'est pas rattachée à une présentation).
    siretATrouver: etat === "RESERVEE" && !g.siren,
    dejaReservee: etat === "RESERVEE" && !!g.siren && g.presentationId === null,
    // Avenant [X].4 : la réservation court depuis l'ACCEPTATION (même calcul que l'écriture : fin du 60e jour, le jour
    // d'acceptation comptant pour le premier), jamais depuis la réception.
    reserveeJusqua:
      etat === "RESERVEE" && g.presentationId !== null
        ? finReservation(g.rappelPersonneAt ?? creeAt)
        : null,
  };
}

/** « 14/02/2027 » : date courte pour la réservation. */
export function dateCourte(d: Date): string {
  return `${jjmm(d)}/${new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", year: "numeric" }).format(d)}`;
}
