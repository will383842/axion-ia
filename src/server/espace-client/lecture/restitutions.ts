/**
 * Espace client (ADR 0086, lot L8) : les chiffres figés, tels qu'ils ont été publiés. Aucun calcul ici ; ce
 * qui se montre, et à qui, se décide dans `vue-prestations.ts`.
 */
import { prisma } from "@/lib/prisma";

const SELECT_LIGNE = {
  sessionId: true,
  clientId: true,
  presencePct: true,
  presenceEffectif: true,
  satisfactionDixiemes: true,
  satisfactionEffectif: true,
  publieLe: true,
} as const;

/** Les lignes de ces fiches, par session. */
export const lireRestitutions = (clientIds: readonly string[], sessionIds: readonly string[]) =>
  lire(sessionIds, { clientId: { in: [...clientIds] } });

/**
 * Les lignes de TOUTES les entreprises de ces sessions. Pour la moyenne publique seulement (ADR 0086) :
 * jamais pour un écran de l'espace.
 */
export const lirePublications = (sessionIds: readonly string[]) => lire(sessionIds, {});

/**
 * Seule l'absence de la table est tolérée (migration pas encore passée) : aucun chiffre. Toute autre panne
 * remonte.
 */
async function lire(
  sessionIds: readonly string[],
  fiches: { readonly clientId?: { in: string[] } },
) {
  if (sessionIds.length === 0) return lireParSession([]);
  try {
    return lireParSession(
      await prisma.espaceClientRestitution.findMany({
        where: { sessionId: { in: [...sessionIds] }, ...fiches },
        select: SELECT_LIGNE,
      }),
    );
  } catch (err) {
    if ((err as { code?: unknown } | null)?.code === "P2021") return lireParSession([]);
    throw err;
  }
}

function lireParSession<L extends { readonly sessionId: string }>(lignes: readonly L[]) {
  const parSession = new Map<string, L[]>();
  for (const l of lignes) parSession.set(l.sessionId, [...(parSession.get(l.sessionId) ?? []), l]);
  return parSession;
}
