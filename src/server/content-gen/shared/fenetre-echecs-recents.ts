// Fenêtre du badge « jobs en échec » de la console (2026-10-07, demande de Will).
//
// Le badge ne compte que les échecs des FENETRE_ECHECS_RECENTS_JOURS derniers
// jours. Les échecs plus anciens restent en base et listés dans « Génération de
// contenu », sans alerte : rien n'est supprimé ni annulé (une annulation creuse
// un trou définitif dans le plan, cf. recovery/__tests__/plan-order.spec.ts).

import type { Prisma } from "../../../../prisma/generated/client";

export const FENETRE_ECHECS_RECENTS_JOURS = 30;

export function debutFenetreEchecsRecents(maintenant: Date = new Date()): Date {
  return new Date(maintenant.getTime() - FENETRE_ECHECS_RECENTS_JOURS * 24 * 60 * 60 * 1000);
}

/**
 * Règle unique des « échecs récents », partagée par le compteur de la console et
 * la liste ouverte par sa notification.
 *
 * Jamais `updatedAt` : toute modification de la ligne le déplace, et un vieil
 * échec redevenait « récent ».
 *
 * Aucune colonne ne date l'échec à elle seule : plusieurs passages en échec ou en
 * quarantaine n'écrivent pas `completedAt` (publication, vérification des faits,
 * juge qualité, base de connaissances pas prête). On retient donc un job dont la
 * fin, la dernière prise d'exécution OU la création tombe dans la fenêtre. La
 * relance remet `startedAt` et `completedAt` à null, la nouvelle prise réécrit
 * `startedAt` : un vieux job relancé qui échoue aujourd'hui reste compté.
 *
 * Limite (sans migration) : un vieux job qui échoue sans nouvelle prise ni
 * `completedAt` (publication ou quarantaine tardive) n'est pas compté.
 */
export function filtreEchecsRecents(maintenant: Date = new Date()): Prisma.ContentGenJobWhereInput {
  const depuis = debutFenetreEchecsRecents(maintenant);
  return {
    status: { in: ["failed", "quarantined_critical", "quarantined_factcheck"] },
    OR: [
      { completedAt: { gte: depuis } },
      { startedAt: { gte: depuis } },
      { createdAt: { gte: depuis } },
    ],
  };
}
