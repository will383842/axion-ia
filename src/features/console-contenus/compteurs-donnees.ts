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
 * LA définition de « à relire » : les jobs écrits en attente de relecture (`needs_review`) dont la fiche de relecture est encore
 * `pending` (un article déjà approuvé n'est plus compté, même avant le passage du worker),
 * ceux que le calendrier montre en « à relire ». Utilisée par la pastille du menu et par l'écran « À relire ».
 */
export function filtreARelire(): Prisma.ContentGenJobWhereInput {
  return { status: "needs_review", reviewQueue: { is: { status: "pending" } } };
}
