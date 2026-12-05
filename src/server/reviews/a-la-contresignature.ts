/**
 * Branchement de la demande d'avis à la CONTRESIGNATURE d'un apporteur (lot L9).
 *
 * Service testé, appelé par UNE ligne dans `features/apporteurs-reseau/verification.ts`
 * (fichier réservé, non modifié par ce lot) :
 *
 *     await demanderAvisApresContresignature(apporteurId, maintenant);
 *
 * à placer dans la branche `contresigner`, juste après l'alerte Telegram (« contresignature :
 * alerte Telegram »), JAMAIS dans `renvoyerContratSigne` (un renvoi n'est pas une signature ;
 * l'idempotence le couvrirait de toute façon).
 *
 * ÉCHEC DOUX : toute erreur est attrapée et signalée ; la contresignature n'est jamais gênée.
 */

import { prisma } from "@/lib/prisma";
import { decryptPii, isDecryptedEmailUsable } from "@/lib/pii-crypto";
import { signalerErreurReseau } from "@/features/apporteurs-reseau/signaler";
import { demanderAvisCollaborateur, type IssueDemande } from "./invitations";

export async function demanderAvisApresContresignature(
  apporteurId: string,
  maintenant: Date = new Date(),
): Promise<IssueDemande | null> {
  try {
    const a = await prisma.apporteurReseau.findUnique({
      where: { id: apporteurId },
      select: {
        statut: true,
        prenom: true,
        email: true,
        signeParSocieteAt: true,
        resilieAt: true,
        effaceLe: true,
      },
    });
    // Seul un apporteur réellement contresigné, ni résilié ni effacé, est sollicité.
    if (!a || a.statut !== "signe" || a.resilieAt || a.effaceLe) return null;
    const email = decryptPii(a.email);
    if (!isDecryptedEmailUsable(email)) return null;
    return await demanderAvisCollaborateur(
      {
        role: "apporteur",
        entiteType: "ApporteurReseau",
        entiteId: apporteurId,
        email,
        prenom: decryptPii(a.prenom) || null,
        dateEvenement: a.signeParSocieteAt,
        creePar: "contresignature",
      },
      maintenant,
    );
  } catch (err) {
    signalerErreurReseau("contresignature : demande d'avis", err);
    return null;
  }
}
