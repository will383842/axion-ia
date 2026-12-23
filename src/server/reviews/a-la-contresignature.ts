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
import {
  demanderAvisCollaborateur,
  type BaseInvitations,
  type ResultatDemandeCollaborateur,
} from "./invitations";

export async function demanderAvisApresContresignature(
  apporteurId: string,
  maintenant: Date = new Date(),
): Promise<ResultatDemandeCollaborateur | null> {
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
    if (!a.signeParSocieteAt) return null;
    // Service réel du lot L8 : interrupteur, date d'allumage, clé unique, prise conditionnelle et file.
    return await demanderAvisCollaborateur(
      prisma as unknown as BaseInvitations,
      {
        role: "apporteur",
        entiteId: apporteurId,
        email,
        prenom: decryptPii(a.prenom) || "",
        depuis: a.signeParSocieteAt,
      },
      { maintenant: () => maintenant },
    );
  } catch (err) {
    signalerErreurReseau("contresignature : demande d'avis", err);
    return null;
  }
}
