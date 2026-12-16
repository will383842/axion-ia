/**
 * [E2] L'entreprise est-elle libre de toute attache avec Axion-IA.com ? Décidé dans l'application
 * (`presentations.ts` importe `server-only`) : jamais dans le worker.
 */
import "server-only";

import { priseEnChargeSocieteOccupe } from "@/features/apporteurs-reseau/occupation";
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
    return !occupee;
  } catch {
    return null;
  }
}

/**
 * Art. 3.3, À LA DATE DE RÉCEPTION d'une demande de page : l'entreprise était-elle déjà cliente (facture de moins de 24
 * mois, devis de moins de 6 mois, devis signé non facturé, prise en charge vivante de la Société), en ne comptant QUE
 * les pièces et prises en charge antérieures ou égales à la réception ? Un devis ou une facture émis après, grâce à la
 * personne, ne la retire jamais. `true` : déjà cliente ; `false` : libre de toute pièce ; `null` : contrôle impossible.
 *
 * Ne regarde PAS les présentations des autres personnes : leur antériorité se juge seulement par l'horodatage
 * (`reservationAutreAt`, D13 révisée).
 */
export async function entrepriseDejaClienteALaReception(
  siret: string,
  recueAt: Date,
): Promise<boolean | null> {
  try {
    const siren = siret.slice(0, 9);
    const etablissement = { siret, entreprise: false, exclus: [] };
    const signalements = await lireSignalements(siren, recueAt, undefined, etablissement, {
      ouverteAt: recueAt,
      devisSignesAvantSeulement: true,
    });
    const pieceAnterieure = signalements.some(
      (s) =>
        (s.type === "facture_recente" && !s.posterieureA) ||
        (s.type === "devis_recent" && !s.posterieurA) ||
        s.type === "devis_signe_non_facture",
    );
    if (pieceAnterieure) return true;
    return await priseEnChargeSocieteOccupe(
      { siren, siret, entreprise: false },
      recueAt,
      undefined,
      {
        ignorerEnregistreesApres: recueAt,
      },
    );
  } catch {
    return null;
  }
}
