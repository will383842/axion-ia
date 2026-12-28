// BullMQ queue producers (Sprint 15 / M8 step 4).
//
// Pattern : on declare les queues une seule fois, on les exporte pour que
// les Server Actions puissent enqueue sans toucher a BullMQ directement.
//
// Toggle dev : si `BULLMQ_DISABLED=true`, toutes les queues sont `null` et
// les helpers `enqueueEmail` / `bootRepeatableJobs` no-op proprement.

import { poserChargeurEnfileurEmail } from "@/server/notifications/enfileur-email";
import { randomUUID } from "node:crypto";
import { redactEmail } from "@/lib/pii-redaction";
import { Queue } from "bullmq";
import {
  FUSEAU_SEO_PILOTAGE,
  PATTERN_SEO_CITABILITE,
  PATTERN_SEO_EXPLORATION,
  PATTERN_SEO_EXPLORATION_DOSSIERS,
  PATTERN_SEO_STATS_EXPLORATION_GSC,
  PATTERN_SEO_SONDEUR_ROBOTS,
  PATTERN_SEO_SOURCES_SITE,
  PATTERN_SEO_ALERTES,
  PATTERN_SEO_ANALYTIQUE_HORAIRE,
  PATTERN_SEO_COHERENCE_PLAN,
  PATTERN_SEO_BATTEMENT,
  PATTERN_SEO_ENRICHIS_SERIE,
  PATTERN_SEO_INSPECTION_HORS_LISTE,
  PATTERN_SEO_MOTIFS_JOUR,
  PATTERN_SEO_PROPOSITIONS_MOTIFS,
  PATTERN_SEO_OFFRES_GOOGLE,
  PATTERN_SEO_INVENTAIRE,
  PATTERN_SEO_PAGES_TEMOINS,
  PATTERN_SEO_JSONLD_VALIDATEUR,
  PATTERN_SEO_PLANS_DU_SITE,
  PATTERN_SEO_PROPOSITIONS_MAJ,
  PATTERN_SEO_LIENS,
  PATTERN_SEO_CONTROLE_IMAGES,
  PATTERN_SEO_MESURE_EFFETS,
  PATTERN_SEO_META_STATIQUES,
  PATTERN_SEO_GSC_TYPES,
  PATTERN_SEO_GSC_HORAIRE,
  PATTERN_SEO_GSC_IA_GENERATIVE,
  PATTERN_SEO_EMAILS_GSC,
  PATTERN_SEO_APPARENCES,
  PATTERN_SEO_APPARENCES_QUOTIDIEN,
  PATTERN_SEO_ECHANTILLON_FAMILLES,
  PATTERN_SEO_ETALONNAGE_MARQUE,
  PATTERN_SEO_HOTE,
  PATTERN_SEO_VEILLE_GOOGLE,
  PATTERN_SEO_VEILLE_DOCS_GOOGLE,
  PATTERN_SEO_TENDANCES,
  PATTERN_SEO_OPPORTUNITES,
  PATTERN_SEO_PROPOSITIONS,
  PATTERN_SEO_ENTITE,
  PATTERN_SEO_RAPPORT_MENSUEL,
  PATTERN_SEO_SONDES,
  PATTERN_CHAINE_ANALYSE,
  PATTERN_CHAINE_SUIVI,
  PATTERN_PORTE_COHORTES,
  PATTERN_SEO_INGESTION,
  PATTERN_SEO_INSPECTION,
  PATTERN_SEO_ROBOTS_IA,
  PATTERN_SEO_PANEL_GEO,
  PATTERN_SEO_BING_RELEVE,
  PATTERN_SEO_BING_RELEVE_JOUR,
  PATTERN_SEO_SOURCES_TRAFIC,
  PATTERN_SEO_CLARITY,
  PATTERN_SEO_PURGE,
  PATTERN_SEO_RECALCUL,
  PATTERN_SEO_RATTRAPAGE,
} from "@/server/seo-pilotage/planification";
import { AVIS_INVITATIONS_JOB_NAME, AVIS_QUEUE_NAME } from "@/lib/reviews/demandes-avis";
import { getBullConnection, isBullmqDisabled } from "./connection";
import { EQUIPE_TEXTES_QUEUE_NAME } from "./types";
import { resoudreMode, garerPourValidation } from "@/server/email/outbox-service";
import { verdictAvantEnvoi, signalerRetenue, type MotifRetenue } from "@/server/email/suppression";
import { estSollicitationSoumiseAOpposition } from "@/server/email/verdict-envoi";
import {
  journaliserEnAttente,
  lireDernierJournal,
  marquerEchecMiseEnFile,
} from "@/server/email/email-log";
import { cleLienSignature } from "@/server/email/masquer-lien-signature-payload";
import {
  DELAI_CONNEXION_FILE_MS,
  DELAI_ECRITURE_JOURNAL_MS,
  DELAI_LECTURE_FILE_MS,
  DELAI_LECTURE_JOURNAL_MS,
  DELAI_MISE_EN_FILE_OUTBOX_MS,
  FileInjoignable,
  MiseEnFileIncertaine,
  estDejaFait,
  type EtatTacheOutbox,
} from "@/server/email/outbox-en-cours";
import type {
  EmailJobData,
  EmailJobName,
  SearchIndexerJobData,
  RetentionPurgeJobData,
  SiteRouteInspectorJobData,
  SiteRouteAnomalyDetectorJobData,
  SiteRouteDiscoveryJobData,
  SiteRouteGscJobData,
  VivierCronJobData,
  VivierCronJobType,
  GuideIaCronJobData,
  GuideIaCronJobType,
  ApporteurCronJobData,
  ApporteurCronJobType,
  AlertesClientsCronJobData,
  VisioBalayageJobData,
  AvisJobData,
  EquipeTextesJobData,
  SeoPilotageJobData,
  ChaineAnalyseJobData,
  ChaineSuiviJobData,
  PorteCohortesJobData,
  OpcoSiroImportJobData,
  VisioJobData,
  VisioJobName,
} from "./types";
import type { ImageBankEnrichJobData } from "./workers/image-bank-enrich-worker";
import type { ImageBankImportJobData } from "./workers/image-bank-import-worker";
import type { ImageBankTranslateJobData } from "./workers/image-bank-translate-worker";
import type { ImageBankCronJobData, ImageBankCronJobType } from "./workers/image-bank-crons-worker";
import type { ImageBankAutoConvertJobData } from "./workers/image-bank-auto-convert-worker";
import type { KitImportJobData } from "./workers/kit-import-worker";
import type { CalendlyPollJobData, CalendlyPollJobType } from "./workers/calendly-poll-worker";
import type { CrmSyncJobData, CrmSyncJobType } from "./workers/crm-sync-worker";
import { AUTO_CONVERT_QUEUE_NAME } from "@/server/image-bank/constants";
import type { FormationEngineJobData } from "./workers/qualiopi-formation-engine-worker";
import type {
  FormationCronJobData,
  FormationCronJobType,
} from "./workers/qualiopi-formation-crons-worker";
import type {
  DocumentsAutoJobData,
  DocumentsAutoJobType,
} from "./workers/qualiopi-documents-worker";
import type { FileReecritureCasJobData } from "@/server/content-gen/quality/file-reecriture-cas-worker";
import type { FileMajArticlesJobData } from "@/server/content-gen/quality/file-maj-articles-worker";

const connection = getBullConnection();

const defaultJobOptions = {
  attempts: 5,
  backoff: { type: "exponential" as const, delay: 5000 },
  removeOnComplete: { age: 7 * 24 * 3600, count: 1000 },
  removeOnFail: { age: 30 * 24 * 3600, count: 5000 },
};

export const emailsQueue: Queue<EmailJobData, void, EmailJobName> | null = connection
  ? new Queue<EmailJobData, void, EmailJobName>("emails", { connection, defaultJobOptions })
  : null;

// `newsletterQueue` retirée le 2026-08-16 (audit de la chaîne d'envoi).
//
// Elle était déclarée, connectée à Redis, et n'avait NI producteur NI worker :
// aucun appelant dans tout le dépôt, aucun consommateur. Une file ouverte que
// personne ne remplit et que personne ne vide n'est pas une réserve pour plus
// tard — c'est une clé Redis qui laisse croire qu'un envoi de campagne existe.
// L'écrire le jour venu coûtera trois lignes ; la garder coûtait une ambiguïté
// permanente sur ce que le système sait faire.
//
// ⚠️ Conséquence à connaître avant la bascule ZeptoMail : ce dépôt n'envoie
// AUCUNE campagne de masse, et c'est ce qui rend la bascule légitime —
// ZeptoMail est un service transactionnel, y router du marketing en nombre est
// contraire à ses conditions et se solde par une suspension. Si une campagne
// doit exister un jour, elle passe par un autre canal, pas par ici.
// Le type `NewsletterCampaignJobData` reste dans `types.ts` pour cet usage.

export const searchIndexerQueue: Queue<SearchIndexerJobData> | null = connection
  ? new Queue<SearchIndexerJobData>("search-indexer", { connection, defaultJobOptions })
  : null;

// Sprint 24 / D3 — purge RGPD quotidienne (cron 03:00 UTC).
export const retentionPurgeQueue: Queue<RetentionPurgeJobData> | null = connection
  ? new Queue<RetentionPurgeJobData>("retention-purge", {
      connection,
      defaultJobOptions: { ...defaultJobOptions, attempts: 1 },
    })
  : null;

/**
 * Sondage Calendly (2026-08-09) — la seule source de RDV temps quasi réel.
 *
 * Calendly Free n'émet AUCUN webhook, et depuis l'ADR 0038 le client réserve sur
 * calendly.com dans un nouvel onglet : plus rien ne prévient le site. Le sondage
 * tournait sur un cron GitHub Actions horaire, qui dérive fortement (trou de
 * 2 h 44 mesuré le 2026-08-09). Il passe donc ici, où BullMQ déclenche à la
 * minute.
 *
 * `attempts: 1` — un passage rate n'a pas à être rejoué : le suivant arrive dans
 * 60 secondes et repartira d'un état frais. Rejouer accumulerait des appels API
 * redondants sur un quota de 60 requêtes/minute.
 */
export const calendlyPollQueue: Queue<CalendlyPollJobData, void, CalendlyPollJobType> | null =
  connection
    ? new Queue<CalendlyPollJobData, void, CalendlyPollJobType>("calendly-poll", {
        connection,
        defaultJobOptions: {
          ...defaultJobOptions,
          attempts: 1,
          // Le sondage est à haute fréquence (1440 passages/jour) : sans
          // rétention courte, la file gonflerait pour rien.
          removeOnComplete: { age: 3600, count: 100 },
          removeOnFail: { age: 24 * 3600, count: 200 },
        },
      })
    : null;

/**
 * Lot L2 (2026-08-14) — synchronisation sortante vers Axion CRM Pro.
 *
 * Deux types de jobs sur la même file :
 *   · `emit`  : émettre UNE ligne d'outbox, poussé juste après l'écriture
 *               métier — c'est la fraîcheur (« temps réel ») ;
 *   · `sweep` : balayer les lignes en attente ou en échec dont l'heure de
 *               nouvelle tentative est venue — c'est la GARANTIE. Si Redis, le
 *               worker ou le CRM sont tombés, c'est ce passage qui rattrape.
 *
 * `attempts: 1` : le rejeu n'est PAS confié à BullMQ mais à l'outbox
 * elle-même (colonnes `attempts` / `next_attempt_at`), qui survit à une purge
 * de Redis et reste inspectable en base. Deux mécanismes de retry superposés
 * produiraient des tentatives en rafale impossibles à raisonner.
 */
export const crmSyncQueue: Queue<CrmSyncJobData, void, CrmSyncJobType> | null = connection
  ? new Queue<CrmSyncJobData, void, CrmSyncJobType>("crm-sync", {
      connection,
      defaultJobOptions: {
        ...defaultJobOptions,
        attempts: 1,
        removeOnComplete: { age: 24 * 3600, count: 500 },
        removeOnFail: { age: 7 * 24 * 3600, count: 500 },
      },
    })
  : null;

/**
 * Lot L4 (2026-08-14) — passage quotidien du VIVIER candidats.
 *
 * Intègre au vivier CRM les candidatures dont la fenêtre d'opposition de
 * 30 jours est échue, sans opposition. File SÉPARÉE de `crm-sync` : celle-ci
 * transporte des événements, celle-là applique une règle de temps. Les mêler
 * ferait dépendre une horloge RGPD de la santé de la file de synchro.
 *
 * `attempts: 1` : rater un passage n'a aucune conséquence — le lendemain
 * reprendra exactement les mêmes lignes (l'état est en base, pas dans la file),
 * et une candidature dont la fenêtre est échue le reste. Rejouer n'apporterait
 * donc rien, sinon des doublons de trafic.
 */
export const vivierCronsQueue: Queue<VivierCronJobData, void, VivierCronJobType> | null = connection
  ? new Queue<VivierCronJobData, void, VivierCronJobType>("vivier-crons", {
      connection,
      defaultJobOptions: {
        ...defaultJobOptions,
        attempts: 1,
        removeOnComplete: { age: 7 * 24 * 3600, count: 50 },
        removeOnFail: { age: 30 * 24 * 3600, count: 100 },
      },
    })
  : null;

/**
 * Lot L2 (2026-09-24) — passages du GUIDE IA.
 *
 * Rattrapage horaire des guides et confirmations restés sans envoi, et
 * sentinelle quotidienne. File SÉPARÉE de `emails` : une file d'envoi qui
 * porterait aussi son propre contrôle ne pourrait pas dire qu'elle est coupée.
 *
 * `attempts: 1` : un passage raté est repris au suivant — l'état vit en base.
 */
export const guideIaCronsQueue: Queue<GuideIaCronJobData, void, GuideIaCronJobType> | null =
  connection
    ? new Queue<GuideIaCronJobData, void, GuideIaCronJobType>("guide-ia-crons", {
        connection,
        defaultJobOptions: {
          ...defaultJobOptions,
          attempts: 1,
          removeOnComplete: { age: 7 * 24 * 3600, count: 50 },
          removeOnFail: { age: 30 * 24 * 3600, count: 100 },
        },
      })
    : null;

/**
 * 2026-09-27 — passages du réseau d'apporteurs : les rappels J+3 / J+7 de
 * l'invitation à l'échange (`relances-invitation-apporteur.ts`).
 *
 * File SÉPARÉE de `emails` pour la même raison que celle du guide : le passage
 * DÉCIDE, la file d'envoi ENVOIE. `attempts: 1` : un passage raté est repris le
 * lendemain — l'état vit en base, et un rappel n'est pas à la minute.
 */
export const apporteurCronsQueue: Queue<ApporteurCronJobData, void, ApporteurCronJobType> | null =
  connection
    ? new Queue<ApporteurCronJobData, void, ApporteurCronJobType>("apporteur-crons", {
        connection,
        defaultJobOptions: {
          ...defaultJobOptions,
          attempts: 1,
          removeOnComplete: { age: 7 * 24 * 3600, count: 50 },
          removeOnFail: { age: 30 * 24 * 3600, count: 100 },
        },
      })
    : null;

/** Cadence des rappels de l'invitation : 08:00 UTC, soit 10 h à Paris l'été, 9 h l'hiver. */
export const PATTERN_RELANCES_INVITATION = "0 8 * * *";

/**
 * Cadence du relevé des réponses des candidats dans la boîte Zoho Mail
 * (2026-09-27) : toutes les 15 minutes. Une réponse arrivée à 7 h 50 est vue
 * avant le passage des rappels de 8 h — qui ne lui écrit donc pas.
 */
export const PATTERN_REPONSES_ENTRANTES = "*/15 * * * *";

/**
 * Relevé du dossier « Envoyés » de Zoho (2026-12) : toutes les 15 minutes, décalé de :00 (relevé
 * des apporteurs) et de :07 (relevé des candidats) — jamais deux lectures de la même boîte à la
 * même minute.
 */
export const PATTERN_EMAILS_ZOHO_ENVOYES = "4,19,34,49 * * * *";
/**
 * Relevé des réponses des CONTACTS du site (lot L5b, 2026-12) : toutes les 15 minutes, décalé de :00
 * (apporteurs), :04 (envoyés) et :07 (candidats) — jamais deux lectures de la même boîte à la même minute.
 */
export const PATTERN_CONTACTS_REPONSES_ENTRANTES = "11,26,41,56 * * * *";
/**
 * Relevé des e-mails « non rangés » (2026-12) : toutes les 15 minutes, APRÈS les autres relevés de la même
 * boîte (:00, :04, :07, :11), qui rangent d'abord ce qui leur revient.
 */
export const PATTERN_EMAILS_NON_RANGES = "13,28,43,58 * * * *";
/**
 * Lot L4e : sonde de livraison, une fois par jour. 06:17 UTC envoie le message de contrôle ; 06:27,
 * 06:37 et 06:52 le cherchent dans la boîte (le dernier passage conclut « non reçu »). Hors des
 * minutes des autres relevés Zoho (:00, :04, :07 et leurs pas de 15 minutes). Posée MÊME
 * interrupteur éteint : le passage sort alors sans appel réseau.
 */
export const PATTERN_SONDE_LIVRAISON = "17,27,37,52 6 * * *";
/** DEM-1c : reprise des demandes à l'échéance de la fenêtre de rappel (toutes les 5 minutes). */
export const PATTERN_DEMANDES_REPRISE = "*/5 * * * *";
/** E7b : relances de l'entreprise après une demande d'une page (jours ouvrés, 8 h UTC). */
export const PATTERN_DEMANDES_PAGES = "0 8 * * 1-5";

/**
 * Cadence de l'invitation automatique (2026-09-28) : toutes les 5 minutes. Une
 * candidature est invitée 15 minutes après sa réception, donc entre 15 et
 * 20 minutes (`features/commercial-application/invitation-auto.ts`).
 */
export const PATTERN_INVITATION_AUTO = "*/5 * * * *";

/**
 * Cadence du passage quotidien du réseau d'apporteurs (démarrage manuel, 2026-10-05) :
 * 07:00 UTC, soit 9 h à Paris l'été, 8 h l'hiver — dans la plage des traitements de
 * jour. Confirmations tacites, fins de protection, commissions, vigilance
 * (`features/apporteurs-reseau/passage-quotidien.ts`).
 */
export const PATTERN_RESEAU_QUOTIDIEN = "0 7 * * *";

/**
 * 2026-10-06 — FACTURATION des commissions : TOUTES LES HEURES, à la minute 10 (UTC), hors de
 * l'heure ronde déjà chargée. Une commission est due dès que le client a payé à 100 % ; l'apporteur
 * reçoit son autofacture dans l'heure (contrat 5.1 ; objectif de virement : deux jours ouvrés). Récapitulatif
 * mensuel d'information : voir `releve-mensuel/` (il ne remplace pas l'autofacture). N'exécute que les
 * étapes « commissions » et « autofacturation » (`passerFacturationApporteurs`), idempotentes ;
 * le quotidien garde tout le reste.
 */
export const PATTERN_RESEAU_FACTURATION = "10 * * * *";
/**
 * 2026-11-27 — relevé mensuel des apporteurs : tous les jours à 9 h 30, heure de Paris. Le passage
 * ne fait quelque chose qu'à partir du 1ᵉʳ jour ouvré du mois ; les jours suivants sont le
 * rattrapage. Il PRÉPARE, il n'envoie JAMAIS d'e-mail à un apporteur (décision du dirigeant).
 */
export const PATTERN_RELEVE_MENSUEL = "30 9 * * *";

/**
 * 2026-11-15 — récap quotidien des demandes de clients (`alertes-clients/recap.ts`).
 * `attempts: 3` (reprise fixe de 5 minutes) : le jobId du jour de l'e-mail rend un rejeu sans danger,
 * et le rattrapage au démarrage du worker (`rattraperRecapSiManque`) reprend un passage manqué.
 */
export const alertesClientsCronsQueue: Queue<AlertesClientsCronJobData> | null = connection
  ? new Queue<AlertesClientsCronJobData>("alertes-clients-crons", {
      connection,
      defaultJobOptions: {
        ...defaultJobOptions,
        attempts: 3,
        backoff: { type: "fixed", delay: 5 * 60_000 },
        removeOnComplete: { age: 7 * 24 * 3600, count: 50 },
        removeOnFail: { age: 30 * 24 * 3600, count: 100 },
      },
    })
  : null;

/** 7 h 30 à PARIS : `tz` fait suivre l'heure d'été et d'hiver (jamais un décalage UTC écrit en dur). */
export const PATTERN_RECAP_CLIENTS = "30 7 * * *";
export const FUSEAU_RECAP_CLIENTS = "Europe/Paris";

/**
 * 2026-09-29 (chantier visio, PR 4) — le BALAYAGE du dossier client
 * (`server/visio/balayage.ts`) : rencontres des rendez-vous Calendly, rappel
 * « rendez-vous tenu sans compte rendu », battement. Passe par `connection`
 * (nulle si `BULLMQ_DISABLED`) comme toutes les files ; `attempts: 1` : un
 * passage raté est repris 5 minutes plus tard, l'état vit en base.
 */
export const visioBalayageQueue: Queue<VisioBalayageJobData> | null = connection
  ? new Queue<VisioBalayageJobData>("visio-balayage", {
      connection,
      defaultJobOptions: {
        ...defaultJobOptions,
        attempts: 1,
        removeOnComplete: { age: 24 * 3600, count: 50 },
        removeOnFail: { age: 7 * 24 * 3600, count: 100 },
      },
    })
  : null;

/**
 * Suivi des résultats de la chaîne éditoriale (C12) — file `chaine-suivi`, une tâche par jour.
 * Cron posé TOUJOURS ; l'interrupteur `CONTENT_CHAINE_SUIVI` est lu par le worker (éteint : rien).
 */
export const chaineSuiviQueue: Queue<ChaineSuiviJobData> | null = connection
  ? new Queue<ChaineSuiviJobData>("chaine-suivi", {
      connection,
      defaultJobOptions: {
        ...defaultJobOptions,
        attempts: 1,
        removeOnComplete: { age: 24 * 3600, count: 50 },
        removeOnFail: { age: 7 * 24 * 3600, count: 100 },
      },
    })
  : null;

/**
 * Porte qualité — cohortes (Q12) — file `content-cohortes`, une tâche par semaine.
 * Cron posé TOUJOURS ; l'interrupteur `CONTENT_PORTE_COHORTES` est lu par le worker (éteint :
 * aucune lecture ni écriture).
 */
export const contentCohortesQueue: Queue<PorteCohortesJobData> | null = connection
  ? new Queue<PorteCohortesJobData>("content-cohortes", {
      connection,
      defaultJobOptions: {
        ...defaultJobOptions,
        attempts: 1,
        removeOnComplete: { age: 24 * 3600, count: 50 },
        removeOnFail: { age: 7 * 24 * 3600, count: 100 },
      },
    })
  : null;

/**
 * Réécriture des articles « cas » (démarches concrètes) — file `cas-reecriture`, une tâche par
 * jour. Cron posé TOUJOURS ; l'interrupteur `CAS_REECRITURE_ACTIVE` est lu par le worker (éteint :
 * aucun accès base, Redis ou Claude). Le quota « une réécriture par jour » vit dans le module pur
 * `file-reecriture-cas.ts`, jamais ici.
 */
export const casReecritureQueue: Queue<FileReecritureCasJobData> | null = connection
  ? new Queue<FileReecritureCasJobData>("cas-reecriture", {
      connection,
      defaultJobOptions: {
        ...defaultJobOptions,
        attempts: 1,
        removeOnComplete: { age: 24 * 3600, count: 50 },
        removeOnFail: { age: 7 * 24 * 3600, count: 100 },
      },
    })
  : null;

/**
 * Pages des collaborateurs — file `equipe-textes` (amélioration des textes ; similarité en V1b).
 * Aucun cron : une tâche par demande. `attempts: 1` : une boucle d'erreurs coûterait de l'argent.
 */
export const equipeTextesQueue: Queue<EquipeTextesJobData> | null = connection
  ? new Queue<EquipeTextesJobData>(EQUIPE_TEXTES_QUEUE_NAME, {
      connection,
      defaultJobOptions: {
        ...defaultJobOptions,
        attempts: 1,
        removeOnComplete: { age: 24 * 3600, count: 200 },
        removeOnFail: { age: 7 * 24 * 3600, count: 200 },
      },
    })
  : null;

/** 9 h 37 à PARIS : après l'ingestion SEO (06 h 37) et le suivi éditorial (08 h 17). */
export const PATTERN_REECRITURE_CAS = "37 9 * * *";

/**
 * Mise à jour ciblée d'articles publiés — file `maj-articles`, une tâche par jour. Cron posé
 * TOUJOURS ; l'interrupteur `MAJ_ARTICLES_ACTIVE` est lu par le worker (éteint : aucun accès
 * base, Redis ou Claude). Rythme et quota vivent dans le module pur `file-maj-articles.ts`.
 */
export const majArticlesQueue: Queue<FileMajArticlesJobData> | null = connection
  ? new Queue<FileMajArticlesJobData>("maj-articles", {
      connection,
      defaultJobOptions: {
        ...defaultJobOptions,
        attempts: 1,
        removeOnComplete: { age: 24 * 3600, count: 50 },
        removeOnFail: { age: 7 * 24 * 3600, count: 100 },
      },
    })
  : null;

/** 10 h 07 à PARIS : après la réécriture des cas (09 h 37), pour ne pas se chevaucher. */
export const PATTERN_MAJ_ARTICLES = "7 10 * * *";

/**
 * Analyse hebdomadaire de la chaîne éditoriale (C15) — file `chaine-analyse`, une tâche par
 * semaine. Cron posé TOUJOURS ; l'interrupteur de la chaîne (`CONTENT_CHAINE_EDITORIALE`) est lu
 * par le worker : éteint, la tâche sort sans lire la base ni appeler de modèle.
 */
export const chaineAnalyseQueue: Queue<ChaineAnalyseJobData> | null = connection
  ? new Queue<ChaineAnalyseJobData>("chaine-analyse", {
      connection,
      defaultJobOptions: {
        ...defaultJobOptions,
        attempts: 1,
        removeOnComplete: { age: 7 * 24 * 3600, count: 50 },
        removeOnFail: { age: 30 * 24 * 3600, count: 100 },
      },
    })
  : null;

/**
 * Pilotage SEO (P4) — file `seo-pilotage` : collecte Search Console, rattrapage de l'historique,
 * purge. `attempts: 1` : un passage raté est repris au créneau suivant (l'état vit en base).
 * Les crons sont posés TOUJOURS ; l'interrupteur `CONTENT_PILOTAGE_SEO` est lu par le worker.
 */
export const seoPilotageQueue: Queue<SeoPilotageJobData> | null = connection
  ? new Queue<SeoPilotageJobData>("seo-pilotage", {
      connection,
      defaultJobOptions: {
        ...defaultJobOptions,
        attempts: 1,
        removeOnComplete: { age: 24 * 3600, count: 50 },
        removeOnFail: { age: 7 * 24 * 3600, count: 100 },
      },
    })
  : null;

/**
 * Chantier « Avis » (L8) — file `avis` : balayage QUOTIDIEN des invitations d'avis
 * (`server/reviews/balayage-invitations.ts`). `connection` est nulle si `BULLMQ_DISABLED`. `attempts: 1` :
 * un passage raté est repris le lendemain, l'état vit en base. Le balayage lit lui-même les interrupteurs
 * `avis.demandes.*` (éteints par défaut) : producteur branché ≠ e-mail envoyé.
 */
export const avisQueue: Queue<AvisJobData> | null = connection
  ? new Queue<AvisJobData>(AVIS_QUEUE_NAME, {
      connection,
      defaultJobOptions: {
        ...defaultJobOptions,
        attempts: 1,
        removeOnComplete: { age: 7 * 24 * 3600, count: 50 },
        removeOnFail: { age: 30 * 24 * 3600, count: 100 },
      },
    })
  : null;

/** Cadence du balayage des invitations d'avis : tous les jours à 9 h, heure de Paris. */
export const PATTERN_BALAYAGE_AVIS = "0 9 * * *";

/** Ouverture automatique des vagues de cas concrets (`workers/cas-concrets-vagues-worker.ts`). */
export const casConcretsVaguesQueue: Queue | null = connection
  ? new Queue("cas-concrets-vagues", {
      connection,
      defaultJobOptions: {
        ...defaultJobOptions,
        attempts: 1,
        removeOnComplete: { age: 24 * 3600, count: 50 },
        removeOnFail: { age: 7 * 24 * 3600, count: 100 },
      },
    })
  : null;
export const PATTERN_VAGUES_CAS_CONCRETS = "*/10 * * * *";

/** Ouverture automatique des pages d'apporteurs (`workers/pages-apporteurs-vagues-worker.ts`). */
export const pagesApporteursVaguesQueue: Queue | null = connection
  ? new Queue("pages-apporteurs-vagues", {
      connection,
      defaultJobOptions: {
        ...defaultJobOptions,
        attempts: 1,
        removeOnComplete: { age: 24 * 3600, count: 50 },
        removeOnFail: { age: 7 * 24 * 3600, count: 100 },
      },
    })
  : null;
/** Toutes les 10 minutes, décalé de 5 minutes des cas concrets. */
export const PATTERN_VAGUES_PAGES_APPORTEURS = "5-59/10 * * * *";

/** Cadence du balayage du dossier client : toutes les 5 minutes. */
export const PATTERN_BALAYAGE_VISIO = "*/5 * * * *";

/**
 * INT-T60-A — import MENSUEL de la table IDCC → OPCO (SIRO de France
 * compétences), consommé par `workers/opco-siro-import-worker.ts` en
 * concurrence 1. `attempts: 1` : un passage refusé laisse la table intacte et
 * se relance à la main (ou le mois suivant) ; le relancer seul retéléchargerait
 * 109 Mo pour le même refus.
 */
export const opcoSiroImportQueue: Queue<OpcoSiroImportJobData> | null = connection
  ? new Queue<OpcoSiroImportJobData>("opco-siro-import", {
      connection,
      defaultJobOptions: {
        ...defaultJobOptions,
        attempts: 1,
        removeOnComplete: { age: 400 * 24 * 3600, count: 12 },
        removeOnFail: { age: 400 * 24 * 3600, count: 24 },
      },
    })
  : null;

/** Le 20 de chaque mois, 06:00 À PARIS (fuseau porté par le répétable). */
export const PATTERN_IMPORT_SIRO = "0 6 20 * *";
export const FUSEAU_IMPORT_SIRO = "Europe/Paris";

/**
 * 2026-09-29 (chantier visio, PR 6) — la file `visio` du CIRCUIT du compte
 * rendu (transcription, extraction, vérification, rédaction, purge du son),
 * consommée par `workers/visio-worker.ts` en concurrence 1.
 *
 * `attempts: 1` : la reprise vit en base (`traitement_visio`), jamais dans
 * Redis. `removeOnFail: true` : l'identifiant d'une étape est déterministe
 * (`visio-<rencontre>-<étape>`, dédoublonnage) ; un job ÉCHOUÉ conservé
 * ferait ignorer par BullMQ toute remise en file de la même étape — elle
 * resterait « à faire » en base sans plus jamais s'exécuter.
 */
export const VISIO_QUEUE_NAME = "visio";
export const visioQueue: Queue<VisioJobData, void, VisioJobName> | null = connection
  ? new Queue<VisioJobData, void, VisioJobName>(VISIO_QUEUE_NAME, {
      connection,
      defaultJobOptions: { attempts: 1, removeOnComplete: true, removeOnFail: true },
    })
  : null;

/** Cadence du balayage du CIRCUIT visio (file `visio`) : toutes les 5 minutes. */
export const PATTERN_BALAYAGE_CIRCUIT_VISIO = "*/5 * * * *";

// =====================================================      },
// Content Generator V1 — Sprint 4/5 queues (§ 13.1 master prompt v1.7)
// ============================================================
//
// Toutes les queues content-gen utilisent `attempts: 3` par défaut (fail-soft
// sur API IA / Redis temporairement indisponible). Les workers correspondants
// vivent sous `src/server/queue/workers/content-*-worker.ts` et leurs
// `startXxxWorker()` doivent être appelés depuis `src/server/queue/worker.ts`
// au démarrage du process worker.

/** Worker primaire — pick ContentGenJob, lance generator, écrit ReviewQueue. */
export const contentGenQueue: Queue | null = connection
  ? new Queue("content-gen", {
      connection,
      defaultJobOptions: { ...defaultJobOptions, attempts: 3 },
    })
  : null;

/** Orchestrateur — pick CoverageCampaign running, crée ContentGenJob rows. */
export const contentOrchestratorQueue: Queue | null = connection
  ? new Queue("content-orchestrator", {
      connection,
      defaultJobOptions: { ...defaultJobOptions, attempts: 1 },
    })
  : null;

/** Boucle qualité — re-prompt sections sous-score (§ 27 v1.7). */
export const contentQualityImproverQueue: Queue | null = connection
  ? new Queue("content-quality-improver", {
      connection,
      defaultJobOptions: { ...defaultJobOptions, attempts: 2 },
    })
  : null;

/** RSS fetch — poll sources RSS configurées (§ 28 v1.7). */
export const contentRssFetchQueue: Queue | null = connection
  ? new Queue("content-rss-fetch", {
      connection,
      defaultJobOptions: { ...defaultJobOptions, attempts: 1 },
    })
  : null;

/** Similarity monitor — cron quotidien Jaccard scan (§ 25.5 v1.7). */
export const contentSimilarityMonitorQueue: Queue | null = connection
  ? new Queue("content-similarity-monitor", {
      connection,
      defaultJobOptions: { ...defaultJobOptions, attempts: 1 },
    })
  : null;

/** News lifecycle — cron quotidien archive RSS > 90j (§ 28.1 v1.7). */
export const contentNewsLifecycleQueue: Queue | null = connection
  ? new Queue("content-news-lifecycle", {
      connection,
      defaultJobOptions: { ...defaultJobOptions, attempts: 1 },
    })
  : null;

/** Publish — insère Article DB après review approuvée (§ 14.1 v1.7). */
export const contentPublishQueue: Queue | null = connection
  ? new Queue("content-publish", {
      connection,
      defaultJobOptions: { ...defaultJobOptions, attempts: 3 },
    })
  : null;

/** IndexNow — POST api.indexnow.org à chaque publication tier-1 (§ 9bis.1). */
export const contentIndexNowQueue: Queue | null = connection
  ? new Queue("content-indexnow", {
      connection,
      defaultJobOptions: { ...defaultJobOptions, attempts: 2 },
    })
  : null;

/**
 * Q/R post-process auto (§ 29 master prompt v1.7 — Pass B fix P0-7).
 *
 * Hook post-publish : pour chaque article content-gen publié, extraire les
 * 8 Q/R du payload (faqJson) et créer une FAQ row par Q/R avec
 * `isAutoGenerated=true` + `parentArticleId`. URL plate `/fr/faq/<slug>`.
 * Anti-thin HCU : enrichment ≥ 300 mots requis V1.5+ (V1 = skeleton).
 */
export const contentQaExtractQueue: Queue | null = connection
  ? new Queue("content-qa-extract", {
      connection,
      defaultJobOptions: { ...defaultJobOptions, attempts: 2 },
    })
  : null;

/**
 * Fact-check Perplexity (Sprint 12.5 V2).
 *
 * Hook post-publish : pour chaque article publié, extrait claims chiffrés
 * (%, montants, ratios, attributions) et appelle Perplexity Sonar pour
 * valider/refuter. Remplit Article.factCheckScore. Coût ~$0.005/article.
 */
export const contentFactCheckQueue: Queue | null = connection
  ? new Queue("content-fact-check", {
      connection,
      defaultJobOptions: { ...defaultJobOptions, attempts: 2 },
    })
  : null;

/**
 * Tier lifecycle (Sprint 10 V2) — cron mensuel 15 du mois 06:00 UTC.
 * Scan les Articles tier-2 publiés ≥ 30j (promote candidates CTR > 5 %) +
 * tier-1 publiés ≥ 60j (demote candidates CTR < 1 %). Lit GSC API (skeleton
 * V1, activation Sprint 10.5 quand credentials JWT fournis par Will).
 */
export const contentTierLifecycleQueue: Queue | null = connection
  ? new Queue("content-tier-lifecycle", {
      connection,
      defaultJobOptions: { ...defaultJobOptions, attempts: 1 },
    })
  : null;

/**
 * Keyword sync (Sprint 12.5 V2) — cron hebdo lundi 04:00 UTC.
 * Query GSC API + SerpAPI pour chaque article publié ≥ 7j → upsert
 * KeywordTracking rows (position, CTR, impressions, clicks, delta).
 * SKELETON V1 (skip silencieux sans credentials).
 */
export const contentKeywordSyncQueue: Queue | null = connection
  ? new Queue("content-keyword-sync", {
      connection,
      defaultJobOptions: { ...defaultJobOptions, attempts: 1 },
    })
  : null;

/**
 * Web Vitals monitor (audit final fix P0-3) — cron daily 02:30 UTC.
 * Calcule p75 LCP/INP/CLS/FCP/TTFB/TBT sur fenêtre 24h depuis
 * `WebVitalSample` table (RUM /api/vitals). Alerte Telegram tag
 * MONITORING si dépasse budget AGENTS.md. Snapshot stocké dans
 * ContentGenConfig.web_vitals_p75 pour dashboard admin.
 */
export const contentWebVitalsMonitorQueue: Queue | null = connection
  ? new Queue("content-web-vitals-monitor", {
      connection,
      defaultJobOptions: { ...defaultJobOptions, attempts: 1 },
    })
  : null;

/**
 * P2-29 (audit re-run 2026-05-15 AGENT 8) — PSI weekly monitor.
 * Cron Monday 03:00 UTC. Query PSI mobile sur 15 URLs stratégiques, persiste
 * dans WebVitalSample (navigationType=psi-lab), alerte Telegram si
 * Δ p75 PSI vs RUM > 50 %.
 */
export const contentPsiMonitorQueue: Queue | null = connection
  ? new Queue("content-psi-monitor", {
      connection,
      defaultJobOptions: { ...defaultJobOptions, attempts: 1 },
    })
  : null;

/**
 * Sprint A 2026-05-21 D-P5-3 — Rapport qualité hebdomadaire content-gen.
 * Cron lundi 7h00 UTC (≈ 8h CET). KPIs publiés/rejetés/coût/villes/anomalies.
 * Destinataire : WEEKLY_REPORT_EMAIL, sinon l'adresse de l'organisme
 * (`lib/destinataires-internes.ts`). Ce commentaire annonçait encore un repli
 * sur une boîte Gmail personnelle, qui n'existe plus.
 */
export const contentWeeklyReportQueue: Queue | null = connection
  ? new Queue("content-weekly-report", {
      connection,
      // W1-S6 : survivre à une coupure du relais (nouveaux essais après 1, 2 puis 4 min). Le
      // worker ne réessaie que si rien n'est parti.
      defaultJobOptions: {
        ...defaultJobOptions,
        attempts: 4,
        backoff: { type: "exponential", delay: 60_000 },
      },
    })
  : null;

/**
 * Sprint Campaign Controls (§ 25.2 v1.8 2026-05-22) — C.2
 * Scheduler worker — cron every-5min — startDate → running.
 */
export const contentSchedulerQueue: Queue | null = connection
  ? new Queue("content-gen-scheduler", {
      connection,
      defaultJobOptions: { ...defaultJobOptions, attempts: 1 },
    })
  : null;

/**
 * Sprint Campaign Controls (§ 25.2 v1.8 2026-05-22) — C.3
 * Deadline checker worker — cron 5 0 * * * — endDate auto-stop.
 */
export const contentDeadlineCheckerQueue: Queue | null = connection
  ? new Queue("content-gen-deadline-checker", {
      connection,
      defaultJobOptions: { ...defaultJobOptions, attempts: 1 },
    })
  : null;

/**
 * Phase F Sprint Perfection 2026 — Embeddings backfill daily 03:00 UTC.
 * Backfille les embeddings OpenAI (text-embedding-3-large, 1536 dims)
 * sur les articles publiés sans embedding (couche 4 dédup sémantique B.7).
 * Gate : OPENAI_EMBEDDINGS_ENABLED=true requis (défaut false).
 * Limite : 1 000 articles/run, cap OPENAI_EMBEDDINGS_MAX_TOKENS_PER_DAY.
 */
export const embeddingsBackfillQueue: Queue | null = connection
  ? new Queue("embeddings-backfill", {
      connection,
      defaultJobOptions: { ...defaultJobOptions, attempts: 1 },
    })
  : null;

/**
 * Sprint H 2026-05-22 — Brand Voice Drift Monitor (cron daily 04:00 UTC).
 * Calcule la similarité cosine embeddings article vs référence brand voice.
 * Alerte (needs_review) si < 0.70, drift warning si < 0.80.
 */
export const brandVoiceDriftMonitorQueue: Queue | null = connection
  ? new Queue("brand-voice-drift-monitor", {
      connection,
      defaultJobOptions: { ...defaultJobOptions, attempts: 1 },
    })
  : null;

/**
 * Phase 8 Sprint Keywords Perfection 2026-05-22 — Keyword opportunity detector (cron lundi 06:00 UTC).
 * Détecte les keywords position > 10 avec opportunité 'high' + alertes rank-drop.
 */
export const keywordOpportunityDetectorQueue: Queue | null = connection
  ? new Queue("keyword-opportunity-detector", {
      connection,
      defaultJobOptions: { ...defaultJobOptions, attempts: 1 },
    })
  : null;

/**
 * Sprint Final 2026-05-22 (P0-2 audit final) — Reset monthly cost counters cron
 * (1er du mois à 00:00 UTC). Sans ce cron, `resetMonthlyCostCounters()` n'est
 * jamais appelé, le compteur Redis du mois courant s'accumule indéfiniment et
 * le kill-switch global content-gen se déclenche à perpétuité dès le 1er mois.
 */
export const costCapResetQueue: Queue | null = connection
  ? new Queue("cost-cap-reset", {
      connection,
      defaultJobOptions: { ...defaultJobOptions, attempts: 1 },
    })
  : null;

/**
 * Observatoire IA 2026 — auto-update du snapshot + synthèse LLM (toutes les 6 h).
 * Recompute agrégats/segments/historique + régénère l'analyse si l'effectif a
 * changé + purge CF. Sans ce cron, les chiffres publics ne bougent que sur clic
 * admin « Recalculer le snapshot ».
 */
export const observatoireSnapshotQueue: Queue | null = connection
  ? new Queue("observatoire-snapshot", {
      connection,
      defaultJobOptions: { ...defaultJobOptions, attempts: 1 },
    })
  : null;

/**
 * Sprint Final 2026-05-22 (P0-3 audit final) — External links monthly HEAD
 * check cron (1er du mois à 02:00 UTC). Worker existait depuis Sprint External
 * Links Database 2026-05-22 mais n'avait pas de cron déclencheur.
 * Gate `EXTERNAL_LINKS_MONITOR_ENABLED=true` requise côté worker (no-op sinon).
 */
export const externalLinksMonitorQueue: Queue | null = connection
  ? new Queue("external-links-monitor", {
      connection,
      defaultJobOptions: { ...defaultJobOptions, attempts: 1 },
    })
  : null;

// Sprint Site Explorer Admin 2026-05-22 — inspection quotidienne + détection anomalies.
export const siteRouteInspectorQueue: Queue<SiteRouteInspectorJobData> | null = connection
  ? new Queue<SiteRouteInspectorJobData>("site-route-inspector", {
      connection,
      defaultJobOptions: { ...defaultJobOptions, attempts: 1 },
    })
  : null;

export const siteRouteAnomalyDetectorQueue: Queue<SiteRouteAnomalyDetectorJobData> | null =
  connection
    ? new Queue<SiteRouteAnomalyDetectorJobData>("site-route-anomaly-detector", {
        connection,
        defaultJobOptions: { ...defaultJobOptions, attempts: 1 },
      })
    : null;

// Onglet « Toutes les URLs » 2026-06-08 — découverte « vivante » + trafic GSC.
export const siteRouteDiscoveryQueue: Queue<SiteRouteDiscoveryJobData> | null = connection
  ? new Queue<SiteRouteDiscoveryJobData>("site-route-discovery", {
      connection,
      defaultJobOptions: { ...defaultJobOptions, attempts: 1 },
    })
  : null;

export const siteRouteGscQueue: Queue<SiteRouteGscJobData> | null = connection
  ? new Queue<SiteRouteGscJobData>("site-route-gsc", {
      connection,
      defaultJobOptions: { ...defaultJobOptions, attempts: 1 },
    })
  : null;

/**
 * Méta-cert 2026-05-15 AGENT 19 — health monitoring multi-check (cron hourly ; veille indexation : cron hebdomadaire dédié, P18).
 * Câble les helpers Telegram ready-to-call non-câblés :
 *  - `alertQueueStuck` (BullMQ waiting count stable > 30 min)
 *  - `alertSoft404Detected` (link-checker tier-1 HEAD samples)
 *  - `alertIndexationStagnant` (Article tier_1 sans `indexedAt` > 30 j)
 *
 * Cron pattern : `15 * * * *` (xx:15 every hour, décalé pour ne pas
 * coïncider avec content-orchestrator-cron à xx:00 / xx:15 / xx:30 / xx:45.
 */
export const contentMonitoringQueue: Queue | null = connection
  ? new Queue("content-monitoring", {
      connection,
      defaultJobOptions: { ...defaultJobOptions, attempts: 1 },
    })
  : null;

// ============================================================
// Image Bank V1 (Sprint 1-7 feat/image-bank-v1) — 4 queues
// Patch post-audit 2026-05-16 P1-2 + P1-4 (activation + retry/backoff).
// Constants : src/server/image-bank/constants.ts (ENRICH_ATTEMPTS=3,
// ENRICH_BACKOFF_DELAY_MS=5000).
// ============================================================

const IMAGE_BANK_JOB_OPTIONS = {
  ...defaultJobOptions,
  attempts: 3,
  backoff: { type: "exponential" as const, delay: 5_000 },
};

export const imageBankEnrichQueue: Queue<ImageBankEnrichJobData, void, string> | null = connection
  ? new Queue<ImageBankEnrichJobData, void, string>("image-bank-enrich", {
      connection,
      defaultJobOptions: IMAGE_BANK_JOB_OPTIONS,
    })
  : null;

export const imageBankImportQueue: Queue<ImageBankImportJobData, void, string> | null = connection
  ? new Queue<ImageBankImportJobData, void, string>("image-bank-import", {
      connection,
      defaultJobOptions: { ...IMAGE_BANK_JOB_OPTIONS, attempts: 2 },
    })
  : null;

// Import en masse de kit de formation (ZIP → documents-interventions).
export const kitImportQueue: Queue<KitImportJobData, void, string> | null = connection
  ? new Queue<KitImportJobData, void, string>("kit-import", { connection, defaultJobOptions })
  : null;

export async function enqueueKitImport(runId: string): Promise<void> {
  if (!kitImportQueue) {
    if (process.env.NODE_ENV !== "production" && !isBullmqDisabled()) {
      console.warn(`[bullmq] no connection, skipping enqueueKitImport(${runId})`);
    }
    return;
  }
  await kitImportQueue.add(`kit-import-${runId}`, { runId }, { jobId: `kit-import-${runId}` });
}

export const imageBankAutoConvertQueue: Queue<
  ImageBankAutoConvertJobData,
  { lqipBase64: string; slug: string },
  string
> | null = connection
  ? new Queue<ImageBankAutoConvertJobData, { lqipBase64: string; slug: string }, string>(
      AUTO_CONVERT_QUEUE_NAME,
      { connection, defaultJobOptions: { ...IMAGE_BANK_JOB_OPTIONS, attempts: 3 } },
    )
  : null;

export const imageBankTranslateQueue: Queue<ImageBankTranslateJobData, void, string> | null =
  connection
    ? new Queue<ImageBankTranslateJobData, void, string>("image-bank-translate", {
        connection,
        defaultJobOptions: IMAGE_BANK_JOB_OPTIONS,
      })
    : null;

export const imageBankCronsQueue: Queue<ImageBankCronJobData, void, ImageBankCronJobType> | null =
  connection
    ? new Queue<ImageBankCronJobData, void, ImageBankCronJobType>("image-bank-crons", {
        connection,
        defaultJobOptions: { ...IMAGE_BANK_JOB_OPTIONS, attempts: 1 },
      })
    : null;

// ============================================================
// Qualiopi — Formation Engine T4 (génération IA pédagogique).
// Env-gated côté worker ; queue toujours présente pour les Server Actions.
// ============================================================

// ============================================================
// Qualiopi — Formation Crons T6 (auto-transitions session : date_debut, cloture_auto).
// Queue séparée de formation-engine pour isolation des responsabilités.
// ============================================================

export const formationCronsQueue: Queue<FormationCronJobData, void, FormationCronJobType> | null =
  connection
    ? new Queue<FormationCronJobData, void, FormationCronJobType>("formation-crons", {
        connection,
        defaultJobOptions: { ...defaultJobOptions, attempts: 3 },
      })
    : null;

// ============================================================
// Qualiopi — Production documentaire au jalon (S5, 2026-08-26).
// Queue séparée de formation-crons : la production de PDF est LENTE (rendu
// react-pdf, upload R2) et ne doit jamais retarder les crons d'obligation
// légale (convocation, attestations) qui partagent leur file.
// ============================================================

export const documentsAutoQueue: Queue<DocumentsAutoJobData, void, DocumentsAutoJobType> | null =
  connection
    ? new Queue<DocumentsAutoJobData, void, DocumentsAutoJobType>("documents-auto", {
        connection,
        // `attempts: 1` : le passage suivant arrive dans l'heure et repart de
        // l'ÉTAT (pièces manquantes) — rejouer un passage raté doublerait le
        // travail sans rien rattraper de plus.
        defaultJobOptions: { ...defaultJobOptions, attempts: 1 },
      })
    : null;

export const formationEngineQueue: Queue<FormationEngineJobData> | null = connection
  ? new Queue<FormationEngineJobData>("formation-engine", {
      connection,
      defaultJobOptions: { ...defaultJobOptions, attempts: 3 },
    })
  : null;

/**
 * Enfile un job Formation Engine. No-op si BullMQ désactivé.
 * Utilisé par startGenerationAction + approveFileValidationAction.
 */
export async function enqueueFormationGeneration(data: FormationEngineJobData): Promise<void> {
  if (!formationEngineQueue) {
    if (process.env.NODE_ENV !== "production" && !isBullmqDisabled()) {
      console.warn(
        `[bullmq] no connection, skipping enqueueFormationGeneration(${data.formationId})`,
      );
    }
    return;
  }
  // jobId unique par formationId pour éviter les doublons de jobs en attente
  await formationEngineQueue.add(`formation-engine-${data.formationId}`, data, {
    jobId: `fme-${data.formationId}-${Date.now()}`,
  });
}

// ============================================================
// Chatbot (T-05) — ingestion RAG chat_kb_chunks (env-gated CHATBOT_ENABLED côté worker).
// ============================================================

export const chatbotIngestQueue: Queue | null = connection
  ? new Queue("chatbot-ingest", {
      connection,
      defaultJobOptions: { ...defaultJobOptions, attempts: 2 },
    })
  : null;

/** Enqueue une reconstruction de l'index RAG chatbot. No-op si BullMQ off. */
export async function enqueueChatbotIngest(): Promise<void> {
  if (!chatbotIngestQueue) {
    if (process.env.NODE_ENV !== "production" && !isBullmqDisabled()) {
      console.warn("[bullmq] no connection, skipping enqueueChatbotIngest");
    }
    return;
  }
  await chatbotIngestQueue.add("ingest", { tick: new Date().toISOString() });
}

// ============================================================
// Helpers d'enqueue typés (utilises par Server Actions)
// ============================================================

/**
 * Image Bank V1 — enqueue helpers (Server Actions / workers internal).
 *
 * No-op proprement si BullMQ désactivé ou pas de connection Redis (build
 * GH Actions avec REDIS_URL=stub.invalid). Pattern aligné sur `enqueueEmail`.
 */
export async function enqueueImageBankEnrich(data: ImageBankEnrichJobData): Promise<void> {
  if (!imageBankEnrichQueue) {
    if (process.env.NODE_ENV !== "production" && !isBullmqDisabled()) {
      console.warn(`[bullmq] no connection, skipping enqueueImageBankEnrich(${data.imageId})`);
    }
    return;
  }
  await imageBankEnrichQueue.add(`enrich-${data.imageId}`, data);
}

export async function enqueueImageBankImport(data: ImageBankImportJobData): Promise<void> {
  if (!imageBankImportQueue) {
    if (process.env.NODE_ENV !== "production" && !isBullmqDisabled()) {
      console.warn(
        `[bullmq] no connection, skipping enqueueImageBankImport(${data.originalFilename})`,
      );
    }
    return;
  }
  await imageBankImportQueue.add(`import-${data.batchId ?? "single"}-${Date.now()}`, data);
}

export async function enqueueImageBankTranslate(data: ImageBankTranslateJobData): Promise<void> {
  if (!imageBankTranslateQueue) {
    if (process.env.NODE_ENV !== "production" && !isBullmqDisabled()) {
      console.warn(
        `[bullmq] no connection, skipping enqueueImageBankTranslate(${data.imageId} ${data.sourceLang}→${data.targetLang})`,
      );
    }
    return;
  }
  await imageBankTranslateQueue.add(
    `translate-${data.imageId}-${data.sourceLang}-${data.targetLang}`,
    data,
  );
}

export async function enqueueImageBankAutoConvert(
  data: ImageBankAutoConvertJobData,
): Promise<void> {
  if (!imageBankAutoConvertQueue) {
    if (process.env.NODE_ENV !== "production" && !isBullmqDisabled()) {
      console.warn(
        `[bullmq] no connection, skipping enqueueImageBankAutoConvert(${data.targetSlug})`,
      );
    }
    return;
  }
  await imageBankAutoConvertQueue.add(`convert-${data.targetSlug}`, data, {
    jobId: data.targetSlug,
  });
}

/**
 * QNC L02 — l'envoi concerne-t-il une session d'essai, vers une adresse hors
 * liste blanche ? Si oui, il est journalisé (empreinte du destinataire, jamais
 * l'adresse) et ne part pas. Chargé à la demande : la plupart des envois ne
 * relèvent d'aucune session et ne lisent rien.
 */
async function essaiHorsListeBlanche(
  template: EmailJobName,
  to: string,
  options: { entityType?: string; entityId?: string } | undefined,
): Promise<boolean> {
  const { verdictEssaiDeLEntite } = await import("@/server/qualiopi/essai/contexte");
  const verdict = await verdictEssaiDeLEntite({
    entityType: options?.entityType ?? null,
    entityId: options?.entityId ?? null,
  });
  if (verdict !== "essai") return false;
  const [{ lireAdressesDEssai, destinatairesAutorises }, { journaliserSortieBloquee }] =
    await Promise.all([
      import("@/server/qualiopi/essai/liste-blanche"),
      import("@/server/qualiopi/essai/sorties"),
    ]);
  if (destinatairesAutorises([to], await lireAdressesDEssai())) return false;
  const { hashEmailForLookup } = await import("@/lib/security/email-hash");
  const empreinte = hashEmailForLookup(to);
  await journaliserSortieBloquee({
    canal: "email",
    cibleType: options?.entityType ?? "email",
    cibleId: options?.entityId ?? null,
    objet: template,
    empreintes: empreinte !== null ? [empreinte] : [],
  });
  return true;
}

/** Objet du gabarit, sans rendu HTML — pour l'affichage de la corbeille (lot 2). */
async function sujetLisible(
  template: EmailJobName,
  locale: "fr" | "en",
  payload: Record<string, unknown>,
): Promise<string> {
  try {
    const { sujetDuGabarit } = await import("@/lib/email/templates");
    return sujetDuGabarit(template, locale, payload);
  } catch {
    return template;
  }
}

/** Alerte console dédoublonnée : la corbeille n'a pas pu retenir un email (lot 2). */
async function signalerCorbeilleIndisponible(template: EmailJobName, to: string): Promise<void> {
  try {
    const { creerOuDedup } = await import("@/server/qualiopi/alertes/alertes-service");
    await creerOuDedup({
      code: "email_corbeille_indisponible",
      niveau: "critique",
      titre: "Un email à relire n'a pas pu être mis en attente — il n'est PAS parti",
      message:
        `« ${template} » vers ${redactEmail(to)} devait passer par la corbeille de validation, et la base n'a pas ` +
        `pu l'y écrire. Il n'a été ni envoyé, ni gardé : le renvoyer depuis son écran d'origine une ` +
        `fois Postgres rétabli. Tant que cette alerte est ouverte, aucun devis, convention ou facture ` +
        `n'est parti sans relecture — c'est voulu.`,
      // `cible_id` est un UUID : pas de clé texte ici (elle est dans le message et metadata).
      cibleType: "EmailOutbox",
      metadata: { template, destinataire: redactEmail(to) },
    });
  } catch (e) {
    console.error(
      "[bullmq] alerte « corbeille indisponible » impossible :",
      e instanceof Error ? e.message : String(e),
    );
  }
}

// OUT-1 — classes définies dans un module léger, ré-exportées ici pour les appelants de la file.
export { FileInjoignable, MiseEnFileIncertaine };

/** Résultat d'une course contre la montre ; le minuteur est toujours défait. */
async function avecDelai<T>(
  promesse: Promise<T>,
  ms: number,
): Promise<{ delaiDepasse: true } | { valeur: T }> {
  let minuteur: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promesse.then((valeur) => ({ valeur })),
      new Promise<{ delaiDepasse: true }>((resolve) => {
        minuteur = setTimeout(() => resolve({ delaiDepasse: true }), ms);
      }),
    ]);
  } finally {
    if (minuteur !== undefined) clearTimeout(minuteur);
  }
}

/**
 * OUT-1 — la file est-elle joignable ? Attend la connexion (≤ `DELAI_CONNEXION_FILE_MS`) puis
 * vérifie qu'elle est « ready » : sinon `FileInjoignable`, aucune commande n'a été émise.
 */
async function exigerFileJoignable(): Promise<void> {
  if (!emailsQueue) throw new FileInjoignable();
  const prete = await avecDelai(
    emailsQueue.waitUntilReady().then(
      () => true,
      () => false,
    ),
    DELAI_CONNEXION_FILE_MS,
  );
  if ("delaiDepasse" in prete || prete.valeur !== true || getBullConnection()?.status !== "ready") {
    throw new FileInjoignable();
  }
}

/**
 * OUT-1 — état réel de la tâche `outbox-<id>` dans la file : « presente » (attente, différée,
 * active, priorisée, terminée), « echouee » ou « absente ». La connexion (≤ 5 s) et la lecture
 * (≤ 5 s) ont chacune leur borne ; au-delà, ou file indisponible : `FileInjoignable`.
 */
export async function lireEtatTacheOutbox(cle: string): Promise<EtatTacheOutbox> {
  return (await lireTacheOutbox(cle)).etat;
}

/**
 * Le lien de signature porté par la charge d'une tâche, ou `null`. Il n'est lu QUE pour les
 * gabarits connus de `cleLienSignature` et sous SA clé : la clé `lien` d'un autre gabarit n'est
 * jamais lue (ni rendue, ni comparée).
 */
function urlSignatureDeLaCharge(data: unknown): string | null {
  if (data === null || typeof data !== "object") return null;
  const { template, payload } = data as { template?: unknown; payload?: unknown };
  if (typeof template !== "string") return null;
  const cle = cleLienSignature(template);
  if (cle === null) return null;
  if (payload === null || typeof payload !== "object") return null;
  const v = (payload as Record<string, unknown>)[cle];
  return typeof v === "string" && v !== "" ? v : null;
}

/**
 * OUT-1 — état de la tâche `outbox-<id>` ET lien de signature que sa charge porte (forme du job
 * inchangée : on lit `data.payload`). Mêmes bornes que `lireEtatTacheOutbox`. ⚠️ Le lien vaut
 * signature : il n'est ni journalisé ni mis dans un message.
 */
export async function lireTacheOutbox(
  cle: string,
): Promise<{ etat: EtatTacheOutbox; urlSignature: string | null }> {
  await exigerFileJoignable();
  const file = emailsQueue;
  if (!file) throw new FileInjoignable();
  const lecture = await avecDelai(
    (async (): Promise<{ etat: EtatTacheOutbox; urlSignature: string | null }> => {
      const job = await file.getJob(cle);
      if (!job) return { etat: "absente", urlSignature: null };
      const etat: EtatTacheOutbox = (await job.getState()) === "failed" ? "echouee" : "presente";
      return { etat, urlSignature: urlSignatureDeLaCharge(job.data) };
    })(),
    DELAI_LECTURE_FILE_MS,
  ).catch(() => {
    throw new FileInjoignable();
  });
  if ("delaiDepasse" in lecture) throw new FileInjoignable();
  return lecture.valeur;
}

/**
 * OUT-1 — l'envoi sous cette clé est-il déjà fait ou en file ? Tâche présente non échouée, ou
 * tâche absente (purgée) avec une dernière ligne de journal `sent` / `bounced`. Rend aussi le
 * lien de signature de la tâche (`null` si purgée ou sans lien). Lève `FileInjoignable` si la
 * file ou le journal ne répondent pas (rien n'est écrit).
 */
export async function sonderEnvoiOutboxAvecLien(
  cle: string,
): Promise<{ dejaFait: boolean; urlEnFile: string | null }> {
  const { etat, urlSignature } = await lireTacheOutbox(cle);
  // Lecture en base bornée (comme la file) : au-delà, `FileInjoignable`, rien n'est écrit.
  const lectureJournal = await avecDelai(lireDernierJournal(cle), DELAI_LECTURE_JOURNAL_MS).catch(
    () => {
      throw new FileInjoignable();
    },
  );
  if ("delaiDepasse" in lectureJournal) throw new FileInjoignable();
  const journal = lectureJournal.valeur;
  return { dejaFait: estDejaFait(etat, journal), urlEnFile: urlSignature };
}

/**
 * OUT-1 — relit la charge de la tâche juste après l'ajout : son lien de signature, `null` si elle
 * n'en porte pas (ou n'existe plus : purgée, donc rien à comparer), `"illisible"` si la lecture
 * échoue ou dépasse son délai.
 */
async function lireChargeApresAjout(cle: string): Promise<string | null | "illisible"> {
  const file = emailsQueue;
  if (!file) return "illisible";
  const lecture = await avecDelai(
    file.getJob(cle).then((job) => (job ? urlSignatureDeLaCharge(job.data) : null)),
    DELAI_LECTURE_FILE_MS,
  ).catch(() => ({ delaiDepasse: true as const }));
  if ("delaiDepasse" in lecture) return "illisible";
  return lecture.valeur;
}

export async function sonderEnvoiOutbox(cle: string): Promise<"deja_fait" | "a_faire"> {
  return (await sonderEnvoiOutboxAvecLien(cle)).dejaFait ? "deja_fait" : "a_faire";
}

export async function enqueueEmail(
  template: EmailJobName,
  to: string,
  locale: "fr" | "en",
  payload: Record<string, unknown>,
  options?: {
    delayMs?: number;
    marketing?: boolean;
    jobId?: string;
    /** Entité liée (traçabilité EmailLog) — ex. AlerteSysteme/alerteId. */
    entityType?: string;
    entityId?: string;
    /** PJ (clé R2, jamais de binaire dans Redis) — Hub facturation. */
    attachments?: Array<{
      filename: string;
      r2Key: string;
      contentType?: string;
      facultative?: boolean;
    }>;
    /**
     * Client concerné — sert au réglage d'automatisation PAR CLIENT (F60).
     * Sans lui, seules les règles globales s'appliquent.
     */
    clientId?: string | null;
    /**
     * Sujet lisible, utilisé UNIQUEMENT quand l'email part en validation :
     * l'écran d'approbation doit montrer quelque chose avant le rendu complet.
     * Sans lui, un email garé s'afficherait sous son nom technique.
     */
    sujet?: string;
    /**
     * Court-circuite la validation. Réservé à l'envoi DEPUIS la corbeille, une
     * fois l'email approuvé — sinon on bouclerait indéfiniment.
     */
    bypassValidation?: boolean;
    /**
     * 🛑 FORCE le garage en « E-mails à valider », quelles que soient les règles
     * d'automatisation (globales ou par client). Exigé par tout chemin qui
     * prépare un e-mail commercial SANS personne devant l'écran — la facture
     * générée le lendemain d'une session (2026-09-15). Ordre permanent de Will :
     * rien ne part à un client sans sa validation. Une règle `auto` posée pour
     * un client exprime un choix sur les envois qu'un humain déclenche ; elle ne
     * vaut pas consentement pour un automate.
     *
     * ⚠️ Sans effet avec `bypassValidation` (l'envoi DEPUIS la corbeille, après
     * approbation) : c'est précisément la sortie de la validation exigée.
     */
    exigerValidation?: boolean;
    /**
     * Objet forcé par l'admin depuis la corbeille (lot 2). Traverse la file tel
     * quel et prime sur l'objet du gabarit. Ne pas confondre avec `sujet`, qui
     * ne sert qu'à l'affichage de la corbeille.
     */
    sujetForce?: string;
    /**
     * Priorité BullMQ (lot L2, 2026-09-24). Un job SANS priorité passe avant
     * tout job priorisé : un envoi de faible urgence (le guide IA) en porte
     * une, pour que factures, convocations et liens de connexion — enfilés
     * sans — soient toujours servis d'abord quand le limiteur de 40/h mord.
     */
    priority?: number;
    /**
     * OUT-1 — identifiant de tâche d'un envoi approuvé depuis la corbeille (`outbox-<id>`).
     * Avec lui : la file doit répondre AVANT tout (sinon `FileInjoignable`, rien n'est en vol),
     * une tâche déjà là n'est pas dupliquée, une tâche échouée est retirée (« Réessayer »), et
     * un ajout sans réponse à temps lève `MiseEnFileIncertaine` (l'issue est inconnue).
     */
    cleOutbox?: string;
    /**
     * Retirer la tâche dès qu'elle finit (ADR 0086, espace client) : une charge qui porte un lien d'accès
     * ne reste pas dans Redis. `true` SEULEMENT : BullMQ appliquerait un âge ou un nombre à toute la file.
     * Absentes = `defaultJobOptions`, comme pour tous les autres envois.
     */
    removeOnComplete?: true;
    removeOnFail?: true;
  },
): Promise<{
  enqueued: boolean;
  /** OUT-1 : la tâche `outbox-<id>` existait déjà, rien n'a été ajouté. */
  dejaEnFile?: boolean;
  /**
   * OUT-1 : avec `dejaEnFile`, le lien de signature que porte la tâche en file (jamais journalisé :
   * il vaut signature). Absent si la tâche est purgée ou sans lien.
   */
  urlEnFile?: string;
  garePourValidation?: boolean;
  outboxId?: string;
  /** Envoi RETENU par la liste de suppression (adresse morte, désabonnement). */
  retenu?: MotifRetenue;
  /** La corbeille devait retenir cet email et n'a pas pu l'écrire : rien n'est parti (lot 2). */
  corbeilleIndisponible?: boolean;
  /** E-mail d'une session d'ESSAI vers une adresse hors liste blanche : bloqué (QNC L02). */
  essaiBloque?: boolean;
}> {
  if (!emailsQueue) {
    if (process.env.NODE_ENV !== "production" && !isBullmqDisabled()) {
      console.warn(
        `[bullmq] no connection, skipping enqueueEmail(${template}, ${redactEmail(to)})`,
      );
    }
    // Retour détectable : les appelants qui exigent une garantie de mise en file
    // (ex. reply admin) peuvent marquer un échec explicite au lieu d'un faux succès.
    return { enqueued: false };
  }
  // 🔴 QNC L02 — un e-mail d'une session d'ESSAI ne part que vers la liste
  // blanche des adresses d'essai. AVANT la corbeille : un e-mail garé puis
  // approuvé repasse ici (`bypassValidation`) et y est jugé de nouveau.
  if (await essaiHorsListeBlanche(template, to, options)) {
    return { enqueued: false, essaiBloque: true };
  }
  // 🔴 Audit e-mails 2026-09-02 — liste de suppression, AVANT la corbeille et
  // AVANT la file. Une adresse qui a rebondi dur ne reçoit plus rien ; une
  // personne désabonnée ne reçoit plus de marketing. Voir `suppression.ts` pour
  // les deux portées et le repli assumé (base muette = envoi maintenu).
  //
  // 2026-09-19 — le drapeau `sollicitation` voit aussi le PAYLOAD, et c'est ce
  // qui fait tenir la règle : le kit du dossier commencé partage le gabarit de
  // l'accusé immédiat et ne s'en distingue que par sa variante. Le nom du
  // gabarit seul ne suffit donc pas à savoir si l'opposition s'applique.
  const verdict = await verdictAvantEnvoi(to, {
    template,
    marketing: options?.marketing === true,
    sollicitation: estSollicitationSoumiseAOpposition(template, payload),
  });
  if (verdict.retenu) {
    await signalerRetenue(to, template, verdict);
    return { enqueued: false, retenu: verdict.motif };
  }
  // 🔴 Audit certification 2026-07-26 (F60) — corbeille de validation.
  //
  // Les emails commerciaux (relance d'impayé, devis, facture, contrat) sont
  // garés pour relecture ; la chaîne Qualiopi part seule. Voir `outbox-policy.ts`
  // pour le raisonnement — retenir une convocation exposerait un stagiaire à ne
  // jamais la recevoir, et les indicateurs 4, 9, 11, 30 et 32 en dépendent.
  //
  // 🔴 Lot 2 (2026-09-02) — le repli est FERMÉ. Jusqu'ici, une base Postgres
  // muette faisait retomber un devis, une convention ou une facture « à
  // valider » sur l'envoi DIRECT : la file Redis, elle, répondait. Le message
  // partait sans relecture, précisément quand la base était indisponible. On
  // n'enfile plus : on journalise, on alerte, et l'appelant reçoit un refus
  // explicite (`corbeilleIndisponible`) plutôt qu'un faux succès. Un email de
  // relecture qui attend vaut mieux qu'un email de relecture parti sans
  // relecture — c'est toute la raison d'être de la corbeille.
  if (options?.bypassValidation !== true) {
    const mode =
      options?.exigerValidation === true
        ? "validation"
        : await resoudreMode(template, options?.clientId ?? null);
    if (mode === "validation") {
      const outboxId = await garerPourValidation({
        template,
        recipient: to,
        locale,
        payload,
        // Lot 2 : l'objet affiché dans la corbeille est celui du gabarit, pas son
        // nom technique — `devis-envoi` ne dit rien à un admin, « Votre devis
        // AXI-2026-118 » si. Résolu à la demande pour ne pas charger les
        // gabarits (React Email) dans chaque appelant de la file.
        sujet: options?.sujet ?? (await sujetLisible(template, locale, payload)),
        clientId: options?.clientId ?? null,
        entityType: options?.entityType ?? null,
        entityId: options?.entityId ?? null,
        ...(options?.attachments ? { attachments: options.attachments } : {}),
        // CAMP-2 : la clé d'idempotence suit l'envoi en corbeille.
        ...(options?.jobId ? { jobId: options.jobId } : {}),
      });
      if (outboxId !== null) {
        return { enqueued: false, garePourValidation: true, outboxId };
      }
      console.error(
        `[bullmq] corbeille de validation INDISPONIBLE pour ${template} → ${redactEmail(to)} : ` +
          `l'email n'est PAS parti (il devait être relu). Vérifier Postgres, puis ré-émettre depuis l'écran d'origine.`,
      );
      await signalerCorbeilleIndisponible(template, to);
      return { enqueued: false, corbeilleIndisponible: true };
    }
  }

  const data: EmailJobData = {
    template,
    to,
    locale,
    payload,
    ...(options?.sujetForce ? { sujet: options.sujetForce } : {}),
    ...(options?.marketing ? { marketing: true } : {}),
    ...(options?.entityType ? { entityType: options.entityType } : {}),
    ...(options?.entityId ? { entityId: options.entityId } : {}),
    ...(options?.attachments && options.attachments.length > 0
      ? { attachments: options.attachments }
      : {}),
  };
  // `email-manuel` : suivi propre sur `emails_manuels`, comme les deux réponses.
  const journalise =
    template !== "submission-reply" &&
    template !== "candidature-reponse" &&
    template !== "email-manuel";
  const cleOutbox = options?.cleOutbox;
  const jobId = cleOutbox ?? options?.jobId ?? (journalise ? `email-${randomUUID()}` : undefined);
  const addOptions: Record<string, unknown> = {};
  if (options?.delayMs) addOptions["delay"] = options.delayMs;
  if (jobId) addOptions["jobId"] = jobId;
  if (options?.priority && options.priority > 0) addOptions["priority"] = options.priority;
  if (options?.removeOnComplete === true) addOptions["removeOnComplete"] = true;
  if (options?.removeOnFail === true) addOptions["removeOnFail"] = true;

  // 🔴 Audit du 2026-08-16 — la ligne « en attente » qui manquait.
  //
  // `EmailLogStatus.pending` existait au schéma et n'était JAMAIS écrit : le
  // worker ne créait la ligne qu'à l'issue de la tentative. Un job enfilé mais
  // jamais consommé — worker mort, Redis coupé — ne laissait donc aucune trace,
  // et la console affichait « 0 échec », rigoureusement indistinguable de
  // « aucun e-mail à envoyer ».
  //
  // On pose la ligne ICI, le worker la clôt. Une ligne restée `pending` est
  // désormais le signal d'une chaîne rompue, et `verifierSanteEmails()` la lit.
  //
  // 🔴 V1-C-11 — la ligne est écrite AVANT la mise en file, sous l'identifiant que le
  // job portera. Écrite après, un worker rapide pouvait terminer l'envoi entre les
  // deux : ne trouvant aucune ligne à clore, il créait la sienne (« envoyé »), puis
  // l'enfilage créait la seconde, restée « en attente » pour toujours — deux lignes
  // pour un envoi, et les relances qui les comptent (F34, F40/F41) sautaient un
  // rappel. Sans clé d'idempotence de l'appelant, l'identifiant est donc fabriqué ICI
  // (BullMQ refuse « : » et les identifiants entiers : `email-<uuid>` n'a ni l'un ni
  // l'autre). `await` volontaire : la fonction ne lève jamais (elle avale ses propres
  // erreurs).
  //
  // ⚠️ `candidature-reponse` est exclu pour la même raison que `submission-reply` : son suivi
  // est sur `JobApplicationReply`. Lui écrivait dans `email_logs` avant l'exclusion : 360 lignes
  // restées « en attente » en production. Ce qui suit décrit `submission-reply`, et vaut pour lui.
  //
  // ⚠️ `submission-reply` et `candidature-reponse` sont les SEULS gabarits exclus, et l'exclusion est
  // nécessaire, pas cosmétique. Ce chemin n'a jamais écrit dans `email_logs` :
  // il porte son propre suivi, plus riche, sur `SubmissionReply`
  // (`deliveryStatus` / `sentAt` / `failedAt` / `errorMsg` / `retryCount`), et
  // le worker sort par un `return` anticipé sans passer par `cloturerJournal`.
  // Deux conséquences si on l'enfilait ici :
  //   - la ligne resterait `pending` À VIE, et `verifierSanteEmails()` lèverait
  //     une alerte CRITIQUE « e-mails bloqués en file » dès la première réponse
  //     admin — une surveillance neuve qui crie sur son propre bruit se fait
  //     désarmer en trois jours ;
  //   - elle porterait `recipient: ""`, l'appelant passant une adresse vide
  //     exprès (aucune PII dans le payload de file, le worker la déchiffre
  //     depuis la base).
  // Le fait que la page « E-mails envoyés » omette les réponses admin reste un
  // constat OUVERT de l'audit — il se corrige côté lecture, pas en fabriquant
  // ici des lignes qui ne seront jamais closes.
  // OUT-1 — envoi depuis la corbeille : on s'assure AVANT toute écriture que la file répond.
  // Connexion non prête : aucune commande n'entre dans la file hors ligne d'ioredis, donc aucun
  // ajout ne peut rester en vol après la fermeture de la transaction de l'appelant.
  const debutOutbox = Date.now();
  if (cleOutbox !== undefined) {
    // Sonde (qui vérifie d'abord la connexion) sous le même budget : tâche présente, ou purgée mais journal `sent` / `bounced` →
    // déjà fait, ni ajout ni journal.
    const sonde = await sonderEnvoiOutboxAvecLien(cleOutbox);
    if (sonde.dejaFait) {
      return {
        enqueued: true,
        dejaEnFile: true,
        ...(sonde.urlEnFile !== null ? { urlEnFile: sonde.urlEnFile } : {}),
      };
    }
    const retrait = await avecDelai(
      (async () => {
        const existant = await emailsQueue.getJob(cleOutbox);
        // « Réessayer » : BullMQ ignorerait sinon l'ajout sous un identifiant existant.
        if (existant && (await existant.getState()) === "failed") await existant.remove();
      })(),
      DELAI_LECTURE_FILE_MS,
    ).catch(() => {
      throw new FileInjoignable();
    });
    if ("delaiDepasse" in retrait) throw new FileInjoignable();
  }

  let lignePosee: string | null = null;
  if (journalise) {
    const ecritureJournal = journaliserEnAttente({
      template,
      recipient: to,
      locale,
      marketing: options?.marketing === true,
      jobId,
      // Le verrou anti-doublon ne sert qu'à une clé de l'appelant : `email-<uuid>` est unique.
      cleAppelant: options?.jobId !== undefined || cleOutbox !== undefined,
      // L'échéance, et non la seule date de création : sans elle, un envoi
      // différé volontairement (relances apporteur J+2 / J+7) se lit comme une
      // file non consommée dès la 16e minute. `delayMs` absent ⇒ échéance
      // immédiate, ce qui redonne exactement `createdAt`.
      dueAt: new Date(Date.now() + (options?.delayMs ?? 0)),
      ...(options?.entityType ? { entityType: options.entityType } : {}),
      ...(options?.entityId ? { entityId: options.entityId } : {}),
    });
    if (cleOutbox === undefined) {
      lignePosee = await ecritureJournal;
    } else {
      // OUT-1 (R6) — borne de l'écriture du journal en mode outbox, AVANT tout ajout : au-delà,
      // `FileInjoignable` et rien n'est ajouté. L'écriture déjà en vol peut encore aboutir : on
      // lui accroche donc la clôture en échec de sa ligne (la sonde vient de confirmer qu'aucune
      // tâche n'existe et rien n'a été ajouté). Sans cela, la ligne « en attente » resterait
      // sans tâche, hors de portée du balayage (qui ne lit que les lignes « approuvé ») et
      // l'alerte « e-mails bloqués en file » partirait à tort. Sans borne, la transaction de
      // l'appelant pouvait être fermée par Prisma pendant que cette écriture attendait.
      const cloreSiAboutit = (): void => {
        ecritureJournal
          .then((id) =>
            id
              ? marquerEchecMiseEnFile(id, "Mise en file impossible : l'e-mail n'est pas parti.")
              : undefined,
          )
          .catch(() => undefined);
      };
      ecritureJournal.catch(() => undefined);
      const ecrite = await avecDelai(ecritureJournal, DELAI_ECRITURE_JOURNAL_MS).catch(() => {
        throw new FileInjoignable();
      });
      if ("delaiDepasse" in ecrite) {
        cloreSiAboutit();
        throw new FileInjoignable();
      }
      lignePosee = ecrite.valeur;
    }
  }

  // OUT-1 (C3) — en mode outbox, pas de ligne « en attente » rendue = journal en panne ou ligne
  // déjà close ailleurs : on n'ajoute RIEN (le balayage ne saurait pas qu'un ajout est en vol).
  if (cleOutbox !== undefined && journalise && lignePosee === null) {
    throw new FileInjoignable();
  }

  try {
    const ajout = emailsQueue.add(
      template,
      data,
      Object.keys(addOptions).length > 0 ? addOptions : undefined,
    );
    if (cleOutbox !== undefined) {
      // Un ajout resté sans réponse peut encore aboutir : on ne le tient pas pour un échec.
      ajout.catch(() => undefined);
      // Budget GLOBAL : le reste de l'enveloppe, jamais moins de 10 s (connexion et lecture
      // comprises, l'ajout garde de quoi aboutir : pas d'« incertaine » artificielle).
      const reste = Math.max(
        DELAI_MISE_EN_FILE_OUTBOX_MS - DELAI_CONNEXION_FILE_MS - DELAI_LECTURE_FILE_MS,
        DELAI_MISE_EN_FILE_OUTBOX_MS - (Date.now() - debutOutbox),
      );
      const issue = await avecDelai(ajout, reste);
      // La ligne du journal reste « en attente » : vraie tant qu'on ne sait pas.
      if ("delaiDepasse" in issue) throw new MiseEnFileIncertaine();
      // Contrôle APRÈS l'ajout : BullMQ ignore sans rien dire un ajout sous un `jobId` existant
      // (une tentative précédente arrivée tard). La tâche qui vit porte-t-elle NOTRE lien ?
      const urlPassee = urlSignatureDeLaCharge(data);
      if (urlPassee !== null) {
        const relue = await lireChargeApresAjout(cleOutbox);
        // Relecture impossible : on ne sait pas quel lien porte la tâche → issue inconnue
        // (aucun jeton n'est défait, rien n'est marqué ; le balayage tranche).
        if (relue === "illisible") throw new MiseEnFileIncertaine();
        if (relue !== null && relue !== urlPassee) {
          return { enqueued: true, dejaEnFile: true, urlEnFile: relue };
        }
      }
    } else {
      await ajout;
    }
  } catch (e) {
    if (e instanceof MiseEnFileIncertaine) throw e;
    // File injoignable : aucun job n'existe, donc aucun worker ne clora la ligne. On
    // referme celle que CET enfilage a posée, désignée par son `id` (jamais celle d'un
    // autre enfilage de la même clé, dont le job vit peut-être), puis l'erreur de la file
    // remonte à l'appelant, inchangée.
    //
    // 🔴 En ÉCHEC, jamais « annulé » : `dejaTente` et les lecteurs des campagnes ne
    // mettent de côté que `failed`. Une ligne « annulé » comptait comme une relance déjà
    // tentée, et la relance à clé fixe ne repartait plus (relecture de la PR #1537).
    if (lignePosee) {
      await marquerEchecMiseEnFile(
        lignePosee,
        "Mise en file impossible : l'e-mail n'est pas parti.",
      );
    }
    throw e;
  }

  return { enqueued: true };
}

/**
 * Retire de la file e-mail un job ÉCHOUÉ portant `jobId`, pour qu'un ré-envoi sous la même clé
 * soit réellement ajouté (BullMQ ignore sans rien dire un `add` sous un identifiant existant, et
 * un job en échec reste 30 jours). Ne touche jamais un job en attente, actif, différé ou terminé.
 * Ne lève pas : en cas de doute, rien n'est retiré.
 */
export async function retirerJobEmailEchoue(jobId: string): Promise<boolean> {
  try {
    if (!emailsQueue) return false;
    const job = await emailsQueue.getJob(jobId);
    if (!job) return false;
    if ((await job.getState()) !== "failed") return false;
    await job.remove();
    return true;
  } catch {
    return false;
  }
}

// Le hub de notifications n'importe pas ce module (garde graphe-worker) : il y trouve l'enfileur
// par ce registre. Le worker charge `queues.ts` statiquement, donc la pose a toujours lieu.
poserChargeurEnfileurEmail(async () => enqueueEmail);

/**
 * Boot des cron jobs recurrents — appele une seule fois au demarrage du
 * worker (`pnpm worker`). Utilise des repeatable jobs BullMQ.
 *
 * Sprint 15 fix Fork 1 W2 : avant `add()` on supprime tout repeat existant
 * pour le meme jobId (idempotence en HA scaling — sinon plusieurs workers
 * accumulent des entrees dans repeat: ZSET).
 */
export async function bootRepeatableJobs(): Promise<void> {
  // ⚠️ Le garde ne dépend QUE de `retentionPurgeQueue` (purge RGPD, vivante).
  //    Avant l'audit 2026-07-09 il exigeait aussi des queues booking legacy
  //    (supprimées depuis) : la purge RGPD quotidienne était donc silencieusement
  //    court-circuitée si l'une d'elles manquait. Bug latent corrigé.
  if (!retentionPurgeQueue) {
    if (process.env.NODE_ENV !== "production") {
      console.warn("[bullmq] no connection, skipping bootRepeatableJobs");
    }
    return;
  }

  // Sprint 24 / D3 — RGPD purge quotidienne 03:00 UTC. VIVANT — toujours planifié.
  await retentionPurgeQueue.removeRepeatable(
    "tick",
    { pattern: "0 3 * * *" },
    "retention-purge-cron",
  );
  await retentionPurgeQueue.add(
    "tick",
    { tick: new Date().toISOString() },
    { repeat: { pattern: "0 3 * * *" }, jobId: "retention-purge-cron" },
  );

  // 2026-10-15 — pièces jointes du formulaire de contact : envois abandonnés
  // (repris à 1 h) et objets temporaires (supprimés à 24 h). Toutes les heures,
  // à la 23e minute, sur la même file (aiguillage par nom de tâche dans
  // `retention-purge-worker.ts`).
  await retentionPurgeQueue.removeRepeatable(
    "pieces-jointes-contact",
    { pattern: "23 * * * *" },
    "pieces-jointes-contact-cron",
  );
  await retentionPurgeQueue.add(
    "pieces-jointes-contact",
    { tick: new Date().toISOString() },
    { repeat: { pattern: "23 * * * *" }, jobId: "pieces-jointes-contact-cron" },
  );

  // ── Sondage Calendly (2026-08-09) — VIVANT, c'est le canal de RDV réel ─────
  //
  // Trois passes à trois cadences, pour tenir le quota de 60 requêtes/minute de
  // l'API Calendly. Le raisonnement complet est dans l'en-tête de
  // `workers/calendly-poll-worker.ts` — NE PAS accélérer `refresh` sans le lire.
  if (calendlyPollQueue) {
    const calendlySchedule: Array<{
      type: CalendlyPollJobType;
      pattern: string;
      jobId: string;
    }> = [
      // Découverte des réservations prises sur calendly.com : à la minute.
      // C'est CE passage qui porte la promesse « moins de 60 s ».
      { type: "discover", pattern: "* * * * *", jobId: "calendly-discover-cron" },
      // Annulations et déplacements : toutes les 10 min (jusqu'à ~50 requêtes).
      { type: "refresh", pattern: "*/10 * * * *", jobId: "calendly-refresh-cron" },
      // Fraîcheur des créneaux de `/appel` : toutes les 2 min, ZÉRO requête
      // Calendly (cette passe invalide un cache, elle n'interroge personne).
      // Elle existe pour le seul cas que le webhook ne peut pas voir : un
      // rendez-vous posé à la main dans Google Agenda ou sur l'iPhone. Calendly
      // ferme le créneau en 11 s et ne prévient personne — mesuré le 2026-08-26,
      // avec 13 min de décalage constatées sur le site.
      { type: "revalidate-slots", pattern: "*/2 * * * *", jobId: "calendly-slots-revalidate-cron" },
      // Messages de rendez-vous (confirmation, J-1, H-1) : TOUTES LES MINUTES,
      // ZERO requete Calendly (lecture en base seulement). A la minute parce que
      // la confirmation part dans ce passage : a */5, l'e-mail arrivait ~5 min
      // apres la reservation (mesure 2026-10-06 : reservation 14:35, e-mail
      // 14:40) alors que les pages promettent quelques minutes. La fenetre des
      // rappels (15 min) est QUINZE fois cette cadence : un passage saute est
      // rattrape par les suivants, et les marqueurs distincts empechent tout
      // doublon d'e-mail.
      { type: "rappel-h1", pattern: "* * * * *", jobId: "calendly-rappel-h1-cron" },
    ];

    // 🔴 Purge EXHAUSTIVE avant ré-enregistrement, et pas le
    // `removeRepeatable(type, { pattern }, jobId)` utilisé partout ailleurs dans
    // ce fichier : celui-ci ne sait retirer QUE le pattern qu'on lui passe. Le
    // jour où l'on change une cadence, l'ancienne entrée reste dans Redis — les
    // repeatable jobs y PERSISTENT — et les DEUX se déclenchent. Sur une file
    // qui tourne à la minute et consomme un quota API, ce doublon silencieux
    // coûterait cher et ne se verrait nulle part. On liste donc l'existant et on
    // retire tout ce qui n'est plus au programme.
    const wanted = new Set(calendlySchedule.map((s) => `${s.type}|${s.pattern}`));
    for (const existing of await calendlyPollQueue.getRepeatableJobs()) {
      if (!wanted.has(`${existing.name}|${existing.pattern}`)) {
        await calendlyPollQueue.removeRepeatableByKey(existing.key);
        console.warn(
          `[bullmq] calendly-poll : entrée répétable obsolète retirée (${existing.name} @ ${existing.pattern})`,
        );
      }
    }

    for (const { type, pattern, jobId } of calendlySchedule) {
      await calendlyPollQueue.add(
        type,
        { type, tick: new Date().toISOString() },
        { repeat: { pattern }, jobId },
      );
    }
  }

  // ── Lot L2 — balayage de l'outbox CRM ────────────────────────────────────
  // Toutes les 10 minutes. C'est le RATTRAPAGE : l'émission immédiate est un
  // confort, ce passage est la garantie de livraison. Il tourne même quand le
  // drapeau `CRM_SYNC_ENABLED` est à OFF — et ne trouve alors rien, puisque
  // dans cet état aucune ligne n'est jamais écrite.
  if (crmSyncQueue) {
    await crmSyncQueue.removeRepeatable(
      "sweep",
      { pattern: "*/10 * * * *" },
      "crm-sync-sweep-cron",
    );
    await crmSyncQueue.add(
      "sweep",
      { type: "sweep" },
      { repeat: { pattern: "*/10 * * * *" }, jobId: "crm-sync-sweep-cron" },
    );

    // ── Lot L5 — réconciliation QUOTIDIENNE ────────────────────────────────
    // 04 h 30 UTC : creux de trafic, et surtout APRÈS que la nuit a laissé au
    // balayage toutes ses chances de rattraper. Comparer avant les rattrapages
    // ferait remonter comme « manquant » ce qui n'était que « pas encore parti ».
    //
    // Le balayage donne la FRAÎCHEUR, ce passage donne la GARANTIE : il compare
    // les enregistrements source aux `subject_ref` réellement émis et journalise
    // ses compteurs même quand tout va bien (l'absence de nouvelles doit être
    // visible, leçon IndexNow). Drapeau à OFF ⇒ sortie immédiate.
    await crmSyncQueue.removeRepeatable(
      "reconcile",
      { pattern: "30 4 * * *" },
      "crm-sync-reconcile-cron",
    );
    await crmSyncQueue.add(
      "reconcile",
      { type: "reconcile" },
      { repeat: { pattern: "30 4 * * *" }, jobId: "crm-sync-reconcile-cron" },
    );

    // ── Synchro AUTOMATIQUE du dossier client (25/10/2026) ────────────────
    // Toutes les 15 minutes : relit les dossiers clients et pose en outbox ceux
    // qui ont changé depuis le dernier envoi (le sweep ci-dessus les émet).
    // Drapeau `CRM_SYNC_DOSSIER_ENABLED` fermé ⇒ le passage ne lit rien.
    await crmSyncQueue.removeRepeatable(
      "dossiers",
      { pattern: "*/15 * * * *" },
      "crm-sync-dossiers-cron",
    );
    await crmSyncQueue.add(
      "dossiers",
      { type: "dossiers" },
      { repeat: { pattern: "*/15 * * * *" }, jobId: "crm-sync-dossiers-cron" },
    );

    // ── Réseau apporteurs (V2-24) — drapeau fermé ⇒ le passage ne lit rien ──
    await crmSyncQueue.removeRepeatable(
      "reseau",
      { pattern: "7-59/15 * * * *" },
      "crm-sync-reseau-cron",
    );
    await crmSyncQueue.add(
      "reseau",
      { type: "reseau" },
      { repeat: { pattern: "7-59/15 * * * *" }, jobId: "crm-sync-reseau-cron" },
    );
  }

  // ── Lot L4 — intégration au vivier à J+30 ────────────────────────────────
  // Une fois par jour à 05:00 UTC (créneau libre : 03:00 et 04:00 sont déjà
  // chargés — purge RGPD, embeddings, brand-voice). La cadence quotidienne
  // suffit : la règle porte sur des JOURS, pas sur des minutes, et un passage
  // manqué est rattrapé par le suivant sans perte (l'état vit en base).
  //
  // Il tourne même quand les drapeaux sont à OFF — et ne trouve alors rien,
  // puisque dans cet état aucune candidature n'a jamais été informée.
  if (vivierCronsQueue) {
    await vivierCronsQueue.removeRepeatable(
      "integrate-stock",
      { pattern: "0 5 * * *" },
      "vivier-integrate-stock-cron",
    );
    await vivierCronsQueue.add(
      "integrate-stock",
      { type: "integrate-stock", tick: new Date().toISOString() },
      { repeat: { pattern: "0 5 * * *" }, jobId: "vivier-integrate-stock-cron" },
    );
  }

  // ── Lot L2 — guide IA : rattrapage horaire + sentinelle quotidienne ──────
  // Rattrapage à la 7ᵉ minute de chaque heure (hors des créneaux ronds déjà
  // chargés). Sentinelle à 06:40 UTC : après la nuit, avant la journée de Will.
  if (guideIaCronsQueue) {
    await guideIaCronsQueue.removeRepeatable(
      "rattrapage",
      { pattern: "7 * * * *" },
      "guide-ia-rattrapage-cron",
    );
    await guideIaCronsQueue.add(
      "rattrapage",
      { type: "rattrapage", tick: new Date().toISOString() },
      { repeat: { pattern: "7 * * * *" }, jobId: "guide-ia-rattrapage-cron" },
    );
    await guideIaCronsQueue.removeRepeatable(
      "sentinelle",
      { pattern: "40 6 * * *" },
      "guide-ia-sentinelle-cron",
    );
    await guideIaCronsQueue.add(
      "sentinelle",
      { type: "sentinelle", tick: new Date().toISOString() },
      { repeat: { pattern: "40 6 * * *" }, jobId: "guide-ia-sentinelle-cron" },
    );
    // Lot guide réseau 3 — preuve de l'accord de la page « Recevoir le guide » : une fois par
    // jour (04:23 UTC, hors des créneaux déjà chargés), mise à l'écart des accords jamais
    // vérifiés après N jours. Le répétable est posé en permanence ; c'est l'INTERRUPTEUR
    // (`PREUVE_PAGE_GUIDE_ECART_ENABLED`, éteint par défaut) qui décide — éteint, le passage
    // sort sans lire la base.
    await guideIaCronsQueue.removeRepeatable(
      "preuves",
      { pattern: "23 4 * * *" },
      "guides-reseau-preuves-cron",
    );
    await guideIaCronsQueue.add(
      "preuves",
      { type: "preuves", tick: new Date().toISOString() },
      { repeat: { pattern: "23 4 * * *" }, jobId: "guides-reseau-preuves-cron" },
    );
  }

  // ── 2026-09-27 — rappels J+3 / J+7 de l'invitation à l'échange apporteur ─
  // Une fois par jour, 08:00 UTC : une heure de bureau pour la personne qui
  // reçoit le rappel (10 h à Paris l'été, 9 h l'hiver), hors des créneaux de
  // nuit déjà chargés. Purge EXHAUSTIVE comme pour Calendly : le jour où la
  // cadence change, l'ancienne entrée ne doit pas continuer à se déclencher —
  // deux passages le même jour ne doubleraient pas un rappel (jobId
  // déterministe), mais personne ne saurait plus lequel fait foi.
  if (apporteurCronsQueue) {
    const programme: Array<{
      type: ApporteurCronJobType;
      pattern: string;
      jobId: string;
      tz?: string;
    }> = [
      // 2026-10-26 (ordre de Will) : le passage quotidien des rappels J+3 / J+7 est
      // RETIRÉ du programme — la purge ci-dessous l'ôte de la file au démarrage du
      // worker. Plus aucun rappel d'invitation ne part, même après une mise en ligne.
      {
        type: "reponses-entrantes" as const,
        pattern: PATTERN_REPONSES_ENTRANTES,
        jobId: "apporteur-reponses-entrantes-cron",
      },
      // 2026-12 : posée MÊME interrupteur éteint — le passage se tait alors sans appel réseau.
      // La charge reste `{ type, tick }` : aucune donnée d'un e-mail dans Redis.
      {
        type: "emails-zoho-envoyes" as const,
        pattern: PATTERN_EMAILS_ZOHO_ENVOYES,
        jobId: "apporteur-emails-zoho-envoyes-cron",
      },
      // Lot L5b : posée MÊME interrupteur éteint — le passage se tait alors, sans appel réseau ni lecture
      // de base. La charge reste `{ type, tick }` : aucune donnée d'un e-mail dans Redis.
      {
        type: "contacts-reponses-entrantes" as const,
        pattern: PATTERN_CONTACTS_REPONSES_ENTRANTES,
        jobId: "apporteur-contacts-reponses-entrantes-cron",
      },
      // E-mails non rangés : posée MÊME interrupteur éteint — le passage sort alors sans appel réseau ni
      // lecture de base. La charge reste `{ type, tick }` : aucune donnée d'un e-mail dans Redis.
      {
        type: "emails-non-ranges" as const,
        pattern: PATTERN_EMAILS_NON_RANGES,
        jobId: "apporteur-emails-non-ranges-cron",
      },
      // L4e : posée MÊME interrupteur éteint (`SONDE_LIVRAISON_ENABLED`) — rien n'est envoyé ni lu.
      {
        type: "sonde-livraison" as const,
        pattern: PATTERN_SONDE_LIVRAISON,
        jobId: "apporteur-sonde-livraison-cron",
      },
      // DEM-1c : posée MÊME interrupteur éteint — le passage sort alors sans écrire.
      {
        type: "demandes-reprise" as const,
        pattern: PATTERN_DEMANDES_REPRISE,
        jobId: "apporteur-demandes-reprise-cron",
      },
      // E7b : posée MÊME interrupteur éteint — le passage sort alors sans lire la base.
      {
        type: "demandes-pages" as const,
        pattern: PATTERN_DEMANDES_PAGES,
        jobId: "apporteur-demandes-pages-cron",
      },
      {
        type: "invitation-auto" as const,
        pattern: PATTERN_INVITATION_AUTO,
        jobId: "apporteur-invitation-auto-cron",
      },
      {
        type: "reseau-quotidien" as const,
        pattern: PATTERN_RESEAU_QUOTIDIEN,
        jobId: "apporteur-reseau-quotidien-cron",
      },
      {
        type: "reseau-facturation" as const,
        pattern: PATTERN_RESEAU_FACTURATION,
        jobId: "apporteur-reseau-facturation-cron",
      },
      {
        type: "releve-mensuel" as const,
        pattern: PATTERN_RELEVE_MENSUEL,
        jobId: "apporteur-releve-mensuel-cron",
        tz: "Europe/Paris",
      },
    ];
    const wanted = new Set(programme.map((s) => `${s.type}|${s.pattern}`));
    for (const existing of await apporteurCronsQueue.getRepeatableJobs()) {
      if (!wanted.has(`${existing.name}|${existing.pattern}`)) {
        await apporteurCronsQueue.removeRepeatableByKey(existing.key);
        console.warn(
          `[bullmq] apporteur-crons : entrée répétable obsolète retirée (${existing.name} @ ${existing.pattern})`,
        );
      }
    }
    for (const { type, pattern, jobId, tz } of programme) {
      await apporteurCronsQueue.add(
        type,
        { type, tick: new Date().toISOString() },
        { repeat: { pattern, ...(tz ? { tz } : {}) }, jobId },
      );
    }
  }

  // ── 2026-09-29 — balayage du dossier client et de l'enregistreur (visio) ──
  // Purge EXHAUSTIVE d'abord (un seul répétable, cadence à jour), puis ajout
  // TOUJOURS (V1, F1) : le passage porte la clôture d'office et les purges de
  // l'enregistreur. `DOSSIER_BALAYAGE_ENABLED` n'est lu que par le worker,
  // pour la seule partie « dossier client ».
  if (visioBalayageQueue) {
    for (const existing of await visioBalayageQueue.getRepeatableJobs()) {
      await visioBalayageQueue.removeRepeatableByKey(existing.key);
    }
    await visioBalayageQueue.add(
      "balayage",
      { tick: new Date().toISOString() },
      { repeat: { pattern: PATTERN_BALAYAGE_VISIO }, jobId: "visio-balayage-cron" },
    );
  }

  // ── Cas concrets — horloge de l'ouverture automatique des vagues, toutes les 10 minutes ──
  if (casConcretsVaguesQueue) {
    for (const existing of await casConcretsVaguesQueue.getRepeatableJobs()) {
      await casConcretsVaguesQueue.removeRepeatableByKey(existing.key);
    }
    await casConcretsVaguesQueue.add(
      "passage",
      {},
      {
        repeat: { pattern: PATTERN_VAGUES_CAS_CONCRETS, tz: "Europe/Paris" },
        jobId: "cas-concrets-vagues-cron",
      },
    );
  }

  // ── Pages d'apporteurs — horloge de l'ouverture automatique, toutes les 10 minutes ──
  if (pagesApporteursVaguesQueue) {
    for (const existing of await pagesApporteursVaguesQueue.getRepeatableJobs()) {
      await pagesApporteursVaguesQueue.removeRepeatableByKey(existing.key);
    }
    await pagesApporteursVaguesQueue.add(
      "passage",
      {},
      {
        repeat: { pattern: PATTERN_VAGUES_PAGES_APPORTEURS, tz: "Europe/Paris" },
        jobId: "pages-apporteurs-vagues-cron",
      },
    );
  }

  // ── Chantier « Avis » (L8) — balayage quotidien des invitations, 9 h Paris ──
  // Purge EXHAUSTIVE d'abord (un seul répétable, cadence à jour), puis ajout. Interrupteurs
  // `avis.demandes.*` éteints par défaut : le passage sort sans rien lire ni envoyer.
  if (avisQueue) {
    for (const existing of await avisQueue.getRepeatableJobs()) {
      await avisQueue.removeRepeatableByKey(existing.key);
    }
    await avisQueue.add(
      AVIS_INVITATIONS_JOB_NAME,
      { tache: AVIS_INVITATIONS_JOB_NAME },
      {
        repeat: { pattern: PATTERN_BALAYAGE_AVIS, tz: "Europe/Paris" },
        jobId: "avis-invitations-cron",
      },
    );
  }

  // ── Pilotage SEO (P4) — collecte, rattrapage, purge ──────────────────────
  // Purge EXHAUSTIVE d'abord (cadences à jour), ajout TOUJOURS : l'interrupteur
  // `CONTENT_PILOTAGE_SEO` est lu par le worker, qui sort sans rien faire s'il est éteint.
  if (seoPilotageQueue) {
    for (const existing of await seoPilotageQueue.getRepeatableJobs()) {
      await seoPilotageQueue.removeRepeatableByKey(existing.key);
    }
    const programmeSeo = [
      { tache: "ingestion-gsc", pattern: PATTERN_SEO_INGESTION, tz: FUSEAU_SEO_PILOTAGE },
      { tache: "rattrapage-gsc", pattern: PATTERN_SEO_RATTRAPAGE, tz: undefined },
      { tache: "inspection", pattern: PATTERN_SEO_INSPECTION, tz: FUSEAU_SEO_PILOTAGE },
      { tache: "purge", pattern: PATTERN_SEO_PURGE, tz: FUSEAU_SEO_PILOTAGE },
      { tache: "robots-ia", pattern: PATTERN_SEO_ROBOTS_IA, tz: FUSEAU_SEO_PILOTAGE },
      { tache: "recalcul", pattern: PATTERN_SEO_RECALCUL, tz: FUSEAU_SEO_PILOTAGE },
      { tache: "panel-geo", pattern: PATTERN_SEO_PANEL_GEO, tz: FUSEAU_SEO_PILOTAGE },
      { tache: "bing-releve", pattern: PATTERN_SEO_BING_RELEVE, tz: FUSEAU_SEO_PILOTAGE },
      // Lot 1 SEO-GSC : les trois noms d'un coup. `propositions` et `mesure-effets` sautent
      // « non branché » tant qu'un lot suivant n'injecte pas son module dans le worker.
      { tache: "opportunites", pattern: PATTERN_SEO_OPPORTUNITES, tz: FUSEAU_SEO_PILOTAGE },
      { tache: "propositions", pattern: PATTERN_SEO_PROPOSITIONS, tz: FUSEAU_SEO_PILOTAGE },
      { tache: "mesure-effets", pattern: PATTERN_SEO_MESURE_EFFETS, tz: FUSEAU_SEO_PILOTAGE },
      // Lot 9 : à la FIN (un ancien worker ignore le nom). Éteinte par `CITABILITE_ENABLED`.
      { tache: "citabilite", pattern: PATTERN_SEO_CITABILITE, tz: FUSEAU_SEO_PILOTAGE },
      // Lot 23 : à la FIN (un ancien worker ignore le nom).
      { tache: "meta-statiques", pattern: PATTERN_SEO_META_STATIQUES, tz: FUSEAU_SEO_PILOTAGE },
      // Lot 16 : à la fin.
      { tache: "exploration", pattern: PATTERN_SEO_EXPLORATION, tz: FUSEAU_SEO_PILOTAGE },
      // Lot 26 : à la fin, éteinte par `EXPLORATION_DOSSIERS_ENABLED`.
      {
        tache: "exploration-dossiers",
        pattern: PATTERN_SEO_EXPLORATION_DOSSIERS,
        tz: FUSEAU_SEO_PILOTAGE,
      },
      // Lot 15 : à la fin (un ancien worker ignore le nom). Éteinte par `SEO_SONDES_ENABLED`.
      { tache: "sondes", pattern: PATTERN_SEO_SONDES, tz: FUSEAU_SEO_PILOTAGE },
      // P-ia-13 : mensuelle, à la fin (un ancien worker ignore le nom). Éteinte par `ENTITE_SONDE_ENABLED`.
      { tache: "entite", pattern: PATTERN_SEO_ENTITE, tz: FUSEAU_SEO_PILOTAGE },
      // P-mesure-10 : à la fin (un ancien worker ignore le nom). Éteint par `SEO_RAPPORT_MENSUEL_ENABLED`.
      { tache: "rapport-mensuel", pattern: PATTERN_SEO_RAPPORT_MENSUEL, tz: FUSEAU_SEO_PILOTAGE },
      { tache: "liens", pattern: PATTERN_SEO_LIENS, tz: FUSEAU_SEO_PILOTAGE },
      // Lot 24 : à la FIN (un ancien worker ignore les noms). Éteintes par défaut.
      { tache: "ingestion-gsc-types", pattern: PATTERN_SEO_GSC_TYPES, tz: FUSEAU_SEO_PILOTAGE },
      { tache: "apparences-gsc", pattern: PATTERN_SEO_APPARENCES, tz: FUSEAU_SEO_PILOTAGE },
      // Lot 25 : à la FIN (un ancien worker ignore le nom). Éteinte par `HOTE_ENABLED`.
      { tache: "hote", pattern: PATTERN_SEO_HOTE, tz: FUSEAU_SEO_PILOTAGE },
      // Lot 30 : à la FIN (un ancien worker ignore le nom). Éteinte par `CONTROLE_IMAGES_ENABLED`.
      { tache: "controle-images", pattern: PATTERN_SEO_CONTROLE_IMAGES, tz: FUSEAU_SEO_PILOTAGE },
      // Lot 31 : à la FIN (un ancien worker ignore le nom).
      { tache: "sources-site", pattern: PATTERN_SEO_SOURCES_SITE, tz: FUSEAU_SEO_PILOTAGE },
      // Lot 22 : à la FIN (un ancien worker ignore le nom). Éteinte par `MAJ_ARTICLES_OPPORTUNITES`.
      { tache: "propositions-maj", pattern: PATTERN_SEO_PROPOSITIONS_MAJ, tz: FUSEAU_SEO_PILOTAGE },
      // Lot 29 : à la FIN (un ancien worker ignore le nom). Éteinte par `TENDANCES_INDEXATION_ENABLED`.
      {
        tache: "tendances-indexation",
        pattern: PATTERN_SEO_TENDANCES,
        tz: FUSEAU_SEO_PILOTAGE,
      },
      // H12 : à la FIN, avant les alertes qui la lisent. Éteinte par `EXPLORATION_STATS_GSC_ENABLED`.
      {
        tache: "stats-exploration-gsc",
        pattern: PATTERN_SEO_STATS_EXPLORATION_GSC,
        tz: FUSEAU_SEO_PILOTAGE,
      },
      // H8 : à la FIN, avant les alertes qui la lisent. Éteint par `EXPLORATION_SONDEUR_ROBOTS_ENABLED`.
      {
        tache: "sondeur-robots",
        pattern: PATTERN_SEO_SONDEUR_ROBOTS,
        tz: FUSEAU_SEO_PILOTAGE,
      },
      // Alertes e-mail immédiates : à la FIN (un ancien worker ignore le nom). Éteintes par `CONTENT_PILOTAGE_ALERTES`.
      { tache: "alertes", pattern: PATTERN_SEO_ALERTES, tz: FUSEAU_SEO_PILOTAGE },
      // V2-1 : à la FIN (un ancien worker ignore le nom). Éteint par `SEO_COHERENCE_PLAN_ENABLED`.
      { tache: "coherence-plan", pattern: PATTERN_SEO_COHERENCE_PLAN, tz: FUSEAU_SEO_PILOTAGE },
      // V2-2 : à la FIN (un ancien worker ignore le nom). Éteint par `SEO_BATTEMENT_ENABLED`.
      { tache: "battement", pattern: PATTERN_SEO_BATTEMENT, tz: FUSEAU_SEO_PILOTAGE },
      // V2-4 : à la FIN (un ancien worker ignore le nom). Éteint par `SEO_INVENTAIRE_ENABLED`.
      { tache: "inventaire-urls", pattern: PATTERN_SEO_INVENTAIRE, tz: FUSEAU_SEO_PILOTAGE },
      // V2-4 b : à la FIN (un ancien worker ignore le nom). Éteinte par `SEO_INSPECTION_HORS_LISTE_ENABLED`.
      {
        tache: "inspection-hors-liste",
        pattern: PATTERN_SEO_INSPECTION_HORS_LISTE,
        tz: FUSEAU_SEO_PILOTAGE,
      },
      // P-dc-1 : à la FIN (un ancien worker ignore le nom). Éteint par `JSONLD_VALIDATEUR_ENABLED`.
      {
        tache: "jsonld-validateur",
        pattern: PATTERN_SEO_JSONLD_VALIDATEUR,
        tz: FUSEAU_SEO_PILOTAGE,
      },
      // P-bing-5 : à la FIN (un ancien worker ignore le nom). Éteint par `BING_RELEVE_ENABLED`.
      { tache: "bing-releve-jour", pattern: PATTERN_SEO_BING_RELEVE_JOUR, tz: FUSEAU_SEO_PILOTAGE },
      // P-gsc-5 : à la FIN (un ancien worker ignore le nom). Éteint par `GSC_MARQUE_OFFICIELLE_ENABLED`.
      {
        tache: "etalonnage-marque",
        pattern: PATTERN_SEO_ETALONNAGE_MARQUE,
        tz: FUSEAU_SEO_PILOTAGE,
      },
      // V2-3 (K5) : à la FIN (un ancien worker ignore le nom). Éteints par `SEO_MOTIFS_JOUR_ENABLED`.
      { tache: "motifs-jour", pattern: PATTERN_SEO_MOTIFS_JOUR, tz: FUSEAU_SEO_PILOTAGE },
      // V2-8 (K10) : à la FIN (un ancien worker ignore le nom). Éteinte par `SEO_PROPOSITIONS_MOTIFS_ENABLED`.
      {
        tache: "propositions-motifs",
        pattern: PATTERN_SEO_PROPOSITIONS_MOTIFS,
        tz: FUSEAU_SEO_PILOTAGE,
      },
      // P-gsc-4 : à la FIN (un ancien worker ignore le nom). Éteinte par `GSC_HORAIRE_ENABLED`.
      { tache: "gsc-horaire", pattern: PATTERN_SEO_GSC_HORAIRE, tz: FUSEAU_SEO_PILOTAGE },
      // P-dc-7 : à la FIN (un ancien worker ignore le nom). Éteint par `INSPECTION_FAMILLES_ENABLED`.
      {
        tache: "echantillon-familles",
        pattern: PATTERN_SEO_ECHANTILLON_FAMILLES,
        tz: FUSEAU_SEO_PILOTAGE,
      },
      // P-obs-6 : à la FIN (un ancien worker ignore le nom). Éteint par `EXPLORATION_HORAIRE_ENABLED`.
      {
        tache: "analytique-horaire",
        pattern: PATTERN_SEO_ANALYTIQUE_HORAIRE,
        tz: FUSEAU_SEO_PILOTAGE,
      },
      // N13 : à la FIN (un ancien worker ignore le nom). Éteinte par `SEO_ENRICHIS_SERIE_ENABLED`.
      { tache: "enrichis-serie", pattern: PATTERN_SEO_ENRICHIS_SERIE, tz: FUSEAU_SEO_PILOTAGE },
      // P-sitemap-1 : à la FIN (un ancien worker ignore le nom). Éteinte par `SEO_PLANS_DU_SITE_ENABLED`.
      { tache: "plans-du-site", pattern: PATTERN_SEO_PLANS_DU_SITE, tz: FUSEAU_SEO_PILOTAGE },
      // R18 : à la FIN (un ancien worker ignore le nom). Éteinte par `SOURCES_TRAFIC_ENABLED`.
      { tache: "sources-trafic", pattern: PATTERN_SEO_SOURCES_TRAFIC, tz: FUSEAU_SEO_PILOTAGE },
      // Retraits d'offres expirées vers Google : à la FIN (un ancien worker ignore le nom). Éteinte par `GOOGLE_INDEXING_API_ENABLED`.
      { tache: "offres-google", pattern: PATTERN_SEO_OFFRES_GOOGLE, tz: FUSEAU_SEO_PILOTAGE },
      // G2-1 : à la FIN (un ancien worker ignore le nom). Éteinte par `SEO_VEILLE_GOOGLE_ENABLED`.
      { tache: "veille-google", pattern: PATTERN_SEO_VEILLE_GOOGLE, tz: FUSEAU_SEO_PILOTAGE },
      // G2-2 : mensuelle, à la FIN. Même interrupteur que G2-1.
      {
        tache: "veille-docs-google",
        pattern: PATTERN_SEO_VEILLE_DOCS_GOOGLE,
        tz: FUSEAU_SEO_PILOTAGE,
      },
      // G6 : à la FIN (un ancien worker ignore le nom). Éteinte par `SEO_PAGES_TEMOINS_ENABLED`.
      { tache: "pages-temoins", pattern: PATTERN_SEO_PAGES_TEMOINS, tz: FUSEAU_SEO_PILOTAGE },
      // P-gsc-2 : à la FIN (un ancien worker ignore le nom). Éteinte par `SEO_GSC_IA_GENERATIVE_ENABLED`.
      {
        tache: "gsc-ia-generative",
        pattern: PATTERN_SEO_GSC_IA_GENERATIVE,
        tz: FUSEAU_SEO_PILOTAGE,
      },
      // O12 : à la FIN (un ancien worker ignore le nom). Éteinte par `SEO_EMAILS_GSC_ENABLED`.
      { tache: "emails-gsc", pattern: PATTERN_SEO_EMAILS_GSC, tz: FUSEAU_SEO_PILOTAGE },
      // R19 : à la FIN (un ancien worker ignore le nom). Éteinte par `CLARITY_LECTURE_ENABLED`.
      { tache: "clarity", pattern: PATTERN_SEO_CLARITY, tz: FUSEAU_SEO_PILOTAGE },
    ] as const;
    for (const { tache, pattern, tz } of programmeSeo) {
      // P-mesure-2 : avec l'archive jour × type, le relevé des apparences devient quotidien.
      const motif =
        tache === "apparences-gsc" && process.env["GSC_APPARENCES_ARCHIVE_ENABLED"] === "true"
          ? PATTERN_SEO_APPARENCES_QUOTIDIEN
          : pattern;
      await seoPilotageQueue.add(
        tache,
        { tache, tick: new Date().toISOString() },
        {
          repeat: tz ? { pattern: motif, tz } : { pattern: motif },
          jobId: `seo-pilotage-${tache}-cron`,
        },
      );
    }
  }

  // ── Chaîne éditoriale C12 — suivi des résultats (08 h 17 à Paris, après l'ingestion de 06 h 37).
  if (chaineSuiviQueue) {
    for (const existing of await chaineSuiviQueue.getRepeatableJobs()) {
      await chaineSuiviQueue.removeRepeatableByKey(existing.key);
    }
    await chaineSuiviQueue.add(
      "suivi-resultats",
      { tache: "suivi-resultats", tick: new Date().toISOString() },
      {
        repeat: { pattern: PATTERN_CHAINE_SUIVI, tz: FUSEAU_SEO_PILOTAGE },
        jobId: "chaine-suivi-suivi-resultats-cron",
      },
    );
  }

  // ── Porte qualité Q12 — instantané hebdomadaire des cohortes (lundi 08 h 47 à Paris,
  // après le suivi de 08 h 17). Le drapeau est lu par le worker, qui sort sans rien faire.
  if (contentCohortesQueue) {
    for (const existing of await contentCohortesQueue.getRepeatableJobs()) {
      await contentCohortesQueue.removeRepeatableByKey(existing.key);
    }
    await contentCohortesQueue.add(
      "instantane",
      { tick: new Date().toISOString() },
      {
        repeat: { pattern: PATTERN_PORTE_COHORTES, tz: FUSEAU_SEO_PILOTAGE },
        jobId: "content-cohortes-instantane-cron",
      },
    );
  }

  // ── Réécriture des articles « cas » (démarches concrètes) — une tâche par jour, 09 h 37 Paris.
  // Purge exhaustive d'abord (un seul répétable, cadence à jour). Le drapeau
  // `CAS_REECRITURE_ACTIVE` est lu par le worker, qui sort sans rien lire quand il est éteint ;
  // le quota « une réécriture par jour » est tenu par le module pur, pas par cette planification.
  if (casReecritureQueue) {
    for (const existing of await casReecritureQueue.getRepeatableJobs()) {
      await casReecritureQueue.removeRepeatableByKey(existing.key);
    }
    await casReecritureQueue.add(
      "reecriture-quotidienne",
      { tick: new Date().toISOString() },
      {
        repeat: { pattern: PATTERN_REECRITURE_CAS, tz: FUSEAU_SEO_PILOTAGE },
        jobId: "cas-reecriture-quotidienne-cron",
      },
    );
  }

  // ── Mise à jour ciblée d'articles publiés — une tâche par jour, 10 h 07 Paris. Drapeau
  // `MAJ_ARTICLES_ACTIVE` lu par le worker (éteint : rien n'est lu).
  if (majArticlesQueue) {
    for (const existing of await majArticlesQueue.getRepeatableJobs()) {
      await majArticlesQueue.removeRepeatableByKey(existing.key);
    }
    // Un seul instant pour les deux ajouts ci-dessous : le tick du cron et la date UTC
    // qui sert de clé d'idempotence à l'amorçage ne peuvent pas tomber de part et
    // d'autre de minuit.
    const maintenant = new Date();
    const tick = maintenant.toISOString();
    await majArticlesQueue.add(
      "maj-articles-quotidienne",
      { tick },
      {
        repeat: { pattern: PATTERN_MAJ_ARTICLES, tz: FUSEAU_SEO_PILOTAGE },
        jobId: "maj-articles-quotidienne-cron",
      },
    );

    // ── Amorçage : un premier passage TOUT DE SUITE après la mise en ligne, sans attendre
    // le cron de 10 h 07. Sans lui, un déploiement à 11 h laisse la file muette jusqu'au
    // lendemain matin — une journée entière d'attente pour le correctif qu'on vient de
    // mettre en ligne.
    //
    // Le jobId porte la DATE UTC du jour, et c'est lui seul qui rend l'ajout idempotent :
    // BullMQ ignore un `add` dont le jobId existe déjà (en attente, actif, ou terminé tant
    // qu'il n'a pas été purgé — `removeOnComplete.count` le garde). Plusieurs redémarrages
    // le même jour donnent donc le MÊME identifiant, donc UN seul passage. Le lendemain la
    // date change : nouvel amorçage, un par jour au plus.
    //
    // Ce passage ne coûte rien tant que `MAJ_ARTICLES_ACTIVE` n'est pas exactement "true" :
    // le worker sort avant toute lecture base, Redis ou Claude (cf. `runMajArticlesJob`).
    // Le rythme, le quota et le plafond ne bougent pas — c'est le même passage que le cron,
    // simplement plus tôt.
    //
    // INTERRUPTEUR ÉTEINT : pas d'amorçage. Un passage qui sort en « desactive » consommerait quand
    // même le jobId du jour (`removeOnComplete`) : allumé plus tard dans la journée, l'amorçage
    // serait ignoré. Le cron de 10 h 07 reste posé dans tous les cas.
    if (process.env["MAJ_ARTICLES_ACTIVE"] === "true") {
      await majArticlesQueue.add(
        "maj-articles-amorcage",
        { tick },
        {
          jobId: `maj-articles-amorcage-${tick.slice(0, 10)}`,
          attempts: 1,
          removeOnComplete: { count: 50 },
          removeOnFail: { count: 100 },
        },
      );
    }
  }

  // ── Chaîne éditoriale C15 — analyse hebdomadaire (lundi 09 h 17 à Paris) ──
  if (chaineAnalyseQueue) {
    for (const existing of await chaineAnalyseQueue.getRepeatableJobs()) {
      await chaineAnalyseQueue.removeRepeatableByKey(existing.key);
    }
    await chaineAnalyseQueue.add(
      "chaine-analyse-hebdo",
      { tache: "chaine-analyse-hebdo", tick: new Date().toISOString() },
      {
        repeat: { pattern: PATTERN_CHAINE_ANALYSE, tz: FUSEAU_SEO_PILOTAGE },
        jobId: "chaine-analyse-hebdo-cron",
      },
    );
  }

  // ── INT-T60-A — import mensuel de la table IDCC → OPCO ────────────────
  // Purge exhaustive d'abord (un seul répétable, cadence à jour). Le drapeau
  // `IDCC_OPCO_IMPORT_ENABLED` est lu par le worker, au passage.
  if (opcoSiroImportQueue) {
    for (const existing of await opcoSiroImportQueue.getRepeatableJobs()) {
      await opcoSiroImportQueue.removeRepeatableByKey(existing.key);
    }
    await opcoSiroImportQueue.add(
      "import-mensuel",
      { tick: new Date().toISOString() },
      {
        repeat: { pattern: PATTERN_IMPORT_SIRO, tz: FUSEAU_IMPORT_SIRO },
        jobId: "opco-siro-import-cron",
      },
    );
  }

  // ── 2026-11-15 — récap quotidien des demandes de clients, 7 h 30 Paris ──
  // Purge EXHAUSTIVE d'abord (un seul répétable, cadence à jour : une ancienne entrée UTC
  // enverrait deux récaps par jour), puis ajout.
  if (alertesClientsCronsQueue) {
    for (const existing of await alertesClientsCronsQueue.getRepeatableJobs()) {
      await alertesClientsCronsQueue.removeRepeatableByKey(existing.key);
    }
    await alertesClientsCronsQueue.add(
      "recap-quotidien",
      { tick: new Date().toISOString() },
      {
        repeat: { pattern: PATTERN_RECAP_CLIENTS, tz: FUSEAU_RECAP_CLIENTS },
        jobId: "alertes-clients-recap-cron",
      },
    );
  }

  // ── 2026-09-29 — balayage du CIRCUIT visio (chantier visio, PR 6) ──────
  // Toujours posé : inerte tant qu'aucun enregistrement n'est déposé (aucun
  // appel à OpenAI). Purge exhaustive d'abord (un seul répétable, cadence à jour).
  if (visioQueue) {
    for (const existing of await visioQueue.getRepeatableJobs()) {
      await visioQueue.removeRepeatableByKey(existing.key);
    }
    await visioQueue.add(
      "balayage",
      { v: 1 },
      { repeat: { pattern: PATTERN_BALAYAGE_CIRCUIT_VISIO }, jobId: "visio-circuit-balayage-cron" },
    );
  }

  // ============================================================
  // Content Generator V1 — crons content-gen (§ 13.2 master prompt v1.7)
  // ============================================================
  //
  // 5 crons content-gen :
  //  - orchestrator : toutes les 15 min — pick CoverageCampaign running, enqueue ContentGenJob
  //  - rss-fetch : toutes les heures — poll sources RSS
  //  - similarity-monitor : quotidien 04:30 UTC — Jaccard scan top 100 pairs
  //  - news-lifecycle : quotidien 05:00 UTC — archive RSS > 90j
  //
  // Le worker primaire (`content-gen`) + publish + quality-improver + indexnow
  // sont event-driven (pas de cron — déclenchés via enqueue depuis Server Actions
  // ou autres workers).

  if (contentOrchestratorQueue) {
    await contentOrchestratorQueue.removeRepeatable(
      "tick",
      { pattern: "*/15 * * * *" },
      "content-orchestrator-cron",
    );
    await contentOrchestratorQueue.add(
      "tick",
      { trigger: "cron-15min", tick: new Date().toISOString() },
      { repeat: { pattern: "*/15 * * * *" }, jobId: "content-orchestrator-cron" },
    );
  }

  if (contentRssFetchQueue) {
    await contentRssFetchQueue.removeRepeatable(
      "tick",
      { pattern: "0 * * * *" },
      "content-rss-fetch-cron",
    );
    await contentRssFetchQueue.add(
      "tick",
      { trigger: "cron-hourly", tick: new Date().toISOString() },
      { repeat: { pattern: "0 * * * *" }, jobId: "content-rss-fetch-cron" },
    );
  }

  if (contentSimilarityMonitorQueue) {
    await contentSimilarityMonitorQueue.removeRepeatable(
      "tick",
      { pattern: "30 4 * * *" },
      "content-similarity-monitor-cron",
    );
    await contentSimilarityMonitorQueue.add(
      "tick",
      { trigger: "cron-daily-0430", tick: new Date().toISOString() },
      { repeat: { pattern: "30 4 * * *" }, jobId: "content-similarity-monitor-cron" },
    );
  }

  if (contentNewsLifecycleQueue) {
    await contentNewsLifecycleQueue.removeRepeatable(
      "tick",
      { pattern: "0 5 * * *" },
      "content-news-lifecycle-cron",
    );
    await contentNewsLifecycleQueue.add(
      "tick",
      { trigger: "cron-daily-0500", tick: new Date().toISOString() },
      { repeat: { pattern: "0 5 * * *" }, jobId: "content-news-lifecycle-cron" },
    );
  }

  // Sprint 10 V2 — tier-lifecycle daily (06:00 UTC).
  // Audit indexation 2026-05-18 — pattern mensuel → daily pour scale
  // 500 articles/jour. removeRepeatable des 2 patterns idempotence migration.
  if (contentTierLifecycleQueue) {
    await contentTierLifecycleQueue.removeRepeatable(
      "tick",
      { pattern: "0 6 15 * *" },
      "content-tier-lifecycle-cron",
    );
    await contentTierLifecycleQueue.removeRepeatable(
      "tick",
      { pattern: "0 6 * * *" },
      "content-tier-lifecycle-cron",
    );
    await contentTierLifecycleQueue.add(
      "tick",
      { trigger: "cron-daily-0600", tick: new Date().toISOString() },
      { repeat: { pattern: "0 6 * * *" }, jobId: "content-tier-lifecycle-cron" },
    );
  }

  // Sprint 12.5 V2 — keyword sync hebdo (lundi 04:00 UTC).
  if (contentKeywordSyncQueue) {
    await contentKeywordSyncQueue.removeRepeatable(
      "tick",
      { pattern: "0 4 * * 1" },
      "content-keyword-sync-cron",
    );
    await contentKeywordSyncQueue.add(
      "tick",
      { trigger: "cron-weekly-mon-0400", tick: new Date().toISOString() },
      { repeat: { pattern: "0 4 * * 1" }, jobId: "content-keyword-sync-cron" },
    );
  }

  // Audit final fix P0-3 — Web Vitals monitor daily 02:30 UTC.
  if (contentWebVitalsMonitorQueue) {
    await contentWebVitalsMonitorQueue.removeRepeatable(
      "tick",
      { pattern: "30 2 * * *" },
      "content-web-vitals-monitor-cron",
    );
    await contentWebVitalsMonitorQueue.add(
      "tick",
      { trigger: "cron-daily-0230", tick: new Date().toISOString() },
      { repeat: { pattern: "30 2 * * *" }, jobId: "content-web-vitals-monitor-cron" },
    );
  }

  // P2-29 (audit re-run 2026-05-15) — PSI monitor weekly Monday 03:00 UTC.
  if (contentPsiMonitorQueue) {
    await contentPsiMonitorQueue.removeRepeatable(
      "tick",
      { pattern: "0 3 * * 1" },
      "content-psi-monitor-cron",
    );
    await contentPsiMonitorQueue.add(
      "tick",
      { trigger: "cron-weekly-mon-0300", tick: new Date().toISOString() },
      { repeat: { pattern: "0 3 * * 1" }, jobId: "content-psi-monitor-cron" },
    );
  }

  // Méta-cert 2026-05-15 AGENT 19 — content-monitoring hourly @ xx:15.
  // Câble alertQueueStuck + alertSoft404Detected (+ anomalies). La veille indexation est
  // hebdomadaire (P18, cron ci-dessous).
  if (contentMonitoringQueue) {
    await contentMonitoringQueue.removeRepeatable(
      "tick",
      { pattern: "15 * * * *" },
      "content-monitoring-cron",
    );
    await contentMonitoringQueue.add(
      "tick",
      { trigger: "cron-hourly-xx15", tick: new Date().toISOString() },
      { repeat: { pattern: "15 * * * *" }, jobId: "content-monitoring-cron" },
    );
    // P18 — veille « indexation stagnante » : une fois par semaine (lundi 08:40 UTC), plus
    // dans le tick horaire. Même file, déclencheur distinct.
    await contentMonitoringQueue.removeRepeatable(
      "tick",
      { pattern: "40 8 * * 1" },
      "content-monitoring-indexation-hebdo-cron",
    );
    await contentMonitoringQueue.add(
      "tick",
      { trigger: "cron-weekly-indexation", tick: new Date().toISOString() },
      {
        repeat: { pattern: "40 8 * * 1" },
        jobId: "content-monitoring-indexation-hebdo-cron",
      },
    );
  }

  // Sprint A 2026-05-21 D-P5-3 — rapport qualité hebdomadaire lundi 7h00 UTC (≈ 8h CET).
  if (contentWeeklyReportQueue) {
    await contentWeeklyReportQueue.removeRepeatable(
      "tick",
      { pattern: "0 7 * * 1" },
      "content-weekly-report-cron",
    );
    await contentWeeklyReportQueue.add(
      "tick",
      { trigger: "cron-weekly-mon-0700", tick: new Date().toISOString() },
      { repeat: { pattern: "0 7 * * 1" }, jobId: "content-weekly-report-cron" },
    );
  }

  // Sprint Campaign Controls C.2 — scheduler worker toutes les 5 min.
  if (contentSchedulerQueue) {
    await contentSchedulerQueue.removeRepeatable(
      "tick",
      { pattern: "*/5 * * * *" },
      "content-gen-scheduler-cron",
    );
    await contentSchedulerQueue.add(
      "tick",
      { trigger: "cron-5min", tick: new Date().toISOString() },
      { repeat: { pattern: "*/5 * * * *" }, jobId: "content-gen-scheduler-cron" },
    );
  }

  // Sprint Campaign Controls C.3 — deadline checker every 15 min.
  // Sprint Correctif P1 (2026-05-23 — audit E2E passe 2 runtime) : passage du
  // pattern daily `5 0 * * *` → `*/15 * * * *`. Granularité 24h trop coarse
  // pour les campagnes avec endDate sub-day (ex: endDate=T+10min stoppait
  // au prochain 00:05 UTC = ~24h de retard). 15min suffit pour respecter
  // les endDate utilisateur sans saturer le scheduler.
  // Idempotence : ancien jobId `content-gen-deadline-checker-cron` retiré via
  // removeRepeatable (les 2 patterns sont nettoyés pour migration safe).
  if (contentDeadlineCheckerQueue) {
    // Retire l'ancien pattern daily (migration idempotente)
    await contentDeadlineCheckerQueue.removeRepeatable(
      "tick",
      { pattern: "5 0 * * *" },
      "content-gen-deadline-checker-cron",
    );
    // Retire le nouveau pattern aussi (idempotent re-add)
    await contentDeadlineCheckerQueue.removeRepeatable(
      "tick",
      { pattern: "*/15 * * * *" },
      "content-gen-deadline-checker-cron",
    );
    await contentDeadlineCheckerQueue.add(
      "tick",
      { trigger: "cron-15min", tick: new Date().toISOString() },
      { repeat: { pattern: "*/15 * * * *" }, jobId: "content-gen-deadline-checker-cron" },
    );
  }

  // Phase F Sprint Perfection 2026 — embeddings backfill daily 03:00 UTC.
  // Gate : OPENAI_EMBEDDINGS_ENABLED=true (le worker gère le skip silencieux si false).
  if (embeddingsBackfillQueue) {
    await embeddingsBackfillQueue.removeRepeatable(
      "tick",
      { pattern: "0 3 * * *" },
      "embeddings-backfill-cron",
    );
    await embeddingsBackfillQueue.add(
      "tick",
      { trigger: "cron-daily-0300", tick: new Date().toISOString() },
      { repeat: { pattern: "0 3 * * *" }, jobId: "embeddings-backfill-cron" },
    );
  }

  // Sprint H 2026-05-22 — Brand Voice Drift Monitor daily 04:00 UTC.
  if (brandVoiceDriftMonitorQueue) {
    await brandVoiceDriftMonitorQueue.removeRepeatable(
      "tick",
      { pattern: "0 4 * * *" },
      "brand-voice-drift-monitor-cron",
    );
    await brandVoiceDriftMonitorQueue.add(
      "tick",
      { trigger: "cron-daily-0400", tick: new Date().toISOString() },
      { repeat: { pattern: "0 4 * * *" }, jobId: "brand-voice-drift-monitor-cron" },
    );
  }

  // Phase 8 Keywords Perfection 2026-05-22 — Keyword opportunity detector (lundi 06:00 UTC)
  if (keywordOpportunityDetectorQueue) {
    await keywordOpportunityDetectorQueue.removeRepeatable(
      "tick",
      { pattern: "0 6 * * 1" },
      "keyword-opportunity-detector-cron",
    );
    await keywordOpportunityDetectorQueue.add(
      "tick",
      { trigger: "cron-weekly-monday-0600", tick: new Date().toISOString() },
      { repeat: { pattern: "0 6 * * 1" }, jobId: "keyword-opportunity-detector-cron" },
    );
  }

  // Sprint Final 2026-05-22 — Reset cost counters monthly (1er du mois 00:00 UTC).
  // Sans ce cron, kill-switch global content-gen se déclenche après le 1er mois.
  if (costCapResetQueue) {
    await costCapResetQueue.removeRepeatable(
      "tick",
      { pattern: "0 0 1 * *" },
      "cost-cap-reset-cron",
    );
    await costCapResetQueue.add(
      "tick",
      { trigger: "cron-monthly-1st-0000", tick: new Date().toISOString() },
      { repeat: { pattern: "0 0 1 * *" }, jobId: "cost-cap-reset-cron" },
    );
  }

  // Observatoire IA 2026 — auto-update snapshot + analyse LLM toutes les 6 h.
  if (observatoireSnapshotQueue) {
    await observatoireSnapshotQueue.removeRepeatable(
      "tick",
      { pattern: "0 */6 * * *" },
      "observatoire-snapshot-cron",
    );
    await observatoireSnapshotQueue.add(
      "tick",
      { tick: new Date().toISOString() },
      { repeat: { pattern: "0 */6 * * *" }, jobId: "observatoire-snapshot-cron" },
    );
  }

  // Sprint Final 2026-05-22 — External links monthly HEAD check (1er du mois 02:00 UTC).
  // Gate EXTERNAL_LINKS_MONITOR_ENABLED=true côté worker (no-op sinon).
  if (externalLinksMonitorQueue) {
    await externalLinksMonitorQueue.removeRepeatable(
      "tick",
      { pattern: "0 2 1 * *" },
      "external-links-monitor-cron",
    );
    await externalLinksMonitorQueue.add(
      "tick",
      { trigger: "cron-monthly-1st-0200", tick: new Date().toISOString() },
      { repeat: { pattern: "0 2 1 * *" }, jobId: "external-links-monitor-cron" },
    );
  }

  // Sprint Site Explorer Admin 2026-05-22 — inspection URLs publiques daily 02:00 UTC.
  if (siteRouteInspectorQueue) {
    await siteRouteInspectorQueue.removeRepeatable(
      "tick",
      { pattern: "0 2 * * *" },
      "site-route-inspector-cron",
    );
    await siteRouteInspectorQueue.add(
      "tick",
      { tick: new Date().toISOString() },
      { repeat: { pattern: "0 2 * * *" }, jobId: "site-route-inspector-cron" },
    );
  }

  // Sprint Site Explorer Admin 2026-05-22 — détection anomalies daily 03:00 UTC.
  if (siteRouteAnomalyDetectorQueue) {
    await siteRouteAnomalyDetectorQueue.removeRepeatable(
      "tick",
      { pattern: "0 3 * * *" },
      "site-route-anomaly-detector-cron",
    );
    await siteRouteAnomalyDetectorQueue.add(
      "tick",
      { tick: new Date().toISOString() },
      { repeat: { pattern: "0 3 * * *" }, jobId: "site-route-anomaly-detector-cron" },
    );
  }

  // Onglet « Toutes les URLs » 2026-06-08 — découverte « vivante » daily 01:00 UTC
  // (avant l'inspecteur HTTP de 02:00, pour qu'il inspecte les URLs fraîchement
  // découvertes le jour même). Recalcule l'indexabilité live → bascule auto.
  if (siteRouteDiscoveryQueue) {
    await siteRouteDiscoveryQueue.removeRepeatable(
      "tick",
      { pattern: "0 1 * * *" },
      "site-route-discovery-cron",
    );
    await siteRouteDiscoveryQueue.add(
      "tick",
      { tick: new Date().toISOString() },
      { repeat: { pattern: "0 1 * * *" }, jobId: "site-route-discovery-cron" },
    );
  }

  // Onglet « Toutes les URLs » 2026-06-08 — trafic GSC par URL daily 04:00 UTC.
  if (siteRouteGscQueue) {
    await siteRouteGscQueue.removeRepeatable(
      "tick",
      { pattern: "0 4 * * *" },
      "site-route-gsc-cron",
    );
    await siteRouteGscQueue.add(
      "tick",
      { tick: new Date().toISOString() },
      { repeat: { pattern: "0 4 * * *" }, jobId: "site-route-gsc-cron" },
    );
  }

  // ============================================================
  // Qualiopi T6 — Formation crons (auto-transitions : date_debut + cloture_auto).
  // 2 jobs quotidiens 08:00 UTC (aligné sur le cron booking pour mutualiser
  // les périodes de faible charge). Séparés en 2 jobs distincts pour isolation
  // des erreurs (un job planifie→en_cours ne bloque pas le job en_cours→realisee).
  // ============================================================
  if (formationCronsQueue) {
    const formationCronSchedule: Array<{
      type: FormationCronJobType;
      pattern: string;
      jobId: string;
    }> = [
      {
        type: "formation-crons.date-debut",
        pattern: "0 8 * * *",
        jobId: "formation-crons-date-debut-cron",
      },
      {
        type: "formation-crons.cloture-auto",
        pattern: "0 8 * * *",
        jobId: "formation-crons-cloture-auto-cron",
      },
      {
        // T9 — génération automatique des attestations J+1 (sessions realisee)
        // Daily 09:00 UTC (décalé de 1h après cloture-auto 08:00 pour garantir J+1)
        type: "formation-crons.attestations-auto",
        pattern: "0 9 * * *",
        jobId: "formation-crons-attestations-auto-cron",
      },
      // T15 — rappels lifecycle email (daily 08:00 UTC)
      {
        type: "formation-crons.rappel-j7",
        pattern: "0 8 * * *",
        jobId: "formation-crons-rappel-j7-cron",
      },
      {
        type: "formation-crons.satisfaction-j1",
        pattern: "0 8 * * *",
        jobId: "formation-crons-satisfaction-j1-cron",
      },
      {
        type: "formation-crons.suivi-j30",
        pattern: "0 8 * * *",
        jobId: "formation-crons-suivi-j30-cron",
      },
      // Enquête ENTREPRISE J+30 (off.30, 2ᵉ source) — 08:15, après les envois
      // stagiaires de 08:00 pour ne pas mélanger les files.
      {
        type: "formation-crons.enquete-entreprise-j30",
        pattern: "15 8 * * *",
        jobId: "formation-crons-enquete-entreprise-j30-cron",
      },
      // Relances J+3/J+10 des questionnaires sans réponse — 08:30, APRÈS les
      // envois du jour : un questionnaire envoyé à 08:00 ne doit pas être
      // « relancé » dans la même passe.
      {
        type: "formation-crons.relance-questionnaires",
        pattern: "30 8 * * *",
        jobId: "formation-crons-relance-questionnaires-cron",
      },
      // T15 AGENT A — moteur d'alertes système (daily 07:00 UTC, avant les autres jobs)
      {
        type: "formation-crons.alertes",
        pattern: "0 7 * * *",
        jobId: "formation-crons-alertes-cron",
      },
      // T17 CLUSTER 3 — convocation réglementaire J-5 (off.9 Qualiopi).
      //
      // 🔴 HORAIRE, et non plus quotidien (2026-08-16). #612 avait retiré la
      // fenêtre basse : la sélection se fait par ÉTAT (`convocationEnvoyeeAt:
      // null`), donc une exécution manquée n'est plus définitive. Il restait
      // pourtant un trou que l'état ne pouvait pas combler — un trou de
      // CALENDRIER : une session créée le 15/08 à 14h51, après le passage de
      // 08:00 UTC, pour un début le 16/08 à 07h00, ne rencontre AUCUN passage
      // avant son propre démarrage. Vérifié sur AXI-SESS-2026-005 : #612 était
      // bien déployé, le cron a bien tourné, et rien n'est parti — parce qu'au
      // moment où il est passé la session n'existait pas encore.
      //
      // Passer à l'heure ramène ce trou de 24 h à moins d'une heure, et le fait
      // POUR TOUS LES CHEMINS de création — session créée par l'écran, par une
      // reprise, inscription ajoutée après coup, date avancée. Un déclencheur
      // posé à la création aurait dû être recopié à chacun de ces endroits, et
      // c'est précisément le genre de recopie qui diverge au premier oubli.
      //
      // Coût : 24 passages/jour d'une requête indexée qui ne ramène presque
      // jamais rien. Ce qu'il ne couvre toujours pas — une session créée moins
      // d'une heure avant son début — reste compté et journalisé comme écart
      // ind. 9 par `handleConvocationJ5`, parce qu'aucun envoi ne le répare.
      {
        type: "formation-crons.convocation-j5",
        pattern: "0 * * * *",
        jobId: "formation-crons-convocation-j5-cron",
      },
      // 2026-08-17 — positionnement (ind. 8) : envoi de ceux jamais partis,
      // relance de ceux restés sans réponse. QUOTIDIEN à 07:30 UTC.
      //
      // ⚠️ Quotidien et pas horaire, contrairement à la convocation. La
      // convocation est HORAIRE parce qu'elle a une échéance dure — la session
      // démarre, et rien ne la rattrape ensuite. Le positionnement se réclame
      // sur quinze jours : un passage par jour suffit, et vingt-quatre passages
      // ne feraient qu'augmenter le risque d'envoyer deux fois si une trace de
      // relance échouait à s'écrire.
      //
      // APRÈS les alertes de 07:00 : l'alerte « positionnement sans réponse »
      // doit décrire l'état de la veille, pas celui d'il y a trente minutes.
      // Inversés, on alerterait sur un envoi qu'on vient tout juste de faire.
      {
        type: "formation-crons.positionnement",
        pattern: "30 7 * * *",
        jobId: "formation-crons-positionnement-cron",
      },
      // 2026-08-16 — liens de signature J-0.
      //
      // 🔴 HORAIRE depuis S5 (2026-08-26), et non plus un unique passage à
      // 06:00. Le passage unique était un résidu M2 : une session créée à 10 h
      // pour l'après-midi ne rencontrait AUCUN passage avant son démarrage —
      // exactement le trou de calendrier déjà payé et documenté sur
      // convocation-j5 ci-dessus. La sélection du handler est un ÉTAT (sans
      // jeton vivant, commencée depuis < 24 h), donc les 24 passages/jour ne
      // réémettent jamais rien : la garde anti-réémission tient le coût à une
      // requête indexée qui ne ramène presque jamais rien.
      //
      // `:05` pour ne pas percuter convocation-j5 à l'heure pile, et rester
      // AVANT le passage des alertes de 07:00 au moins une fois par jour : une
      // session servie ne déclenche pas l'alerte « personne ne peut signer ».
      {
        type: "formation-crons.liens-emargement-j0",
        pattern: "5 * * * *",
        jobId: "formation-crons-liens-emargement-j0-cron",
      },
      // 2026-09-15 — DEMANDE de contresignature au formateur.
      //
      // HORAIRE : la demande part à la fin d'une journée signée, et une journée
      // qui finit à 17:00 ne doit pas attendre un passage du lendemain matin.
      // L'idempotence est dans le journal des envois (une demande par jour, deux
      // rappels au plus), pas dans la cadence. `:25` est libre : convocation-j5
      // (:00), liens-emargement-j0 (:05), documents-auto (:15), email-sante
      // (:20), exemplaires-non-transmis (:35), formateur-rappel-j1 (:40),
      // rappel-j1 (:45), autofactures (:50).
      //
      // ⚠️ Type NEUF : c'est le worker qui pose ce planning ET qui le consomme ;
      // ils atterrissent ensemble. L'app n'enfile jamais ce job.
      {
        type: "formation-crons.demandes-contresignature",
        pattern: "25 * * * *",
        jobId: "formation-crons-demandes-contresignature-cron",
      },
      // Remise des exemplaires signés jamais transmis (ADR 0050, 2026-09-06).
      //
      // HORAIRE, comme les autres rattrapages pilotés par un ÉTAT et non par une
      // fenêtre : un passage manqué se reprend au suivant, et une pièce signée à
      // 14 h n'attend pas le lendemain. `:35` pour ne percuter aucune des minutes
      // déjà prises — convocation-j5 (:00), liens-emargement-j0 (:05),
      // documents-auto (:15), email-sante (:20), formateur-rappel-j1 (:40),
      // rappel-j1 (:45).
      //
      // ⚠️ Ce cron ENVOIE des pièces contractuelles à de vrais clients. Ses deux
      // bornes ne sont pas des réglages : `SEUIL_RATTRAPAGE` et
      // `PLAFOND_PAR_PASSAGE` sont la forme à laquelle Will a consenti, et une
      // garde de dépôt vérifie qu'elles sont toujours là.
      {
        type: "formation-crons.exemplaires-non-transmis",
        pattern: "35 * * * *",
        jobId: "formation-crons-exemplaires-non-transmis-cron",
      },
      // Hub facturation Phase 3 — marquage retards (statut seul, AUCUN email),
      // daily 06:30 UTC (avant les alertes 07:00 pour qu'elles voient l'état à jour)
      {
        type: "formation-crons.factures-retard",
        pattern: "30 6 * * *",
        jobId: "formation-crons-factures-retard-cron",
      },
      // 🔴 Rattrapage des AUTOFACTURES non émises — HORAIRE (2026-09-12).
      //
      // L'émission part à la validation du relevé, en fail-soft. Quand elle
      // échoue, plus personne n'attend de bouton : sans ce passage, le silence
      // serait définitif. Même motif que `exemplaires-non-transmis`.
      //
      // HORAIRE et non quotidien : un relevé validé à 9 h ne doit pas attendre
      // le lendemain, et le délai de 30 jours du formateur court depuis
      // l'émission.
      //
      // `:50` — la seule minute libre de l'heure : convocation-j5 (:00),
      // liens-emargement-j0 (:05), documents-auto (:15), email-sante (:20),
      // exemplaires-non-transmis (:35), formateur-rappel-j1 (:40),
      // rappel-j1 (:45).
      {
        type: "formation-crons.autofactures",
        pattern: "50 * * * *",
        jobId: "formation-crons-autofactures-cron",
      },
      // 🔴 2026-09-15 — FACTURE DU LENDEMAIN DE SESSION, quotidienne à 09:30 UTC.
      //
      // Quotidienne et non horaire : la règle se compte en JOURS CIVILS (le
      // lendemain de la fin), et chaque passage émet des pièces comptables
      // numérotées — vingt-quatre passages ne rendraient la facture plus tôt que
      // de quelques heures, au prix de vingt-quatre occasions de plus de doubler
      // une émission. La sélection est un ÉTAT (aucune facture vivante) : un
      // passage manqué est repris le lendemain.
      //
      // 09:30 UTC (11:30 à Paris) : APRÈS la clôture automatique de 08:00 (une
      // session doit être « réalisée » pour être facturée), et en matinée, pour
      // que l'e-mail garé attende la validation pendant la journée plutôt que
      // la nuit.
      //
      // ⚠️ « Le lendemain » suppose la session CLÔTURÉE. La clôture automatique
      // exige fin + 24 h au passage de 08:00 : une session finie à 16 h n'est
      // « réalisée » que le surlendemain matin, et facturée ce jour-là à 09:30.
      // Clôturée à la main le soir même, elle l'est bien le lendemain.
      {
        type: "formation-crons.factures-lendemain",
        pattern: "30 9 * * *",
        jobId: "formation-crons-factures-lendemain-cron",
      },
      // Hub facturation Phase 5 — brouillons des plans récurrents (émission
      // manuelle), daily 05:00 UTC
      {
        type: "formation-crons.plans-recurrents",
        pattern: "0 5 * * *",
        jobId: "formation-crons-plans-recurrents-cron",
      },
      // Parcours vente — expiration des devis à dateValidite (statut seul,
      // aucun email), daily 06:45 UTC : APRÈS factures-retard (06:30) et AVANT
      // le moteur d'alertes (07:00) pour que devis_expire voie l'état à jour.
      {
        type: "formation-crons.devis-expiration",
        pattern: "45 6 * * *",
        jobId: "formation-crons-devis-expiration-cron",
      },
      // Fraîcheur des offres d'emploi (Google for Jobs) — rappel Telegram des
      // offres à republier, hebdo lundi 08:15 UTC (après les crons du matin).
      {
        type: "formation-crons.offres-fraicheur",
        pattern: "15 8 * * 1",
        jobId: "formation-crons-offres-fraicheur-cron",
      },
      // N2 — fin d'annonce à `validThrough` : URL_UPDATED à Google, quotidien 08:30 UTC.
      // Inerte tant que `OFFRES_FIN_NOTIFIER_ENABLED` n'est pas à true.
      {
        type: "formation-crons.offres-fin-annonce",
        pattern: "30 8 * * *",
        jobId: "formation-crons-offres-fin-annonce-cron",
      },
      // Rappels d'entretien — J-1 et H-1, TOUTES LES 5 MINUTES.
      //
      // 🔑 Même cadence que les rappels de rendez-vous commerciaux, et pour la
      // même raison : les fenêtres font 15 minutes, soit TROIS fois la cadence.
      // Un passage sauté est rattrapé par les deux suivants. Une cadence égale
      // à la fenêtre perdrait le rappel au premier hoquet, et personne ne le
      // verrait.
      //
      // Zéro appel réseau externe : lecture en base seulement.
      {
        type: "formation-crons.rappels-entretien",
        pattern: "*/5 * * * *",
        jobId: "formation-crons-rappels-entretien-cron",
      },
      // Candidatures en sommeil — QUOTIDIEN, 08:20 UTC.
      //
      // 🔑 Quotidien et non horaire : les seuils se comptent en JOURS (7 et 21).
      // Un passage horaire enverrait vingt-quatre fois la même alerte pour le
      // même dossier — la déduplication par jour la couperait, ce qui rendrait
      // vingt-trois passages parfaitement inutiles. La cadence suit l'unité de
      // la règle, pas l'envie de réactivité.
      //
      // 08:20 : après les crons du matin, avant que la journée commence.
      {
        type: "formation-crons.candidatures-en-sommeil",
        pattern: "20 8 * * *",
        jobId: "formation-crons-candidatures-en-sommeil-cron",
      },
      // Liens vidéo des candidats (Will, 2026-09-28) — HEBDOMADAIRE, lundi 05:45
      // UTC : un lien ne meurt pas d'une heure à l'autre, et la fiche doit être
      // à jour quand la semaine de recrutement commence.
      {
        type: "formation-crons.liens-surveilles",
        pattern: "45 5 * * 1",
        jobId: "formation-crons-liens-surveilles-cron",
      },
      // Réponse automatique « poste pourvu » (Will, 2026-09-28) — HORAIRE, à :35,
      // au plus 15 réponses par passage (plafond boîte 40/h partagé). Arrêtée
      // tant que l'interrupteur de la console n'est pas mis.
      {
        type: "formation-crons.reponse-poste-pourvu",
        pattern: "35 * * * *",
        jobId: "formation-crons-reponse-poste-pourvu-cron",
      },
      // Réponses des candidats emploi reçues par e-mail (lot L3, 2026-10-07) —
      // TOUTES LES 15 MINUTES, décalé de 7 minutes du relevé des apporteurs
      // (`apporteur-crons`, à :00/:15/:30/:45, inchangé) : deux lectures de la
      // même boîte ne tombent jamais à la même minute.
      {
        type: "formation-crons.reponses-entrantes-candidatures",
        pattern: "7,22,37,52 * * * *",
        jobId: "formation-crons-reponses-entrantes-candidatures-cron",
      },
      // Surveillance de la chaîne d'envoi (audit 2026-08-16) — HORAIRE, et non
      // quotidienne comme ses voisines. Une panne d'e-mails découverte le
      // lendemain matin, c'est une journée de convocations et d'attestations
      // perdue ; à l'heure, c'est un incident. `:20` pour ne pas tomber sur la
      // minute ronde où se pressent les autres files.
      {
        type: "formation-crons.email-sante",
        pattern: "20 * * * *",
        jobId: "formation-crons-email-sante-cron",
      },
      // Incidents de données (2026-10-11) — rappels Telegram du délai CNIL de
      // 72 h (48 h, 24 h, 6 h restantes, puis dépassé), HORAIRE : le plus petit
      // palier fait 6 h, un passage manqué se rattrape au suivant. `:55`, minute
      // libre de toutes les autres files horaires.
      {
        type: "formation-crons.incidents-rappels",
        pattern: "55 * * * *",
        jobId: "formation-crons-incidents-rappels-cron",
      },
      // Cycle de vie du FORMATEUR sur une session (2026-09-03). Convocation
      // pratique J-7 à 08:05, juste après le rappel J-7 des stagiaires ;
      // relances de mission à 08:10 ; rappel J-1 HORAIRE à :40 — la fenêtre
      // est de 36 h, et une affectation posée la veille ne doit pas attendre
      // le lendemain matin, quand la session a déjà commencé.
      {
        type: "formation-crons.formateur-convocation-j7",
        pattern: "5 8 * * *",
        jobId: "formation-crons-formateur-convocation-j7-cron",
      },
      {
        type: "formation-crons.missions-formateur",
        pattern: "10 8 * * *",
        jobId: "formation-crons-missions-formateur-cron",
      },
      // Lots L11c et L11h (2026-10-11) — le MOTEUR des missions de formateur
      // indépendant, HORAIRE (lettre due, élément manquant, choix suivant). Il
      // ne travaille que de 8 h à 19 h, heure de Paris, et ne lit rien tant que
      // ses interrupteurs sont coupés. `:25`, minute libre des autres files.
      {
        type: "formation-crons.moteur-missions",
        pattern: "25 * * * *",
        jobId: "formation-crons-moteur-missions-cron",
      },
      {
        type: "formation-crons.formateur-rappel-j1",
        pattern: "40 * * * *",
        jobId: "formation-crons-formateur-rappel-j1-cron",
      },
      // Rappel de la veille au STAGIAIRE (2026-09-05, ADR 0048 §4.3) — le seul
      // envoi qui porte le lien de connexion en entier. HORAIRE comme son
      // homologue formateur : la fenêtre fait 30 h, et une session créée la
      // veille ne doit pas attendre le lendemain matin, quand elle a déjà
      // commencé. `:45` pour ne percuter ni le rappel formateur (:40) ni la
      // surveillance des e-mails (:20).
      {
        type: "formation-crons.rappel-j1",
        pattern: "45 * * * *",
        jobId: "formation-crons-rappel-j1-cron",
      },
      // Lot OPCO A8 — suivi de l'entreprise qui dépose (envoi automatique du
      // dossier, relances). 08:30 À PARIS, jours ouvrés : les motifs sont en
      // UTC, d'où deux déclencheurs (06:30 en heure d'été, 07:30 en hiver) ;
      // le corps ne travaille que sur celui qui tombe à 08:xx Paris.
      {
        type: "formation-crons.suivi-entreprise-opco",
        pattern: "30 6,7 * * 1-5",
        jobId: "formation-crons-suivi-entreprise-opco-cron",
      },
      // Chantier QNC L03 — recueil du besoin : relances et retours. 08:45 À PARIS,
      // jours ouvrés (deux déclencheurs UTC, seul celui qui tombe à 08:xx travaille).
      // Éteint tant que `qualiopi.recueil.actif` ne l'allume pas.
      {
        type: "formation-crons.recueil-besoin",
        pattern: "45 6,7 * * 1-5",
        jobId: "formation-crons-recueil-besoin-cron",
      },
      // Formateurs indépendants (CAMP-3) — campagnes de relance, HORAIRE à :50 ; le
      // corps ne travaille qu'entre 8 h et 19 h à Paris. Éteint à la livraison.
      {
        type: "formation-crons.campagnes-formateurs",
        pattern: "50 * * * *",
        jobId: "formation-crons-campagnes-formateurs-cron",
      },
      // Lot L12c (2026-10-11) — paiement par mission des formateurs indépendants.
      // 08:15 UTC (09:15 ou 10:15 à Paris), chaque jour : rien tant que
      // `formateurs.passage_paiement` n'a pas de date, ni tant que l'unique
      // historique des relevés (M-D) est en base. Idempotent.
      {
        type: "formation-crons.paiement-mission",
        pattern: "15 8 * * *",
        jobId: "formation-crons-paiement-mission-cron",
      },
      // Lot L2c (2026-10-11) — référentiel des communes (formateurs proches).
      // 07:50 UTC (08:50 ou 09:50 à Paris), chaque jour : le corps ne
      // télécharge que si le référentiel a 30 jours ou plus. Un seul appel
      // public, aucune donnée personnelle. Arrêté tant que l'interrupteur
      // `formateurs.communes_geo_cron` n'est pas allumé.
      {
        type: "formation-crons.communes-geo",
        pattern: "50 7 * * *",
        jobId: "formation-crons-communes-geo-cron",
      },
      // Lot L14 (2026-10-11) — fins de collaboration avec préavis arrivées à leur date
      // d'effet. 05:05 UTC (06:05 ou 07:05 à Paris), chaque jour. Arrêté tant que
      // l'interrupteur `formateurs.fin_collaboration` n'est pas allumé. Idempotent.
      {
        type: "formation-crons.fin-collaboration",
        pattern: "5 5 * * *",
        jobId: "formation-crons-fin-collaboration-cron",
      },
      // Lot L-INV (2026-10-11) — invitation automatique des candidats formateurs
      // indépendants (F1, 15 à 20 min après la candidature). Toutes les 5 min.
      // Arrêté tant que `formateurs.invitation_auto` ou `formateurs.suivi_echange`
      // est coupé : une lecture de réglage, rien d'autre.
      {
        type: "formation-crons.invitations-formateurs",
        pattern: "*/5 * * * *",
        jobId: "formation-crons-invitations-formateurs-cron",
      },
      // Lot E, M5 (2026-10-12) — recontrôle périodique du registre des entreprises
      // (formateurs actifs contrôlés il y a plus de 25 jours, 20 au plus par passage).
      // 08:35 UTC (09:35 ou 10:35 à Paris), chaque jour. Arrêté tant que
      // `formateurs.controle_registre_periodique` n'est pas allumé.
      {
        type: "formation-crons.controle-registre-periodique",
        pattern: "35 8 * * *",
        jobId: "formation-crons-controle-registre-periodique-cron",
      },
      // Qualiopi ind. 27 (2026-10-16) — le registre des sous-traitants tenu par l'outil :
      // chaque formateur indépendant au contrat-cadre signé (ou actif) y est inscrit, sa
      // sortie datée. 08:50 UTC, APRÈS le recontrôle du registre (08:35) dont il reprend
      // la date. Arrêté tant que `formateurs.registre_sous_traitants` est coupé.
      {
        type: "formation-crons.registre-sous-traitants",
        pattern: "50 8 * * *",
        jobId: "formation-crons-registre-sous-traitants-cron",
      },
      // Espace client (ADR 0086, L8) — présence et satisfaction moyennes, publiées une fois.
      // 09:30 UTC, APRÈS les attestations de 09:00 dont dépend la clôture du dossier. Arrêté
      // tant que l'espace est éteint ou que `RESTITUTION_DEPUIS` est vide.
      {
        type: "formation-crons.restitutions-client",
        pattern: "30 9 * * *",
        jobId: "formation-crons-restitutions-client-cron",
      },
      // QNC L07 — test du lien de visio la veille du début. 07:10 et 14:10 UTC
      // (08:10/09:10 et 15:10/16:10 à Paris) : le second passage retente un lien
      // en échec. Arrêté tant que `qualiopi.moyens.actif` est éteint.
      {
        type: "formation-crons.moyens-test-lien-j1",
        pattern: "10 7,14 * * *",
        jobId: "formation-crons-moyens-test-lien-j1-cron",
      },
    ];

    for (const { type, pattern, jobId } of formationCronSchedule) {
      await formationCronsQueue.removeRepeatable(type, { pattern }, jobId);
      await formationCronsQueue.add(
        type,
        { type, tick: new Date().toISOString() },
        { repeat: { pattern }, jobId },
      );
    }
  }

  // ============================================================
  // Qualiopi S5 — production documentaire au jalon, HORAIRE à :15.
  //
  // Piloté par l'ÉTAT (statut de session + absence de pièce), jamais par une
  // fenêtre de date : un passage manqué se rattrape au suivant — même doctrine
  // que convocation-j5. `:15` pour ne pas percuter la minute ronde où se
  // pressent convocation-j5 (:00), liens-emargement-j0 (:05) et email-sante
  // (:20).
  // ============================================================
  if (documentsAutoQueue) {
    const type: DocumentsAutoJobType = "documents-auto.production";
    const pattern = "15 * * * *";
    const jobId = "documents-auto-production-cron";
    await documentsAutoQueue.removeRepeatable(type, { pattern }, jobId);
    await documentsAutoQueue.add(
      type,
      { type, tick: new Date().toISOString() },
      { repeat: { pattern }, jobId },
    );
  }
}
