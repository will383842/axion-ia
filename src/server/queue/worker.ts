// Main worker entry (Sprint 15 / M8 step 4).
//
// Lance tous les workers BullMQ + boot les cron jobs recurrents.
// Run via `pnpm worker`. En production, tourner en process separe (Coolify
// service dedicated) pour isoler le throughput email du throughput web.

// ⚠️ PREMIER import, et ce n'est pas cosmétique : le worker tourne HORS de
// Next, donc le hook d'instrumentation qui initialise Sentry côté web ne
// s'exécute jamais ici. Sans cette ligne, `captureWorkerError()` résout sa
// fonction (PR #913) mais l'envoie à un client inexistant — un appel qui
// part nulle part a la même tête qu'un appel qui marche.
// Gardé par `lib/__tests__/le-worker-initialise-sentry.spec.ts`.
import { initialiserSentryWorker } from "./lib/sentry-worker-init";
import { demarrerTraceMemoire } from "./lib/trace-memoire";

import { startEmailWorker } from "./workers/email-worker";
import { startRetentionPurgeWorker } from "./workers/retention-purge-worker";
import { startCalendlyPollWorker } from "./workers/calendly-poll-worker";
import { canalPartnersOuvert } from "../partners-sync/config";
import { startCrmSyncWorker } from "./workers/crm-sync-worker";
import { programmerRelaisPartners, startPartnersSyncWorker } from "./workers/partners-sync-worker";
import { startVivierCronsWorker } from "./workers/vivier-crons-worker";
import { startGuideIaCronsWorker } from "./workers/guide-ia-crons-worker";
import {
  rattraperPassageQuotidienSiManque,
  startApporteurCronsWorker,
} from "./workers/apporteur-crons-worker";
import {
  startAlertesClientsCronsWorker,
  rattraperRecapSiManque,
} from "./workers/alertes-clients-crons-worker";
import { remplirCiblesAuDemarrage } from "@/server/content-gen/keywords-cibles";
import { startContentGenWorker } from "./workers/content-gen-worker";
import { startOrchestratorWorker } from "./workers/content-orchestrator-worker";
import { startQualityImproverWorker } from "./workers/content-quality-improver-worker";
import { startRssFetchWorker } from "./workers/content-rss-fetch-worker";
import { startSimilarityMonitorWorker } from "./workers/content-similarity-monitor-worker";
import { startNewsLifecycleWorker } from "./workers/content-news-lifecycle-worker";
import { startPublishWorker } from "./workers/content-publish-worker";
import { startIndexNowWorker } from "./workers/content-indexnow-worker";
import { startControlePublicationWorker } from "./workers/controle-publication-worker";
import { startGoogleIndexingWorker } from "./workers/content-google-indexing-worker";
import { startSitemapSubmitWorker } from "./workers/content-sitemap-submit-worker";
import { startContentQaExtractWorker } from "./workers/content-qa-extract-worker";
import { startTierLifecycleWorker } from "./workers/content-tier-lifecycle-worker";
import { startFactCheckWorker } from "./workers/content-fact-check-worker";
import { startKeywordSyncWorker } from "./workers/content-keyword-sync-worker";
import { startContentWebVitalsMonitorWorker } from "./workers/content-web-vitals-monitor-worker";
import { startContentPsiMonitorWorker } from "./workers/content-psi-monitor-worker";
import { startContentMonitoringWorker } from "./workers/content-monitoring-worker";
import { startContentWeeklyReportWorker } from "./workers/content-weekly-report-worker";
import { startContentGenSchedulerWorker } from "./workers/content-gen-scheduler-worker";
import { startContentDeadlineCheckerWorker } from "./workers/content-gen-deadline-checker";
import { startImageBankEnrichWorker } from "./workers/image-bank-enrich-worker";
import { startImageBankImportWorker } from "./workers/image-bank-import-worker";
import { startKitImportWorker } from "./workers/kit-import-worker";
import { startImageBankTranslateWorker } from "./workers/image-bank-translate-worker";
import { startImageBankCronsWorker } from "./workers/image-bank-crons-worker";
import { startImageBankAutoConvertWorker } from "./workers/image-bank-auto-convert-worker";
import { startEmbeddingsBackfillWorker } from "./workers/embeddings-backfill-worker";
import { startBrandVoiceDriftMonitorWorker } from "./workers/brand-voice-drift-monitor";
import { startKeywordOpportunityDetectorWorker } from "./workers/keyword-opportunity-detector";
// Sprint Final 2026-05-22 (P0-2 + P0-3 audit final) — 2 workers manquants au bootstrap.
import { startCostCapResetWorker } from "./workers/cost-cap-reset-worker";
import { startObservatoireSnapshotWorker } from "./workers/observatoire-snapshot-worker";
import { startExternalLinksMonitorWorker } from "./workers/external-links-monitor-worker";
// Sprint Site Explorer Admin 2026-05-22
import { startSiteRouteInspectorWorker } from "./workers/site-route-inspector-worker";
import { startSiteRouteAnomalyDetectorWorker } from "./workers/site-route-anomaly-detector-worker";
// Onglet « Toutes les URLs » 2026-06-08 — découverte « vivante » + trafic GSC
import { startSiteRouteDiscoveryWorker } from "./workers/site-route-discovery-worker";
import { startSiteRouteGscWorker } from "./workers/site-route-gsc-worker";
// Sprint v7 Phase 13 — worker env-gated (throw si flag !=true).
// Démarrent uniquement si l'opérateur active explicitement le flag Coolify.
import { startContentRefreshWorker } from "./workers/content-refresh-worker";
// Qualiopi — Formation Engine T4 (génération IA pédagogique).
import { startFormationEngineWorker } from "./workers/qualiopi-formation-engine-worker";
// Qualiopi — Formation Crons T6 (auto-transitions session : planifiee→en_cours, en_cours→realisee).
import { startFormationCronsWorker } from "./workers/qualiopi-formation-crons-worker";
// Qualiopi — Production documentaire au jalon (S5, 2026-08-26) : queue
// `documents-auto`, horaire à :15, décision par le module pur gardé G1-G5.
import { startQualiopiDocumentsWorker } from "./workers/qualiopi-documents-worker";
// Chatbot (T-05) — env-gated CHATBOT_ENABLED (réversible sans redeploy).
import { startChatbotIngestWorker } from "./workers/chatbot-ingest-worker";
// Chantier visio (PR 4) — balayage du dossier client (sous DOSSIER_BALAYAGE_ENABLED) et de l'enregistreur (toujours).
import { startVisioBalayageWorker } from "./workers/visio-balayage-worker";
import { startAvisWorker } from "./workers/avis-worker";
import { startCasConcretsVaguesWorker } from "./workers/cas-concrets-vagues-worker";
import { startPagesApporteursVaguesWorker } from "./workers/pages-apporteurs-vagues-worker";
import { startPagesCollaborateursWorker } from "./workers/content-pages-collaborateurs-worker";
import { startSeoPilotageWorker } from "./workers/seo-pilotage-worker";
import { startChaineSuiviWorker } from "./workers/content-suivi-worker";
import { startChaineAnalyseWorker } from "./workers/content-chaine-analyse-worker";
// Porte qualité — cohortes (Q12) : instantané hebdomadaire, éteint par défaut.
import { startContentCohortesWorker } from "./workers/content-cohortes-worker";
// Réécriture des articles « cas » : une tâche répétable par jour, éteinte par défaut.
import { startFileReecritureCasWorker } from "@/server/content-gen/quality/file-reecriture-cas-worker";
import { startFileMajArticlesWorker } from "@/server/content-gen/quality/file-maj-articles-worker";
// Chantier visio (PR 6) — transcription et compte rendu par l'API OpenAI, file `visio`.
import { startVisioWorker } from "./workers/visio-worker";
// INT-T60-A — import mensuel de la table IDCC → OPCO (SIRO), le 20 à 06:00 Paris.
import { startOpcoSiroImportWorker } from "./workers/opco-siro-import-worker";
import { bootRepeatableJobs } from "./queues";
import { isBullmqDisabled } from "./connection";
import { publierReleveInterrupteurs } from "@/server/seo-pilotage/interrupteurs/releve";
import { ligneJournalCleIndexNow } from "@/lib/indexnow-empreinte";

/** Durée max du drain à l'arrêt (≥ durée réelle d'un job de génération). */
const DRAIN_TIMEOUT_MS = 10 * 60_000;

async function main() {
  if (isBullmqDisabled()) {
    console.warn("→ Axion-IA · BULLMQ_DISABLED=true, worker process aborting (intentional).");
    process.exit(0);
  }

  // Trace de redémarrage (mémoire, verdict du précédent arrêt) : avant le lancement des workers,
  // inerte si WORKER_TRACE_DISABLED=true, jamais bloquante (cf. lib/trace-memoire.ts).
  const trace = demarrerTraceMemoire();

  // AVANT tout démarrage de worker : une erreur levée pendant le boot, avant
  // l'initialisation, ne serait capturée par personne. Placé après la sortie
  // `BULLMQ_DISABLED` uniquement parce que ce chemin-là quitte immédiatement —
  // c'est le build SSG, qui n'a ni DSN ni erreurs à remonter.
  const sentryPret = initialiserSentryWorker();

  console.log(
    `→ Axion-IA · BullMQ workers booting… (Sentry ${sentryPret ? "actif ✓" : "INACTIF — voir le message ci-dessus"})`,
  );

  // Diagnostic de la clé IndexNow (P-bing-1) : empreinte seulement, jamais la clé. Comparée par le
  // workflow `diagnostic-cle-indexnow.yml` à celle du secret GitHub et du fichier statique.
  console.log(ligneJournalCleIndexNow(process.env));

  // État des interrupteurs SEO vu par CE conteneur, pour la console (Visibilité, onglet Santé) :
  // allumé / éteint seulement, jamais une valeur. Non attendu : une panne Redis ne bloque rien.
  void publierReleveInterrupteurs();

  const workers = [
    startEmailWorker(),
    startRetentionPurgeWorker(),
    // Sondage Calendly (2026-08-09) — remplace le cron GitHub horaire, qui
    // dérivait jusqu'à 2 h 44. C'est aujourd'hui le SEUL chemin par lequel une
    // réservation entre dans le site : Calendly Free n'émet pas de webhook et
    // le client réserve sur calendly.com. Ne pas le retirer sans lire l'ADR 0039.
    startCalendlyPollWorker(),
    // Synchro sortante vers Axion CRM Pro (lot L2, 2026-08-14). Inerte tant que
    // `CRM_SYNC_ENABLED` n'est pas à "true" : aucune ligne d'outbox n'existe,
    // donc le balayage ne trouve rien et aucun appel réseau n'est émis.
    startCrmSyncWorker(),
    // Relais vers Axion Partners (INT-T02). INEXISTANT sans `PARTNERS_SYNC_ENABLED=true` : ni
    // worker, ni job répété — le constructeur refuse d'ailleurs de démarrer canal fermé.
    ...(canalPartnersOuvert() ? [startPartnersSyncWorker()] : []),
    // Vivier candidats (lot L4, 2026-08-14) — passage quotidien qui intègre au
    // vivier les candidatures dont la fenêtre d'opposition de 30 jours est
    // échue. Inerte tant que personne n'a été informé : `vivierInfoSentAt` est
    // alors NULL partout et la requête ne remonte rien.
    startVivierCronsWorker(),
    // Guide IA (lot L2, 2026-09-24) — rattrapage horaire des guides et des
    // confirmations restés sans envoi, sentinelle quotidienne. Suspendu tant
    // que le coupe-circuit des rebonds est déclenché.
    startGuideIaCronsWorker(),
    // Réseau d'apporteurs (2026-09-27) — rappels J+3 / J+7 de l'invitation à
    // l'échange, passage quotidien 08:00 UTC. Sans `CALENDLY_APPORTEUR_URL`
    // dans l'environnement du worker, le passage ne pose rien et le dit.
    startApporteurCronsWorker(),
    // Alertes clients (2026-11-15) — récap quotidien des demandes de clients, 7 h 30 Paris, même
    // sans demande (signal de vie). Toujours démarré : sans demande, il envoie « aucune demande ».
    startAlertesClientsCronsWorker(),
    // Content Generator V1 — 14 workers (§ 13 master prompt v1.7 + Pass B P0-7
    // + Sprints 9-12.5 V2 + Audit final P0-3 + Sprint S6.3 doc-sync P3-15)
    startContentGenWorker(),
    startOrchestratorWorker(),
    startQualityImproverWorker(),
    startRssFetchWorker(),
    startSimilarityMonitorWorker(),
    startNewsLifecycleWorker(),
    startPublishWorker(),
    startIndexNowWorker(),
    startControlePublicationWorker(), // V5-1 : contrôle ~60 s après chaque publication (éteint par CONTROLE_PUBLICATION_ENABLED)
    startGoogleIndexingWorker(),
    startSitemapSubmitWorker(), // indexation rapide : sitemaps.submit GSC (éteint par défaut)
    startContentQaExtractWorker(), // Pass B fix P0-7 — Q/R post-process § 29
    startTierLifecycleWorker(), // Sprint 10 V2 — mensuel 15 06:00 UTC
    startFactCheckWorker(), // Sprint 12.5 V2 — post-publish Perplexity claims
    startKeywordSyncWorker(), // Sprint 12.5 V2 — cron hebdo GSC/SerpAPI
    startContentWebVitalsMonitorWorker(), // Audit final P0-3 — daily 02:30 UTC
    startContentPsiMonitorWorker(), // P2-29 audit 2026-05-15 — weekly Mon 03:00 UTC
    startContentMonitoringWorker(), // Méta-cert 2026-05-15 AGENT 19 — hourly xx:15
    startContentWeeklyReportWorker(), // Sprint A D-P5-3 — lundi 7h00 UTC reporting KPI
    startContentGenSchedulerWorker(), // Sprint Campaign Controls C.2 — startDate → running (*/5 min)
    startContentDeadlineCheckerWorker(), // Sprint Campaign Controls C.3 — endDate auto-stop (00:05 UTC)
    // Image Bank V1 (Sprint 1-7 feat/image-bank-v1) — 5 workers
    // Patch post-audit 2026-05-16 P1-2 (activation prod). Sans QA staging
    // initial, désactivable par opérateur via BULLMQ_DISABLED=true.
    startImageBankEnrichWorker(),
    startImageBankImportWorker(),
    startKitImportWorker(), // import en masse kit formation (ZIP → documents-interventions)
    startImageBankTranslateWorker(),
    startImageBankCronsWorker(),
    startImageBankAutoConvertWorker(), // 2026-05-20 — conversion slug-based PNG→WebP/AVIF (public/images/)
    startEmbeddingsBackfillWorker(), // Phase F Sprint Perfection 2026 — daily 03:00 UTC embeddings backfill
    startBrandVoiceDriftMonitorWorker(), // Sprint H 2026-05-22 — daily 04:00 UTC brand voice drift detection
    startKeywordOpportunityDetectorWorker(), // Phase 8 Keywords Perfection 2026-05-22 — weekly lundi 06:00 UTC
    // Sprint Final 2026-05-22 (P0-2 + P0-3 audit final pré-prod)
    startCostCapResetWorker(), // P0-2 — Reset compteurs cost mensuel (1er du mois 00:00 UTC)
    startObservatoireSnapshotWorker(), // Observatoire — auto-update snapshot + analyse LLM toutes les 6 h
    // P0-3 — HEAD check liens externes (1er du mois 02:00 UTC). Env-gated comme
    // GSC/CONTENT_REFRESH/CHATBOT ci-dessous : startExternalLinksMonitorWorker()
    // THROW si EXTERNAL_LINKS_MONITOR_ENABLED!=true (external-links-monitor-worker.ts:368).
    // Sans ce spread conditionnel, un worker sans ce flag (ex. axion-ia-worker)
    // crashait tout le boot (donc AUCUN job, dont l'ingestion chatbot). Fix 2026-06-05.
    ...(process.env.EXTERNAL_LINKS_MONITOR_ENABLED === "true"
      ? [startExternalLinksMonitorWorker()]
      : []),
    // Sprint Site Explorer Admin 2026-05-22
    startSiteRouteInspectorWorker(), // daily 02:00 UTC — inspection URLs publiques
    startSiteRouteAnomalyDetectorWorker(), // daily 03:00 UTC — détection anomalies
    // Onglet « Toutes les URLs » 2026-06-08
    startSiteRouteDiscoveryWorker(), // daily 01:00 UTC — découverte « vivante » + indexabilité
    startSiteRouteGscWorker(), // daily 04:00 UTC — trafic GSC par URL
    // Sprint v7 Phase 9 + Phase 13 — workers env-gated.
    // Conditionnal spread : si flag !=true, le worker throw au start. On évite
    // le throw en n'appelant le constructeur que si le flag est true.
    ...(process.env.CONTENT_REFRESH_ENABLED === "true" ? [startContentRefreshWorker()] : []),
    // Qualiopi Formation Engine T4 — génération IA pédagogique (toujours actif).
    startFormationEngineWorker(),
    // Qualiopi Formation Crons T6 — auto-transitions session (daily 08:00 UTC).
    startFormationCronsWorker(),
    // Qualiopi S5 — production documentaire au jalon (horaire :15). Produit
    // les pièces « attendues » de chaque session au moment où leur jalon les
    // rend dues (module pur production-au-jalon.ts, gardes G1-G5).
    startQualiopiDocumentsWorker(),
    // Chatbot ingest — démarre uniquement si le flag est explicitement activé.
    ...(process.env.CHATBOT_ENABLED === "true" ? [startChatbotIngestWorker()] : []),
    // Chantier visio (PR 4) — balayage toutes les 5 minutes, TOUJOURS démarré
    // (V1, F1) : il porte la clôture d'office, les purges et les alertes de
    // l'enregistreur. Seul le balayage du DOSSIER CLIENT reste sous
    // `DOSSIER_BALAYAGE_ENABLED` (allumé après la reprise de l'historique
    // Calendly) : le test est dans le worker, pas ici.
    startVisioBalayageWorker(),
    // Chantier « Avis » (L8) — balayage quotidien des invitations d'avis. TOUJOURS démarré, ÉTEINT par
    // défaut : sans interrupteur `avis.demandes.*` allumé (et date `depuis`), le passage ne crée ni
    // n'envoie rien ; table absente (worker plus récent que la migration) ⇒ journal, aucun envoi.
    startAvisWorker(),
    // Cas concrets : horloge de l'ouverture automatique des vagues (arrêtée tant que la console ne dit rien).
    startCasConcretsVaguesWorker(),
    // Pages d'apporteurs : horloge de l'ouverture automatique (arrêt possible depuis la console).
    startPagesApporteursVaguesWorker(),
    // Pages des collaborateurs (RED-1b) — TOUJOURS démarré, ÉTEINT par défaut : sans
    // `equipe.redaction_auto` la tâche ne lit rien et n'appelle rien.
    startPagesCollaborateursWorker(),
    // Pilotage SEO (P4) — TOUJOURS démarré, ÉTEINT par défaut : sans `CONTENT_PILOTAGE_SEO="true"`
    // chaque tâche sort sans rien lire ni appeler ; une table absente (fenêtre app/worker) fait sauter.
    // Panel GEO (P11) injecté ici (zone du contenu automatisé) : éteint par défaut, trois verrous.
    startSeoPilotageWorker(
      async (d) => (await import("@/server/content-gen/seo/panel-geo/panel")).tachePanelGeo(d),
      async () => {
        const l = await (
          await import("@/server/content-gen/seo/bing-wmt-client")
        ).bingWmtGetPageStats();
        return l === null ? null : l.map(({ cle, ...r }) => ({ page: cle, ...r }));
      },
      {
        // P-bing-5 : lectures du relevé Bing quotidien (importées paresseusement ; éteint par `BING_RELEVE_ENABLED`).
        lecturesBingJour: {
          quota: async () =>
            (await import("@/server/content-gen/seo/bing-wmt-client")).bingWmtGetQuota(),
          statsExploration: async () =>
            (await import("@/server/content-gen/seo/bing-wmt-client")).bingWmtGetCrawlStats(),
          erreursExploration: async () =>
            (await import("@/server/content-gen/seo/bing-wmt-client")).bingWmtGetCrawlIssues(),
          plans: async () =>
            (await import("@/server/content-gen/seo/bing-wmt-client")).bingWmtGetFeeds(),
          trafic: async () =>
            (
              await import("@/server/content-gen/seo/bing-wmt-client")
            ).bingWmtGetRankAndTrafficStats(),
          infoUrl: async (u) =>
            (await import("@/server/content-gen/seo/bing-wmt-client")).bingWmtGetUrlInfo(u),
          // P-bing-5 : relevé élargi, éteint par `BING_RELEVE_ELARGI_ENABLED` (lu dans la tâche).
          elargi: async (pages) =>
            (await import("@/server/seo-pilotage/bing/brancher-elargi")).brancherBingElargi(pages),
          // P-bing-6 : éteint par `BING_MEDECIN_ENABLED` (lu dans la tâche).
          medecin: async () =>
            (await import("@/server/seo-pilotage/bing/brancher-elargi")).brancherBingMedecin(),
        },
        // Mesure d'effet J+21 / J+28 (P15, lot 4) : retour arrière seulement si `retour_auto`.
        // P-mesure-8 : la mesure des PR de code SEO suit, dans le même passage ; éteinte par
        // `SEO_MESURE_PR_ENABLED`, et son échec ne touche pas la mesure des modifications.
        mesureEffets: async (d) => {
          const issue = await (
            await import("@/server/seo-pilotage/actions/mesure-tache")
          ).tacheMesureEffets(d);
          try {
            await (await import("@/server/seo-pilotage/mesure-pr/tache")).tacheMesurePr(d);
          } catch {
            console.warn("[seo-pilotage-worker] mesure-pr en échec");
          }
          // K10-auto : corrections automatiques du jour, éteintes sans SEO_CORRECTIONS_AUTO_ENABLED.
          try {
            const { tacheCorrectionsAuto } =
              await import("@/server/seo-pilotage/corrections-auto/tache");
            const c = await tacheCorrectionsAuto(d);
            if (c.issue === "fait")
              console.warn(
                `[seo-pilotage] corrections-auto : ${c.retirees} retrait(s), ${c.remises} remise(s)`,
              );
          } catch {
            console.warn("[seo-pilotage-worker] corrections-auto en échec");
          }
          return issue;
        },
        // F158 : volumes de recherche (étape de `bing-releve`), éteints par `BING_VOLUMES_ENABLED`.
        volumesMotsCles: async ({ prisma }) => {
          const [{ tacheVolumesMotsCles }, bing] = await Promise.all([
            import("@/server/seo-pilotage/volumes-mots-cles/tache"),
            import("@/server/content-gen/seo/bing-wmt-client"),
          ]);
          const r = await tacheVolumesMotsCles({
            prisma,
            lireKw: bing.bingWmtGetKeywordStats,
            lireRequetesBing: async () => {
              const l = await bing.bingWmtGetQueryStats();
              return l === null ? null : l.map((x) => ({ cle: x.cle, impressions: x.impressions }));
            },
            pause: (ms) => new Promise((ok) => setTimeout(ok, ms)),
            horloge: () => new Date(),
          });
          // Des nombres et des motifs fixes seulement.
          if (r.issue === "fait") {
            console.log(
              `[seo-pilotage-worker] volumes-mots-cles : ${r.mesures} mesure(s), ${r.restants} restant(s), arrêt ${r.arret}`,
            );
            return { issue: "fait" };
          }
          return r;
        },
        // R9 : maillage par lots tournants de 300 pages (plan complet, page lue avec son statut réel,
        // état dans ContentGenConfig), importé paresseusement. Éteint par `LIENS_PILOTAGE_ENABLED`.
        liensRotation: {
          lirePlan: async () => {
            const { prisma } = await import("@/lib/prisma");
            return (await import("@/server/seo-pilotage/liens/sources")).lirePlanReel({ prisma });
          },
          lirePage: async (chemin) =>
            (await import("@/server/seo-pilotage/liens/sources")).lirePageReelle(chemin),
          stockage: {
            lire: async () => {
              const { prisma } = await import("@/lib/prisma");
              return (await import("@/server/seo-pilotage/liens/sources"))
                .stockageEtatLiensReel({ prisma })
                .lire();
            },
            ecrire: async (etat) => {
              const { prisma } = await import("@/lib/prisma");
              await (
                await import("@/server/seo-pilotage/liens/sources")
              )
                .stockageEtatLiensReel({ prisma })
                .ecrire(etat);
            },
          },
        },
        // Lots 2 et 5 SEO-GSC : propositions (P14, Claude par la porte de coût P0) puis mode
        // automatique borné (P16). Éteint par défaut : mode `observation`, rien n'est lu ni appelé.
        propositions: async ({ prisma }) =>
          (await import("@/server/seo-pilotage/actions/proposer-tache")).tachePropositions({
            prisma,
          }),
        // Lot 22 : source « opportunités » de maj-articles. Propositions stockées dans Redis, à
        // valider à l'écran ; éteinte sans `MAJ_ARTICLES_ACTIVE` ET `MAJ_ARTICLES_OPPORTUNITES`.
        propositionsMaj: async ({ prisma }) => {
          const [{ redis }, { tacheProposerMaj }] = await Promise.all([
            import("@/lib/redis"),
            import("@/server/seo-pilotage/maj-propositions/tache"),
          ]);
          return tacheProposerMaj({ prisma, redis });
        },
      },
    ),
    // Chaîne éditoriale (C12) — suivi des résultats. TOUJOURS démarré, ÉTEINT par défaut : sans
    // `CONTENT_CHAINE_SUIVI="true"` la tâche sort sans rien lire ; table absente = tâche sautée.
    startChaineSuiviWorker(),
    // Chaîne éditoriale (C15) — analyse hebdomadaire. TOUJOURS démarré, ÉTEINT par défaut : sans
    // `CONTENT_CHAINE_EDITORIALE="true"` la tâche sort sans lire la base ni appeler de modèle.
    startChaineAnalyseWorker(),
    // Porte qualité (Q12) — cohortes. TOUJOURS démarré, ÉTEINT par défaut : sans
    // `CONTENT_PORTE_COHORTES="true"` la tâche sort sans rien lire ; table absente = saut.
    startContentCohortesWorker(),
    // Réécriture des articles « cas » — TOUJOURS démarré, ÉTEINT par défaut : sans
    // `CAS_REECRITURE_ACTIVE="true"` exact, la tâche sort avant tout accès base, Redis ou Claude.
    startFileReecritureCasWorker(),
    // Mise à jour ciblée d'articles publiés — TOUJOURS démarré, ÉTEINT par défaut : sans
    // `MAJ_ARTICLES_ACTIVE="true"` exact, la tâche sort avant tout accès base, Redis ou Claude.
    startFileMajArticlesWorker(),
    // Chantier visio (PR 6) — le circuit du compte rendu (concurrence 1). Inerte
    // tant qu'aucun enregistrement n'est déposé : le balayage ne trouve rien et
    // aucun appel à OpenAI n'est émis. Charges de job : identifiants seulement.
    startVisioWorker(),
    // INT-T60-A — import mensuel IDCC → OPCO. Toujours démarré : l'interrupteur
    // `IDCC_OPCO_IMPORT_ENABLED` et l'absence de table (fenêtre app/worker) sont
    // lus au passage, qui sort proprement.
    startOpcoSiroImportWorker(),
  ];

  trace.observerWorkers(workers);

  // Graceful shutdown sur SIGTERM/SIGINT (Coolify, Ctrl+C dev).
  // Audit complétude (constat 2) : une génération dure plusieurs minutes ; à 25 s, chaque mise
  // en ligne tuait les jobs en vol (appel au modèle payé deux fois). Le drain attend maintenant
  // jusqu'à 10 min. ⚠️ Le délai d'arrêt du conteneur worker dans Coolify doit être AU MOINS
  // égal (≥ 10 min), sinon Docker tue le processus avant la fin du drain.
  // Posé AVANT la pose des crons : les workers ci-dessus travaillent déjà, et un arrêt reçu pendant
  // le démarrage (réglages posés coup sur coup) tuait le processus net, sans arrêt propre.
  const shutdown = async (signal: string) => {
    trace.signalerArret(signal);
    console.log(`\n[worker] ${signal} received, draining (10 min max)…`);
    const drainTimeout = new Promise<void>((resolve) => setTimeout(resolve, DRAIN_TIMEOUT_MS));
    const drainAll = Promise.all(workers.map((w) => w.close()));
    await Promise.race([drainAll, drainTimeout]);
    console.log("[worker] shutdown complete.");
    process.exit(0);
  };
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
  process.on("SIGINT", () => void shutdown("SIGINT"));

  await bootRepeatableJobs();
  // Alertes clients — conteneur arrêté à 7 h 30 : on envoie le récap du jour maintenant (le jobId
  // de l'e-mail interdit tout doublon). En arrière-plan : ne retarde ni ne fait échouer le boot.
  void rattraperRecapSiManque();
  // Réseau d'apporteurs — worker arrêté à l'heure du passage quotidien : il est rejoué une fois.
  void rattraperPassageQuotidienSiManque();
  // SUJ-S1 — colonnes cible des mots-clés : passage borné et rejouable au démarrage, ÉTEINT par
  // défaut (`SUJETS_CIBLES_ENABLED="true"`). En arrière-plan : un échec ne gêne pas le démarrage.
  void remplirCiblesAuDemarrage();
  // INT-T02 — même verrou : drapeau fermé, aucune file `partners-sync` n'est créée.
  if (canalPartnersOuvert()) await programmerRelaisPartners();

  console.log(`✓ ${workers.length} workers running. Cron jobs scheduled.`);
}

main().catch((err) => {
  console.error("✗ worker boot failed:", err);
  process.exit(1);
});
