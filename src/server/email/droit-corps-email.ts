/**
 * Qui peut lire le CORPS d'un e-mail : avant son envoi (aperçu de la file) comme après
 * (journal « E-mails envoyés » et lecture plein écran). Module pur.
 *
 * La ligne du journal (objet, date, état) n'est pas concernée : seul le corps l'est.
 * Aucune règle propre ici : les listes et les prédicats sont ceux qui existent déjà.
 *   - e-mails gardés par les échanges (`echangesExigesPar`) : `peutVoirLesEchanges` ;
 *   - e-mails aux formateurs indépendants : super-administrateur seul (`refusGabaritFormateur`) ;
 *   - e-mails d'apporteur sur l'argent (relevé, commission) : l'acte `facturer`, celui qui
 *     ouvre leurs pièces (`peutOuvrirPieceJointe`).
 * Refus par défaut sur un rôle absent ou inconnu.
 */
import { peutVoirLesEchanges } from "@/features/dossier-client/roles-echanges";
import { estSuperAdmin, peutEngager } from "@/server/auth/habilitations";
import { refusGabaritFormateur } from "@/server/email/outbox-policy";
import { echangesExigesPar, NATURE_EMAIL_GARDE } from "@/server/qualiopi/emails/outbox-devis";

export const GABARITS_APPORTEUR_ARGENT: readonly string[] = [
  "apporteur-releve",
  "apporteur-releve-mensuel",
  "apporteur-virement-fait",
  "apporteur-prime-validee",
  "apporteur-commission-avoir-client",
  "apporteur-commission-suspension",
  "apporteur-non-commissionne",
  // Perte ou reprise d'une commission, avec les faits ; peut joindre l'avoir d'autofacture.
  "apporteur-manquement",
  // Porte le numéro de TVA de l'apporteur.
  "apporteur-regime-tva",
];

const ESPACE = "Accès, compte ou adresse de l'espace : ni relevé ni commission.";
const DOSSIER = "Dossier administratif : ni relevé ni commission.";
const PAGE = "Page publique de l'apporteur : ni relevé ni commission.";
const ECHANGE = "Invitation, échange et suite donnée : ni relevé ni commission.";
const AFFAIRE = "Suivi d'une entreprise ou d'une commande : hors relevé et commission.";
const CONTRAT = "Contrat, avenant ou résiliation : hors relevé et commission.";
const VIE = "Animation ou information générale : ni relevé ni commission.";

/** Les gabarits `apporteur-*` libres, chacun avec sa raison. Un nouveau nom doit être classé. */
export const GABARITS_APPORTEUR_LIBRES: Readonly<Record<string, string>> = {
  "apporteur-echange-confirme": ECHANGE,
  "apporteur-echange-rappel-j1": ECHANGE,
  "apporteur-echange-rappel": ECHANGE,
  "apporteur-demande-avis": VIE,
  "apporteur-accueil": VIE,
  "apporteur-challenge-annonce": VIE,
  "apporteur-declaration-accuse": ECHANGE,
  "apporteur-reservation-j10": ECHANGE,
  "apporteur-reservation-terminee": ECHANGE,
  "apporteur-invitation-appel": ECHANGE,
  "apporteur-invitation-relance": ECHANGE,
  "apporteur-apres-echange": ECHANGE,
  "apporteur-issue-absent": ECHANGE,
  "apporteur-issue-retenu": ECHANGE,
  "apporteur-issue-non-retenu": ECHANGE,
  "apporteur-dossier-lien": DOSSIER,
  "apporteur-dossier-a-completer": DOSSIER,
  "apporteur-pieces-a-renvoyer": DOSSIER,
  "apporteur-dossier-refuse": DOSSIER,
  "apporteur-dossier-a-verifier": DOSSIER,
  "apporteur-dossier-recu": DOSSIER,
  "apporteur-kbis-a-deposer": DOSSIER,
  "apporteur-resiliation-notifiee": CONTRAT,
  "apporteur-resiliation-effective": CONTRAT,
  "apporteur-compte-a-confirmer": ESPACE,
  "apporteur-compte-demande-bloquee": ESPACE,
  "apporteur-compte-change": ESPACE,
  "apporteur-compte-refuse": ESPACE,
  "apporteur-compte-expire": ESPACE,
  "apporteur-coordonnees-corrigees": ESPACE,
  "apporteur-email-a-confirmer": ESPACE,
  "apporteur-email-alerte-ancienne": ESPACE,
  "apporteur-email-deja-utilisee": ESPACE,
  "apporteur-email-change": ESPACE,
  "apporteur-email-demande-bloquee": ESPACE,
  "apporteur-photo-a-refaire": PAGE,
  "apporteur-page-precisions": PAGE,
  "apporteur-page-refusee": PAGE,
  "apporteur-page-en-ligne": PAGE,
  "apporteur-demande-via-page": PAGE,
  "apporteur-page-invitation": PAGE,
  "apporteur-contrat-signe": CONTRAT,
  "apporteur-presentation-recue": AFFAIRE,
  "apporteur-presentation-refusee": AFFAIRE,
  "apporteur-presentation-non-retenue": AFFAIRE,
  "apporteur-presentation-recue-rendez-vous": AFFAIRE,
  "apporteur-proposition-ecartee": AFFAIRE,
  "apporteur-vigilance": DOSSIER,
  "apporteur-commande-signee": AFFAIRE,
  "apporteur-commande-non-attribuee": AFFAIRE,
  "apporteur-attribution-confirmee": AFFAIRE,
  "apporteur-file-attente-premier-rang": ECHANGE,
  "apporteur-lien-espace": ESPACE,
  "apporteur-avenant-propose": CONTRAT,
  "apporteur-avenant-relance": CONTRAT,
  "apporteur-avenant-enregistre": CONTRAT,
  "apporteur-avenant-appel-enregistre": CONTRAT,
  "apporteur-examen-appel-non-retenu": ECHANGE,
  "apporteur-declaration-recue": ECHANGE,
};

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
  return (
    refusGabaritFormateur(template, estSuperAdmin(role)) ?? refusCorpsApporteur(template, role)
  );
}
