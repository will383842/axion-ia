// Boîte de réception — compteurs pour les badges de la sidebar (2026-07-29).
//
// Décision Will : un badge doit compter **ce qu'il reste à faire**, pas le
// volume total. Un compteur qui ne descend jamais finit ignoré ; celui-ci
// tombe à zéro quand la boîte est traitée, ce qui en fait un vrai signal.
//
// POURQUOI PAS `listInbox()` ICI : le layout admin est rendu à CHAQUE page de
// la console (force-dynamic). `listInbox` lit jusqu'à 100 lignes par canal,
// déchiffre les PII et trie en mémoire — hors de question de payer ça pour
// afficher quatre nombres. On fait donc quatre `count()` SQL, que Postgres
// résout sur index, mis en cache 30 s comme le compteur « contacts sans
// réponse » qui existait déjà.
//
// ⚠️ Les critères ci-dessous DOIVENT rester alignés sur les `needsAction` de
// `queries.ts` : un badge qui annonce 3 en face d'une liste qui en montre 5
// est pire que pas de badge. Un test verrouille cet alignement.

import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/prisma";
import { reservationsDeCandidats } from "@/features/admin-calendly/candidats";
import { FILTRE_HORS_APPORTEUR_PRISMA } from "@/features/admin-submissions/query";
import type { InboxChannel } from "./types";

// Le tag vit dans un module sans dépendance (`./cache-tags`) : les Server
// Actions qui l'utilisent n'ont pas à charger Prisma ni `unstable_cache`.
export { INBOX_COUNTS_TAG } from "./cache-tags";
import { INBOX_COUNTS_TAG } from "./cache-tags";

export type InboxActionCounts = Record<InboxChannel, number>;

const EMPTY: InboxActionCounts = { appel: 0, message: 0, candidature: 0, podcast: 0 };

// Un appel programmé dont on ignore encore avec qui il a lieu.
const APPEL_INCOMPLET = {
  status: "scheduled" as const,
  OR: [{ inviteeName: null }, { inviteeEmail: null }],
};

/** Pour qui ne voit pas les candidats : leurs lignes neutres ne sont pas « à traiter ». */
async function compterAppelsSansLesCandidats(): Promise<number> {
  const lignes = await prisma.calendlyEvent.findMany({
    where: APPEL_INCOMPLET,
    select: {
      id: true,
      eventTypeName: true,
      typeRendezVous: true,
      linkedSubmissionId: true,
      inviteeEmail: true,
    },
  });
  return lignes.length - (await reservationsDeCandidats(lignes)).size;
}

async function computeInboxActionCounts(masque: boolean): Promise<InboxActionCounts> {
  const [message, appel, candidature, podcast] = await Promise.all([
    // ⚠️ MIROIR EXACT du `needsAction` de `queries.ts` :
    //   `replyCount === 0 && status ∉ {processed, archived}`
    // sur le périmètre que la liste montre par défaut (ni archivé, ni corbeille).
    //
    // Le premier jet réutilisait `needsAttention: true`, critère du badge
    // « contacts sans réponse » préexistant — proche, mais PAS identique : un
    // message dont on a levé l'attention sans y répondre comptait dans la liste
    // et pas dans le badge. Un badge qui annonce 3 devant une liste de 5 est
    // pire que pas de badge : il apprend à se méfier du chiffre.
    prisma.submission
      .count({
        where: {
          archivedAt: null,
          deletedAt: null,
          replyCount: 0,
          status: { notIn: ["processed", "archived"] },
          // Les candidats apporteurs ont leur liste : « Tous les messages » ne les montre pas.
          AND: [FILTRE_HORS_APPORTEUR_PRISMA],
        },
      })
      .catch(() => 0),
    (masque
      ? compterAppelsSansLesCandidats()
      : prisma.calendlyEvent.count({ where: APPEL_INCOMPLET })
    ).catch(() => 0),
    prisma.jobApplication.count({ where: { needsAttention: true } }).catch(() => 0),
    prisma.podcastRequest.count({ where: { status: "new" } }).catch(() => 0),
  ]);
  return { message, appel, candidature, podcast };
}

/**
 * Compteurs « à traiter » par canal, cachés 30 s.
 *
 * Invalidation ciblée via `revalidateTag(INBOX_COUNTS_TAG)` depuis les actions
 * qui font baisser un compteur (réponse, archivage, enrichissement d'un appel).
 * Sans cela le badge resterait faux jusqu'à 30 s après une action — court, mais
 * suffisant pour faire douter de la fiabilité du chiffre.
 */
export const getInboxActionCounts = unstable_cache(
  // `masque` est un argument : il fait partie de la clé de cache.
  async (masque: boolean): Promise<InboxActionCounts> => {
    try {
      return await computeInboxActionCounts(masque);
    } catch {
      // Un compteur indisponible ne doit jamais empêcher la console de
      // s'afficher : pas de badge vaut mieux qu'une page blanche.
      return EMPTY;
    }
  },
  ["admin-inbox-action-counts"],
  { revalidate: 30, tags: [INBOX_COUNTS_TAG] },
);

export { EMPTY as EMPTY_INBOX_COUNTS };
