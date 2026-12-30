/**
 * Les e-mails qu'un réglage de la console peut retenir, en PLUS des deux listes de
 * `outbox-policy.ts` (page « E-mails à valider »).
 *
 * Être réglable ne change rien tant qu'aucun réglage n'est enregistré : ces noms ne sont ajoutés
 * à aucune liste de la politique, leur mode par défaut reste « automatique ».
 *
 * Tout gabarit est soit dans une des deux listes, soit dans `TEMPLATES_AJOUTES`, soit dans
 * `TEMPLATES_EXCLUS` avec sa raison (`templates-reglables.spec.ts`). Avant d'ajouter un nom :
 * son émetteur ne doit ni prendre la retenue pour un échec, ni remettre en corbeille un envoi
 * déjà retenu (la corbeille ne dédoublonne pas).
 *
 * Module pur, importé par la console.
 */

import { NOMS_GABARITS_DORMANTS } from "@/lib/email/gabarits-dormants";
import { NOMS_ESPACE_CLIENT } from "@/lib/email/templates/espace-client-noms";
import {
  EMAILS_A_VALIDER_PAR_DEFAUT,
  EMAILS_AUTOMATIQUES_PAR_DEFAUT,
  libelleTemplateEmail,
} from "@/server/email/outbox-policy";

export const TEMPLATES_AJOUTES: readonly string[] = [
  "chatbot-demande-transmise",
  "podcast-demande-recue",
  "avis-recu",
  "roi-report",
];

/**
 * Noms présents dans les listes de la politique mais retirés du menu des règles. Une règle déjà
 * enregistrée pour l'un d'eux reste affichée et peut être retirée.
 */
export const TEMPLATES_RETIRES_DU_MENU: readonly string[] = [
  // Part toujours à la validation de son aperçu : aucune règle ne le gare.
  "email-manuel",
  // Code valable 10 minutes : retenu, il expirerait dans la corbeille.
  "devis-code-signature",
  // Lien de confirmation valable 24 h : retenu, il risquerait d'expirer avant d'être relu.
  "apporteur-email-a-confirmer",
  // Lien d'accès à l'espace client : retenu, il expirerait et resterait en clair dans la corbeille.
  ...NOMS_ESPACE_CLIENT,
];

/** La liste du menu « Nature d'email » de la console. */
export const TEMPLATES_REGLABLES: readonly string[] = [
  ...EMAILS_A_VALIDER_PAR_DEFAUT,
  ...EMAILS_AUTOMATIQUES_PAR_DEFAUT,
  ...TEMPLATES_AJOUTES,
].filter((t) => !TEMPLATES_RETIRES_DU_MENU.includes(t));

const LIBELLES_AJOUTES: Readonly<Record<string, string>> = {
  "audit-confirmed": "Accusé : demande d'audit reçue",
  "implementation-confirmed": "Accusé : demande de mise en place reçue",
  "quote-request-received": "Accusé : demande de devis reçue",
  "candidature-commercial-confirmee": "Accusé : dossier d'apporteur reçu",
  "chatbot-demande-transmise": "Accusé : demande transmise depuis l'assistant du site",
  "podcast-demande-recue": "Accusé : demande de podcast reçue",
  "avis-recu": "Accusé : avis reçu",
  "roi-report": "Simulateur de gains : envoi du rapport demandé",
};

/** Libellé d'un gabarit à l'écran : ceux de la politique, complétés des ajouts. */
export function libelleEmailReglable(template: string): string {
  return LIBELLES_AJOUTES[template] ?? libelleTemplateEmail(template);
}

export interface GroupeExclu {
  readonly raison: string;
  readonly gabarits: readonly string[];
}

/**
 * Les noms sont écrits un à un : un gabarit nouveau n'entre dans aucun groupe par défaut.
 * Entre accents graves : les noms qu'aucun code ne doit citer entre guillemets (gardes des
 * gabarits dormants, `aucun-gabarit-orphelin.spec.ts`) ; cette liste n'est pas un émetteur.
 */
export const TEMPLATES_EXCLUS: readonly GroupeExclu[] = [
  {
    raison: "connexion, code, lien à jeton, signature ou sécurité du compte",
    gabarits: [
      `newsletter-confirm-optin`,
      "formateur-magic-link",
      "ressources-magic-link",
      "apporteur-compte-a-confirmer",
      "apporteur-compte-demande-bloquee",
      "apporteur-compte-change",
      "apporteur-compte-refuse",
      "apporteur-compte-expire",
      "apporteur-coordonnees-corrigees",
      "equipe-questionnaire-invitation",
      "apporteur-lien-espace",
      "formateur-lien-espace",
      "formateur-code-signature",
      "formateur-iban-changement",
      "formateur-iban-valide",
      "formateur-email-modifie",
      // Porte le lien « Supprimer ma candidature » (et parfois le lien de dépôt) : retenu, il
      // resterait en clair dans la corbeille.
      "candidature-recue",
    ],
  },
  {
    raison: "droits RGPD, opposition, retrait ou réclamation : le délai est dû à la personne",
    gabarits: [
      "gdpr-export-link",
      "rgpd-demande-recue",
      "reclamation-accuse",
      "equipe-page-en-ligne",
      "vivier-information",
    ],
  },
  {
    raison: "gabarit dormant : aucun circuit ne l'émet",
    gabarits: NOMS_GABARITS_DORMANTS,
  },
  {
    raison: "écrit et envoyé à la main : pas un envoi automatique",
    gabarits: ["submission-reply", "candidature-reponse"],
  },
  {
    raison:
      "déjà toujours retenu en validation par son émetteur : un réglage « automatique » serait sans effet",
    gabarits: [
      "reclamation-reponse",
      "devis-commande-confirmation",
      "preavis-sous-traitants",
      "rencontre-invitation",
      "visio-email-suivi",
    ],
  },
  {
    raison: "alerte interne : retenue, personne n'est prévenu",
    gabarits: ["candidature-commercial-recap", "formateur-dossier-a-verifier"],
  },
  {
    raison: "rendez-vous ou échange : retenu, la personne peut le manquer",
    gabarits: [
      "rappel-confirme",
      "appel-confirme",
      "appel-rappel-j1",
      "apporteur-echange-confirme",
      "apporteur-echange-rappel-j1",
      "apporteur-echange-rappel",
      "rdv-salon-confirme",
      "rdv-salon-rappel-j2",
      "rdv-salon-rappel-j1",
      "candidature-entretien-rappel",
      "formateur-convocation-j7",
      "formateur-rappel-j1",
      // Porte le bouton « Réserver votre échange de 15 minutes ».
      "candidature-commercial-confirmee",
      "apporteur-invitation-appel",
      `apporteur-invitation-relance`,
      "apporteur-apres-echange",
      "apporteur-issue-absent",
      "apporteur-issue-retenu",
      "apporteur-issue-non-retenu",
      "formateur-invitation-echange",
      "formateur-invitation-relance",
      "formateur-invitation-rattrapage",
      "formateur-echange-confirme",
      "formateur-echange-rappel",
      "formateur-issue-retenu",
      "formateur-issue-non-retenu",
      "formateur-issue-absent",
    ],
  },
  {
    raison:
      "heure limite ou délai à tenir : retenu, la personne peut perdre une offre, une mission, un droit ou un financement",
    gabarits: [
      "formateur-mission-proposee",
      "autofacture-transmission",
      "garde-collaborateur-arrivee",
      "garde-collaborateur-rappel",
      "garde-collaborateur-reprise",
      "garde-collaborateur-creneau",
      "garde-collaborateur-derogation",
      "garde-collaborateur-annulee",
      `garde-client-temoin`,
      `garde-client-message`,
      "demande-appel-offre",
      "demande-appel-rappel-offre",
      "demande-appel-coordonnees",
      "demande-appel-rappeler",
      "demande-appel-delai-fini",
      "demande-appel-reservee",
      "demande-appel-reponse",
      "demande-appel-attribuee",
      "demande-appel-question-declaration",
      "demande-appel-decision-declaration",
      "demande-appel-client-essai",
      "apporteur-demande-avis",
      "apporteur-accueil",
      "avis-demande-client",
      "opco-suivi-entreprise",
    ],
  },
  {
    raison:
      "programmé à une heure choisie (délai de file) : une validation le ferait partir aussitôt",
    gabarits: ["lead-apporteur-recu", "lead-apporteur-relance"],
  },
  {
    raison: "envoi automatique décidé par le fondateur, à ne pas garer",
    gabarits: ["qualiopi-relance-impayee", "avis-refuse", "avis-publie"],
  },
  {
    raison:
      "l'appelant prend une retenue pour un échec, ou pourrait remettre en corbeille le même e-mail",
    gabarits: [
      "guide-ia-envoi",
      "contact-confirmed",
      // Accusé différé (pièces jointes) : une retenue y est prise pour un échec.
      "audit-confirmed",
      // Même chemin que ci-dessus : retenue prise pour un échec.
      "implementation-confirmed",
      // Même chemin que ci-dessus : retenue prise pour un échec.
      "quote-request-received",
      "documents-nouvelle-version",
      "formateur-contrat-travail",
      "questionnaire-avant-audit",
    ],
  },
  {
    raison:
      "relance d'entreprise : les motifs d'arrêt (rendez-vous pris, demande close) ne sont pas revus à la validation",
    gabarits: ["entreprise-demande-page-relance"],
  },
  {
    raison:
      "circuit apporteurs (contrat, argent, page) : dédoublonnage par le journal des envois, qu'un e-mail retenu n'écrit pas",
    gabarits: [
      "apporteur-dossier-lien",
      "apporteur-kbis-a-deposer",
      "apporteur-dossier-a-completer",
      "apporteur-pieces-a-renvoyer",
      "apporteur-dossier-refuse",
      "apporteur-dossier-recu",
      "apporteur-non-commissionne",
      "apporteur-commission-suspension",
      "apporteur-regime-tva",
      "apporteur-commission-avoir-client",
      "apporteur-manquement",
      "apporteur-resiliation-notifiee",
      "apporteur-resiliation-effective",
      "apporteur-page-invitation",
      "apporteur-photo-a-refaire",
      "apporteur-page-precisions",
      "apporteur-page-refusee",
      "apporteur-page-en-ligne",
      "apporteur-demande-via-page",
      "apporteur-contrat-signe",
      "apporteur-presentation-recue",
      "apporteur-presentation-refusee",
      "apporteur-presentation-non-retenue",
      "apporteur-examen-appel-non-retenu",
      "apporteur-presentation-recue-rendez-vous",
      "apporteur-proposition-ecartee",
      "entreprise-prise-de-contact-apporteur",
      "apporteur-commande-non-attribuee",
      "apporteur-commande-signee",
      "apporteur-attribution-confirmee",
      "apporteur-releve",
      "apporteur-releve-mensuel",
      "apporteur-file-attente-premier-rang",
      "apporteur-virement-fait",
      "apporteur-prime-validee",
      "apporteur-avenant-propose",
      "apporteur-avenant-relance",
      "apporteur-avenant-enregistre",
      "apporteur-avenant-appel-enregistre",
      "apporteur-challenge-annonce",
      "apporteur-declaration-accuse",
      "apporteur-reservation-j10",
      "apporteur-reservation-terminee",
    ],
  },
  {
    raison:
      "circuit des formateurs indépendants : textes validés à part, réglage réservé au super-administrateur, non vérifié pour la retenue",
    gabarits: [
      "formateur-dossier-lien",
      "formateur-dossier-relance",
      "formateur-dossier-recu",
      "formateur-dossier-a-completer",
      "formateur-dossier-refuse",
      "formateur-statut-non-ouvert",
      "formateur-contrat-a-signer",
      "formateur-contrat-relance",
      "formateur-espace-ouvert",
      "formateur-nda-a-transmettre",
      "formateur-presentation-methode",
      "formateur-contrat-nouvelle-version",
      "formateur-proposition-close",
      "formateur-accord-enregistre",
      "formateur-lettre-a-signer",
      "formateur-lettre-relance",
      "formateur-lettre-copie-signature",
      "formateur-lettre-rectifiee",
      "formateur-mission-retiree",
      "formateur-formation-annulee",
      "formateur-mission-en-attente",
      "formateur-feuilles-manquantes",
      "formateur-desistement-recu",
      "formateur-releve-connexion",
      "formateur-bilan-fin-formation",
      "formateur-virement-fait",
      "formateur-virement-en-attente",
      "formateur-facture-rectifiee",
      "formateur-trop-percu",
      "formateur-facture-deposee",
      "formateur-desaccord-recu",
      "formateur-desaccord-non-retenu",
      "formateur-vigilance",
      "formateur-piece-a-renouveler",
      "formateur-piece-deposee",
      "formateur-fin-autofacturation",
      "formateur-fin-collaboration",
      "formateur-avertissement",
      "formateur-dossier-a-jour",
    ],
  },
];
