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

/** Relectures tranchées : le contenu n'est plus à relire, même si le job n'a pas encore bougé. */
export const STATUTS_RELECTURE_TRANCHEE = ["approved", "rejected", "promoted_t1"] as const;

/**
 * LA règle de « à relire » (pure), partagée par la pastille, l'écran « À relire » et la fiche.
 * `approveReview` n'écrit que `reviewQueue.status` ; `job.status` reste `needs_review` jusqu'au passage
 * asynchrone du worker de publication. Le job seul ne suffit donc pas : la relecture tranche aussi.
 * Pas de ligne de relecture (`null`) ou `pending` / `needs_edits` : encore à relire.
 */
export function estARelire(e: {
  readonly jobStatus: string;
  readonly reviewStatus: string | null;
}): boolean {
  if (e.jobStatus !== "needs_review") return false;
  return !(STATUTS_RELECTURE_TRANCHEE as ReadonlyArray<string>).includes(e.reviewStatus ?? "");
}

/** `estARelire` côté base : à garder strictement équivalent (test `a-relire-regle.spec.ts`). */
export function filtreARelire(): Prisma.ContentGenJobWhereInput {
  return {
    status: "needs_review",
    OR: [
      { reviewQueue: { is: null } },
      { reviewQueue: { is: { status: { notIn: [...STATUTS_RELECTURE_TRANCHEE] } } } },
    ],
  };
}
