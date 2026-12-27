/**
 * Espace client : retirer un membre, couper une fiche (ADR 0086, lot L4). L'APPELANT vérifie qui a le
 * droit de le faire. Retirer révoque TOUS les liens et TOUTES les sessions du membre.
 */
import { retirerMembresEspaceClient } from "@/features/dossier-client/couper-acces-espace-client";
import { prisma } from "@/lib/prisma";

import { tracerAcces } from "./journal";
import { estLeDernierResponsable, verrouillerFichePourRetirer, verrouillerMembre } from "./membre";

export type ResultatRetrait = "retire" | "introuvable" | "dernier_responsable";

/** `clientId` borne le geste : le membre d'une autre fiche est « introuvable ». */
export async function retirerMembre(e: {
  readonly clientId: string;
  readonly membreId: string;
}): Promise<ResultatRetrait> {
  return prisma.$transaction(async (tx) => {
    const vise = await verrouillerMembre(tx, e.clientId, e.membreId, verrouillerFichePourRetirer);
    if (!vise || vise.retireLe !== null) return "introuvable";
    if (await estLeDernierResponsable(tx, vise)) return "dernier_responsable";
    await retirerMembresEspaceClient(tx, { clientId: e.clientId, id: vise.id }, "retrait");
    await tracerAcces(tx, {
      action: "membre_retire",
      clientId: e.clientId,
      membreId: vise.id,
    });
    return "retire";
  });
}

/** « Couper tous les accès de cette entreprise » : dernier Responsable compris. */
export async function couperTousLesAcces(clientId: string): Promise<number> {
  return prisma.$transaction(async (tx) => {
    await verrouillerFichePourRetirer(tx, clientId);
    const n = await retirerMembresEspaceClient(tx, { clientId }, "acces_coupes");
    await tracerAcces(tx, { action: "acces_coupes", clientId, membreId: null });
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
