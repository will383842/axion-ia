/**
 * Espace client : qui est connecté ? (ADR 0086, lot L4). Appelé à CHAQUE requête : session, membre,
 * personne, fiche, rôle et interrupteur sont relus en base. Un membre retiré tombe à la requête
 * suivante, même si la révocation écrite avait échoué.
 */
import { prisma } from "@/lib/prisma";
import type { RoleEspaceClient } from "@/server/qualiopi/espace-client/acces-membre";
import { hacherToken } from "@/server/qualiopi/tokens/hacher-token";

import { accesOuvert, nomAffiche, SELECT_MEMBRE, verrouillerMembre, type Tx } from "./membre";
import { aFormeDeJeton, sessionVivante } from "./regles";

export interface MembreConnecte {
  /** La session d'accès, à relire avant un geste qui ne doit pas survivre à sa fermeture. */
  readonly sessionId: string;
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
    sessionId: s.id,
    membreId: s.membre.id,
    clientId: s.membre.clientId,
    role,
    personne: nomAffiche(s.membre.contact),
    entreprise: s.membre.client.raisonSociale,
  };
}

/** Cette session est-elle ENCORE ouverte ? À lire dans la transaction de l'acte qu'elle autorise. */
export async function sessionToujoursOuverte(
  tx: Pick<Tx, "espaceClientSession">,
  { sessionId, membreId }: Pick<MembreConnecte, "sessionId" | "membreId">,
): Promise<boolean> {
  const s = await tx.espaceClientSession.findFirst({
    where: { id: sessionId, membreId },
    select: { creeLe: true, expiresAt: true, revokedAt: true, lastUsedAt: true },
  });
  return s !== null && sessionVivante(s, new Date());
}

/** Déconnexion : cette session seulement. Un jeton inconnu ne fait rien. */
export async function fermerSession(jeton: unknown): Promise<void> {
  if (!aFormeDeJeton(jeton)) return;
  await prisma.espaceClientSession.updateMany({
    where: { tokenHash: hacherToken(jeton), revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

/**
 * « Quitter partout, pour cette entreprise » : toutes les sessions du SEUL membre dont ce jeton ouvre la
 * session. Ni ses collègues, ni l'accès de la même personne dans une autre entreprise. Une session déjà
 * révoquée ne ferme rien : un clic arrivé en retard ne coupe pas une entrée faite depuis.
 *
 * Ne dépend pas du journal des accès, qui n'a pas d'action pour une sortie (ADR 0086, L7) : la date de
 * révocation est la trace, et un journal en panne n'empêche jamais de fermer.
 */
export async function fermerSessionsDuMembre(jeton: unknown): Promise<void> {
  if (!aFormeDeJeton(jeton)) return;
  const cetteSession = { tokenHash: hacherToken(jeton), revokedAt: null };
  const vise = await prisma.espaceClientSession.findFirst({
    where: cetteSession,
    select: { membreId: true, membre: { select: { clientId: true } } },
  });
  if (!vise) return;
  await prisma.$transaction(async (tx) => {
    // Les verrous d'abord : une entrée en cours est attendue, donc fermée elle aussi.
    await verrouillerMembre(tx, vise.membre.clientId, vise.membreId);
    if ((await tx.espaceClientSession.count({ where: cetteSession })) === 0) return;
    await tx.espaceClientSession.updateMany({
      where: { membreId: vise.membreId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  });
}
