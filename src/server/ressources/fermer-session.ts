/**
 * Déconnexion de l'espace ressources : ferme la session côté serveur.
 *
 * Une ligne « session fermée » est écrite dans la table des liens de la personne ; la garde
 * refuse toute session qui y figure. `usedAt` est rempli : la ligne ne sert jamais de lien.
 * Elle vit aussi longtemps que la session la plus longue.
 */

import { prisma } from "@/lib/prisma";
import { FORMATEUR_SESSION_MAX_AGE_SECONDS, verifyFormateurSession } from "@/lib/formateur-session";
import { cleSessionFermee } from "@/lib/session-fermee";
import { getRessourcesToken } from "./cookie";

/** Ne lève jamais : la déconnexion efface le cookie dans tous les cas. */
export async function fermerSessionRessources(): Promise<void> {
  try {
    const jeton = await getRessourcesToken();
    if (!jeton) return;
    const r = await verifyFormateurSession(jeton, "ressources");
    // Jeton non vérifié : aucune écriture.
    if (!r.ok) return;
    const cle = await cleSessionFermee(jeton);
    const maintenant = new Date();
    await prisma.ressourcesMagicLink.upsert({
      where: { tokenHash: cle },
      create: {
        recipientId: r.trainerId,
        tokenHash: cle,
        usedAt: maintenant,
        expiresAt: new Date(maintenant.getTime() + FORMATEUR_SESSION_MAX_AGE_SECONDS * 1000),
      },
      update: {},
    });
  } catch (err) {
    // Ni jeton ni adresse : le seul type d'erreur.
    console.error(
      "[ressources:deconnexion] fermeture de session non écrite",
      err instanceof Error ? err.name : "erreur",
    );
  }
}
