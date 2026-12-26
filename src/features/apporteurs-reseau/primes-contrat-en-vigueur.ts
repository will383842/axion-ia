/**
 * Challenges d'apporteurs — pour qui le contrat EN VIGUEUR prévoit-il les primes ?
 *
 * Garde UNIQUE, partagée par l'action « Valider » et la page des primes : elles ne peuvent pas se
 * contredire. La version jugée est celle en vigueur à `maintenant` (`avenant/cible.ts`) : la version
 * signée, ou la cible d'un avenant ENREGISTRÉ dont la date d'effet est atteinte. Un avenant proposé,
 * seulement accepté, refusé, retiré ou à effet futur ne compte pas. Même source que la console des
 * avenants (`lireAvenantsEnregistres`), en UNE lecture groupée.
 */
import * as Sentry from "@sentry/nextjs";

import { prisma } from "@/lib/prisma";

import { versionEnVigueur } from "./avenant/cible";
import { lireAvenantsEnregistres } from "./avenant/depot";
import { contratCouvreLesPrimes } from "./contrat-primes";
import { reglementDuSansAvenant, reglementFermeAuRefus } from "./contrat-primes-reglement";
import { erreurNeutre } from "./nom-erreur-neutre";
import { versionContratSignee } from "./regles";

/**
 * Les identifiants couverts. Version signée illisible : non couvert. `null` : les avenants n'ont pas
 * pu être lus, rien n'est supposé (l'appelant refuse pour tous).
 */
export async function apporteursCouvertsParLesPrimes(
  apporteurs: ReadonlyArray<{ id: string; signatureApporteur: unknown }>,
  maintenant: Date,
): Promise<ReadonlySet<string> | null> {
  let avenants: Map<string, unknown[]>;
  try {
    avenants = await lireAvenantsEnregistres(apporteurs.map((a) => a.id));
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-prime-avenants" },
    });
    return null;
  }
  return new Set(
    apporteurs
      .filter((a) =>
        contratCouvreLesPrimes(
          versionEnVigueur(
            versionContratSignee(a.signatureApporteur),
            avenants.get(a.id) ?? null,
            maintenant,
          ),
        ),
      )
      .map((a) => a.id),
  );
}

/**
 * Comment la prime de CE challenge se valide, par apporteur : `autofacture` (le contrat en vigueur la
 * prévoit) ou `facture_apporteur` (le règlement la doit sans avenant : la personne établit sa facture).
 * Absent : le contrat s'oppose à la validation. `null` : lecture en échec, l'appelant refuse pour tous.
 */
export type VoiePrime = "autofacture" | "facture_apporteur";

export async function voiesDesPrimes(
  apporteurs: ReadonlyArray<{ id: string; signatureApporteur: unknown }>,
  challenge: { reglement?: string | undefined; publieAt?: Date | null | undefined },
  maintenant: Date,
): Promise<ReadonlyMap<string, VoiePrime> | null> {
  const couverts = await apporteursCouvertsParLesPrimes(apporteurs, maintenant);
  if (couverts === null) return null;
  const voies = new Map<string, VoiePrime>([...couverts].map((id) => [id, "autofacture"]));
  if (!reglementDuSansAvenant(challenge.reglement)) return voies;
  // Signature illisible : aucun contrat lu, rien n'est supposé.
  const autres = apporteurs.filter(
    (a) => !couverts.has(a.id) && versionContratSignee(a.signatureApporteur) !== null,
  );
  let fermes: ReadonlySet<string> = new Set();
  if (autres.length > 0 && reglementFermeAuRefus(challenge.reglement)) {
    try {
      const refus = await prisma.apporteurAvenant.findMany({
        where: { apporteurId: { in: autres.map((a) => a.id) }, statut: "decline" },
        select: { apporteurId: true, versionCible: true, updatedAt: true },
      });
      // Un refus n'a pas de suite : sa dernière écriture est le jour du refus. Publication sans date : fermé.
      fermes = new Set(
        refus
          .filter(
            (r) =>
              contratCouvreLesPrimes(r.versionCible) &&
              (!challenge.publieAt || r.updatedAt < challenge.publieAt),
          )
          .map((r) => r.apporteurId),
      );
    } catch (err) {
      Sentry.captureException(erreurNeutre(err, "apporteurs"), {
        tags: { action: "apporteurs-prime-avenants" },
      });
      return null;
    }
  }
  for (const a of autres) if (!fermes.has(a.id)) voies.set(a.id, "facture_apporteur");
  return voies;
}
