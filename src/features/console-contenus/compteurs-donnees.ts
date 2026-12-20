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
 * LA définition de « à relire » : les jobs `needs_review` dont la relecture est encore `pending`
 * (un article approuvé reste `needs_review` jusqu'au passage du worker : il ne doit plus être compté).
 * Utilisée par la pastille du menu et par l'écran « À relire ».
 */
export function filtreARelire(): Prisma.ContentGenJobWhereInput {
  return { status: "needs_review", reviewQueue: { is: { status: "pending" } } };
}
