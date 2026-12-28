/**
 * Espace client : retirer un membre, couper une fiche (ADR 0086, lot L4). L'APPELANT vérifie qui a le
 * droit de le faire. Retirer révoque TOUS les liens et TOUTES les sessions du membre.
 */
import {
  journalPresent,
  retirerMembresEspaceClient,
} from "@/features/dossier-client/couper-acces-espace-client";
import { prisma } from "@/lib/prisma";

import { acteurConsole, tracerAcces, type ActeurAcces } from "./journal";
import {
  estLeDernierResponsable,
  verrouillerFichePourRetirer,
  verrouillerMembre,
  type Tx,
} from "./membre";

export type ResultatRetrait = "retire" | "introuvable" | "dernier_responsable";

/** Le retrait, DANS la transaction de l'appelant. `clientId` borne le geste, comme ci-dessous. */
export async function retirerDansTransaction(
  tx: Tx,
  e: { readonly clientId: string; readonly membreId: string; readonly acteur: ActeurAcces },
): Promise<ResultatRetrait> {
  const vise = await verrouillerMembre(tx, e.clientId, e.membreId, verrouillerFichePourRetirer);
  if (!vise || vise.retireLe !== null) return "introuvable";
  if (await estLeDernierResponsable(tx, vise)) return "dernier_responsable";
  // Ce retrait écrit lui-même sa trace.
  const membre = { clientId: e.clientId, id: vise.id };
  await retirerMembresEspaceClient(tx, membre, "retrait", e.acteur);
  return "retire";
}

/** `clientId` borne le geste : le membre d'une autre fiche est « introuvable ». */
export async function retirerMembre(e: {
  readonly clientId: string;
  readonly membreId: string;
  /** Le compte de la console qui retire l'accès. */
  readonly acteurId: string;
}): Promise<ResultatRetrait> {
  const { clientId, membreId } = e;
  const acteur = acteurConsole(e.acteurId);
  return prisma.$transaction((tx) => retirerDansTransaction(tx, { clientId, membreId, acteur }));
}

/**
 * « Couper tous les accès de cette entreprise » : dernier Responsable compris. Au journal, une ligne par
 * membre retiré, et une pour le geste, même s'il n'y avait plus personne à retirer. C'est le geste d'urgence :
 * table du journal absente, il coupe quand même (un journal en échec, lui, annule tout).
 */
export async function couperTousLesAcces(clientId: string, acteurId: string): Promise<number> {
  return prisma.$transaction(async (tx) => {
    await verrouillerFichePourRetirer(tx, clientId);
    const n = await retirerMembresEspaceClient(tx, { clientId }, "acces_coupes", acteurId);
    if (await journalPresent(tx)) {
      await tracerAcces(tx, {
        action: "acces_coupes",
        clientId,
        membreId: null,
        acteur: acteurConsole(acteurId),
      });
    }
    return n;
  });
}

/** Révoque les liens et les sessions d'un membre SANS le retirer : il redemandera un lien. */
export async function revoquerAccesDuMembre(e: {
  readonly clientId: string;
  readonly membreId: string;
}): Promise<void> {
  const vises = {
    where: { membre: { id: e.membreId, clientId: e.clientId }, revokedAt: null },
    data: { revokedAt: new Date() },
  };
  await prisma.$transaction(async (tx) => {
    await verrouillerMembre(tx, e.clientId, e.membreId);
    await tx.espaceClientLien.updateMany(vises);
    await tx.espaceClientSession.updateMany(vises);
  });
}
