// Part PURE des compteurs du menu (importable côté client : aucune base, aucun cache).
// Les lectures sont dans `compteurs.ts` (serveur).

import type { Prisma } from "../../../prisma/generated/client";

/** Étiquette de cache des pastilles. Pour l'invalider : `rafraichirCompteurs()` (contrat-serveur). */
export const ETIQUETTE_COMPTEURS = "console-contenus:compteurs";

export interface CompteursMenu {
  readonly aRelire: number;
  readonly campagnesEnCours: number;
}

export const COMPTEURS_MENU_VIDES: CompteursMenu = { aRelire: 0, campagnesEnCours: 0 };

/**
 * LA règle de « à relire » (pure), partagée par la pastille, l'écran « À relire », le calendrier et la fiche.
 * `approveReview` et `requestEdits` n'agissent que sur une relecture `pending` ; `job.status` reste
 * `needs_review` jusqu'au passage asynchrone du worker. Seule une relecture `pending` est donc à relire :
 * `needs_edits` (renvoyée en correction), tranchée, ou absente (`null`, aucune action possible) ne l'est pas.
 */
export function estARelire(e: {
  readonly jobStatus: string;
  readonly reviewStatus: string | null;
}): boolean {
  return e.jobStatus === "needs_review" && e.reviewStatus === "pending";
}

/** `estARelire` côté base : à garder strictement équivalent (test `a-relire-regle.spec.ts`). */
export function filtreARelire(): Prisma.ContentGenJobWhereInput {
  return { status: "needs_review", reviewQueue: { is: { status: "pending" } } };
}

/** Fiches en attente dont le job est en quarantaine : « Bloqués », pour le super_admin. */
export function filtreQuarantaineARelire(): Prisma.ContentGenJobWhereInput {
  return {
    status: { in: ["quarantined_critical", "quarantined_factcheck"] },
    reviewQueue: { is: { status: "pending" } },
  };
}

/**
 * Textes écrits d'une campagne arrêtée qui ne sont plus « à relire » : « Arrêter la campagne » a
 * annulé leur réécriture en cours et rendu leur fiche à la relecture. Lecture seule : « Lire ».
 */
export function filtreEcritsDeCampagneArretee(): Prisma.ContentGenJobWhereInput {
  return {
    status: "cancelled",
    errorMessage: { startsWith: "Campagne ", endsWith: "(mode=running_only)" },
    reviewQueue: { is: { status: "pending" } },
  };
}
