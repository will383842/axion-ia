/**
 * Qui peut lire le CORPS d'un e-mail : avant son envoi (aperçu de la file) comme après
 * (journal « E-mails envoyés » et lecture plein écran). Module pur.
 *
 * La ligne du journal (objet, date, état) n'est pas concernée : seul le corps l'est.
 * Aucune règle propre ici : les listes et les prédicats sont ceux qui existent déjà.
 *   - e-mails gardés par les échanges (`echangesExigesPar`) : `peutVoirLesEchanges` ;
 *   - e-mails d'apporteur sur l'argent (relevé, commission) : l'acte `facturer`, celui qui
 *     ouvre leurs pièces (`peutOuvrirPieceJointe`).
 * Refus par défaut sur un rôle absent ou inconnu.
 */
import { peutVoirLesEchanges } from "@/features/dossier-client/roles-echanges";
import { peutEngager } from "@/server/auth/habilitations";
import { echangesExigesPar, NATURE_EMAIL_GARDE } from "@/server/qualiopi/emails/outbox-devis";

export const GABARITS_APPORTEUR_ARGENT: readonly string[] = [
  "apporteur-releve",
  "apporteur-releve-mensuel",
  "apporteur-virement-fait",
  "apporteur-commission-avoir-client",
  "apporteur-commission-suspension",
  "apporteur-non-commissionne",
];

/** Refus propre aux e-mails d'apporteur sur l'argent ; `null` = autorisé ou non concerné. */
export function refusCorpsApporteur(
  template: string,
  role: string | null | undefined,
): string | null {
  if (!GABARITS_APPORTEUR_ARGENT.includes(template) || peutEngager(role, "facturer")) return null;
  return "Le contenu d'un e-mail sur les commissions d'un apporteur est réservé à la direction (administrateurs).";
}

/** Phrase de refus à afficher à la place du corps ; `null` si le rôle peut le lire. */
export function refusCorpsEmail(
  template: string,
  payload: unknown,
  role: string | null | undefined,
): string | null {
  const exige = echangesExigesPar(template, payload);
  if (exige !== null && !peutVoirLesEchanges(role)) {
    return `Le contenu d'un e-mail ${NATURE_EMAIL_GARDE[exige]} est réservé à la direction (administrateurs).`;
  }
  return refusCorpsApporteur(template, role);
}
