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

import { versionEnVigueur } from "./avenant/cible";
import { lireAvenantsEnregistres } from "./avenant/depot";
import { contratCouvreLesPrimes } from "./contrat-primes";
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
