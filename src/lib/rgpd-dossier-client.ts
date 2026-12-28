/**
 * EXPORT ART. 15 DU DOSSIER CLIENT (chantier visio, 2026-09-29 ; ADR 0056 §6,
 * plan §3.15).
 *
 * Appelé par `src/app/api/gdpr-export/route.ts`. Rend à une personne, par son
 * adresse (et toutes les autres adresses connues de la même fiche personne),
 * ce que le dossier client détient SUR ELLE — et rien de ce qu'il détient sur
 * les autres :
 *
 *   · sa fiche (`client_contacts`) et ses adresses ;
 *   · ses rôles dans les projets, ses participations (date, titre) ;
 *   · SES paroles : les segments de SA voix, quand Will a validé la
 *     correspondance de voix (sinon on ne sait pas qui parle) ;
 *   · les faits dont elle est le SUJET : l'énoncé SEUL, jamais la citation —
 *     la citation est la phrase d'un tiers (« c'est la DAF qui décide ») ;
 *   · les faits qu'ELLE a dits : énoncé et citation (ses propres mots) —
 *     seulement quand le LOCUTEUR est validé (participation dont Will a
 *     validé la voix, ou `contactLocuteurId` posé) et que le fait n'est ni
 *     rejeté ni remplacé : un fait rejeté pour `rectification` est souvent
 *     un fait mal attribué, et sa citation serait la phrase d'un tiers ;
 *   · les preuves d'accord des rencontres auxquelles elle a participé
 *     (type, date, version du texte annoncé) ;
 *   · les questions qu'on lui a adressées et ses réponses ;
 *   · les e-mails de suivi qui lui ont été préparés (le message lui-même est
 *     rendu avec `email_outbox` / `email_logs`) ;
 *   · les e-mails écrits à la main qui lui sont adressés (fiche F1b) : dates, statut, objet, texte
 *     (ou texte source d'un brouillon), nom, format et taille des pièces jointes — retrouvés par
 *     l'empreinte de l'une de ses adresses OU par une de ses fiches personne ; jamais l'adresse
 *     d'un tiers.
 *
 * Tout texte issu d'une conversation est déchiffré par `chiffrer-parole`, qui
 * LÈVE plutôt que de rendre du chiffré ou un texte de remplacement. Une
 * lecture impossible est DITE dans l'export (`avertissements`), jamais tue.
 */

import {
  envoisDuDirigeant,
  questionnairesDuDirigeant,
} from "@/features/questionnaire-preaudit/portee-rgpd";
import { dechiffrerParole, dechiffrerParoleOuNull } from "@/lib/chiffrer-parole";
import { prisma } from "@/lib/prisma";
import { lireExtraitChiffre } from "@/features/admin-emails/zoho-envoyes/extrait";
import { hashEmailForLookup } from "@/lib/security/email-hash";

/**
 * Ce que l'export libre-service du dossier client ne rend PAS, et pourquoi.
 * La garde `tests/unit/ci/les-tables-du-dossier-client-suivent-la-personne.spec.ts`
 * accepte un modèle `rgpd: dossier-client` soit parce que ce module le lit,
 * soit parce qu'il figure ici avec son motif.
 */
export const EXCLUSIONS_EXPORT_DOSSIER: ReadonlyArray<{
  readonly modele: string;
  readonly motif: string;
}> = [
  {
    modele: "EmpreinteInterdite",
    motif:
      "empreintes techniques (adresse ou fiche, jamais en clair) qui empêchent de vous écrire à nouveau après un effacement ; aucune donnée lisible à restituer.",
  },
  {
    modele: "TeamMember",
    motif:
      "votre fiche « Équipe » : exportée par la route `gdpr-export` (rubrique `fichesEquipe`), sans le chemin de la photo, le jeton ni les empreintes.",
  },
  {
    modele: "TeamMemberPhoto",
    motif:
      "historique des photos d'un apporteur (états, motifs, dates, verdict de l'examen automatique) : exporté par la route `gdpr-export` avec la fiche (`photosEquipe`), sans les octets, le chemin de l'original ni le jeton.",
  },
  {
    modele: "TeamPagePost",
    motif: "état et lien public des trois posts d'une page, exportés avec la fiche `TeamMember`.",
  },
  {
    modele: "TeamMemberTexte",
    motif: "textes de la page publique d'un collaborateur, exportés avec sa fiche `TeamMember`.",
  },
  {
    modele: "TeamPageExamen",
    motif:
      "avis de relecture de la page publique d'un collaborateur, exportés avec sa fiche `TeamMember`.",
  },
  {
    modele: "TeamQuestionnaireInvite",
    motif:
      "vos invitations au questionnaire de page : exportées par la route `gdpr-export` (rubrique `invitationsQuestionnaire`), dates et état, sans le lien ni les empreintes.",
  },
  {
    modele: "TeamQuestionnaireSubmission",
    motif:
      "vos réponses au questionnaire de page : exportées par la route `gdpr-export` avec votre fiche (rubrique `fichesEquipe`), sans le chemin de la photo, les empreintes techniques ni la note de relecture.",
  },
  {
    modele: "ApporteurChangementIban",
    motif:
      "vos demandes de changement de compte bancaire déposées depuis votre espace d'apporteur : leur date, leur état et les quatre derniers caractères du compte demandé vous sont rendus sur demande écrite sous un mois (contact@axion-ia.com) ; l'IBAN d'une demande refusée ou contestée n'est pas rendu, car il peut être celui d'un tiers.",
  },
  {
    modele: "ApporteurChangementIbanRib",
    motif:
      "le RIB joint à une demande de changement de compte : il peut porter les coordonnées d'un tiers ; sa copie vous est rendue sur demande écrite sous un mois (contact@axion-ia.com), tiers occultés.",
  },
  {
    modele: "ApporteurChangementEmail",
    motif:
      "vos changements d'adresse e-mail (date, origine, état, adresses masquées et appareil utilisé) : ils sont exportés avec votre dossier d'apporteur (`reseauApporteurs.apporteur.changementsEmail`), adresses masquées ; les adresses en clair ne sont pas rendues car elles peuvent être celles d'un tiers (copie sur demande écrite sous un mois, contact@axion-ia.com).",
  },
  {
    modele: "TeamMemberSuivi",
    motif:
      "votre suivi des demandes reçues par votre page (geste, choix, note, rappel prévu, SIRET) : table créée vide, aucun écran ne l'alimente encore ; son export (art. 15) est livré avec l'écran de suivi (lot suivant).",
  },
  {
    modele: "ApporteurIndisponibilite",
    motif:
      "vos jours d'absence déclarés (dates de début et de fin seulement) : rendus dans l'export de votre dossier de collaborateur (rubrique « absences »), annulations comprises.",
  },
  {
    modele: "ApporteurIbanHistorique",
    motif:
      "l'historique de vos comptes bancaires successifs : les comptes validés vous sont rendus sur demande écrite sous un mois (contact@axion-ia.com).",
  },
  {
    modele: "ApporteurVirementCompte",
    motif:
      "le compte (empreinte et quatre derniers caractères, jamais l'IBAN) sur lequel chaque virement vous a été déclaré, par autofacture : rendu sur demande écrite sous un mois (contact@axion-ia.com).",
  },
  {
    modele: "ConsoleCommande",
    motif:
      "la copie, transmise à notre console des automatisations, de ce que vous avez choisi en " +
      "signant votre devis : votre choix et votre signature figurent déjà dans le devis signé " +
      "et son exemplaire, qui vous ont été remis.",
  },
  {
    modele: "QuestionnaireAvantAuditBrouillon",
    motif:
      "votre brouillon en cours du questionnaire avant audit : il vous est rendu par votre propre " +
      "lien tant que vous remplissez, et il est supprimé dès l'envoi de vos réponses.",
  },
  {
    modele: "QuestionnaireAvantAudit",
    motif:
      "la copie du questionnaire préparée pour vous : l'adresse d'envoi et vos réponses sont " +
      "rendues ci-dessus.",
  },
  {
    modele: "QuestionnaireAvantAuditOuverture",
    motif:
      "les ouvertures du lien du questionnaire avant audit : des dates, un nombre et l'étape " +
      "atteinte, sans adresse IP, sans navigateur et sans contenu, rattachés au questionnaire.",
  },
  {
    modele: "QuestionnaireAvantAuditSuivi",
    motif:
      "le suivi des e-mails du questionnaire avant audit (relances demandées, date de l'audit) : " +
      "des dates et des statuts, sans contenu ni adresse.",
  },
  {
    modele: "QuestionnaireAvantAuditCourrier",
    motif:
      "le journal des e-mails de suivi du questionnaire avant audit (relances, confirmations) : " +
      "des dates et des statuts, sans contenu ni adresse.",
  },
  {
    modele: "CompteRendu",
    motif:
      "un compte rendu d'échange professionnel rapporte aussi les propos d'autres personnes : " +
      "réponse manuelle sous un mois, tiers occultés (contact@axion-ia.com). Vos paroles et " +
      "les faits qui vous concernent sont, eux, rendus ci-dessus.",
  },
  {
    // RGPD-03 (vérification finale du 30/09) : la transcription n'est rendue
    // que pour une voix que Williams a rattachée à la personne (`voixValideeLe`).
    modele: "TranscriptionSegment",
    motif:
      "la transcription d'une voix pas encore attribuée (Williams n'a pas encore confirmé " +
      "qu'elle est la vôtre) n'est pas rendue automatiquement : elle peut être celle d'une " +
      "autre personne. Elle est conservée ; réponse manuelle " +
      "sous un mois, après vérification de la voix (contact@axion-ia.com).",
  },
  {
    modele: "PreRemplissage",
    motif:
      "trace interne des cases pré-remplies ; les valeurs viennent des faits déjà " +
      "rendus ci-dessus, sauf le corps d'un e-mail de suivi, qui vous est rendu tel qu'il a " +
      "été envoyé avec vos e-mails.",
  },
  {
    // ADR 0063 — documents d'un projet d'entreprise : aucune colonne ne les
    // rattache à une personne ; les rendre exigerait de lire chaque pièce.
    modele: "DocumentProjet",
    motif:
      "les documents d'un projet (e-mails envoyés, propositions, comptes rendus, notes " +
      "internes) concernent l'entreprise et peuvent citer d'autres personnes : réponse " +
      "manuelle sous un mois, tiers occultés (contact@axion-ia.com).",
  },
  {
    // 2026-10-29 (lot A1) — les notes d'une fiche n'ont AUCUNE colonne qui les rattache à une
    // personne (elles appartiennent à la fiche d'entreprise) et leur texte, chiffré, peut citer
    // d'autres personnes. Règle EXISTANTE la plus proche : celle de `DocumentProjet` et de
    // `CompteRendu` ci-dessus (écrits de la fiche, tiers possibles) — exclusion déclarée, réponse
    // manuelle sous un mois. Aucune note n'est lue ici, donc aucun déchiffrement ni clair en journal.
    modele: "ClientNote",
    motif:
      "les notes internes de la fiche d'entreprise concernent l'entreprise et peuvent citer " +
      "d'autres personnes : réponse manuelle sous un mois, tiers occultés (contact@axion-ia.com).",
  },
  {
    modele: "ClientProfil",
    motif:
      "responsable interne et archivage de la fiche d'entreprise : donnée de la fiche, aucune " +
      "donnée vous concernant.",
  },
  {
    modele: "ClientEtiquette",
    motif:
      "étiquettes de classement de la fiche d'entreprise : donnée de la fiche, aucune donnée " +
      "vous concernant.",
  },
  {
    modele: "DocumentProjetContenu",
    motif: "le contenu des fichiers des documents de projet ci-dessus (même réponse manuelle).",
  },
  {
    // Candidatures, lot L3 (2026-10-08) : lues par `candidature-rgpd.ts`.
    modele: "JobApplicationInboundReply",
    motif:
      "vos réponses par e-mail à une candidature (date, objet, court extrait) sont rendues " +
      "dans la partie « candidatures » de cet export, avec votre dossier de candidature.",
  },
  {
    // Lot « e-mails non rangés » (2026-12-28) : lus par la route d'export, déchiffrés par `rgpd-echanges.ts`.
    modele: "EmailNonRange",
    motif:
      "vos messages reçus dans notre boîte et pas encore rattachés à un dossier (date, objet, court " +
      "extrait) sont rendus à part, dans la partie « emailsNonRanges » de cet export.",
  },
  {
    // Réseau d'apporteurs (2026-10-05) : la liste des pièces est rendue, pas leurs octets.
    modele: "PieceApporteurContenu",
    motif:
      "le fichier d'une pièce de votre dossier d'apporteur (la liste des pièces est rendue " +
      "ci-dessus ; la pièce d'identité est déjà supprimée après vérification) : copie sur " +
      "demande à contact@axion-ia.com.",
  },
  {
    // Formulaire de contact (2026-10-15) : des fichiers fournis par la personne.
    modele: "SubmissionAttachment",
    motif:
      "les fichiers joints à vos messages envoyés par le formulaire de contact (cahier des " +
      "charges, devis…) : copie, tels que reçus, sur demande à contact@axion-ia.com.",
  },
  {
    // Tour France IA (2026-10-27) : la mini-demande avant la visio, chiffrée à IV aléatoire.
    // Elle est exportée, mais PAS dans la partie « dossier client » : par une lecture à part.
    modele: "TourDemande",
    motif:
      "ces demandes ne sont pas dans la partie « dossier client » : vos demandes du Tour France " +
      "IA (nom, e-mail, téléphone, ville, statut) sont rendues à part, dans la partie " +
      "« tourFranceIa » de cet export, retrouvées par l'empreinte de votre adresse.",
  },
  {
    // Audit présentiel (2026-11-02, PR1) : contenu chiffré par `chiffrerParole`, pseudonymes et postes
    // seulement (les prénoms restent sur le PC de l'auditeur). Aucune colonne ne rattache une ligne à
    // une personne : lecture manuelle, comme les comptes rendus.
    modele: "AuditTerrainSession",
    motif:
      "les relevés de l'audit sur place concernent l'entreprise (postes, pseudonymes, jamais les " +
      "prénoms) et peuvent citer d'autres personnes : réponse manuelle sous un mois, tiers " +
      "occultés (contact@axion-ia.com).",
  },
  {
    // Audit présentiel (2026-11-02, PR1) : contenu chiffré par `chiffrerParole`, pseudonymes et postes
    // seulement (les prénoms restent sur le PC de l'auditeur). Aucune colonne ne rattache une ligne à
    // une personne : lecture manuelle, comme les comptes rendus.
    modele: "AuditTerrainEvenement",
    motif:
      "les relevés de l'audit sur place concernent l'entreprise (postes, pseudonymes, jamais les " +
      "prénoms) et peuvent citer d'autres personnes : réponse manuelle sous un mois, tiers " +
      "occultés (contact@axion-ia.com).",
  },
  {
    // Audit présentiel (2026-11-02, PR1) : contenu chiffré par `chiffrerParole`, pseudonymes et postes
    // seulement (les prénoms restent sur le PC de l'auditeur). Aucune colonne ne rattache une ligne à
    // une personne : lecture manuelle, comme les comptes rendus.
    modele: "AuditTerrainRapport",
    motif:
      "les relevés de l'audit sur place concernent l'entreprise (postes, pseudonymes, jamais les " +
      "prénoms) et peuvent citer d'autres personnes : réponse manuelle sous un mois, tiers " +
      "occultés (contact@axion-ia.com).",
  },
  {
    modele: "ApporteurReseauOpposition",
    motif:
      "opposition d'un apporteur à l'animation du réseau, reçue du CRM : exportée avec son dossier d'apporteur (`rgpd-reseau-apporteur.ts`, champ `oppositionReseau`), pas avec le dossier client.",
  },
  {
    modele: "CrmReseauDementi",
    motif:
      "démenti d'une présentation : pas dans la partie « dossier client » ; si vous êtes la personne présentée, il est rendu à part une fois confirmé, dans la partie « reseauApporteurs » de cet export (`presenteePar`, champ `dementi`), retrouvé par l'empreinte de votre adresse.",
  },
  {
    modele: "ChallengePrimeVersement",
    motif:
      "versements d'une prime de challenge : pas dans la partie « dossier client » ; rendus avec votre dossier d'apporteur, dans la partie « reseauApporteurs » (`versementsChallenge`).",
  },
  {
    modele: "VenteOrigine",
    motif:
      "origine d'une vente d'apporteur : pas dans la partie « dossier client » ; si vous êtes cet apporteur, elle est rendue dans la partie « reseauApporteurs » de cet export (`originesVentes`).",
  },
  {
    modele: "ChallengeHistorique",
    motif:
      "journal des écritures des challenges (réglages de la console et origine des ventes : identifiants et champs changés, aucun nom) : si vous êtes l'apporteur concerné, les écritures sur l'origine de ses ventes sont rendues dans la partie « reseauApporteurs » (`originesVentes`).",
  },
  {
    modele: "ChallengeAcceptation",
    motif:
      "acceptation du règlement d'un challenge : pas dans la partie « dossier client » ; rendue avec votre dossier d'apporteur, dans la partie « reseauApporteurs » (`reglementsAcceptes`).",
  },
  {
    modele: "PresentationContact",
    motif:
      "lien « présenté par » entre deux personnes : pas dans la partie « dossier client » ; rendu à part, dans la partie « reseauApporteurs » de cet export (`contactsPresentes`, `presentateurs`).",
  },
  {
    modele: "ChallengeRemiseLot",
    motif:
      "lot remis à la place d'une prime : exporté avec le dossier du réseau d'apporteurs (`lotsChallenge`), pas avec le dossier client.",
  },
  {
    modele: "ChallengeDecisionJournee",
    motif:
      "décision à la main sur une Journée d'un challenge : exportée avec le dossier du réseau d'apporteurs (`decisionsJourneesChallenge`), pas avec le dossier client.",
  },
  {
    modele: "PresentationComplement",
    motif:
      "complément proposé sur une entreprise : rendu par l'export du réseau d'apporteurs, qui le déchiffre.",
  },
  {
    modele: "ApporteurListe",
    motif:
      "liste d'entreprises de l'apporteur : rendue par l'export du réseau d'apporteurs, qui déchiffre sa note.",
  },
  {
    modele: "ApporteurListeInterlocuteur",
    motif: "carnet de l'apporteur : rendu par l'export du réseau d'apporteurs, qui le déchiffre.",
  },
  {
    modele: "ApporteurTransmission",
    motif:
      "contacts transmis depuis le carnet : rendus par l'export du réseau d'apporteurs, qui les déchiffre.",
  },
  {
    // Espace client entreprise (ADR 0086, lot L2) : la fusion de fiches peut RETIRER un accès, aucun
    // code n'en crée. L'export est livré avant l'ouverture (lot L11).
    modele: "EspaceClientMembre",
    motif:
      "accès à l'espace client de l'entreprise (rôle, empreinte de l'adresse invitée, jamais l'adresse, " +
      "dates d'invitation, de retrait et de dernière connexion) : l'espace n'est pas ouvert, aucun accès " +
      "n'est donné à ce jour.",
  },
  {
    modele: "EspaceClientLien",
    motif:
      "liens d'entrée dans l'espace client (dates et empreinte du jeton, jamais le jeton) : l'espace " +
      "n'est pas ouvert, aucun lien n'est émis à ce jour.",
  },
  {
    modele: "EspaceClientSession",
    motif:
      "sessions de l'espace client (dates et empreinte du jeton, sans adresse IP ni navigateur) : " +
      "l'espace n'est pas ouvert, aucune session n'existe à ce jour.",
  },
  {
    modele: "EspaceClientJournal",
    motif:
      "journal des accès à l'espace client (action, date, rôle, motif de retrait, identifiants ; sans nom, " +
      "adresse ni IP) : rendu avec vos accès, sans l'identifiant de la personne qui a fait le geste. " +
      "L'espace n'est pas ouvert, aucun accès n'est donné à ce jour.",
  },
];

/**
 * Modèles du changement d'IBAN : déclarés ci-dessus pour la garde de concordance, mais NON annoncés dans la
 * notice de l'export tant que la fonction n'est pas en service (lot 8 du chantier : durées arrêtées, allumage).
 * Une notice ne promet pas un droit d'accès sur des données que personne ne collecte encore.
 * Au lot 8 : vider cette liste.
 */
export const MODELES_IBAN_HORS_NOTICE_JUSQU_AU_LOT_8: ReadonlyArray<string> = [
  "ApporteurChangementIban",
  "ApporteurChangementIbanRib",
  "ApporteurIbanHistorique",
  "ApporteurVirementCompte",
];

/** M-CH1 : tables pas encore en service, hors notice. Les retirer d'ici avec leur export. */
const MODELES_CHALLENGES_HORS_NOTICE: ReadonlyArray<string> = [
  // M-CH2 : à retirer avec leur export (lot 5-D12).
  "ChallengeDecisionJournee",
  // « Compléter » : éteint ; à retirer d'ici à l'allumage de `APPORTEUR_COMPLETER_ENABLED`.
  "PresentationComplement",
  // « Ma liste » et carnet : éteints ; à retirer d'ici à l'allumage de `APPORTEUR_CARNET_ENABLED`.
  "ApporteurListe",
  "ApporteurListeInterlocuteur",
  "ApporteurTransmission",
  // Espace client entreprise : à retirer avec leur export (ADR 0086, lot L11).
  "EspaceClientMembre",
  "EspaceClientLien",
  "EspaceClientSession",
  "EspaceClientJournal",
];

/** Le texte de la notice, pour `notice.excludedTables` de l'export. */
export const NOTICE_EXCLUSIONS_DOSSIER = EXCLUSIONS_EXPORT_DOSSIER.filter(
  (e) =>
    !MODELES_IBAN_HORS_NOTICE_JUSQU_AU_LOT_8.includes(e.modele) &&
    !MODELES_CHALLENGES_HORS_NOTICE.includes(e.modele),
).map((e) => `dossier client — ${e.modele} (${e.motif})`);

export interface ExportDossierClient {
  readonly personnes: ReadonlyArray<{
    readonly entreprise: string;
    readonly nom: string;
    /** Identité de salutation des e-mails (B4) : « madame » | « monsieur », prénom, nom de famille. */
    readonly civilite: string | null;
    readonly prenom: string | null;
    readonly nomFamille: string | null;
    readonly fonction: string | null;
    readonly telephone: string | null;
    readonly statut: string;
    readonly partiLe: Date | null;
    readonly oppositionTraitementIaLe: Date | null;
    readonly adresses: ReadonlyArray<{ readonly email: string; readonly nature: string }>;
  }>;
  readonly projets: ReadonlyArray<{
    readonly numero: string;
    readonly titre: string;
    readonly role: string;
  }>;
  readonly rencontres: ReadonlyArray<{
    readonly date: Date | null;
    readonly titre: string;
    readonly role: string;
  }>;
  readonly paroles: ReadonlyArray<{
    readonly rencontreLe: Date | null;
    readonly debutMs: number;
    readonly texte: string;
  }>;
  readonly faitsVousConcernant: ReadonlyArray<{
    readonly type: string;
    readonly enonce: string;
    readonly constateLe: Date;
  }>;
  readonly vosPropos: ReadonlyArray<{
    readonly type: string;
    readonly enonce: string;
    readonly citation: string | null;
    readonly constateLe: Date;
  }>;
  readonly preuvesAccord: ReadonlyArray<{
    readonly type: string;
    readonly survenuLe: Date;
    readonly versionTexte: string;
  }>;
  readonly questionnairesRecus: ReadonlyArray<{
    readonly version: number;
    readonly statut: string;
    readonly questions: ReadonlyArray<{ readonly texte: string; readonly reponse: string | null }>;
  }>;
  readonly emailsSuiviPrepares: ReadonlyArray<{ readonly preparesLe: Date }>;
  /** E-mails écrits à la main à cette personne (fiche F1b) : jamais l'adresse du destinataire. */
  /**
   * E-mails écrits à la main dans Zoho Mail (dossier « Envoyés ») à cette personne (2026-12) :
   * date, expéditeur d'Axion, objet, court extrait — jamais le corps, jamais l'adresse du
   * destinataire. Une ligne effacée (art. 17) rend un objet et un extrait `null`.
   */
  readonly emailsZohoEcritsALaMain: ReadonlyArray<{
    readonly envoyeLe: Date;
    readonly expediteur: string;
    readonly objet: string | null;
    readonly extrait: string | null;
  }>;
  readonly emailsEcritsALaMain: ReadonlyArray<{
    readonly creeLe: Date;
    readonly envoyeLe: Date | null;
    readonly statut: string;
    readonly objet: string;
    /** `corps_source` pour un brouillon, `corps_texte` sinon ; `null` si le contenu a été effacé. */
    readonly corps: string | null;
    readonly piecesJointes: ReadonlyArray<{
      readonly nomFichier: string;
      readonly format: string;
      readonly tailleOctets: number;
    }>;
  }>;
  /** Tâches de suivi de la fiche liées à cette personne (`client_taches.contact_id`). */
  readonly tachesVousConcernant: ReadonlyArray<{
    readonly intitule: string;
    readonly echeanceLe: Date;
    readonly faiteLe: Date | null;
  }>;
  /** Questionnaires de pré-audit envoyés à cette adresse : l'adresse d'envoi (droit d'accès). */
  readonly questionnairesPreauditEnvoyes: ReadonlyArray<{
    readonly envoyeLe: Date | null;
    readonly adresseEnvoi: string | null;
  }>;
  /** Réponses au questionnaire de pré-audit d'une rencontre réservée sous cette adresse. */
  readonly questionnairesPreaudit: ReadonlyArray<{
    readonly recuLe: Date;
    readonly parcours: string;
    readonly reponses: string;
    /** Case « informations par e-mail » (oui, non, `null` = non posée), datée par `recuLe`. */
    readonly infosEmail: boolean | null;
  }>;
  /**
   * Rapports d'analyse avant audit établis à partir de ses réponses (2026-11-02) : leur
   * EXISTENCE et leurs dates. Le contenu mêle ses réponses à celles de son équipe : il est
   * communiqué sur demande, après retrait des réponses des autres personnes (avertissement).
   */
  readonly rapportsAvantAudit: ReadonlyArray<{
    readonly lanceLe: Date;
    readonly statut: string;
    readonly termineLe: Date | null;
    readonly misALecartLe: Date | null;
  }>;
  /**
   * Brouillons de l'assistant de devis de SA fiche (S17) : sans coordonnées de personne — id, dates,
   * statut, contenu de travail (payload) et lien vers la fiche.
   */
  readonly brouillonsDevis: ReadonlyArray<{
    readonly id: string;
    readonly creeLe: Date;
    readonly modifieLe: Date;
    readonly statut: string;
    readonly payload: unknown;
    readonly ficheLien: string;
  }>;
  /**
   * Ses accès à l'espace client de son entreprise (ADR 0086) : rôle, dates et journal. Ni jeton, ni
   * empreinte, ni l'identifiant de la personne qui l'a invitée ou qui a fait un geste sur son accès.
   */
  readonly accesEspaceClient: ReadonlyArray<{
    readonly entreprise: string;
    readonly role: string;
    readonly inviteLe: Date;
    readonly retireLe: Date | null;
    readonly derniereConnexionLe: Date | null;
    readonly liensEnvoyes: ReadonlyArray<{
      readonly creeLe: Date;
      readonly utiliseLe: Date | null;
    }>;
    readonly sessions: ReadonlyArray<{
      readonly ouverteLe: Date;
      readonly derniereUtilisationLe: Date | null;
      readonly fermeeLe: Date | null;
    }>;
    readonly journal: ReadonlyArray<{
      readonly le: Date;
      readonly action: string;
      readonly motif: string | null;
      readonly role: string | null;
      /** `membre`, `console`, `systeme` ou `public` : jamais qui. */
      readonly parQui: string;
    }>;
  }>;
  readonly avertissements: readonly string[];
}

/** Ce que l'export dit des rapports avant audit quand il en existe. */
export const NOTE_RAPPORTS_AVANT_AUDIT =
  "rapportsAvantAudit : le contenu d'un rapport d'analyse avant audit mêle vos réponses à celles " +
  "des autres personnes de votre entreprise et à nos analyses. Il vous est communiqué sur demande " +
  "à contact@axion-ia.com, après retrait des réponses des autres personnes.";

const VIDE: ExportDossierClient = {
  personnes: [],
  projets: [],
  rencontres: [],
  paroles: [],
  faitsVousConcernant: [],
  vosPropos: [],
  preuvesAccord: [],
  questionnairesRecus: [],
  emailsSuiviPrepares: [],
  emailsEcritsALaMain: [],
  emailsZohoEcritsALaMain: [],
  tachesVousConcernant: [],
  questionnairesPreauditEnvoyes: [],
  questionnairesPreaudit: [],
  rapportsAvantAudit: [],
  brouillonsDevis: [],
  accesEspaceClient: [],
  avertissements: [],
};

/** Déchiffre, ou le dit : jamais de chiffré ni de texte de remplacement rendu. */
function lisible(
  valeur: string,
  avertir: (message: string) => void,
  rubrique: string,
): string | null {
  try {
    return dechiffrerParole(valeur);
  } catch {
    avertir(
      `${rubrique} : un texte n'a pas pu être déchiffré au moment de l'export — cette ` +
        "rubrique peut être incomplète. Écrivez à contact@axion-ia.com pour une vérification manuelle.",
    );
    return null;
  }
}

/**
 * L'export du dossier client pour une adresse. Ne lève pas : une lecture
 * impossible devient un avertissement.
 */
export async function exporterDossierClientPour(email: string): Promise<ExportDossierClient> {
  const empreinte = hashEmailForLookup(email);
  if (!empreinte) return VIDE;

  const avertissements: string[] = [];
  const avertir = (m: string): void => {
    if (!avertissements.includes(m)) avertissements.push(m);
  };

  try {
    const trouvees = await prisma.clientContactAdresse.findMany({
      where: { emailHash: empreinte },
      select: { contactId: true },
    });
    const contactIds = [...new Set(trouvees.map((a) => a.contactId))];

    const contacts =
      contactIds.length === 0
        ? []
        : await prisma.clientContact.findMany({
            where: { id: { in: contactIds } },
            select: {
              id: true,
              nom: true,
              civilite: true,
              prenom: true,
              nomFamille: true,
              fonction: true,
              telephone: true,
              statut: true,
              partiLe: true,
              oppositionIaLe: true,
              clientId: true,
              client: { select: { raisonSociale: true } },
              // Export d'accès : les adresses neutralisées restent LUES (la personne voit que sa ligne existe),
              // mais elles sont rendues « adresse effacée », jamais le pseudonyme (plan 39-4).
              adresses: { select: { email: true, nature: true, emailHash: true, effaceLe: true } },
            },
          });
    const toutesEmpreintes = [
      ...new Set([empreinte, ...contacts.flatMap((c) => c.adresses.map((a) => a.emailHash))]),
    ];

    const participations = await prisma.rencontreParticipant.findMany({
      where: {
        OR: [{ emailHash: { in: toutesEmpreintes } }, { contactId: { in: contactIds } }],
      },
      select: { id: true, role: true, voixValideeLe: true, rencontreId: true },
    });
    const rencontresVues =
      participations.length === 0
        ? []
        : await prisma.rencontre.findMany({
            where: { id: { in: [...new Set(participations.map((p) => p.rencontreId))] } },
            select: { id: true, titre: true, debutReel: true, debutPrevu: true },
          });
    const rencontreDe = new Map(rencontresVues.map((r) => [r.id, r]));
    const sesParticipants = new Set(participations.map((p) => p.id));
    // Sa voix n'est « sienne » que si Will a validé la correspondance.
    const sesVoixValidees = new Set(
      participations.filter((p) => p.voixValideeLe !== null).map((p) => p.id),
    );
    const dateDeRencontre = new Map(rencontresVues.map((r) => [r.id, r.debutReel ?? r.debutPrevu]));

    const projets =
      contactIds.length === 0
        ? []
        : await prisma.projetContact.findMany({
            where: { contactId: { in: contactIds } },
            select: { projetId: true, role: true },
          });
    const fichesProjet =
      projets.length === 0
        ? []
        : await prisma.projet.findMany({
            where: { id: { in: projets.map((p) => p.projetId) } },
            select: { id: true, numero: true, titre: true },
          });

    const segments =
      sesVoixValidees.size === 0
        ? []
        : await prisma.transcriptionSegment.findMany({
            where: { participantId: { in: [...sesVoixValidees] } },
            select: {
              participantId: true,
              debutMs: true,
              texte: true,
              transcription: {
                select: { enregistrement: { select: { rencontreId: true } } },
              },
            },
            orderBy: [{ transcriptionId: "asc" }, { ordre: "asc" }],
          });

    const faits = await prisma.fait.findMany({
      where: {
        statut: { not: "efface" },
        OR: [
          { contactSujetId: { in: contactIds } },
          { contactLocuteurId: { in: contactIds } },
          { participantLocuteurId: { in: [...sesParticipants] } },
        ],
      },
      select: {
        type: true,
        enonce: true,
        citation: true,
        constateLe: true,
        contactSujetId: true,
        contactLocuteurId: true,
        participantLocuteurId: true,
        statut: true,
      },
      orderBy: { constateLe: "asc" },
    });

    const rencontreIds = rencontresVues.map((r) => r.id);
    const preuves =
      rencontreIds.length === 0
        ? []
        : await prisma.enregistrementConsentement.findMany({
            where: { rencontreId: { in: rencontreIds } },
            select: { type: true, survenuLe: true, versionTexte: true },
            orderBy: { survenuLe: "asc" },
          });

    // Questionnaire de pré-audit (2026-10-24) : les réponses du DIRIGEANT seulement (jamais celles
    // de ses salariés), retrouvées par la réservation du titulaire ou l'adresse d'envoi du lien.
    const reponsesPreaudit = await prisma.questionnaireAvantAuditEnvoi.findMany({
      where: envoisDuDirigeant(email, empreinte),
      select: { mode: true, recuLe: true, donnees: true, infosEmail: true },
      orderBy: { recuLe: "asc" },
    });

    const preauditEnvoyes = await prisma.questionnaireAvantAudit.findMany({
      where: questionnairesDuDirigeant(email, empreinte),
      select: { id: true, envoyeLe: true, destinataire: true },
    });

    // Rapports avant audit (2026-11-02) établis sur SES questionnaires : l'existence et les
    // dates, rien de déchiffré (le contenu mêle les réponses de son équipe, `NOTE_…`).
    const rapportsAvantAudit =
      preauditEnvoyes.length === 0
        ? []
        : await prisma.rapportAvantAudit.findMany({
            where: { questionnaireIds: { hasSome: preauditEnvoyes.map((p) => p.id) } },
            select: { creeLe: true, statut: true, finLe: true, ecarteLe: true },
            orderBy: { creeLe: "asc" },
          });
    if (rapportsAvantAudit.length > 0) avertissements.push(NOTE_RAPPORTS_AVANT_AUDIT);

    const questionnaires =
      contactIds.length === 0
        ? []
        : await prisma.questionnaireCadrage.findMany({
            where: { contactDestinataireId: { in: contactIds } },
            select: { id: true, version: true, statut: true },
          });
    const questions =
      questionnaires.length === 0
        ? []
        : await prisma.questionnaireQuestion.findMany({
            where: { questionnaireId: { in: questionnaires.map((q) => q.id) } },
            select: { questionnaireId: true, ordre: true, texte: true, reponse: true },
            orderBy: { ordre: "asc" },
          });

    const emails =
      contactIds.length === 0
        ? []
        : await prisma.emailSuivi.findMany({
            where: { contactId: { in: contactIds } },
            select: { creeLe: true },
          });

    // E-mails écrits à la main (fiche F1b) : par l'empreinte de l'une de SES adresses (une ligne sans
    // `contact_id`, ex. entité `CalendlyEvent`, n'est retrouvable que par là) OU par une de SES
    // fiches personne. Jamais par la fiche entreprise : les e-mails d'un collègue ne sont pas les siens.
    const emailsManuels = await prisma.emailManuel.findMany({
      where: {
        OR: [{ destinataireHash: { in: toutesEmpreintes } }, { contactId: { in: contactIds } }],
      },
      select: {
        id: true,
        creeLe: true,
        envoyeLe: true,
        statut: true,
        objet: true,
        corpsSource: true,
        corpsTexte: true,
      },
      orderBy: { creeLe: "asc" },
    });
    // E-mails écrits à la main dans Zoho (2026-12) : par l'empreinte de l'une de SES adresses.
    // Table absente (fenêtre app/worker) : rien, jamais d'échec de l'export pour si peu.
    let envoisZoho: Array<{
      envoyeLe: Date;
      expediteur: string;
      objet: string;
      extraitChiffre: string | null;
      effaceLe: Date | null;
    }> = [];
    try {
      envoisZoho = await prisma.emailZohoEnvoye.findMany({
        where: { destinataireHash: { in: toutesEmpreintes } },
        select: {
          envoyeLe: true,
          expediteur: true,
          objet: true,
          extraitChiffre: true,
          effaceLe: true,
        },
        orderBy: { envoyeLe: "asc" },
      });
    } catch (e) {
      if ((e as { code?: unknown } | null)?.code !== "P2021") throw e;
    }
    const piecesManuelles =
      emailsManuels.length === 0
        ? []
        : await prisma.emailManuelPieceJointe.findMany({
            where: { emailManuelId: { in: emailsManuels.map((e) => e.id) } },
            select: { emailManuelId: true, nomFichier: true, format: true, tailleOctets: true },
            orderBy: { creeLe: "asc" },
          });

    // Les tâches de la fiche liées à SES fiches personne seulement (jamais celles d'une autre
    // personne ni d'une autre fiche) : `responsableLabel` est un libellé interne, pas rendu.
    const taches =
      contactIds.length === 0
        ? []
        : await prisma.clientTache.findMany({
            where: { contactId: { in: contactIds } },
            select: { intitule: true, echeanceLe: true, faiteLe: true },
            orderBy: { echeanceLe: "asc" },
          });

    // Brouillons de l'assistant de devis (S17) : rattachés à la FICHE (`client_id`), sans coordonnée.
    // Fusion : elle déplace les PERSONNES vers la fiche absorbante mais laisse les brouillons sur la
    // fiche ABSORBÉE. On y ajoute donc les fiches absorbées (fusion non défaite) dans une de SES
    // fiches, transitivement (A dans B puis B dans C). Lecture seule, rien n'est modifié.
    const clientIds = [...new Set(contacts.map((c) => c.clientId))];
    for (let frontiere = [...clientIds]; frontiere.length > 0;) {
      const fusions = await prisma.clientFusion.findMany({
        where: { absorbantId: { in: frontiere }, defaiteLe: null },
        select: { absorbeId: true },
      });
      frontiere = [...new Set(fusions.map((f) => f.absorbeId))].filter(
        (id) => !clientIds.includes(id),
      );
      clientIds.push(...frontiere);
    }
    const brouillons =
      clientIds.length === 0
        ? []
        : await prisma.devisAssistantBrouillon.findMany({
            where: { clientId: { in: clientIds } },
            select: {
              id: true,
              clientId: true,
              createdAt: true,
              updatedAt: true,
              statut: true,
              payload: true,
            },
            orderBy: { createdAt: "asc" },
          });

    const accesEspace =
      contactIds.length === 0
        ? []
        : await prisma.espaceClientMembre.findMany({
            where: { contactId: { in: contactIds } },
            select: {
              id: true,
              role: true,
              inviteLe: true,
              retireLe: true,
              derniereConnexionLe: true,
              client: { select: { raisonSociale: true } },
            },
            orderBy: { inviteLe: "asc" },
          });
    const desAcces = { membreId: { in: accesEspace.map((m) => m.id) } };
    const liensEspace =
      accesEspace.length === 0
        ? []
        : await prisma.espaceClientLien.findMany({
            where: desAcces,
            select: { membreId: true, creeLe: true, usedAt: true },
            orderBy: { creeLe: "asc" },
          });
    const sessionsEspace =
      accesEspace.length === 0
        ? []
        : await prisma.espaceClientSession.findMany({
            where: desAcces,
            select: { membreId: true, creeLe: true, lastUsedAt: true, revokedAt: true },
            orderBy: { creeLe: "asc" },
          });
    // Les lignes de SES accès seulement : ce qu'elle a fait sur l'accès d'un autre n'est pas rendu.
    const journalEspace =
      accesEspace.length === 0
        ? []
        : await prisma.espaceClientJournal.findMany({
            where: desAcces,
            select: {
              membreId: true,
              action: true,
              motif: true,
              role: true,
              acteurType: true,
              creeLe: true,
            },
            orderBy: [{ creeLe: "asc" }, { id: "asc" }],
          });

    const siens = new Set(contactIds);
    // « Elle l'a dit » exige un locuteur VALIDÉ (plan §3.15 : « ses citations
    // (locuteur validé) ») : `contactLocuteurId` n'est posé qu'après la
    // validation de Will (ou pour la titulaire d'une réservation Calendly), et
    // une participation ne compte que si sa voix a été validée. Sans cela,
    // l'extraction qui prête à Alice une phrase de Bruno rendrait à Alice les
    // mots de Bruno.
    const aDit = (f: (typeof faits)[number]): boolean =>
      (f.contactLocuteurId !== null && siens.has(f.contactLocuteurId)) ||
      (f.participantLocuteurId !== null && sesVoixValidees.has(f.participantLocuteurId));
    // Un fait rejeté ou remplacé n'est plus « ce qu'elle a dit » : il peut
    // être rejeté justement parce qu'il est mal attribué (`rectification`).
    const ecarteDesPropos = (f: (typeof faits)[number]): boolean =>
      f.statut === "rejete" || f.statut === "remplace";

    return {
      personnes: contacts.map((c) => ({
        entreprise: c.client.raisonSociale,
        nom: c.nom,
        civilite: c.civilite ?? null,
        prenom: c.prenom ?? null,
        nomFamille: c.nomFamille ?? null,
        fonction: c.fonction,
        telephone: c.telephone,
        statut: c.statut,
        partiLe: c.partiLe,
        oppositionTraitementIaLe: c.oppositionIaLe,
        adresses: c.adresses.map((a) => ({
          email: a.effaceLe ? "(adresse effacée)" : a.email,
          nature: a.nature,
        })),
      })),
      projets: projets.flatMap((p) => {
        const fiche = fichesProjet.find((f) => f.id === p.projetId);
        return fiche ? [{ numero: fiche.numero, titre: fiche.titre, role: p.role }] : [];
      }),
      rencontres: participations.flatMap((p) => {
        const r = rencontreDe.get(p.rencontreId);
        return r ? [{ date: r.debutReel ?? r.debutPrevu, titre: r.titre, role: p.role }] : [];
      }),
      // Double filet : la requête ne demande que ses segments, et le code
      // écarte tout segment qui ne serait pas d'une de SES voix validées.
      paroles: segments.flatMap((s) => {
        if (s.participantId === null || !sesVoixValidees.has(s.participantId)) return [];
        const texte = lisible(s.texte, avertir, "paroles");
        if (texte === null) return [];
        const rencontreId = s.transcription.enregistrement.rencontreId;
        return [
          { rencontreLe: dateDeRencontre.get(rencontreId) ?? null, debutMs: s.debutMs, texte },
        ];
      }),
      // Les faits dont elle est le sujet SANS les avoir dits : énoncé seul.
      faitsVousConcernant: faits.flatMap((f) => {
        if (aDit(f) || f.contactSujetId === null || !siens.has(f.contactSujetId)) return [];
        const enonce = lisible(f.enonce, avertir, "faitsVousConcernant");
        return enonce === null ? [] : [{ type: f.type, enonce, constateLe: f.constateLe }];
      }),
      // Ce qu'elle a dit : ses propres mots, citation comprise.
      vosPropos: faits.flatMap((f) => {
        if (!aDit(f) || ecarteDesPropos(f)) return [];
        const enonce = lisible(f.enonce, avertir, "vosPropos");
        if (enonce === null) return [];
        let citation: string | null = null;
        try {
          citation = dechiffrerParoleOuNull(f.citation);
        } catch {
          avertir(
            "vosPropos : une citation n'a pas pu être déchiffrée au moment de l'export. " +
              "Écrivez à contact@axion-ia.com pour une vérification manuelle.",
          );
        }
        return [{ type: f.type, enonce, citation, constateLe: f.constateLe }];
      }),
      preuvesAccord: preuves.map((p) => ({
        type: p.type,
        survenuLe: p.survenuLe,
        versionTexte: p.versionTexte,
      })),
      questionnairesRecus: questionnaires.map((q) => ({
        version: q.version,
        statut: q.statut,
        questions: questions
          .filter((qq) => qq.questionnaireId === q.id)
          .map((qq) => ({
            texte: lisible(qq.texte, avertir, "questionnairesRecus") ?? "",
            reponse:
              qq.reponse === null ? null : lisible(qq.reponse, avertir, "questionnairesRecus"),
          })),
      })),
      emailsSuiviPrepares: emails.map((e) => ({ preparesLe: e.creeLe })),
      emailsZohoEcritsALaMain: envoisZoho.map((e) => {
        const lu = e.effaceLe
          ? { extrait: null, illisible: false }
          : lireExtraitChiffre(e.extraitChiffre);
        if (lu.illisible) {
          avertir(
            "emailsZohoEcritsALaMain : un extrait n'a pas pu être déchiffré au moment de l'export.",
          );
        }
        const extrait = lu.extrait;
        return {
          envoyeLe: e.envoyeLe,
          expediteur: e.expediteur,
          objet: e.effaceLe ? null : e.objet,
          extrait,
        };
      }),
      emailsEcritsALaMain: emailsManuels.map((e) => {
        // Le texte écrit par le fondateur (`corpsSource`, NOT NULL) quand il n'y a pas de rendu texte ;
        // une ligne neutralisée (vide) rend `null`.
        const brut = e.statut === "brouillon" ? e.corpsSource : (e.corpsTexte ?? e.corpsSource);
        return {
          creeLe: e.creeLe,
          envoyeLe: e.envoyeLe,
          statut: e.statut,
          objet: e.objet,
          corps: brut === "" ? null : brut,
          piecesJointes: piecesManuelles
            .filter((x) => x.emailManuelId === e.id)
            .map((x) => ({
              nomFichier: x.nomFichier,
              format: x.format,
              tailleOctets: x.tailleOctets,
            })),
        };
      }),
      tachesVousConcernant: taches.map((t) => ({
        intitule: t.intitule,
        echeanceLe: t.echeanceLe,
        faiteLe: t.faiteLe,
      })),
      questionnairesPreauditEnvoyes: preauditEnvoyes.map((p) => ({
        envoyeLe: p.envoyeLe,
        adresseEnvoi:
          p.destinataire === null
            ? null
            : lisible(p.destinataire, avertir, "questionnairesPreauditEnvoyes"),
      })),
      questionnairesPreaudit: reponsesPreaudit.flatMap((r) => {
        const reponses = lisible(r.donnees, avertir, "questionnairesPreaudit");
        return reponses === null
          ? []
          : [{ recuLe: r.recuLe, parcours: r.mode, reponses, infosEmail: r.infosEmail ?? null }];
      }),
      rapportsAvantAudit: rapportsAvantAudit.map((r) => ({
        lanceLe: r.creeLe,
        statut: r.statut,
        termineLe: r.finLe,
        misALecartLe: r.ecarteLe,
      })),
      brouillonsDevis: brouillons.map((b) => ({
        id: b.id,
        creeLe: b.createdAt,
        modifieLe: b.updatedAt,
        statut: b.statut,
        payload: b.payload,
        ficheLien: `client:${b.clientId}`,
      })),
      accesEspaceClient: accesEspace.map((m) => ({
        entreprise: m.client.raisonSociale,
        role: m.role,
        inviteLe: m.inviteLe,
        retireLe: m.retireLe,
        derniereConnexionLe: m.derniereConnexionLe,
        liensEnvoyes: liensEspace
          .filter((l) => l.membreId === m.id)
          .map((l) => ({ creeLe: l.creeLe, utiliseLe: l.usedAt })),
        sessions: sessionsEspace
          .filter((x) => x.membreId === m.id)
          .map((x) => ({
            ouverteLe: x.creeLe,
            derniereUtilisationLe: x.lastUsedAt,
            fermeeLe: x.revokedAt,
          })),
        journal: journalEspace
          .filter((j) => j.membreId === m.id)
          .map((j) => ({
            le: j.creeLe,
            action: j.action,
            motif: j.motif,
            role: j.role,
            parQui: j.acteurType,
          })),
      })),
      avertissements,
    };
  } catch {
    return {
      ...VIDE,
      avertissements: [
        "dossierClient : lecture impossible au moment de l'export — cette rubrique peut être " +
          "incomplète. Écrivez à contact@axion-ia.com pour une vérification manuelle.",
      ],
    };
  }
}

/**
 * Droit d'accès (art. 15) à la page et au canal d'ARRIVÉE de ses rendez-vous (C7a, `rendez_vous_arrivees`).
 * La ligne ne porte que l'URI de l'événement : on la retrouve par les rendez-vous DE CETTE ADRESSE
 * (`inviteeEmail` désigne le titulaire, jamais ses invités). Ne lève pas : une lecture impossible rend
 * `null`, et la route l'écrit en avertissement.
 */
export async function exporterArriveesRendezVousPour(email: string): Promise<ReadonlyArray<{
  readonly pageArrivee: string | null;
  readonly canalArrivee: string | null;
  readonly creeLe: Date;
}> | null> {
  try {
    const evenements = await prisma.calendlyEvent.findMany({
      where: { inviteeEmail: email },
      select: { eventUri: true },
    });
    const uris = evenements.map((e) => e.eventUri).filter((u): u is string => !!u);
    if (uris.length === 0) return [];
    const lignes = await prisma.rendezVousArrivee.findMany({
      where: { eventUri: { in: uris } },
      orderBy: { createdAt: "desc" },
      select: { pageArrivee: true, canalArrivee: true, createdAt: true },
    });
    return lignes.map((l) => ({
      pageArrivee: l.pageArrivee,
      canalArrivee: l.canalArrivee,
      creeLe: l.createdAt,
    }));
  } catch {
    return null;
  }
}

/**
 * Droit d'accès (art. 15) à ce que la personne a écrit dans le formulaire de rendez-vous (entreprise, « un mot »,
 * porte : `rendez_vous_demandes`, `rgpd: dossier-client`). Retrouvée par les rendez-vous DE CETTE ADRESSE
 * (`inviteeEmail` désigne le titulaire, jamais ses invités). Les deux textes sont déchiffrés ; une valeur
 * illisible rend `null` pour ce champ. Ne lève pas : une lecture impossible rend `null`.
 */
export async function exporterDemandesRendezVousPour(email: string): Promise<ReadonlyArray<{
  readonly entreprise: string | null;
  readonly unMot: string | null;
  readonly porte: string | null;
  readonly creeLe: Date;
}> | null> {
  try {
    const evenements = await prisma.calendlyEvent.findMany({
      where: { inviteeEmail: email },
      select: { eventUri: true },
    });
    const uris = evenements.map((e) => e.eventUri).filter((u): u is string => !!u);
    if (uris.length === 0) return [];
    const lignes = await prisma.rendezVousDemande.findMany({
      where: { eventUri: { in: uris } },
      orderBy: { createdAt: "desc" },
      select: { entrepriseChiffree: true, unMotChiffre: true, porte: true, createdAt: true },
    });
    const lire = (v: string | null): string | null => {
      try {
        return dechiffrerParoleOuNull(v);
      } catch {
        return null;
      }
    };
    return lignes.map((l) => ({
      entreprise: lire(l.entrepriseChiffree),
      unMot: lire(l.unMotChiffre),
      porte: l.porte,
      creeLe: l.createdAt,
    }));
  } catch {
    return null;
  }
}

/** Ce que reçoit un SALARIÉ (ou le référent informatique) qui exerce son droit d'accès. */
export interface ExportReponsesPreauditMembre {
  readonly ref: string;
  readonly membre: string;
  readonly reponses: ReadonlyArray<{
    readonly recuLe: Date;
    readonly parcours: string;
    /** `null` : réponse illisible au moment de l'export (voir `avertissements`). */
    readonly reponses: string | null;
    /** Mise à l'écart sur sa demande d'effacement (en attente de l'effacement définitif). */
    readonly ecarteLe: Date | null;
    /** Case « informations par e-mail » (oui, non, `null` = non posée), datée par `recuLe`. */
    readonly infosEmail: boolean | null;
  }>;
  readonly avertissements: readonly string[];
}

/**
 * Droit d'accès (art. 15) d'un salarié au questionnaire de pré-audit (2026-10-24) : il n'a pas
 * d'adresse dans nos tables ; la référence du questionnaire et le code de son lien personnel
 * (affichés par la console à côté de sa réponse) l'identifient. Ses réponses SEULEMENT — jamais
 * celles du dirigeant ni d'un autre salarié. Appelé par la console (geste de Will), jamais
 * automatiquement. Ne lève pas : une lecture impossible devient un avertissement.
 */
export async function exporterReponsesPreauditMembre(
  ref: string,
  membre: string,
): Promise<ExportReponsesPreauditMembre> {
  const avertissements: string[] = [];
  const avertir = (m: string) => {
    if (!avertissements.includes(m)) avertissements.push(m);
  };
  if (ref.trim() === "" || membre.trim() === "") {
    return { ref, membre, reponses: [], avertissements: ["Référence ou code manquant."] };
  }
  const lignes = await prisma.questionnaireAvantAuditEnvoi.findMany({
    where: { mode: { in: ["emp", "it"] }, membre, questionnaire: { ref } },
    select: { recuLe: true, mode: true, donnees: true, ecarteLe: true, infosEmail: true },
    orderBy: { recuLe: "asc" },
  });
  return {
    ref,
    membre,
    reponses: lignes.map((l) => ({
      recuLe: l.recuLe,
      parcours: l.mode,
      reponses: lisible(l.donnees, avertir, "questionnairesPreaudit"),
      ecarteLe: l.ecarteLe,
      infosEmail: l.infosEmail ?? null,
    })),
    avertissements,
  };
}
