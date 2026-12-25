/**
 * [E2] L'entreprise est-elle libre de toute attache avec Axion-IA.com ? Décidé dans l'application
 * (`presentations.ts` importe `server-only`) : jamais dans le worker.
 */
import "server-only";

import { prisma } from "@/lib/prisma";

import { priseEnChargeSocieteOccupe } from "@/features/apporteurs-reseau/occupation";
import { optionAppelOccupe } from "@/features/apporteurs-reseau/option-appel";
import { lireSignalements } from "@/features/apporteurs-reseau/presentations";

/**
 * Vrai : aucun signalement (facture récente, devis, présentation en cours…) ET aucune prise en
 * charge vivante de la Société. Faux : l'un des deux. `null` : le contrôle a échoué.
 */
export async function entrepriseLibre(siret: string, maintenant: Date): Promise<boolean | null> {
  try {
    const siren = siret.slice(0, 9);
    const signalements = await lireSignalements(siren, maintenant, undefined, {
      siret,
      entreprise: false,
      exclus: [],
    });
    if (signalements.length > 0) return false;
    const occupee = await priseEnChargeSocieteOccupe(
      { siren, siret, entreprise: false },
      maintenant,
    );
    if (occupee) return false;
    // Une option d'appel en cours (même échue, tant qu'elle n'est pas reprise) : jamais « libre ».
    return !(await optionAppelOccupe(prisma, { siren, siret, maintenant }));
  } catch {
    return null;
  }
}
