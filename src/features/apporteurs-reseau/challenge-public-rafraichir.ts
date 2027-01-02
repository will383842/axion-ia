/**
 * Challenges d'apporteurs — rafraîchissement des pages publiques qui montrent le challenge en cours
 * (cache Next et copie Cloudflare, par la route interne). Appelé par la console (publication,
 * retrait) et par le passage horaire du worker (changement de jour à Paris). Ne lève jamais.
 *
 * ⚠️ Importé par le WORKER : aucun `server-only` ni `next/cache` ici.
 */
import { revaliderCheminsDepuisLeWorker } from "@/lib/equipe/revalider-distant";

import { jourParisDe } from "./challenge-regles";
import { challengesPagePubliqueActifs } from "./interrupteur-challenges-page-publique";

/** La page « Rejoindre » est `/fr/devenir-commercial-ia`. */
export const PAGES_PUBLIQUES_CHALLENGE = [
  "/fr/apporteur-affaires",
  "/fr/devenir-commercial-ia",
  "/fr/devenir-commercial-ia/guide/primes-et-challenges-apporteur-d-affaires",
] as const;

/** Le premier essai du jour, puis les deux passages suivants. */
const ESSAIS_PAR_JOUR = 3;

/** Rend `false` si le rafraîchissement a échoué ; éteint : rien à faire, `true`. */
export async function rafraichirPagePubliqueChallenges(): Promise<boolean> {
  if (!challengesPagePubliqueActifs()) return true;
  try {
    return await revaliderCheminsDepuisLeWorker(PAGES_PUBLIQUES_CHALLENGE);
  } catch {
    console.warn("[challenge] pages publiques non rafraîchies");
    return false;
  }
}

// En mémoire du processus : un redémarrage coûte au plus un rafraîchissement de plus.
let suivi = { jour: "", essais: 0, fait: false };

/** Au premier passage de chaque jour de Paris ; réessayé aux deux passages suivants si échec. */
export async function rafraichirAuChangementDeJour(maintenant: Date): Promise<void> {
  if (!challengesPagePubliqueActifs()) return;
  const jour = jourParisDe(maintenant);
  if (suivi.jour !== jour) suivi = { jour, essais: 0, fait: false };
  if (suivi.fait || suivi.essais >= ESSAIS_PAR_JOUR) return;
  suivi.essais += 1;
  suivi.fait = await rafraichirPagePubliqueChallenges();
}
