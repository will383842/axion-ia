/**
 * Famille 2027 de chaque nom d’envoi (lot E0, plan PLAN-CODE-EMAILS-PDF § 3.1).
 *
 * Module PUR (aucun import hors types) : il est lu par le WORKER, qui rend les e-mails.
 *
 * Source de vérité du classement : la table du plan § 1.2 (un fichier de gabarit = une famille,
 * maquettes `31-emails/maquettes/01..08`). Les 53 noms de `_formateur-independant.tsx` (F1 à F60)
 * portent tous le préfixe `formateur-` et vont à l’équipe ; les 6 gabarits `formateur-*` propres
 * (contrat, magic link…) y vont aussi : une seule règle de préfixe suffit, la table les cite quand
 * même pour que la partition soit lisible.
 *
 * Les 8 gabarits DORMANTS du catalogue d’aperçu ne sont pas cités en toutes lettres (les gardes
 * `gabarits-dormants.spec.ts` et `aucun-gabarit-orphelin.spec.ts` refusent qu’un code de production
 * nomme un gabarit en sommeil) : ils sont classés par MOTIF (`PAR_MOTIF`), la table ne nomme que les autres.
 *
 * ⛔ La liste des 216 noms n’est JAMAIS recopiée ailleurs : `familles-2027-partition.spec.ts` la
 * compare à `EMAIL_TEMPLATE_NAMES` (un nom nouveau sans famille rougit).
 *
 * Exception par nom : `demande-garde.tsx` est mixte (plan § 1.2, notes de classement). Ses 6 noms
 * `garde-collaborateur-*` vont vers un collaborateur (famille apporteurs, à laquelle le plan rattache
 * le fichier) ; ses 2 noms `garde-client-*` vont vers un CLIENT et suivent la famille transactionnel.
 */
import type { FamilleEmail2027 } from "./interrupteur";

/** Préfixe des e-mails aux formateurs (53 formateurs indépendants + 6 gabarits propres). */
export const PREFIXE_FORMATEUR = "formateur-";

export const FAMILLE_PAR_NOM: Readonly<Record<string, FamilleEmail2027>> = {
  // transactionnel : 19 noms
  "audit-confirmed": "transactionnel",
  "implementation-confirmed": "transactionnel",
  "contact-confirmed": "transactionnel",
  "gdpr-export-link": "transactionnel",
  "rgpd-demande-recue": "transactionnel",
  "podcast-demande-recue": "transactionnel",
  "chatbot-demande-transmise": "transactionnel",
  "avis-recu": "transactionnel",
  "reclamation-accuse": "transactionnel",
  "reclamation-reponse": "transactionnel",
  "quote-request-received": "transactionnel",
  "submission-reply": "transactionnel",
  "email-manuel": "transactionnel",
  "ressources-magic-link": "transactionnel",
  "garde-client-temoin": "transactionnel",
  "garde-client-message": "transactionnel",
  "entreprise-demande-page-relance": "transactionnel",
  "avis-refuse": "transactionnel",
  "avis-publie": "transactionnel",
  // rendez-vous : 15 noms
  "rappel-confirme": "rendez-vous",
  "appel-confirme": "rendez-vous",
  "appel-rappel-j1": "rendez-vous",
  "appel-rappel": "rendez-vous",
  "rdv-salon-confirme": "rendez-vous",
  "rdv-salon-rappel-j2": "rendez-vous",
  "rdv-salon-rappel-j1": "rendez-vous",
  "rencontre-invitation": "rendez-vous",
  "visio-email-suivi": "rendez-vous",
  // Adressé aux clients, au sujet de leurs visioconférences.
  "preavis-sous-traitants": "rendez-vous",
  "questionnaire-avant-audit": "rendez-vous",
  "questionnaire-relance-equipe": "rendez-vous",
  "questionnaire-cadrage-recu": "rendez-vous",
  // formation : 19 noms
  "qualiopi-convocation": "formation",
  "qualiopi-rappel-j7": "formation",
  "qualiopi-rappel-j1": "formation",
  "qualiopi-satisfaction-j1": "formation",
  "qualiopi-suivi-j30": "formation",
  "qualiopi-positionnement": "formation",
  "qualiopi-questionnaire-relance": "formation",
  "qualiopi-enquete-entreprise": "formation",
  "qualiopi-liste-stagiaires": "formation",
  "qualiopi-adaptation-stagiaire": "formation",
  "qualiopi-attestation-disponible": "formation",
  "qualiopi-portail-acces": "formation",
  "qualiopi-emargement-lien": "formation",
  "qualiopi-presence-confirmation": "formation",
  "qualiopi-presence-entreprise": "formation",
  "session-changement-stagiaire": "formation",
  "session-changement-entreprise": "formation",
  "documents-nouvelle-version": "formation",
  "recueil-besoin": "formation",
  // facturation : 11 noms
  "qualiopi-relance-impayee": "facturation",
  "devis-envoi": "facturation",
  "devis-commande-confirmation": "facturation",
  "devis-code-signature": "facturation",
  "relance-devis-client": "facturation",
  "convention-envoi": "facturation",
  "piece-exemplaire-signe": "facturation",
  "facture-envoi": "facturation",
  "autofacture-transmission": "facturation",
  // apporteurs : 74 noms
  "apporteur-echange-confirme": "apporteurs",
  "apporteur-echange-rappel-j1": "apporteurs",
  "apporteur-echange-rappel": "apporteurs",
  "candidature-commercial-confirmee": "apporteurs",
  "lead-apporteur-recu": "apporteurs",
  "lead-apporteur-relance": "apporteurs",
  "apporteur-invitation-appel": "apporteurs",
  "apporteur-apres-echange": "apporteurs",
  "apporteur-issue-absent": "apporteurs",
  "apporteur-issue-retenu": "apporteurs",
  "apporteur-issue-non-retenu": "apporteurs",
  "apporteur-dossier-lien": "apporteurs",
  "apporteur-kbis-a-deposer": "apporteurs",
  "apporteur-dossier-a-completer": "apporteurs",
  "apporteur-pieces-a-renvoyer": "apporteurs",
  "apporteur-dossier-refuse": "apporteurs",
  "apporteur-dossier-a-verifier": "apporteurs",
  "apporteur-dossier-recu": "apporteurs",
  "apporteur-non-commissionne": "apporteurs",
  "apporteur-commission-suspension": "apporteurs",
  "apporteur-regime-tva": "apporteurs",
  "apporteur-commission-avoir-client": "apporteurs",
  "apporteur-manquement": "apporteurs",
  "apporteur-resiliation-notifiee": "apporteurs",
  "apporteur-resiliation-effective": "apporteurs",
  "apporteur-compte-a-confirmer": "apporteurs",
  "apporteur-compte-demande-bloquee": "apporteurs",
  "apporteur-compte-change": "apporteurs",
  "apporteur-compte-refuse": "apporteurs",
  "apporteur-compte-expire": "apporteurs",
  "apporteur-coordonnees-corrigees": "apporteurs",
  "apporteur-email-a-confirmer": "apporteurs",
  "apporteur-email-alerte-ancienne": "apporteurs",
  "apporteur-email-deja-utilisee": "apporteurs",
  "apporteur-email-change": "apporteurs",
  "apporteur-email-demande-bloquee": "apporteurs",
  "apporteur-page-invitation": "apporteurs",
  "apporteur-photo-a-refaire": "apporteurs",
  "apporteur-page-precisions": "apporteurs",
  "apporteur-page-refusee": "apporteurs",
  "apporteur-page-en-ligne": "apporteurs",
  "apporteur-demande-via-page": "apporteurs",
  "garde-collaborateur-arrivee": "apporteurs",
  "garde-collaborateur-rappel": "apporteurs",
  "garde-collaborateur-reprise": "apporteurs",
  "garde-collaborateur-creneau": "apporteurs",
  "garde-collaborateur-derogation": "apporteurs",
  "garde-collaborateur-annulee": "apporteurs",
  "equipe-questionnaire-invitation": "apporteurs",
  "equipe-page-en-ligne": "apporteurs",
  "apporteur-contrat-signe": "apporteurs",
  "apporteur-presentation-recue": "apporteurs",
  "apporteur-presentation-refusee": "apporteurs",
  "apporteur-presentation-non-retenue": "apporteurs",
  "apporteur-examen-appel-non-retenu": "apporteurs",
  "apporteur-presentation-recue-rendez-vous": "apporteurs",
  "apporteur-proposition-ecartee": "apporteurs",
  "entreprise-prise-de-contact-apporteur": "apporteurs",
  "apporteur-vigilance": "apporteurs",
  "apporteur-commande-non-attribuee": "apporteurs",
  "apporteur-commande-signee": "apporteurs",
  "apporteur-attribution-confirmee": "apporteurs",
  "apporteur-releve": "apporteurs",
  "apporteur-releve-mensuel": "apporteurs",
  "apporteur-file-attente-premier-rang": "apporteurs",
  "apporteur-virement-fait": "apporteurs",
  "apporteur-prime-validee": "apporteurs",
  "apporteur-avenant-propose": "apporteurs",
  "apporteur-avenant-relance": "apporteurs",
  "apporteur-avenant-enregistre": "apporteurs",
  "apporteur-avenant-appel-enregistre": "apporteurs",
  "apporteur-lien-espace": "apporteurs",
  "apporteur-declaration-accuse": "apporteurs",
  "apporteur-reservation-j10": "apporteurs",
  "apporteur-reservation-terminee": "apporteurs",
  "apporteur-demande-avis": "apporteurs",
  "apporteur-accueil": "apporteurs",
  // equipe : 12 noms
  "candidature-recue": "equipe",
  "candidature-reponse": "equipe",
  "candidature-entretien-rappel": "equipe",
  "qualiopi-adaptation-formateur": "equipe",
  "formateur-magic-link": "equipe",
  "formateur-mission-proposee": "equipe",
  "formateur-convocation-j7": "equipe",
  "formateur-rappel-j1": "equipe",
  "formateur-contresignature": "equipe",
  "formateur-contrat-travail": "equipe",
  "vivier-information": "equipe",
  // alertes : 7 noms
  "qualiopi-alerte-interne": "alertes",
  "candidature-commercial-recap": "alertes",
  "devis-signe-a-contresigner": "alertes",
  "alerte-demande-client": "alertes",
  "recap-demandes-clients": "alertes",
  "questionnaire-reponses-recues": "alertes",
  "apporteur-declaration-recue": "alertes",
  // informatif : 3 noms
  "guide-ia-envoi": "informatif",
  "roi-report": "informatif",
  "avis-demande-client": "informatif",
};

/**
 * Classement par motif, consulté APRÈS la table : les noms dormants (voir l’en-tête) et le préfixe
 * `apporteur-` (tout `apporteur-*` hors la table est un message adressé à un apporteur).
 */
const PAR_MOTIF: ReadonlyArray<readonly [RegExp, FamilleEmail2027]> = [
  [/^(payment|cancellation-confirmed|force-majeure)-/, "facturation"],
  [/^rgpd-effacement-/, "transactionnel"],
  [/^newsletter-/, "informatif"],
  // Espace client entreprise (ADR 0086, lot L3) : sans émetteur avant le lot L4.
  [/^espace-client-/, "transactionnel"],
  [/^apporteur-/, "apporteurs"],
  // Gabarits qu'une garde interdit de nommer en toutes lettres hors de leurs fichiers (envoi unique,
  // sollicitation soumise à l'opposition, financement par un tiers en sommeil) : classés par motif,
  // jamais par nom. (`apporteur-…` ci-dessus couvre déjà l'annonce de challenge.)
  [/^questionnaire-avant-audit-(relance|confirmation)$/, "rendez-vous"],
  [/^facture-pieces-remboursement-/, "facturation"],
  [/^opco-suivi-/, "facturation"],
  // Règle « appel réel » (lot S3, `demande-appel-noms.ts`, dormants) : C2 s'adresse au client, comme
  // `garde-client-*` ; A1 à A10 aux apporteurs, comme `garde-collaborateur-*`.
  [/^demande-appel-client-/, "transactionnel"],
  [/^demande-appel-/, "apporteurs"],
];

/**
 * Famille 2027 d’un nom d’envoi, ou `null` si le nom est inconnu (un nom émis par une application
 * plus récente que le worker : il garde alors l’ancien châssis).
 */
export function famille2027(nom: string): FamilleEmail2027 | null {
  if (Object.prototype.hasOwnProperty.call(FAMILLE_PAR_NOM, nom))
    return FAMILLE_PAR_NOM[nom] ?? null;
  for (const [motif, famille] of PAR_MOTIF) if (motif.test(nom)) return famille;
  if (nom.startsWith(PREFIXE_FORMATEUR)) return "equipe";
  return null;
}

/** Les noms de la table, groupés par famille (lecture seule, pour les planches et les tests). */
export function nomsDeLaFamille(famille: FamilleEmail2027): string[] {
  return Object.entries(FAMILLE_PAR_NOM)
    .filter(([, f]) => f === famille)
    .map(([n]) => n);
}
