/**
 * Réseau d'apporteurs — règle AA1 (contrat 2.11, lot 5b) : QUAND une réservation valide-t-elle
 * l'entreprise SANS clic du dirigeant ?
 *
 * Oui seulement si l'adresse de la réservation (confirmée par l'API Calendly, jamais lue ici) est
 * PROFESSIONNELLE (liste de webmails de `nature-adresse`, partagée avec la lettre) ET :
 *   · c'est l'adresse déclarée pour la personne ; ou
 *   · elle est du même domaine que l'adresse déclarée.
 * Jamais si l'adresse est celle de l'apporteur. Tout autre cas reste une PROPOSITION du rapprochement
 * (le dirigeant retient ou écarte) : adresse grand public (même venue par le lien), domaine inconnu.
 *
 * Module PUR : ni base, ni environnement. Atteint par le worker : aucun `server-only`.
 * ⚠️ RGPD : les adresses ne sont jamais journalisées ; on ne rend que la raison.
 */

import { domaineDe, natureDuDomaine } from "@/lib/email/nature-adresse";

export type DecisionValidationAuto =
  | { auto: true; motif: "adresse_declaree" | "meme_domaine" }
  | {
      auto: false;
      raison: "adresse_illisible" | "adresse_apporteur" | "grand_public" | "domaine_inconnu";
    };

/** Adresse normalisée (minuscules, sans espaces), ou `null` si elle n'a pas la forme « x@domaine ». */
function normalisee(adresse: string | null | undefined): string | null {
  if (typeof adresse !== "string") return null;
  const a = adresse.trim().toLowerCase();
  const arobase = a.lastIndexOf("@");
  if (arobase < 1 || arobase === a.length - 1) return null;
  return a;
}

export function decisionValidationAuto(e: {
  /** L'adresse du rendez-vous, confirmée par l'API. */
  adresseReservation: string | null | undefined;
  /** L'adresse de la personne, telle que l'apporteur l'a déclarée. */
  adresseDeclaree: string | null | undefined;
  /** L'adresse de l'apporteur lui-même. */
  adresseApporteur: string | null | undefined;
}): DecisionValidationAuto {
  const reservation = normalisee(e.adresseReservation);
  if (!reservation) return { auto: false, raison: "adresse_illisible" };
  // L'apporteur ne se valide jamais lui-même : même professionnelle, même déclarée.
  if (reservation === normalisee(e.adresseApporteur))
    return { auto: false, raison: "adresse_apporteur" };
  const domaine = domaineDe(reservation);
  if (natureDuDomaine(domaine) !== "pro") return { auto: false, raison: "grand_public" };
  const declaree = normalisee(e.adresseDeclaree);
  if (!declaree) return { auto: false, raison: "domaine_inconnu" };
  if (reservation === declaree) return { auto: true, motif: "adresse_declaree" };
  if (domaineDe(declaree) === domaine) return { auto: true, motif: "meme_domaine" };
  return { auto: false, raison: "domaine_inconnu" };
}
