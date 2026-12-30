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
 * `completedAt` date l'échec, mais les lignes anciennes ne l'ont pas toujours
 * (publication, vérification des faits, base de connaissances pas prête l'écrivent
 * seulement depuis le 2026-12-30). On retient donc un job dont la
 * fin, la dernière prise d'exécution OU la création tombe dans la fenêtre. La
 * relance remet `startedAt` et `completedAt` à null, la nouvelle prise réécrit
 * `startedAt` : un vieux job relancé qui échoue aujourd'hui reste compté.
 *
 * Limite (sans migration) : un échec ancien écrit sans `completedAt` reste daté de
 * sa prise ou de sa création.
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
