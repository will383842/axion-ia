/**
 * La SEULE liste des mots d'état du réseau d'apporteurs, partagée par la console et l'espace : la
 * même chose porte le même nom des deux côtés. Module PUR (lu par des composants navigateur) : les
 * états de déclaration viennent de `declaration-libelles.ts`, les mots de l'espace.
 */
import { LIBELLE_ETAT_DECLARATION } from "./declaration-libelles";

export const MOTS_RESEAU = {
  /** Présentation retenue jusqu'à une date, pas encore confirmée. */
  reservee: LIBELLE_ETAT_DECLARATION.reservee,
  /** Présentation confirmée : la protection court. */
  confirmee: LIBELLE_ETAT_DECLARATION.confirmee,
  /** Déjà présentée, déjà connue ou hors champ, sans dire pourquoi. */
  nonDisponible: LIBELLE_ETAT_DECLARATION.non_disponible,
  reserveesEtConfirmees: "Réservées et confirmées",
  /** Apporteur dont le contrat court. */
  sousContrat: "Sous contrat",
  /** Somme due, pas encore virée. */
  aVerser: "À verser",
  repriseSurVersee: "Reprise sur une commission versée",
} as const;

/** L'activité d'une commission, telle qu'elle se lit dans la console. */
export const LIBELLE_ACTIVITE: Readonly<Record<string, string>> = {
  formation: "Formation",
  un_a_un: "1-to-1",
  audit: "Audit",
  implementation: "Intégration",
  site_web: "Site web",
  conference: "Conférence",
  prime_challenge: "Prime de challenge",
};

/** Préfixe technique d'une ligne de reprise (`resiliation.ts`) : jamais montré tel quel. */
export const PREFIXE_PALIER_REPRISE_MOT = "reprise-de:";

/** « 3 niveaux, de 100 € à 500 € HT en tout » (montants déjà mis en forme, du premier au dernier). */
export const libelleNiveaux = (montants: readonly string[]) =>
  `${montants.length} niveaux, de ${montants[0]} à ${montants[montants.length - 1]} HT en tout`;

/** « Signé » dans l'ancienne console, « Sous contrat » quand la console V10 est allumée. */
export const libelleStatutApporteur = (libelle: string, statut: string, v10: boolean) =>
  v10 && statut === "signe" ? MOTS_RESEAU.sousContrat : libelle;
