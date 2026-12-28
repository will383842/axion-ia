/**
 * Espace client : entrer par un lien (ADR 0086, lot L4). Le lien est consommé et la session ouverte
 * dans UNE transaction. Deux entrées simultanées : une seule réussit.
 */
import { prisma } from "@/lib/prisma";
import { hacherToken } from "@/server/qualiopi/tokens/hacher-token";

import { tracerAcces } from "./journal";
import { accesOuvert, verrouillerMembre, type Tx } from "./membre";
import { aFormeDeJeton, DUREE_SESSION_MS, nouveauJeton } from "./regles";

/** Non exportée : une session ne s'ouvre qu'en consommant un lien. */
async function ouvrirSession(tx: Tx, membreId: string, maintenant: Date): Promise<string> {
  const jeton = nouveauJeton();
  await tx.espaceClientSession.create({
    data: {
      membreId,
      tokenHash: hacherToken(jeton),
      creeLe: maintenant,
      lastUsedAt: maintenant,
      expiresAt: new Date(maintenant.getTime() + DUREE_SESSION_MS),
    },
  });
  await tx.espaceClientMembre.update({
    where: { id: membreId },
    data: { derniereConnexionLe: maintenant },
  });
  return jeton;
}

/**
 * Consomme le lien et rend le jeton de session, ou `null`. `sessionDuNavigateur` : le cookie que l'entrée
 * va remplacer. Sa session, si elle vit encore, est révoquée : sinon elle resterait ouverte 30 jours sans
 * que personne ne puisse la fermer.
 */
export async function entrerParLien(
  jetonDuLien: unknown,
  sessionDuNavigateur?: unknown,
): Promise<string | null> {
  if (!aFormeDeJeton(jetonDuLien)) return null;
  const tokenHash = hacherToken(jetonDuLien);
  const vise = await prisma.espaceClientLien.findUnique({
    where: { tokenHash },
    select: { id: true, membreId: true, membre: { select: { clientId: true } } },
  });
  if (!vise) return null;

  return prisma.$transaction(async (tx) => {
    // Les verrous d'abord, la lecture ensuite : une fusion ou un retrait en cours est vu fini.
    const membre = await verrouillerMembre(tx, vise.membre.clientId, vise.membreId);
    if (!membre || (await accesOuvert(membre, tx)) === null) return null;

    const maintenant = new Date();
    const consomme = await tx.espaceClientLien.updateMany({
      where: { id: vise.id, usedAt: null, revokedAt: null, expiresAt: { gt: maintenant } },
      data: { usedAt: maintenant },
    });
    if (consomme.count !== 1) return null;
    // Les autres liens en attente de ce membre ne servent plus à rien, sauf à un tiers.
    await tx.espaceClientLien.updateMany({
      where: { membreId: membre.id, usedAt: null, revokedAt: null },
      data: { revokedAt: maintenant },
    });
    if (aFormeDeJeton(sessionDuNavigateur)) {
      await tx.espaceClientSession.updateMany({
        where: {
          tokenHash: hacherToken(sessionDuNavigateur),
          revokedAt: null,
          expiresAt: { gt: maintenant },
        },
        data: { revokedAt: maintenant },
      });
    }
    const session = await ouvrirSession(tx, membre.id, maintenant);
    await tracerAcces(tx, {
      action: "connexion",
      clientId: membre.clientId,
      membreId: membre.id,
      acteur: { type: "membre", id: membre.id },
    });
    return session;
  });
}
