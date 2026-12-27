/**
 * Espace client : qui est connecté ? (ADR 0086, lot L4). Appelé à CHAQUE requête : session, membre,
 * personne, fiche, rôle et interrupteur sont relus en base. Un membre retiré tombe à la requête
 * suivante, même si la révocation écrite avait échoué.
 */
import { prisma } from "@/lib/prisma";
import type { RoleEspaceClient } from "@/server/qualiopi/espace-client/acces-membre";
import { hacherToken } from "@/server/qualiopi/tokens/hacher-token";

import { accesOuvert, nomAffiche, SELECT_MEMBRE } from "./membre";
import { aFormeDeJeton, sessionVivante } from "./regles";

export interface MembreConnecte {
  readonly membreId: string;
  readonly clientId: string;
  readonly role: RoleEspaceClient;
  readonly personne: string;
  readonly entreprise: string;
}

/** `last_used_at` s'écrit au plus une fois par minute et par session. */
const INTERVALLE_USAGE_MS = 60_000;

export async function lireSession(jeton: unknown): Promise<MembreConnecte | null> {
  if (!aFormeDeJeton(jeton)) return null;
  const s = await prisma.espaceClientSession.findUnique({
    where: { tokenHash: hacherToken(jeton) },
    select: {
      id: true,
      creeLe: true,
      expiresAt: true,
      revokedAt: true,
      lastUsedAt: true,
      membre: { select: SELECT_MEMBRE },
    },
  });
  const maintenant = new Date();
  if (!s || !sessionVivante(s, maintenant)) return null;
  const role = await accesOuvert(s.membre);
  if (role === null) return null;

  const dernier = s.lastUsedAt?.getTime() ?? 0;
  if (maintenant.getTime() - dernier >= INTERVALLE_USAGE_MS) {
    try {
      await prisma.espaceClientSession.updateMany({
        where: { id: s.id, revokedAt: null },
        data: { lastUsedAt: maintenant },
      });
    } catch {
      // Une panne d'écriture ne ferme pas l'accès ; au pire, la session s'éteint plus tôt.
      console.error("[espace-client] last_used_at non écrit");
    }
  }
  return {
    membreId: s.membre.id,
    clientId: s.membre.clientId,
    role,
    personne: nomAffiche(s.membre.contact),
    entreprise: s.membre.client.raisonSociale,
  };
}

/** Déconnexion : cette session seulement. Un jeton inconnu ne fait rien. */
export async function fermerSession(jeton: unknown): Promise<void> {
  if (!aFormeDeJeton(jeton)) return;
  await prisma.espaceClientSession.updateMany({
    where: { tokenHash: hacherToken(jeton), revokedAt: null },
    data: { revokedAt: new Date() },
  });
}
