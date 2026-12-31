/**
 * Content Generator — BullMQ worker (Sprint 2 AGT-H).
 *
 * V1 = squelette. Pipeline (§ 13.1 master prompt + § 25.3) :
 *
 * 1. Job arrive sur queue `content-gen`
 * 2. Lookup ContentGenJob DB → status running
 * 3. Hard gate KB ready (kb-health.assertKbReady)
 * 4. Pre-IA dedup-guard check (4 couches v1.7)
 * 5. Resolve generator via getGenerator(contentType)
 * 6. Call generator.generate(input) → GeneratorOutput
 * 7. Post-process : Q/R extraction (enqueue 8 micro-jobs qa_extract_and_publish)
 * 8. Insert Article DB (review-queue) — le tier est décidé par le publish worker,
 *    qui force `tier_1_indexable` depuis la décision Will du 2026-06-17
 * 9. Update ContentGenJob status → needs_review
 * 10. Publish Telegram alert (§ 12.3bis)
 *
 * Concurrency 5 par defaut (config DB ContentGenConfig.workers_concurrency).
 * Rate-limit 10/min (alignée OpenAI tier 5).
 */

import { attendreExtraits } from "@/server/content-gen/links/extraits-sources";
import { entreesGuideConviction } from "@/server/content-gen/contenus-recents-secteur";
import { verifierConditionsAvantPorte } from "@/server/content-gen/plan-365/publication-auto";
import { estJobEssaiClaude } from "@/server/content-gen/essai-claude";
import {
  chercherDoublonSujet,
  estJobDuPlan,
} from "@/server/content-gen/plan-365/controle-doublon-io";
import { motifEcarteDoublon } from "@/server/content-gen/quality/garde-doublon-sujet";
import { barriereJourneeIA } from "@/server/content-gen/quality/relecture-journee-ia";
import {
  DelaiJobDepasseError,
  delaiJobMs,
  executerAvecDelai,
  leverSiDelaiDepasse,
  messageDelaiDepasse,
  signalDuJob,
} from "../lib/delai-job";
import { noterJetonExecution } from "../lib/signal-job";
import { DelayedError, Queue, Worker, type Job, UnrecoverableError } from "bullmq";
import {
  avecMotifArret,
  campagneArretee,
  campagneFermee,
  MOTIF_CAMPAGNE_FERMEE,
} from "@/server/content-gen/campaigns/campagne-arretee";
import { traiterChaineRelecture } from "@/server/content-gen/chaine/branchement/relecture-depot-io";
import {
  NOM_TACHE_RELECTURE,
  replierEnRelectureHumaine,
} from "@/server/content-gen/chaine/branchement/repli-depot-io";
import { PREFIXE_INTERROMPU_FIGE } from "@/server/content-gen/plan-365/reprise";
import { modeleDuPayload } from "@/server/content-gen/plan-365/type-du-titre";
import { CREATEUR_DEPOT } from "@/server/content-gen/depot/depot";
import {
  consigneEstDemandeHumaine,
  relectureHumaineExigee,
} from "@/server/content-gen/quality/demande-humaine";
import {
  CorrectionImpossibleError,
  corrigerArticle,
} from "@/server/content-gen/correction/corriger-article";
import {
  sortieCorrigeable,
  versionsPourSortie,
} from "@/server/content-gen/correction/correction-ciblee";
import { generateAvecRelance } from "@/server/content-gen/shared/relance-sortie";
import {
  rendreFicheALaRelecture,
  rendreFicheSansEchec,
  statutSortieSelonFiche,
} from "@/server/content-gen/quality/demande-humaine-io";
import { estEssaiPlan2027 } from "@/server/content-gen/plan-365/marqueur-essai";
import { chaineDoitTraiter } from "@/server/content-gen/chaine/branchement/selection";
import {
  chercherDoublonActualite,
  motifDoublonActualite,
} from "@/server/content-gen/rss/sujet-actualite-io";
import {
  chaineTraiteCeJob,
  produireParChaine,
  prochainMatinParis,
  reprendreEnAvalChaine,
  sujetDepuisCharge,
  terminerJobChaine,
} from "@/server/content-gen/chaine/branchement/execution-io";
import { prisma } from "@/lib/prisma";
import { getGenerator } from "@/server/content-gen/generators";
import { generate as routerGenerate } from "@/server/content-gen/providers/provider-router";
import { interrupteurBlogClaude } from "@/server/content-gen/providers/blog-claude";
import { typeClaudeAutorise } from "@/server/content-gen/providers/types-claude";
import { ProviderError } from "@/server/content-gen/providers/IProvider";
import { ensureDirectAnswer } from "@/server/content-gen/shared/ensure-direct-answer";
import { assertKbReady, KbNotReadyError } from "@/server/content-gen/kb-health";
import { checkDedup, titleOfPayload } from "@/server/content-gen/quality/dedup-guard";
import { checkPlagiarism } from "@/server/content-gen/quality/plagiarism";
import { validateIntentAlignment } from "@/server/content-gen/quality/search-intent-validator";
import {
  enforceIntentRequirements,
  hasRecognizedCta,
} from "@/server/content-gen/quality/intent-enforcement";
import { checkDoctrine } from "@/server/content-gen/quality/doctrine-check";
import {
  fautesDures,
  fautesAnciensSlogans,
  fautesFormulesRefusees,
  surfaceDepuisSortie,
} from "@/server/content-gen/quality/doctrine-surface";
import { detecterInterditsSurface } from "@/lib/contenu/interdits-publication";
import {
  evaluerBarrieresRelecture,
  separerBarrieres,
  observerTutoiement,
} from "@/server/content-gen/quality/barrieres-publication";
import { barriereActualitePartPropre } from "@/server/content-gen/quality/actualite-part-propre";
import {
  barriereImageHero,
  controlerImageHero,
  controleImageHeroActif,
} from "@/server/content-gen/quality/controle-image-hero";
import { SITE_URL } from "@/lib/site-url";
import {
  decisionFidelite,
  modeControleFidelite,
} from "@/server/content-gen/fact-check/fidelite-branchement";
import {
  controleFideliteLlmActif,
  barriereFideliteLlm,
  decisionFideliteLlm,
  type DecisionFideliteLlm,
} from "@/server/content-gen/fact-check/fidelite-llm";
import {
  jugerAvecClaude,
  rechercherFichesPertinentes,
} from "@/server/content-gen/fact-check/fidelite-llm-sources";
import { faitsReferenceOffre } from "@/server/content-gen/fact-check/faits-offre";
import {
  decisionFactCheckClaude,
  factCheckClaudeActif,
  MARQUEUR_FACT_CHECK_CLAUDE,
} from "@/server/content-gen/fact-check/fact-check-claude";
import { barrieresAPersister } from "@/server/content-gen/approbation-forcee";
import {
  CLE_VERIFICATION_PAYEE,
  lireMemoireVerification,
  sansMemoireVerification,
  type MemoireVerification,
} from "@/server/content-gen/fact-check/memoire-verification-finale";
import { plafondVerificationActif } from "@/server/content-gen/providers/blog-claude-plafonds";
import { equipeEditorialeActive } from "@/server/content-gen/fact-check/equipe-editoriale-drapeau";
import { CLE_AFFIRMATIONS_VERIFIEES } from "@/server/content-gen/fact-check/couverture-faits";
import {
  coutCumuleJobUsd,
  coutHorsVerificationWebJobUsd,
} from "@/server/content-gen/providers/blog-claude-ledger";
import {
  cumulRedaction,
  reporterNote,
  verificationWebActive,
} from "@/server/content-gen/fact-check/verification-web-elargie";
import {
  BudgetJobEpuiseError,
  CLE_CONTEXTE_GENERATION,
  contexteDuBrouillon,
  creerFicheRelecture,
  erreurNonRelancableOpenAI,
  plafondJobUsd,
  coutAEnregistrerPourEchec,
  coutToutesPasses,
  reprendreBrouillon,
  sauvegarderBrouillon,
  brouillonDepuisSortie,
  type ContexteGeneration,
  verifierBudgetJob,
} from "@/server/content-gen/queue/reprise-et-budget";
import {
  clesPhotoDuBrouillon,
  photoDeLaSortie,
  resoudrePhoto,
  resoudreSujet,
  type PhotoEntete,
} from "@/server/content-gen/queue/reecriture-fidele";
import { PLAFOND_COUT_ARTICLE_USD } from "@/server/content-gen/equipe/redacteur-en-chef";
import { enqueuePublish } from "@/server/content-gen/publication/enfiler-publication";
import { reporterAuLendemain, reporterPourCoupeCircuit } from "./lib-pause-coupe-circuit";
import { reporterBorne } from "./lib-report-borne";
import { motifAttentePlan } from "@/server/content-gen/queue/attente-plan";
import { etalementReveilMinutes } from "@/server/content-gen/queue/reports-et-reservation";
import { prendrePlaceArticle } from "./lib-place-article";
import { MOTIF_PLAFOND_ARTICLES } from "@/server/content-gen/queue/plafond-articles-jour";
import { motifReportBudget } from "@/server/content-gen/queue/motif-report-budget";
import {
  aUnTexte,
  estErreurBudgetArticle,
  motifAttenteBudget,
  rallongeBudgetUsd,
} from "@/server/content-gen/queue/budget-article";
import { signalerBudgetArticle } from "@/server/content-gen/queue/budget-article-alerte";
import { PlafondMensuelError } from "@/server/content-gen/providers/plafond-mensuel-error";
import {
  depenseDuJourParisUsd,
  plafondJourUsdEffectif,
} from "@/server/content-gen/queue/plafond-jour";
import {
  depsParDefaut as depsAlerteParDefaut,
  leverBlocageJour,
  signalerBlocageJour,
  signalerBudget,
  signalerSeuilJour,
} from "@/server/content-gen/alertes-budget";
import {
  doitReporterSansGuide,
  texteAlerteGuideAbsent,
} from "@/server/content-gen/brand/alerte-guide-absent";
import { jourParis } from "@/server/content-gen/plan-365/jour";
import { reserverPlafondJour } from "@/server/content-gen/queue/reports-et-reservation";
import { portReservationJourReel } from "@/server/content-gen/queue/reservation-jour-io";
import {
  estUnArticle,
  sweepNeedsReviewSansFiche,
} from "@/server/content-gen/recovery/backlog-recovery";
import { libererIntentionsDeJobsEcartes } from "@/server/content-gen/porte-qualite-contexte-reel-io";
import { equipeEnMarche } from "@/server/content-gen/equipe/pilotage";
import { produireBrief } from "@/server/content-gen/equipe/strategie";
import {
  decider as deciderGardien,
  type DecisionGardien,
} from "@/server/content-gen/equipe/gardien";
import { chargerCarteRequetes } from "@/server/content-gen/strategie/carte-requetes-source";
import type { Brief } from "@/server/content-gen/equipe/brief";
import type { GeneratorOutput } from "@/server/content-gen/generators/types";
import {
  ErreurEquipeTransitoire,
  SuiviEquipe,
  apresEcriture,
  avantEcriture,
  premiereEcriture,
  type JournalEquipe,
} from "@/server/content-gen/equipe/orchestration";
import {
  conformiteSortie,
  consigneRenvoi,
  editerSeoSortie,
  enChefSortie,
  mailler,
} from "@/server/content-gen/equipe/circuit-article";
import type { BarriereRelecture } from "@/server/content-gen/quality/barrieres-publication";
import type { LienControle } from "@/server/content-gen/equipe/maillage";
import {
  constituerDossierPreuves,
  PLAFOND_RECHERCHES_PHASE_A,
  type DossierPreuves,
} from "@/server/content-gen/fact-check/verificateur-deux-phases";
import { financementPublicCitable } from "@/server/qualiopi/config/financing";
import { readContentGenConfig } from "@/server/actions/content-gen/_settings";
import { relectureChaineExigee } from "@/server/content-gen/quality/chaine-sans-relecture";
import { ajouterNotePhrasesSansPreuve } from "@/server/content-gen/quality/phrases-sans-preuve-note-io";
import {
  CLE_PHRASES_SANS_PREUVE,
  type PhraseSansPreuveVerifiee,
} from "@/server/content-gen/fact-check/verifier-phrases-sans-preuve";
import { garderAdresseCorrigee } from "@/server/content-gen/publication/adresse-finale";
// Fix 2026-08-15 (audit e2e, C8) — lecture du kill switch en fail-SAFE : une
// erreur DB transitoire « dé-gelait » silencieusement un arrêt d'urgence
// (readContentGenConfig avale l'erreur et rend {active:false}).
import {
  CLE_CONFIG_PORTE,
  reglagesDepuisConfig,
} from "@/server/content-gen/porte-qualite/observation";
import {
  codePorteControleGeneration,
  purgerMessagePorteObsolete,
} from "@/server/content-gen/porte-qualite-generation-io";
import {
  readContentGenConfigDirect,
  readKillSwitchFailSafe,
} from "@/server/content-gen/config-store";
import { observerJobPorte } from "@/server/content-gen/porte-qualite-io";
import {
  bornerReponseDirecte,
  estArticleDeBlog,
  garantirLiensInternes,
  reponseDirecteTropLongue,
} from "@/server/content-gen/porte-qualite/preparer-sortie";
import { reparerFormeSansRisque } from "@/server/content-gen/quality/reparer-forme";
import {
  completerBriques,
  completionBriquesAllumee,
} from "@/server/content-gen/quality/completer-briques";
import { ALL_EXTERNAL_LINKS } from "@/data/external-links/master";
import { maxTokensChemin } from "@/server/content-gen/providers/blog-claude-budgets";
import { getCatalogue } from "@/server/content-gen/links/internal-link-catalog";
// Fix 2026-08-15 (audit e2e, C2) — politique de retries partagée pour les files
// créées à la volée (sans elle : attempts=1, un throw kill-switch tuait le job).
import { CONTENT_GEN_JOB_OPTIONS } from "@/server/content-gen/queue/job-options";
// Fix 2026-08-15 (audit e2e, C5) — la re-génération demandée par la boucle
// qualité doit alimenter le compteur de dépense mensuel de la boucle (le cap
// 100 $/mois comparait une clé que personne n'incrémentait — garde morte).
import { addQualityLoopSpend } from "./content-quality-improver-worker";
import { logStep, logStepError } from "@/server/content-gen/shared/generation-log";
import {
  alertBatchFail,
  alertKbNotReady,
  alertNewReview,
  alertActualiteRecopiee,
} from "@/server/content-gen/shared/content-gen-alerts";
import { captureWorkerError } from "@/server/queue/lib/sentry-worker";
import type { ContentType, Prisma, SearchIntent } from "../../../../prisma/generated/client";
// B.5 P1.5 — Rotation 747 keyword seeds.
import {
  selectKeywordRich,
  resolveEffectiveIntent,
  validateKeywordInTitle,
} from "@/server/content-gen/keyword-selector";
// B.6 P1.5 P0-4 — Assignment hero image depuis image-bank (read-only).
import { selectHeroImage, type SelectedHero } from "@/server/content-gen/images/select-hero-image";
import { altImageDeHero } from "@/server/content-gen/images/alt-hero-francais";
import { altImageDescriptif } from "@/server/content-gen/chaine/branchement/alt-image-io";
// B.7 P1.5 P0-6 — Outline SimHash dedup (couche A.3 post-IA).
import { checkOutlineDedup } from "@/server/content-gen/quality/dedup-guard";
// #2 2026-06-14 — Dedup sémantique cross-entry (topic-fingerprint Voyage SimHash).
import {
  computeTopicFingerprint,
  classifyTopicDuplicateWithSource,
  hammingToSimilarityPct,
} from "@/server/content-gen/dedup/topic-fingerprint";
// Sprint Final P1-14 — Global keyword lock Redis (Fl-08 multi-campagnes parallèles).
// Fix 2026-08-15 (C3) — le lock est désormais acquis AVEC token de propriété
// (contentGenJobId) : une re-génération de boucle qualité ou un retry BullMQ
// qui retombe sur SON PROPRE lock ne se fait plus `cancelled` à tort.
import {
  acquireKeywordLock,
  releaseKeywordLock,
  KEYWORD_LOCK_TTL_SEC,
} from "@/server/content-gen/lib/keyword-lock";
import { slugSujetDejaPris } from "@/server/content-gen/lib/sujet-deja-publie";
import { articleRegenerable } from "@/server/content-gen/lib/article-regenerable";
import {
  conditionsHorsRefresh,
  exclusionRefreshDe,
  refreshArticleIdDe,
  type ExclusionRefresh,
} from "@/server/content-gen/lib/refresh";
import {
  chargerMotsClesDejaVises,
  motCleSaisiDejaVise,
} from "@/server/content-gen/lib/mot-cle-deja-vise";
import {
  MESSAGE_REFRESH_SANS_SUJET,
  refreshSansSujet,
} from "@/server/content-gen/lib/refresh-sans-sujet";
import { MESSAGE_VIVIER_EPUISE, evaluerVivierEpuise } from "@/server/content-gen/lib/vivier-epuise";
import { inscrirePlafondJob } from "@/server/content-gen/providers/plafond-job";
import {
  JobAnnuleError,
  ecrireSiProprietaire,
  etatExecution,
  leverSiAnnule,
} from "@/server/queue/lib/annulation-job";
// 2026-06-15 — Branche les ContentTemplate (console) au pipeline (override prompt).
import {
  resolveTemplateOverride,
  type TemplateOverride,
} from "@/server/content-gen/template-resolver";
import {
  resolveQualityProfile,
  QUALITY_PROFILE_GATES,
} from "@/server/content-gen/profiles/quality-profile-table";
import { evaluateBenefitConcreteness } from "@/server/content-gen/quality/benefit-concreteness-gate";
import { judgeBenefitConcreteness } from "@/server/content-gen/quality/benefit-judge-llm";
import {
  getSectorPainContext,
  type Secteur,
  type Verticale,
} from "@/server/content-gen/kb/sector-pain-matrix";
import { getVilleCore, getRegionByDepartement } from "@/content/villes/core";
import {
  autoPublicationBlogActive,
  autoPublicationNewsActive,
  sansRelectureAutorisee,
} from "@/server/content-gen/quality/relecture-obligatoire";

interface PoliciesConfig {
  readonly plagiarismJaccardInternal?: number;
  readonly plagiarismJaccardRss?: number;
  /** Score qualité minimum pour auto-publication RSS (§ 14.2 master prompt). */
  readonly rssAutoPublishMinScore?: number;
  /**
   * Audit indexation 2026-05-18 — auto-publish étendu blog_article + landing_ville.
   * Default false (safe). Active via admin policies pour scale 500/jour.
   */
  readonly factoryAutoPublishAllBlogTypes?: boolean;
  /**
   * Audit indexation 2026-05-18 — promotion tier-1 DIRECTE si score >= seuil.
   * Default 50 (décision Will 2026-06-16 ; corrigé 2026-08-15, la JSDoc disait
   * encore « 75 » alors que le code applique `?? 50`). Articles factory >= 50 →
   * publish direct tier_1_indexable (sitemap immédiat + IndexNow + Google
   * Indexing ping). 999 pour désactiver.
   */
  readonly factoryAutoPromoteTier1MinScore?: number;
  /**
   * Taille du corpus anti-plagiat (nb de derniers articles comparés en Jaccard).
   * Default 200 (cf. PLAGIARISM_CORPUS_SIZE). Tunable console sans redeploy ;
   * plus grand = détection de quasi-doublons plus large mais latence ↑ (~1ms/art.).
   */
  readonly plagiarismCorpusSize?: number;
  /**
   * 2026-07-01 — Interrupteur dédié « auto-publier les news en Actualités ».
   * C2 : n'agit que si publicationSansRelectureAutorisee=true ; sinon → review queue.
   */
  readonly newsAutoPublish?: boolean;
  /**
   * C2 (2026-11) — sans ce réglage à `true`, AUCUNE auto-publication (blog, pages, actualités),
   * quelles que soient les deux cases ci-dessus. Absent = relecture obligatoire.
   */
  readonly publicationSansRelectureAutorisee?: boolean;
}

interface QualityLoopConfig {
  readonly enabled?: boolean;
  readonly minScoreThreshold?: number;
  readonly maxAttemptsAuto?: number;
}

const RSS_AUTOPUBLISH_MIN_SCORE_DEFAULT = 60;
const QUALITY_LOOP_THRESHOLD_DEFAULT = 75;
const QUALITY_LOOP_MAX_ATTEMPTS_DEFAULT = 2;

const PLAGIARISM_CORPUS_SIZE = 200;
const PLAGIARISM_THRESHOLD_DEFAULT = 0.3;
const PLAGIARISM_THRESHOLD_RSS_DEFAULT = 0.1;

/**
 * Charge le corpus des derniers articles publiés (tier-1 + tier-2) pour
 * comparaison plagiarism shingling Jaccard. Taille = 200 par défaut (montée de
 * 50→200 en Phase 2 2026-06-21 pour détecter les quasi-doublons sur un corpus
 * plus large à l'échelle ; 5-gram shingles × 200 ≈ 200ms, négligeable vs la
 * génération LLM). Tunable via policies.plagiarismCorpusSize sans redeploy.
 *
 * Doctrine § 10.1 master prompt — anti-plagiat 3 couches.
 */
async function loadPlagiarismCorpus(
  size = PLAGIARISM_CORPUS_SIZE,
  exclusionRefresh?: ExclusionRefresh | null,
): Promise<Map<string, string>> {
  const horsRefresh = conditionsHorsRefresh(exclusionRefresh);
  const rows = await prisma.article.findMany({
    where: {
      status: "published",
      indexationTier: { in: ["tier_1_indexable", "tier_2_noindex_follow"] },
      // F130 — un refresh ne se compare pas à sa propre version en ligne.
      ...(horsRefresh.length > 0 ? { NOT: horsRefresh } : {}),
    },
    orderBy: { publishedAt: "desc" },
    take: Math.max(1, Math.min(1000, size)),
    include: {
      translations: {
        where: { locale: "fr" },
        select: { slug: true, bodyText: true, body: true },
        take: 1,
      },
    },
  });
  const corpus = new Map<string, string>();
  for (const row of rows) {
    const tr = row.translations[0];
    if (!tr) continue;
    const text =
      tr.bodyText ??
      tr.body
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim();
    if (text.length > 100) corpus.set(tr.slug, text);
  }
  return corpus;
}

const QUEUE_NAME = "content-gen";

/** Statuts d'un job qui n'est plus en génération : une entrée de génération reçue alors est orpheline. */
const STATUTS_DEJA_SORTI_DE_GENERATION: ReadonlyArray<string> = [
  "published",
  "approved",
  "publishing",
  "needs_review",
];

let qualityImproverQueue: Queue | null = null;
function getQualityImproverQueue(): Queue | null {
  if (qualityImproverQueue) return qualityImproverQueue;
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) return null;
  // Fix 2026-08-15 (audit e2e, C2) — sans `defaultJobOptions`, cette file ad-hoc
  // héritait du défaut BullMQ (attempts=1) : un job improver qui rencontrait le
  // kill switch (throw volontaire pour re-livraison) mourait définitivement à la
  // 1ʳᵉ tentative au lieu d'être re-livré, laissant la ligne DB zombie.
  qualityImproverQueue = new Queue("content-quality-improver", {
    connection: { url: redisUrl },
    defaultJobOptions: CONTENT_GEN_JOB_OPTIONS,
  });
  return qualityImproverQueue;
}

export interface ContentGenJobPayload {
  readonly contentGenJobId: string;
  readonly contentType: ContentType;
  readonly targetSearchIntent: SearchIntent;
  readonly inputPayload: Record<string, unknown>;
  /**
   * B4 (CONTENT-GEN-UX 2026) — template explicitement choisi via le bouton
   * « Tester » de /templates/[id]. Présent → le worker applique CE template
   * précis (override par id) au lieu de résoudre par contentType+isActive.
   * Absent (campagnes, quick actions) → résolution par contentType (inchangé).
   */
  readonly templateId?: string;
  /**
   * R6 — nombre de reports au lendemain déjà subis (plafond du jour ou du mois). OPTIONNEL : absent = 0,
   * donc les jobs déjà en file restent valides, et un worker plus ancien ignore ce champ.
   */
  readonly reports?: number;
  /** Reports pour plafond du jour ou du mois : comptés à part, sans limite. OPTIONNEL : absent = 0. */
  readonly reportsBudget?: number;
  /** Relance à la main depuis la console : hors plafond d'articles du jour. OPTIONNEL. */
  readonly lancementManuel?: boolean;
}

/**
 * B4 (CONTENT-GEN-UX 2026) — Résout un ContentTemplate par son id exact (override
 * « Tester ce template »). Contrairement à `resolveTemplateOverride(contentType)`
 * (le plus récent ACTIF pour le type), on cible LE template demandé même s'il
 * n'est pas le plus récent / pas `isActive`. Garde-fou : on n'applique l'override
 * que si le template existe ET correspond au `contentType` du job (sécurité :
 * un prompt de type X ne doit pas piloter une génération de type Y).
 *
 * Fail-soft, miroir de `resolveTemplateOverride` : DB stub (build) / introuvable /
 * type incohérent / erreur → null → fallback prompt code (zéro régression).
 */
async function resolveTemplateById(
  templateId: string,
  contentType: ContentType,
): Promise<TemplateOverride | null> {
  if (process.env.DATABASE_URL?.includes("stub.invalid")) return null;
  try {
    const tpl = await prisma.contentTemplate.findUnique({
      where: { id: templateId },
      select: {
        id: true,
        contentType: true,
        systemPrompt: true,
        defaultTemperature: true,
        defaultMaxTokens: true,
      },
    });
    if (!tpl || tpl.contentType !== contentType) return null;
    const sp = tpl.systemPrompt?.trim();
    return {
      templateId: tpl.id,
      ...(sp ? { systemPrompt: sp } : {}),
      ...(tpl.defaultTemperature != null ? { temperature: Number(tpl.defaultTemperature) } : {}),
      ...(tpl.defaultMaxTokens != null ? { maxTokens: tpl.defaultMaxTokens } : {}),
    };
  } catch {
    return null;
  }
}

/**
 * Chemin Claude (interrupteur allumé + type autorisé par CONTENT_GEN_CLAUDE_TYPES) : une erreur du fournisseur Anthropic
 * devient `UnrecoverableError` (BullMQ ne la rejoue pas : chaque essai serait facturé).
 * Rend `null` pour tout le reste (OpenAI, interrupteur éteint, autre type) : l'erreur
 * d'origine est alors relancée telle quelle. Exporté pour les tests.
 */
export function erreurNonRelancableCheminClaude(
  err: unknown,
  contentType: string,
): UnrecoverableError | null {
  if (
    interrupteurBlogClaude() &&
    typeClaudeAutorise(contentType) &&
    !(err instanceof UnrecoverableError) &&
    err instanceof ProviderError &&
    err.provider === "anthropic"
  ) {
    return new UnrecoverableError(err.message);
  }
  return null;
}

/** Statuts « en cours de génération » : seuls ceux-là sont basculés en `failed` par une sortie anormale. */
const STATUTS_JOB_EN_COURS = [
  "queued",
  "running",
  "generating_text",
  "generating_image",
  "running_qa",
  "quality_improving",
] as const;

/** Sortie d'un article rendu « à relire » par la chaîne (objet `chaine` et corps non vide). */
function estArticleChaine(sortie: unknown): boolean {
  if (!sortie || typeof sortie !== "object") return false;
  const s = sortie as { chaine?: { issue?: unknown }; bodyHtml?: unknown };
  return s.chaine?.issue === "a_relire" && typeof s.bodyHtml === "string" && s.bodyHtml !== "";
}

/**
 * Écriture immédiate de l'article de la chaîne (statuts « en cours » et jeton seulement). Faux si
 * rien n'a été écrit : l'écriture finale, ou `garderArticleChaine`, s'en charge.
 */
function ecrireArticleChaine(
  jobId: string,
  sortie: GeneratorOutput,
  jeton: Date | null,
  contexte: ContexteGeneration,
): Promise<boolean> {
  return sauvegarderBrouillon(prisma, jobId, sortie, contexte, jeton);
}

/**
 * Une étape a échoué APRÈS que la chaîne a rendu un article : jamais de `failed` sans texte. Le job
 * passe `needs_review`, avec sa fiche `pending` (une seule : `jobId` unique) et le motif. Écriture
 * conditionnelle : un job annulé, relancé (`startedAt` remis à `null`) ou publié n'est pas touché.
 * `texte` : sortie à écrire quand l'écriture immédiate n'a pas pu avoir lieu.
 */
async function garderArticleChaine(
  jobId: string,
  jeton: Date | null,
  motif: string,
  texte?: Record<string, unknown>,
  coutUsd?: number,
  seulementEchec = false,
): Promise<void> {
  const message = `chaine_aval_echec: ${motif}`.slice(0, 1000);
  const { count } = await prisma.contentGenJob.updateMany({
    where: {
      id: jobId,
      startedAt: jeton,
      // Sans jeton d'exécution, seul un job resté en échec est repris (jamais une relance).
      status: seulementEchec ? "failed" : { notIn: ["cancelled", "published", "publishing"] },
    },
    data: {
      status: "needs_review",
      errorMessage: message,
      completedAt: new Date(),
      ...(coutUsd !== undefined ? { costUsd: coutUsd } : {}),
      ...(texte ? { outputJsonRaw: texte as never } : {}),
    },
  });
  if (count === 0) return;
  const note = `Article gardé : une étape après la rédaction a échoué (${motif})`.slice(0, 1000);
  await creerFicheRelecture(prisma, jobId, { status: "pending", reviewNotes: note }, (m, e) =>
    logStepError(jobId, "error", m, { error_name: e instanceof Error ? e.name : "Unknown" }),
  );
  // Une fiche déjà là repart « à relire » : en correction, approuvée sans personne, ou approuvée
  // AVANT cette exécution (elle portait un autre texte, même signée).
  await prisma.reviewQueue
    .updateMany({
      where: {
        jobId,
        OR: [
          { status: "needs_edits" },
          { status: { in: ["approved", "promoted_t1"] }, reviewedBy: null },
          ...(jeton
            ? [{ status: { in: ["approved", "promoted_t1"] as const }, reviewedAt: { lt: jeton } }]
            : []),
        ] as never,
      },
      data: { status: "pending", reviewedBy: null, reviewedAt: null, reviewNotes: note },
    })
    .catch(() => undefined);
  await logStepError(jobId, "error", message, { issue: "chaine_aval_echec" }).catch(
    () => undefined,
  );
}

/** Après un `failed` écrit hors du traitement (délai, tâche calée) : l'article de la chaîne est gardé. */
async function garderArticleChaineEnBase(
  jobId: string,
  jeton: Date | null | undefined,
  motif: string,
): Promise<void> {
  try {
    const l = await prisma.contentGenJob.findUnique({
      where: { id: jobId },
      select: { outputJsonRaw: true, startedAt: true },
    });
    if (l && estArticleChaine(l.outputJsonRaw)) {
      const sansJeton = jeton === undefined;
      await garderArticleChaine(
        jobId,
        sansJeton ? l.startedAt : jeton,
        motif,
        undefined,
        undefined,
        sansJeton,
      );
    }
  } catch (e) {
    console.warn(
      `[content-gen-worker] article de chaîne non remis en relecture job=${jobId}:`,
      e instanceof Error ? e.message : e,
    );
  }
}

/** Message de BullMQ quand un job est abandonné après avoir calé (processus mort) plus que permis. */
const MOTIF_BULLMQ_STALLED = "stalled more than allowable limit";

/**
 * BullMQ abandonne un job dont le processus est mort deux fois (« job stalled more than allowable
 * limit ») SANS repasser par le `catch` du traitement : rien n'était écrit, le job restait « en
 * cours » environ une heure. Écrit l'échec, une seule fois, sur un job encore en cours.
 *
 * - tâche de relecture : traitée par son propre repli (`replierEnRelectureHumaine`), jamais ici ;
 * - job déjà publié, annulé, en relecture ou terminé : `updateMany` conditionné, rien n'est écrit,
 *   aucune trace ;
 * - ne lève jamais (appelée depuis un écouteur : une erreur ferait tomber le processus).
 *
 * @returns true si une ligne a été passée en `failed`.
 */
export async function enregistrerEchecStalled(
  job: { name?: string; data?: { contentGenJobId?: unknown } } | undefined,
  err: unknown,
): Promise<boolean> {
  try {
    const message = err instanceof Error ? err.message : String(err);
    if (!message.includes(MOTIF_BULLMQ_STALLED)) return false;
    if (job?.name === NOM_TACHE_RELECTURE) return false;
    const contentGenJobId = job?.data?.contentGenJobId;
    if (typeof contentGenJobId !== "string") return false;
    const motif =
      `${PREFIXE_INTERROMPU_FIGE}le traitement a été interrompu à deux reprises ` +
      "(processus arrêté ou redémarré) ; la file a abandonné la tâche sans qu'elle aboutisse.";
    const cout = await coutAEnregistrerPourEchec(contentGenJobId, coutCumuleJobUsd);
    const { count } = await prisma.contentGenJob.updateMany({
      where: { id: contentGenJobId, status: { in: [...STATUTS_JOB_EN_COURS] } },
      data: {
        status: "failed",
        errorMessage: motif,
        completedAt: new Date(),
        ...(cout !== undefined ? { costUsd: cout } : {}),
      },
    });
    if (count === 0) return false;
    // Un texte à corriger ne reste pas bloqué en `needs_edits` derrière un job `failed`.
    await rendreFicheSansEchec(contentGenJobId);
    await logStepError(contentGenJobId, "error", motif, { error_name: "JobStalledError" });
    await garderArticleChaineEnBase(contentGenJobId, undefined, motif);
    return true;
  } catch (e) {
    console.warn(
      "[content-gen-worker] échec « stalled » non enregistré:",
      e instanceof Error ? e.message : e,
    );
    return false;
  }
}

/**
 * Enveloppe de délai maximal (cf. `../lib/delai-job.ts`). Au dépassement : job `failed`
 * avec message clair, erreur non relançable (aucun second essai facturé), et l'exécution
 * abandonnée est stoppée aux points de non-retour de `processJobInterne`.
 */
/** Ce que l'enveloppe du délai lit de l'exécution. */
interface PorteurExecution {
  jeton?: Date | null;
  derniere?: () => boolean;
}

/**
 * Contenus en cours dans CE processus : la même ligne ne se traite pas deux fois à la fois.
 * Marque en mémoire propre à chaque exécution, remise à `null` à la fin : le cliquet RGPD compte à la lecture tout appel
 * de suppression, même sur un `Set` qui ne porte aucune donnée.
 */
const contenusEnCours = new Map<string, symbol | null>();
/** Dernière exécution COMMENCÉE d'un contenu : elle seule tient la réservation du jour. */
const dernieresExecutions = new Map<string, symbol>();
/** Après le délai maximal, une exécution qui ne finit pas retient encore le contenu ce temps-là. */
export const LIBERATION_APRES_DELAI_MS = 15 * 60_000;
/** Attente d'une seconde tâche sur un contenu déjà en cours (aucun essai consommé). */
export const DELAI_CONTENU_DEJA_EN_COURS_MS = 5 * 60_000;

/**
 * Deux tâches pour le même contenu dans le même worker : la seconde est repoussée AVANT toute
 * lecture ou dépense. À son réveil, un contenu sorti de génération est ignoré. La marque est rendue
 * quand le traitement se termine VRAIMENT, ou `LIBERATION_APRES_DELAI_MS` après le délai maximal
 * s'il ne finit pas (jamais au délai même).
 */
async function traiterUneSeuleFois(
  job: Job<ContentGenJobPayload>,
  token: string | undefined,
  porteur?: PorteurExecution,
): Promise<void> {
  const { contentGenJobId } = job.data;
  if (contenusEnCours.get(contentGenJobId)) {
    await logStep(
      contentGenJobId,
      "validation",
      "Contenu déjà en cours : seconde tâche repoussée",
      {
        issue: "deja_en_cours",
      },
    );
    await job.moveToDelayed(Date.now() + DELAI_CONTENU_DEJA_EN_COURS_MS, token);
    throw new DelayedError();
  }
  const marque = Symbol(contentGenJobId);
  contenusEnCours.set(contentGenJobId, marque);
  dernieresExecutions.set(contentGenJobId, marque);
  if (porteur) porteur.derniere = () => dernieresExecutions.get(contentGenJobId) === marque;
  // Jamais la marque d'une autre exécution.
  const rendre = (): void => {
    if (contenusEnCours.get(contentGenJobId) === marque) contenusEnCours.set(contentGenJobId, null);
  };
  let secours: ReturnType<typeof setTimeout> | undefined;
  const signal = signalDuJob(contentGenJobId);
  const auDelai = (): void => {
    secours = setTimeout(rendre, LIBERATION_APRES_DELAI_MS);
    secours.unref?.();
  };
  signal?.addEventListener("abort", auDelai, { once: true });
  try {
    await processJobInterne(job, token, porteur);
  } finally {
    signal?.removeEventListener("abort", auDelai);
    clearTimeout(secours);
    rendre();
  }
}

async function processJob(job: Job<ContentGenJobPayload>, token?: string): Promise<void> {
  // Relecture d'un article DÉPOSÉ : pas de délai ici. Son repli en relecture humaine est géré par
  // la chaîne et le gestionnaire `failed` ; un délai le laisserait bloqué, sans relance possible.
  if (job.name === NOM_TACHE_RELECTURE) return traiterUneSeuleFois(job, token);
  const { contentGenJobId } = job.data;
  const delaiMs = delaiJobMs();
  // Jeton d'exécution de CETTE exécution : une exécution ancienne, dépassée après une relance,
  // ne doit pas écraser la nouvelle. Inconnu (job pas encore lu) : aucune écriture.
  const porteur: PorteurExecution = {};
  return executerAvecDelai(
    contentGenJobId,
    delaiMs,
    () => traiterUneSeuleFois(job, token, porteur),
    async () => {
      if (porteur.jeton === undefined) return;
      const message = new DelaiJobDepasseError(delaiMs).message;
      const cout = await coutAEnregistrerPourEchec(contentGenJobId, coutCumuleJobUsd);
      // Seuls les statuts « en cours de génération » de CETTE exécution sont basculés : un job
      // déjà publié, approuvé, en publication, annulé ou relancé n'est jamais écrasé.
      const { count } = await prisma.contentGenJob.updateMany({
        where: {
          id: contentGenJobId,
          startedAt: porteur.jeton,
          status: { in: [...STATUTS_JOB_EN_COURS] },
        },
        data: {
          status: "failed",
          errorMessage: message,
          completedAt: new Date(),
          ...(cout !== undefined ? { costUsd: cout } : {}),
        },
      });
      if (count === 0) return;
      await rendreFicheSansEchec(contentGenJobId);
      await logStepError(contentGenJobId, "error", message, { error_name: "DelaiJobDepasseError" });
      await garderArticleChaineEnBase(contentGenJobId, porteur.jeton, message);
    },
  );
}

/**
 * Budget de l'article atteint : `needs_review` avec motif lisible, fiche de relecture s'il y a un
 * texte, coût inscrit, une seule alerte. Écriture conditionnée au jeton (`JobAnnuleError` sinon).
 */
async function mettreEnAttenteBudget(
  contentGenJobId: string,
  jeton: Date | null,
  charge: unknown,
  p: {
    readonly detail: string;
    readonly avecTexte: boolean;
    readonly sortie?: Prisma.InputJsonValue | undefined;
  },
): Promise<void> {
  const cout = await coutAEnregistrerPourEchec(contentGenJobId, coutCumuleJobUsd);
  await ecrireSiProprietaire(contentGenJobId, jeton, {
    status: "needs_review",
    errorMessage: motifAttenteBudget(p.avecTexte, p.detail),
    completedAt: new Date(),
    ...(cout !== undefined ? { costUsd: cout } : {}),
    ...(p.sortie !== undefined ? { outputJsonRaw: p.sortie } : {}),
  });
  if (p.avecTexte && !(await rendreFicheALaRelecture(contentGenJobId).catch(() => false))) {
    await creerFicheRelecture(prisma, contentGenJobId, { status: "pending" }, (message, e) =>
      logStepError(contentGenJobId, "error", message, {
        error_name: e instanceof Error ? e.name : "Unknown",
      }),
    );
  }
  await signalerBudgetArticle(contentGenJobId, charge, p.avecTexte);
}

/** Balayage des `needs_review` sans fiche : au plus une fois par 10 min et par processus. */
let dernierBalayageFiches = 0;
async function balayerFichesManquantes(): Promise<void> {
  if (Date.now() - dernierBalayageFiches < 10 * 60_000) return;
  dernierBalayageFiches = Date.now();
  try {
    await sweepNeedsReviewSansFiche();
  } catch (err) {
    console.warn(
      "[content-gen-worker] balayage des fiches manquantes échoué:",
      err instanceof Error ? err.message : err,
    );
  }
}

/**
 * Job annulé pendant l'exécution : le coût déjà payé (registre) est inscrit sur la ligne, seulement
 * si elle est encore `cancelled` ET porte le jeton de CETTE exécution. Au mieux, ne lève jamais.
 */
export async function inscrireCoutJobAnnule(
  contentGenJobId: string,
  jeton: Date | null,
): Promise<void> {
  const cout = await coutAEnregistrerPourEchec(contentGenJobId, coutCumuleJobUsd).catch(
    () => undefined,
  );
  if (cout === undefined) return;
  await prisma.contentGenJob
    .updateMany({
      where: { id: contentGenJobId, startedAt: jeton, status: "cancelled" },
      data: { costUsd: cout },
    })
    .catch(() => undefined);
}

/**
 * AUD-L9b — au plus une alerte par jour : même marqueur Redis que les alertes de budget (clé
 * distincte), libéré si l'envoi rate. Ne lève jamais : la décision de report ne change pas.
 */
async function alerterGuideAbsent(): Promise<void> {
  try {
    const deps = depsAlerteParDefaut();
    const cle = `alerte-guide-absent:${jourParis(deps.maintenant())}`;
    if (!(await deps.poserMarqueur(cle, 2 * 86_400))) return;
    const parti = await deps.envoyer(texteAlerteGuideAbsent()).catch(() => false);
    if (!parti) await deps.libererMarqueur(cle);
  } catch (err) {
    console.warn(
      "[content-gen-worker] alerte « guide absent » non envoyée:",
      err instanceof Error ? err.message : err,
    );
  }
}

async function processJobInterne(
  job: Job<ContentGenJobPayload>,
  token?: string,
  /** Jeton d'exécution rendu à l'enveloppe de délai (rempli à la lecture, puis à la prise). */
  porteur?: PorteurExecution,
): Promise<void> {
  const { contentGenJobId, contentType, inputPayload } = job.data;
  // Intent EFFECTIF du job — réassignable. Le garde-fou (plus bas, après la
  // sélection du mot-clé) peut le remplacer par l'intent NATIF du mot-clé si la
  // campagne n'a pas forcé d'intent (`inputPayload.allowKeywordIntent`). Toutes
  // les étapes en aval (generator input + gates) lisent cette variable.
  let targetSearchIntent = job.data.targetSearchIntent;
  // B4 (CONTENT-GEN-UX 2026) — template explicitement testé : payload BullMQ en
  // priorité, sinon `ContentGenJob.templateId` (persisté par enqueueDirectGen).
  const explicitTemplateId = job.data.templateId;

  // 0. Kill switch hard-gate (§ 12 master prompt) — checked AVANT lookup DB
  // pour économiser les queries quand le switch est ON. Le job est REPORTÉ de 15 min
  // (`moveToDelayed` + `DelayedError`) : un `throw` simple épuisait les 5 essais en ~7,5 min.
  // Fix 2026-08-15 (C8) — lecture fail-SAFE : si l'état du switch est illisible
  // (panne DB), on le considère ACTIF au lieu de continuer à produire.
  void balayerFichesManquantes();
  const killSwitch = await readKillSwitchFailSafe();
  if (killSwitch.active) {
    await logStep(
      contentGenJobId,
      "kill_switch_check",
      "Kill switch active — job reporté de 15 min (aucun essai consommé)",
    );
    // Report (motif de la fenêtre horaire) : le backoff de 5 essais épuisait le job en ~7,5 min.
    return reporterPourCoupeCircuit(job);
  }

  // Tâche nommée de la chaîne éditoriale (lot L6a) : relecture d'un article DÉPOSÉ hors de
  // l'application. Ce n'est pas une génération : elle ne passe pas par le pipeline ci-dessous. Le
  // dépôt ne l'émet (L6b) que lorsque ce worker la sait traiter (fenêtre app/worker, D8b).
  if (job.name === NOM_TACHE_RELECTURE) {
    await traiterChaineRelecture(contentGenJobId, {
      derniereTentative: job.attemptsMade + 1 >= (job.opts.attempts ?? 1),
    });
    return;
  }

  // 1. Lookup ContentGenJob DB
  const dbJob = await prisma.contentGenJob.findUnique({ where: { id: contentGenJobId } });
  if (!dbJob) {
    // Pas de retry sur job introuvable — UnrecoverableError marque le job fail
    // sans backoff inutile.
    throw new UnrecoverableError(`ContentGenJob ${contentGenJobId} not found`);
  }
  if (porteur) porteur.jeton = dbJob.startedAt;
  noterJetonExecution(contentGenJobId, dbJob.startedAt);
  // Brouillon d'essai : jamais régénéré ni publié par le worker (même si un rejeu l'a enfilé).
  if (
    estJobEssaiClaude({ idempotencyKey: dbJob.idempotencyKey, inputPayload: dbJob.inputPayload })
  ) {
    throw new UnrecoverableError(
      `ContentGenJob ${contentGenJobId} : brouillon d'essai, jamais généré par le worker`,
    );
  }
  // Dépôt manuel (article rédigé hors de l'application) : JAMAIS généré. Un texte humain ne se
  // régénère pas, même si une reprise ou un balayage remet ce job dans la file de génération.
  if (dbJob.createdBy === CREATEUR_DEPOT) {
    throw new UnrecoverableError(
      `ContentGenJob ${contentGenJobId} : dépôt manuel, jamais généré par le worker`,
    );
  }
  // Entrée orpheline d'un job annulé : ni KB, ni réservation, ni passage à `running`.
  if (dbJob.status === "cancelled") {
    await logStep(contentGenJobId, "validation", "Job annulé : entrée BullMQ ignorée", {
      issue: "job_annule",
    });
    return;
  }
  // Entrée orpheline d'un job déjà sorti de la génération (régénération de la boucle qualité
  // reportée puis reprise après la fin du job, second essai après un acquittement perdu) : le
  // jeton ne se prend pas, sinon le job serait repayé et son statut écrasé. Les entrées légitimes
  // arrivent en `queued`, `running`, `failed` ou `quality_improving`.
  if (STATUTS_DEJA_SORTI_DE_GENERATION.includes(dbJob.status)) {
    await logStep(
      contentGenJobId,
      "validation",
      `Job « ${dbJob.status} » : entrée de génération ignorée`,
      { issue: "entree_orpheline", statut: dbJob.status },
    );
    return;
  }
  // Campagne en pause, archivée ou annulée : statut relu AVANT tout appel payant (et à chaque
  // nouvel essai ou report). Un article déjà en cours d'écriture finit.
  //  - en pause : le job reste `queued`, sans essai compté ; le balayage le reprendra ;
  //  - fermée (annulée ou archivée) : l'article déjà écrit revient à la relecture, sinon le job est
  //    clos. Le texte en base n'est jamais effacé.
  if (dbJob.campaignId) {
    const campagne = await prisma.coverageCampaign.findUnique({
      where: { id: dbJob.campaignId },
      select: { status: true, archivedAt: true },
    });
    if (campagne && campagneArretee(campagne)) {
      const fermee = campagneFermee(campagne);
      const dejaEcrit = fermee && estUnArticle(dbJob.outputJsonRaw);
      const ecriture: Prisma.ContentGenJobUpdateManyArgs = {
        where: {
          id: contentGenJobId,
          startedAt: dbJob.startedAt,
          status: { not: "cancelled" },
        },
        // `updatedAt` gardé hors clôture : rien n'a tourné ici, le plafond du jour ne doit pas le
        // compter. Un article commencé aujourd'hui l'a déjà d'aujourd'hui, il reste compté.
        data: !fermee
          ? {
              status: "queued",
              errorMessage: avecMotifArret(dbJob.errorMessage),
              completedAt: null,
              updatedAt: dbJob.updatedAt,
            }
          : {
              status: dejaEcrit ? "needs_review" : "cancelled",
              errorMessage: MOTIF_CAMPAGNE_FERMEE,
              completedAt: new Date(),
              ...(dejaEcrit ? { updatedAt: dbJob.updatedAt } : {}),
            },
      };
      // Article rendu à la relecture : statut et fiche ensemble. `updatedAt` étant gardé, un job de
      // plus de 30 jours sans fiche ne serait plus rattrapé par `sweepNeedsReviewSansFiche`.
      const { count } = dejaEcrit
        ? await prisma.$transaction(async (tx) => {
            const r = await tx.contentGenJob.updateMany(ecriture);
            if (r.count > 0) {
              await tx.reviewQueue.createMany({
                data: [{ jobId: contentGenJobId, status: "pending" }],
                skipDuplicates: true,
              });
            }
            return r;
          })
        : await prisma.contentGenJob.updateMany(ecriture);
      if (count === 0) return;
      if (fermee) {
        await rendreFicheSansEchec(contentGenJobId);
        // Job clos sans article : le sujet réservé redevient libre.
        if (!dejaEcrit) {
          await libererIntentionsDeJobsEcartes([contentGenJobId]).catch(() => undefined);
        }
      }
      await logStep(
        contentGenJobId,
        "validation",
        !fermee
          ? "Campagne en pause : article mis en attente"
          : dejaEcrit
            ? "Campagne annulée ou archivée : article déjà écrit, rendu à la relecture"
            : "Campagne annulée ou archivée : génération close sans écriture",
        { issue: fermee ? "campagne_fermee" : "campagne_arretee" },
      );
      return;
    }
  }
  // F130 — Refresh : l'article ne doit pas être écrit à la main, ni déjà en cours de régénération.
  // Placé APRÈS la sortie des jobs déjà sortis de la génération (un job published/needs_review ne
  // repasse jamais en failed), et AVANT la KB, la réservation de plafond et tout appel payant. Le job passe `failed`
  // (sinon il resterait `queued` et bloquerait l'article), puis erreur non rejouée par BullMQ.
  const idArticleARefaire =
    refreshArticleIdDe(inputPayload) ?? refreshArticleIdDe(dbJob.inputPayload);
  if (idArticleARefaire) {
    const verdict = await articleRegenerable(idArticleARefaire, {
      id: dbJob.id,
      createdAt: dbJob.createdAt,
    });
    if (!verdict.ok) {
      // `startedAt` : si le job a été relancé entre-temps, ce refus ne l'écrase pas. La fiche est
      // rendue à la file « À valider », sinon elle resterait bloquée en `needs_edits`.
      const ecrit = await prisma.contentGenJob.updateMany({
        where: { id: contentGenJobId, startedAt: dbJob.startedAt, status: { not: "cancelled" } },
        data: { status: "failed", errorMessage: verdict.message, completedAt: new Date() },
      });
      if (ecrit.count === 0) return;
      await rendreFicheSansEchec(contentGenJobId);
      throw new UnrecoverableError(
        `ContentGenJob ${contentGenJobId} : régénération refusée (${verdict.motif}) : ${verdict.message}`,
      );
    }
  }
  // Sprint A-suite P6 — Item 3. Log correlationId pour traçabilité end-to-end.
  if (dbJob.correlationId) {
    console.log("[gen] correlationId=", dbJob.correlationId, "jobId=", contentGenJobId);
  }
  await logStep(contentGenJobId, "kb_retrieve", "Job found, starting pipeline", {
    contentType,
    targetSearchIntent,
    ...(dbJob.correlationId ? { correlationId: dbJob.correlationId } : {}),
  });

  // 2. Hard gate KB ready
  try {
    await assertKbReady();
  } catch (err) {
    if (err instanceof KbNotReadyError) {
      await logStepError(contentGenJobId, "kb_retrieve", err.message);
      const ecrit = await prisma.contentGenJob.updateMany({
        where: { id: contentGenJobId, startedAt: dbJob.startedAt, status: { not: "cancelled" } },
        data: { status: "failed", errorMessage: err.message, completedAt: new Date() },
      });
      // Annulé ou relancé entre-temps : on s'arrête sans alerte.
      if (ecrit.count === 0) return;
      await rendreFicheSansEchec(contentGenJobId);
      // P1-17 fix audit opérationnel : alerte Telegram KB pas prête.
      // Champs minChunks/canonicalRatio approximatifs (audit/log précis dans
      // generationLog). Throttle implicite côté Telegram (rate-limit BullMQ).
      void alertKbNotReady(0, 50, 0).catch(() => undefined);
      return;
    }
    throw err;
  }

  // Plafond de dépense PAR JOUR (réglage de la console, sinon CONTENT_GEN_PLAFOND_JOUR_USD, sinon 15 $), journée de Paris, toutes
  // générations confondues. Avant `running` : le job reste `queued`, reporté au lendemain matin sans
  // consommer d'essai. Un brouillon déjà payé passe toujours ; registre illisible = on reporte.
  // R6 — le plafond est RÉSERVÉ (hash Redis par jour, atomique) et non plus seulement lu : cinq jobs en
  // parallèle ne le dépassent plus ensemble. La réservation est relâchée en fin de job (`finally`).
  const brouillonDejaPaye =
    reprendreBrouillon(
      dbJob.outputJsonRaw as Record<string, unknown> | null,
      typeof (dbJob.outputJsonRaw as Record<string, unknown> | null)?.["judgeIssues"] === "string"
        ? "regeneration"
        : undefined,
    ) !== null;
  // Plan ou chaîne éteints : un titre du plan déjà reporté reste en attente (rien n'est écrit en
  // base, le report reste lisible), jamais écrit par l'ancien générateur à son réveil.
  const attentePlan = await motifAttentePlan({
    inputPayload: dbJob.inputPayload,
    errorMessage: dbJob.errorMessage,
    data: job.data,
    brouillonDejaPaye,
  });
  if (attentePlan !== null) {
    await logStep(
      contentGenJobId,
      "validation",
      `Titre reporté laissé en attente : ${attentePlan}`,
      {
        issue: "plan_en_attente",
      },
    );
    return reporterAuLendemain(
      job,
      prochainMatinParis(new Date(), etalementReveilMinutes(contentGenJobId)),
    );
  }
  // AUD-L9b — interrupteur `CONTENU_ARRET_SANS_GUIDE_V1` (éteint par défaut) : sans le guide de
  // conviction, même report que le plafond du jour, avant toute réservation et tout appel payant.
  if (!brouillonDejaPaye && doitReporterSansGuide()) {
    console.log(JSON.stringify({ event: "content_gen.report_guide_absent", contentGenJobId }));
    await alerterGuideAbsent();
    await logStep(contentGenJobId, "validation", "Guide de conviction absent : job reporté", {
      issue: "guide_absent",
    });
    // Lève quand il reporte ; s'il revient, le job est arrêté : son coût déjà payé est inscrit.
    await reporterBorne(job, {
      contentGenJobId,
      contentType,
      campaignId: dbJob.campaignId,
      motif: "guide_absent",
      jeton: dbJob.startedAt,
    });
    await inscrireCoutJobAnnule(contentGenJobId, dbJob.startedAt);
    return;
  }
  // Plafond d'ARTICLES du jour : une place par article de campagne, prise avant de réserver l'argent.
  const placeArticle = await prendrePlaceArticle({
    jobId: contentGenJobId,
    campaignId: dbJob.campaignId,
    data: job.data,
    inputPayload: dbJob.inputPayload,
    outputJsonRaw: dbJob.outputJsonRaw,
    brouillonDejaPaye,
  });
  if (placeArticle.retenu) {
    await logStep(contentGenJobId, "validation", placeArticle.message, {
      issue: MOTIF_PLAFOND_ARTICLES,
    });
    await reporterBorne(job, {
      contentGenJobId,
      contentType,
      campaignId: dbJob.campaignId,
      motif: MOTIF_PLAFOND_ARTICLES,
      jeton: dbJob.startedAt,
      majLe: dbJob.updatedAt,
    });
    await inscrireCoutJobAnnule(contentGenJobId, dbJob.startedAt);
    return;
  }
  // Vrai dès qu'un appel payant a pu partir : la place est alors gardée, même en échec.
  let appelPayantPossible = false;
  const portReservation = portReservationJourReel();
  let reservationJourPosee = false;
  if (!brouillonDejaPaye) {
    const plafondJourEffectif = await plafondJourUsdEffectif(process.env);
    const verdictJour = await reserverPlafondJour(
      portReservation,
      contentGenJobId,
      PLAFOND_COUT_ARTICLE_USD,
      plafondJourEffectif,
    );
    if (verdictJour.reserve) {
      reservationJourPosee = true;
      // C33 — efface la bannière « bloqué » (si elle était affichée), puis avertit à 80 % (une fois
      // par jour) ; ne change jamais la décision.
      void leverBlocageJour()
        .then(() => signalerSeuilJour(plafondJourEffectif, () => depenseDuJourParisUsd()))
        .catch(() => undefined);
    } else {
      // C33 — dit tout de suite qu'un budget bloque (une alerte par jour et par budget).
      await signalerBlocageJour(verdictJour.motif, plafondJourEffectif, () =>
        depenseDuJourParisUsd(),
      ).catch(() => undefined);
      await logStep(contentGenJobId, "validation", verdictJour.message, {
        issue: "plafond_jour",
        motif: verdictJour.motif,
      });
      // Rien n'a commencé : la place d'article est rendue.
      await placeArticle.rendre();
      // Lève quand il reporte ; s'il revient, le job est arrêté : son coût déjà payé est inscrit.
      await reporterBorne(job, {
        contentGenJobId,
        contentType,
        campaignId: dbJob.campaignId,
        motif: "plafond_jour",
        jeton: dbJob.startedAt,
      });
      await inscrireCoutJobAnnule(contentGenJobId, dbJob.startedAt);
      return;
    }
  }

  // Fix 2026-08-15 (audit e2e, C4) — le try/catch d'échec s'ouvrait APRÈS le
  // passage à `running` et le dedup pré-IA : une erreur DB dans ces étapes
  // (update dedup, checkDedup) laissait le job en `running` pour toujours —
  // aucun code ne le repassait jamais en `failed` — et le slot de campagne
  // restait consommé par un fantôme. On ouvre le try AVANT ces étapes : toute
  // erreur y bascule désormais le job en `failed` via le catch commun.
  let cleanupPlafondJob: (() => void) | undefined;
  // R3 — ce que le catch doit pouvoir sauver quand un plafond Claude tombe en cours d'article.
  let sortieEcrite: GeneratorOutput | undefined;
  // Article rendu « à relire » par la chaîne : à partir de là, il n'est plus jamais perdu.
  let articleChaine: GeneratorOutput | undefined;
  let texteChaineEcrit = false;
  let contexteBrouillon: ContexteGeneration | undefined;
  let photoBrouillon: PhotoEntete | null = null;
  // Vérification finale déjà payée (`CONTENU_PLAFOND_VERIFICATION_V1` seulement), rangée dans chaque
  // brouillon : une relance du job ne la repaie pas. Éteint : toujours `null`, brouillons inchangés.
  let verificationPayee: MemoireVerification | null = null;
  const clesVerificationPayee = (): Record<string, unknown> =>
    verificationPayee ? { [CLE_VERIFICATION_PAYEE]: verificationPayee } : {};
  let relacherVerrouMotCle: (() => Promise<void>) | undefined;
  // Mot-clé verrouillé avant que `relacherVerrouMotCle` soit assigné : le catch doit pouvoir le rendre.
  let motCleVerrouille: string | undefined;
  // Registre de coût au début d'une régénération (boucle qualité) : base de la dépense de CETTE exécution.
  let debutRegistreReprise: number | undefined;
  // Jeton d'exécution = `startedAt` : une relance le remet à `null`, l'ancienne exécution ne peut
  // plus écrire. Ne pas exiger `queued` : `running`, `failed` et `quality_improving` sont des
  // entrées légitimes (nouvel essai, régénération).
  let jeton: Date | null = dbJob.startedAt;
  // Régénération annulée : la dépense déjà faite compte pour le plafond mensuel de la boucle
  // qualité, une seule fois (`depenseRepriseComptee`).
  let depenseRepriseComptee = false;
  let compterDepenseRepriseAnnulation: (() => Promise<void>) | undefined;
  // Arrêt d'une régénération (annulée ou échouée) : la dépense de CETTE exécution compte pour le
  // plafond mensuel de la boucle qualité, une seule fois (`depenseRepriseComptee`).
  const compterDepenseArret = async (): Promise<void> => {
    await compterDepenseRepriseAnnulation?.().catch(() => undefined);
    // Régénération hors équipe (ou arrêtée avant la construction de l'équipe) : la dépense de CETTE
    // exécution (registre − registre au début), une seule fois, jamais le cumul du job.
    if (!depenseRepriseComptee && debutRegistreReprise !== undefined) {
      depenseRepriseComptee = true;
      const apres = await coutCumuleJobUsd(contentGenJobId).catch(() => undefined);
      if (apres !== undefined) {
        await addQualityLoopSpend(Math.max(0, apres - debutRegistreReprise), contentGenJobId);
      }
    }
  };
  try {
    // 3. Status → running + dedup pre-IA
    const debut = new Date();
    // AUD-L5b-4 — ce qu'il reste du délai maximal du job (compté depuis sa prise).
    const tempsRestantMs = (): number => delaiJobMs() - (Date.now() - debut.getTime());
    await ecrireSiProprietaire(contentGenJobId, jeton, { status: "running", startedAt: debut });
    jeton = debut;
    if (porteur) porteur.jeton = debut;
    noterJetonExecution(contentGenJobId, debut);
    // Garde par job, inscrite dès la prise : l'annulation est vérifiée avant chaque appel du
    // routeur ; le plafond de l'équipe (s'il existe) est composé plus bas.
    cleanupPlafondJob = inscrirePlafondJob(contentGenJobId, () =>
      leverSiAnnule(contentGenJobId, jeton),
    );

    // 2026-09-02 — `rssTitle` compris : les news RSS échappaient au contrôle.
    const title = titleOfPayload(inputPayload);
    // F130 — Un refresh recopie le titre du job source : le comparer aux contenus publiés le
    // ferait « doublonner » avec l'article qu'il remplace et annulerait la régénération.
    if (title && refreshArticleIdDe(inputPayload)) {
      await logStep(
        contentGenJobId,
        "dedup_check",
        "Dedup ignoré : régénération en place (refreshArticleId)",
      );
    }
    if (title && !refreshArticleIdDe(inputPayload)) {
      const dedup = await checkDedup({
        title,
        excludeJobId: contentGenJobId,
        ...(dbJob.qualityImprovementAttempts > 0 ? { reecritDepuis: dbJob.createdAt } : {}),
        ...(typeof inputPayload["primaryKeyword"] === "string"
          ? { primaryKeyword: inputPayload["primaryKeyword"] }
          : {}),
        ...(dbJob.anchorVilleSlug ? { anchorVilleSlug: dbJob.anchorVilleSlug } : {}),
        ...(dbJob.targetAudienceSize ? { targetAudienceSize: dbJob.targetAudienceSize } : {}),
        ...(dbJob.targetAudienceOrganisation
          ? { targetAudienceOrganisation: dbJob.targetAudienceOrganisation }
          : {}),
      });
      if (!dedup.passed) {
        await logStep(
          contentGenJobId,
          "dedup_check",
          `Dedup blocked: ${dedup.reason ?? "unknown"}`,
          {
            reason: dedup.reason,
          },
        );
        leverSiDelaiDepasse(contentGenJobId);
        await leverSiAnnule(contentGenJobId, jeton);
        await ecrireSiProprietaire(contentGenJobId, jeton, {
          status: "cancelled",
          errorMessage: `Dedup pre-IA: ${dedup.reason ?? "unknown"}`,
          completedAt: new Date(),
        });
        // Un texte à corriger ne reste pas bloqué en `needs_edits` derrière un job annulé.
        await rendreFicheSansEchec(contentGenJobId);
        return;
      }
      await logStep(contentGenJobId, "dedup_check", "Dedup passed");

      // Sujet imposé du plan (liste prioritaire 2027 + plan 365) : AVANT la rédaction payante, le
      // titre est comparé à tous les contenus publiés et en file (garde étendue, mêmes règles qu'au
      // choix du sujet et avant la publication). Un doublon est écarté avec son motif visible, sans
      // appel payant, et ne bloque pas les suivants.
      if (estJobDuPlan(inputPayload)) {
        const doublonSujet = await chercherDoublonSujet({
          titre: title,
          jobId: contentGenJobId,
          jobCreeLe: dbJob.createdAt,
        });
        if (doublonSujet) {
          const motif = motifEcarteDoublon(doublonSujet, "avant rédaction");
          await logStep(
            contentGenJobId,
            "dedup_check",
            `Doublon écarté avant rédaction : ${doublonSujet.detail}`,
            {
              reason: doublonSujet.detail,
              regle: doublonSujet.regle,
            },
          );
          leverSiDelaiDepasse(contentGenJobId);
          await leverSiAnnule(contentGenJobId, jeton);
          await ecrireSiProprietaire(contentGenJobId, jeton, {
            status: "cancelled",
            errorMessage: motif,
            completedAt: new Date(),
          });
          // Un texte à corriger ne reste pas bloqué en `needs_edits` derrière un job annulé.
          await rendreFicheSansEchec(contentGenJobId);
          return;
        }
      }

      // F143 — Actualité RSS : seconde garde de SUJET avant la rédaction payante. Une autre source
      // peut avoir repris la même annonce entre la veille et ce traitement. On ne compare qu'aux jobs
      // créés AVANT celui-ci (tous statuts) ; une réécriture qualité garde son sujet.
      if (
        contentType === "blog_from_rss" &&
        typeof (dbJob.outputJsonRaw as Record<string, unknown> | null)?.["judgeIssues"] !== "string"
      ) {
        const jumeau = await chercherDoublonActualite(
          inputPayload,
          { id: contentGenJobId, creeLe: dbJob.createdAt },
          { plafondVecteurs: 5 },
        );
        if (jumeau) {
          const motif = motifDoublonActualite(jumeau);
          await logStep(contentGenJobId, "dedup_check", motif, {
            regle: jumeau.regle,
            score: jumeau.score,
            avecJobId: jumeau.avec.id,
            degrade: jumeau.degrade,
          });
          leverSiDelaiDepasse(contentGenJobId);
          await leverSiAnnule(contentGenJobId, jeton);
          // Aucun coût à inscrire : rien n'a été dépensé, donc le quota d'actualités n'est pas consommé.
          await ecrireSiProprietaire(contentGenJobId, jeton, {
            status: "cancelled",
            errorMessage: motif,
            completedAt: new Date(),
          });
          await rendreFicheSansEchec(contentGenJobId);
          return;
        }
      }
    }

    // 4. Resolve generator + generate
    const generator = getGenerator(contentType);
    // B.5 P1.5 — Si aucun primaryKeyword dans le payload, selectionner depuis
    // les seeds (rotation equitable lastUsedAt ASC, fallback in-memory 747 seeds).
    // Applicable pour blog_article, blog_from_keywords, guide_pilier, landing_ville.
    // BUG-4 — Feedback LLM-judge : si c'est une re-génération (quality-improver
    // a persisté outputJsonRaw.judgeIssues), on l'injecte comme
    // improvementFeedback pour que le generator ré-oriente le prompt.
    const prevOutput = dbJob.outputJsonRaw as Record<string, unknown> | null;
    const improvementFeedback =
      prevOutput && typeof prevOutput["judgeIssues"] === "string"
        ? prevOutput["judgeIssues"]
        : undefined;
    // Reprise d'un brouillon payé : mot-clé, intention et gabarit décidés à la première passe sont
    // réutilisés tels quels, sans refaire la sélection (sinon le brouillon serait ignoré).
    const contexteRepris =
      reprendreBrouillon(prevOutput, improvementFeedback) !== null
        ? contexteDuBrouillon(prevOutput)
        : null;
    if (contexteRepris !== null && plafondVerificationActif()) {
      verificationPayee = lireMemoireVerification(prevOutput);
    }
    // Le brouillon rangé avec une vérification payée EST le texte vérifié, retouches faites.
    const repriseDejaVerifiee = verificationPayee !== null;
    // F129 — Réécriture (« Demander des modifications », boucle qualité) : le texte est neuf mais le
    // SUJET reste celui de l'article. `reprendreBrouillon` rend null ici, donc sans ceci un job de
    // campagne (sans `primaryKeyword`) tirerait un nouveau mot-clé. On reprend le mot-clé du job,
    // l'intention du contexte rangé, et à défaut le titre ; le sélecteur n'est jamais appelé.
    const reecriture = improvementFeedback !== undefined;
    // Le « vertical » et l'erreur de base du sélecteur sont remplis PAR le port `selectionner`,
    // lu ensuite pour le journal et la sonde du vivier.
    let campaignSector = "transversal";
    // F117b — erreur de base avalée par le sélecteur, gardée pour la sonde ci-dessous.
    let erreurBaseSelecteur: unknown;
    let erreurBaseSignalee = false;
    // C31 — sujets de campagne sautés par l'anti-doublon pendant ce tirage (diagnostic).
    let sujetsSautesDoublon = 0;
    // F129 — sujet résolu dans un module sans file ni base (`resoudreSujet`) : réécriture, reprise et
    // refresh ne tirent jamais de mot-clé ; seul un job sans sujet à sa première génération sélectionne.
    const sujet = await resoudreSujet({
      contentType,
      inputPayload,
      prevOutput,
      reecriture,
      contexteRepris,
      estRefreshSansSujet: (motCle) => refreshSansSujet(contentType, inputPayload, motCle),
      selectionner: async () => {
        // P1 2026-06-13 — Fix bug : le vertical était lu sur un champ INEXISTANT
        // (`dbJob.campaignSector` via cast) → toujours "transversal", donc les
        // pools par vertical (audits/formations/…) n'étaient jamais ciblés. On le
        // dérive désormais du `serviceSector` de la campagne (CoverageCampaign).
        // Multi-axes (2026-06-21) — l'activité peut être échantillonnée PAR JOB
        // (axe 2) et portée par inputPayload.vertical. On la préfère au singleton
        // serviceSector de la campagne (qui reste le fallback rétro-compat).
        if (typeof inputPayload["vertical"] === "string") {
          campaignSector = inputPayload["vertical"];
        } else if (dbJob.campaignId) {
          const campaign = await prisma.coverageCampaign.findUnique({
            where: { id: dbJob.campaignId },
            select: { serviceSector: true },
          });
          if (campaign?.serviceSector) campaignSector = campaign.serviceSector;
        }
        // P1-3 (audit content-gen 2026-06-15) — Mode géo du keyword-selector.
        // Si le job est ancré sur une ville (campagne ville-anchored,
        // `anchorVilleSlug`), on fournit un CityRef au selector → il génère un
        // keyword GÉO ("<vertical> IA <ville/région>") via keyword-templates au
        // lieu d'un keyword transversal. Avant, `anchorVilleSlug` n'était JAMAIS
        // passé à selectKeyword → le mode géo (pourtant implémenté) restait inerte.
        const anchorVille = dbJob.anchorVilleSlug ? getVilleCore(dbJob.anchorVilleSlug) : undefined;
        const cityRef = anchorVille
          ? {
              name: anchorVille.nameFr,
              regionName:
                getRegionByDepartement(anchorVille.departement)?.nameFr ?? anchorVille.region,
              departmentName: anchorVille.departementLabel ?? anchorVille.departement,
              inseeCode: anchorVille.inseeCode,
            }
          : undefined;
        // P1-8 — Passer campaignId pour log structuré keyword_select_exhausted
        // et préparer l'isolation future des pools par campagne.
        // Note: spread conditionnel requis (exactOptionalPropertyTypes: true).
        // 2026-08-15 — `rotationSeed` : graine stable pour la rotation des
        // gabarits géo de REPLI. Le `slotIndex` du job est croissant et
        // reproductible, là où le compteur en mémoire du worker repartait de zéro
        // à chaque redémarrage (chaque ville reprenait alors au même gabarit).
        const slotSeed = inputPayload["slotIndex"];
        return selectKeywordRich({
          surErreurBase: (e) => {
            erreurBaseSignalee = true;
            erreurBaseSelecteur = e;
          },
          vertical: campaignSector,
          contentType,
          surSujetsSautes: (n) => {
            sujetsSautesDoublon = n;
          },
          jobId: dbJob.id,
          ...(cityRef ? { city: cityRef } : {}),
          ...(dbJob.campaignId ? { campaignId: dbJob.campaignId } : {}),
          ...(typeof slotSeed === "number" ? { rotationSeed: slotSeed } : {}),
        });
      },
    });
    let resolvedKeyword: string | undefined = sujet.resolvedKeyword;
    if (sujet.intentRepris) {
      targetSearchIntent = sujet.intentRepris as SearchIntent;
    }
    if (sujet.refreshSansSujet) {
      // Défense : un refresh d'article sans mot-clé ne tire JAMAIS un nouveau sujet. Échec net,
      // avant le sélecteur et tout appel IA ; `return` (pas de throw) = aucune relance BullMQ.
      await logStep(contentGenJobId, "keyword_select", MESSAGE_REFRESH_SANS_SUJET, {
        reason: "refresh_sans_sujet",
      });
      await ecrireSiProprietaire(contentGenJobId, jeton, {
        status: "failed",
        errorMessage: MESSAGE_REFRESH_SANS_SUJET,
        completedAt: new Date(),
      });
      await rendreFicheSansEchec(contentGenJobId);
      return;
    }
    if (sujet.selectionne) {
      const selected = sujet.selected;
      if (selected) {
        resolvedKeyword = selected.term;
        // Garde-fou intent (2026-06-25) : si la campagne n'a PAS forcé d'intent
        // (flag posé par l'orchestrateur) ET le mot-clé porte un intent natif
        // valide, il prime → le contenu est généré pour l'intent RÉEL du mot-clé
        // (commercial → tableau, informational → citations…) au lieu du défaut
        // campagne. Sinon (campagne avec distribution d'intent) : aucun override.
        const allowKeywordIntent = inputPayload["allowKeywordIntent"] === true;
        const effectiveIntent = resolveEffectiveIntent(
          targetSearchIntent,
          selected.searchIntent,
          allowKeywordIntent,
          contentType,
        );
        const intentOverridden = effectiveIntent !== targetSearchIntent;
        targetSearchIntent = effectiveIntent;
        await logStep(contentGenJobId, "keyword_select", `Keyword selected: ${selected.term}`, {
          vertical: campaignSector,
          source: "keyword-selector",
          ...(selected.clusterId ? { clusterId: selected.clusterId } : {}),
          ...(selected.searchIntent ? { keywordIntent: selected.searchIntent } : {}),
          ...(intentOverridden ? { intentOverriddenTo: effectiveIntent } : {}),
          ...(sujetsSautesDoublon > 0 ? { sujetsSautesDoublon } : {}),
        });
      }
      // F117 — vivier épuisé : plus aucun mot-clé et aucun sujet fourni. On arrête AVANT
      // l'appel IA (le générateur inventerait son mot-clé, sujet peut-être déjà traité).
      // Une panne de base ne passe pas pour un vivier vide : la sonde lève, reprise BullMQ.
      const verdictVivier = await evaluerVivierEpuise({
        contentType,
        inputPayload,
        motCleSelectionne: selected?.term ?? null,
        regenerationQualite: improvementFeedback !== undefined,
        sondeBase: async () => {
          // F117b : la base a échoué pendant la sélection → on relance cette erreur
          // (reprise BullMQ) même si la sonde, elle, répondrait maintenant.
          if (erreurBaseSignalee) throw erreurBaseSelecteur;
          return prisma.$queryRaw`SELECT 1`;
        },
      });
      if (verdictVivier === "arreter") {
        await logStep(
          contentGenJobId,
          "keyword_select",
          "Plus de mot-clé disponible : arrêt avant génération, aucune dépense",
          { vertical: campaignSector, exhausted: true },
        );
        if (motCleVerrouille) {
          await releaseKeywordLock(motCleVerrouille, contentGenJobId).catch(() => undefined);
        }
        await ecrireSiProprietaire(contentGenJobId, jeton, {
          status: "cancelled",
          errorMessage: MESSAGE_VIVIER_EPUISE,
          completedAt: new Date(),
        });
        // Un texte à corriger ne reste pas bloqué en `needs_edits` derrière un job annulé.
        await rendreFicheSansEchec(contentGenJobId);
        return;
      }
    }

    // Sprint Final P1-14 — Global keyword lock Redis (Fl-08 multi-campagnes
    // parallèles). Audit final 23/25 — défense N+1 vs keyword-selector DB lock.
    // Évite que 3 campagnes parallèles avec un keyword commun (ex: blog-from-
    // title forçant `primaryKeyword="formation IA Paris"`) publient en double.
    // TTL 30 min = couvre gen + judge + improve + publish (typique 5-15 min).
    // Released par content-publish-worker. Auto-release via TTL si crash.
    // Stub-aware build SSG : acquire=true no-op.
    if (resolvedKeyword) {
      // Fix 2026-08-15 (audit e2e, C3) — token de propriété = contentGenJobId.
      // Symptôme corrigé : une re-génération de boucle qualité (< 30 min) ou un
      // retry BullMQ retombait sur SON PROPRE lock (posé à la passe précédente,
      // relâché uniquement au publish) et se faisait `cancelled` « Keyword lock
      // held by another worker ». Avec le token, retrouver son propre lock =
      // acquis (ré-entrant, TTL rafraîchi) ; seul un job CONCURRENT est refusé.
      const locked = await acquireKeywordLock(
        resolvedKeyword,
        KEYWORD_LOCK_TTL_SEC,
        contentGenJobId,
      );
      if (!locked) {
        await logStep(
          contentGenJobId,
          "keyword_lock",
          `Keyword "${resolvedKeyword}" en cours de génération par un autre worker — skip`,
          {
            keyword: resolvedKeyword,
            campaign_id: dbJob.campaignId ?? null,
            reason: "global_keyword_lock_held",
          },
        );
        // Job complété sans publication. Le keyword sera ré-éligible après
        // expiration du lock (30 min max). Le keyword-selector le repassera
        // naturellement via rotation `last_used_at ASC`. Pas d'erreur thrown :
        // le job est marqué cancelled (pas failed) pour éviter pollution
        // métriques "batch fail" Telegram (alertBatchFail).
        leverSiDelaiDepasse(contentGenJobId);
        await leverSiAnnule(contentGenJobId, jeton);
        await ecrireSiProprietaire(contentGenJobId, jeton, {
          status: "cancelled",
          errorMessage: `Keyword lock held by another worker (concurrent campaign): ${resolvedKeyword}`,
          completedAt: new Date(),
        });
        // Un texte à corriger ne reste pas bloqué en `needs_edits` derrière un job annulé.
        await rendreFicheSansEchec(contentGenJobId);
        return;
      }
      motCleVerrouille = resolvedKeyword;
      await logStep(contentGenJobId, "keyword_lock", `Keyword lock acquired: ${resolvedKeyword}`, {
        keyword: resolvedKeyword,
        ttl_sec: KEYWORD_LOCK_TTL_SEC,
      });
    }

    // 2026-12-16 — Sujet déjà en ligne (ou slug déjà redirigé) : on arrête AVANT l'appel IA.
    // Avant, ces jobs échouaient en `duplicate_slug` à la publication, article déjà
    // généré et payé. Le contrôle de publication reste le filet pour le slug final.
    if (!(typeof inputPayload["refreshArticleId"] === "string")) {
      const slugPris = await slugSujetDejaPris(inputPayload, resolvedKeyword, async (slug) => {
        const [courant, redirige] = await Promise.all([
          prisma.articleTranslation.findFirst({
            where: { locale: "fr", slug },
            select: { id: true },
          }),
          prisma.articleSlugHistory.findFirst({
            where: { oldLocale: "fr", oldSlug: slug },
            select: { id: true },
          }),
        ]);
        return Boolean(courant ?? redirige);
      });
      if (slugPris) {
        await logStep(
          contentGenJobId,
          "dedup_check",
          `Sujet déjà couvert : le slug "${slugPris}" est déjà en ligne — arrêt avant génération`,
          { slug: slugPris, duplicate: true },
        );
        if (resolvedKeyword) {
          await releaseKeywordLock(resolvedKeyword, contentGenJobId).catch(() => undefined);
        }
        await ecrireSiProprietaire(contentGenJobId, jeton, {
          status: "cancelled",
          errorMessage: `Sujet déjà couvert (slug déjà publié) : ${slugPris}`,
          completedAt: new Date(),
        });
        // Un texte à corriger ne reste pas bloqué en `needs_edits` derrière un job annulé.
        await rendreFicheSansEchec(contentGenJobId);
        return;
      }
    }

    // Mot-clé saisi à la main déjà visé par un autre contenu : arrêt AVANT l'appel IA, sans
    // dépense. Comparaison exacte (jamais les titres). Lecture en échec : on laisse passer.
    if (resolvedKeyword && typeof inputPayload["primaryKeyword"] === "string") {
      let motCleVise: string | null = null;
      try {
        motCleVise = motCleSaisiDejaVise({
          contentType,
          inputPayload,
          reprise: contexteRepris !== null || improvementFeedback !== undefined,
          vises: await chargerMotsClesDejaVises(contentGenJobId, dbJob.createdAt),
        });
      } catch {
        motCleVise = null;
      }
      if (motCleVise) {
        await logStep(
          contentGenJobId,
          "dedup_check",
          `Sujet déjà couvert : le mot-clé « ${motCleVise} » est déjà visé par un autre contenu — arrêt avant génération`,
          { keyword: motCleVise, duplicate: true },
        );
        await releaseKeywordLock(resolvedKeyword, contentGenJobId).catch(() => undefined);
        await ecrireSiProprietaire(contentGenJobId, jeton, {
          status: "cancelled",
          errorMessage: `Sujet déjà couvert : le mot-clé « ${motCleVise} » est déjà visé par un autre contenu — arrêt avant génération`,
          completedAt: new Date(),
        });
        await rendreFicheSansEchec(contentGenJobId);
        return;
      }
    }

    // BUG-4 — Feedback LLM-judge : si c'est une re-génération (quality-improver
    // a persisté outputJsonRaw.judgeIssues), on l'injecte comme
    // improvementFeedback pour que le generator ré-oriente le prompt.

    // Phase A BUG-5 — Métadonnées RSS pour blog_from_rss : extraites de
    // inputPayload (rempli par content-rss-fetch-worker) et passées au
    // generator pour forcer la citation source et le ton actualité.
    const rssSourceName =
      contentType === "blog_from_rss" && typeof inputPayload["rssSourceName"] === "string"
        ? inputPayload["rssSourceName"]
        : undefined;
    const rssItemTitle =
      contentType === "blog_from_rss" && typeof inputPayload["rssTitle"] === "string"
        ? inputPayload["rssTitle"]
        : undefined;
    const rssItemSummary =
      contentType === "blog_from_rss" &&
      typeof (inputPayload["rssContent"] ?? inputPayload["rssDescription"]) === "string"
        ? String(inputPayload["rssContent"] ?? inputPayload["rssDescription"])
        : undefined;
    const rssItemLink =
      contentType === "blog_from_rss" && typeof inputPayload["rssLink"] === "string"
        ? inputPayload["rssLink"]
        : undefined;

    const rssItemPublishedAt =
      contentType === "blog_from_rss" && typeof inputPayload["rssPubDate"] === "string"
        ? inputPayload["rssPubDate"]
        : undefined;

    // 2026-06-15 — Résout un éventuel ContentTemplate (éditable console
    // /content-gen/templates) pour ce contentType. Présent → override prompt ;
    // absent / DB indispo → null → fallback prompt code (zéro régression).
    //
    // B4 (CONTENT-GEN-UX 2026) — OVERRIDE PAR ID. Si le job référence un template
    // précis (`templateId` du payload BullMQ, sinon `dbJob.templateId` persisté
    // par enqueueDirectGen) — typiquement le bouton « Tester » de /templates/[id]
    // — on résout CE template précis (même s'il n'est pas le plus récent / pas
    // `isActive`), pour que « Tester » teste bien le template affiché. Sinon
    // (campagnes, quick actions) → résolution par contentType+isActive (inchangé).
    const targetTemplateId =
      explicitTemplateId ??
      contexteRepris?.templateId ??
      sujet.templateId ??
      dbJob.templateId ??
      undefined;
    const templateOverride = targetTemplateId
      ? await resolveTemplateById(targetTemplateId, contentType)
      : await resolveTemplateOverride(contentType);
    if (templateOverride) {
      await logStep(contentGenJobId, "llm_call", "Template DB appliqué (override prompt)", {
        template_id: templateOverride.templateId,
        has_system_prompt: Boolean(templateOverride.systemPrompt),
        resolved_by: targetTemplateId ? "explicit_id" : "content_type",
      });
      // 2026-09-02 — le job garde le template qui l'a produit (résolution par
      // type comprise) : sans cela la console ne pouvait compter aucun usage.
      // Fail-soft : un échec d'écriture ne doit pas coûter une génération.
      if (!dbJob.templateId) {
        await prisma.contentGenJob
          .updateMany({
            where: { id: contentGenJobId, startedAt: jeton, status: { not: "cancelled" } },
            data: { templateId: templateOverride.templateId },
          })
          .catch(() => undefined);
      }
    }

    // PR 7 — phase A du vérificateur (`CONTENT_EQUIPE_EDITORIALE` + fact-check Claude actifs,
    // éteint par défaut) : dossier de preuves AVANT la rédaction. Une erreur n'arrête pas la
    // génération : la phase B tournera sans dossier et marquera tout à retirer (fail-closed).
    let dossierPreuves: DossierPreuves | undefined;
    const constituerPhaseA = async (): Promise<{ coutUsd: number; detail?: string }> => {
      // Hors du try : l'annulation ne doit pas être convertie en « dossier indisponible ».
      await leverSiAnnule(contentGenJobId, jeton);
      appelPayantPossible = true;
      // Relance : le dossier qui a servi à la vérification payée est repris. Un dossier neuf serait
      // payé une seconde fois et changerait l'empreinte, donc ferait aussi repayer la vérification.
      if (verificationPayee?.dossier) {
        dossierPreuves = verificationPayee.dossier;
        await logStep(
          contentGenJobId,
          "validation",
          "Dossier de preuves déjà payé : repris avec la vérification finale enregistrée",
          { recherches: dossierPreuves.recherches, cout_usd_deja_depense: dossierPreuves.coutUsd },
        );
        return { coutUsd: 0, detail: "dossier déjà payé, repris" };
      }
      try {
        dossierPreuves = await constituerDossierPreuves({
          jobId: contentGenJobId,
          contentType,
          sujet: resolvedKeyword ?? targetSearchIntent ?? contentType,
        });
        await logStep(
          contentGenJobId,
          "validation",
          `Dossier de preuves : ${dossierPreuves.preuves.length} preuve(s), ${dossierPreuves.refusees} refusée(s)`,
          { recherches: dossierPreuves.recherches, cout_usd: dossierPreuves.coutUsd },
        );
        return {
          coutUsd: dossierPreuves.coutUsd,
          detail: `${dossierPreuves.preuves.length} preuve(s), ${dossierPreuves.refusees} refusée(s)`,
        };
      } catch (err) {
        await logStep(
          contentGenJobId,
          "validation",
          `Dossier de preuves indisponible : ${err instanceof Error ? err.message : String(err)}`,
          {},
        );
        // Des recherches ont pu partir avant l'échec : la phase B garde le plafond de 6.
        dossierPreuves = {
          preuves: [],
          refusees: 0,
          recherches: PLAFOND_RECHERCHES_PHASE_A,
          coutUsd: 0,
          sources: [],
        };
        return { coutUsd: 0, detail: "dossier indisponible" };
      }
    };

    // PR 12 — équipe éditoriale (`CONTENT_EQUIPE_EDITORIALE` = « true », types Claude seulement).
    // Éteint : aucune de ces variables n'est utilisée et le chemin d'avant est inchangé.
    // PR 17 : la console peut aussi l'arrêter (`equipe_marche`) ; arrêt console = pas d'équipe.
    // Chaîne éditoriale (lot L4, voie API) : `CONTENT_CHAINE_EDITORIALE` + rôles + origine « plan
    // 365 » + réglage console, tous éteints par défaut. Éteinte, `chaineDoitTraiter` rend faux
    // avant toute lecture et le chemin d'avant est strictement inchangé. Exclusive avec l'équipe
    // éditoriale (un seul brief, un seul dossier, un seul plafond par job) ; jamais sur une reprise
    // de la boucle qualité.
    const sujetChaine = sujetDepuisCharge(inputPayload);
    // Guide de conviction (PR 3) : public déduit + contenus récents du secteur, lecture seule.
    // Éteint : aucune requête. Erreur de lecture : liste vide (journalisée), jamais un échec.
    const guide = await entreesGuideConviction({
      jobId: contentGenJobId,
      contentType,
      size: dbJob.targetAudienceSize,
      org: dbJob.targetAudienceOrganisation,
      secteurPayload: inputPayload["targetSecteur"],
      secteurPlan: sujetChaine?.secteurSlug,
    });
    const parChaine =
      sujetChaine !== null &&
      improvementFeedback === undefined &&
      (await chaineTraiteCeJob(chaineDoitTraiter(inputPayload, process.env)));
    const equipeOrchestree =
      !parChaine &&
      equipeEditorialeActive() &&
      interrupteurBlogClaude() &&
      typeClaudeAutorise(contentType) &&
      (await equipeEnMarche());
    const reprise = improvementFeedback !== undefined;
    if (reprise)
      debutRegistreReprise = await coutCumuleJobUsd(contentGenJobId).catch(() => undefined);
    // La carte des requêtes est lue ICI, dans un try : une erreur de lecture = repli sur le chemin
    // d'avant (équipe non construite), jamais un job planté.
    let carte: Awaited<ReturnType<typeof chargerCarteRequetes>> | undefined;
    let carteEchec = false;
    if (equipeOrchestree && !reprise) {
      try {
        carte = await chargerCarteRequetes();
      } catch (err) {
        carteEchec = true;
        await logStep(
          contentGenJobId,
          "validation",
          `Équipe éditoriale non lancée (carte des requêtes illisible) : ${err instanceof Error ? err.message : String(err)} — chemin d'avant`,
          {},
        ).catch(() => undefined);
      }
    }
    // AUD-L5b-6 — la vérification web n'entre pas dans le plafond interne de l'équipe. Les articles
    // de campagne gardent en plus `inputPayload.plafondJobUsd` (3 $), qui porte sur toutes les
    // lignes du job, vérification comprise : un appel Claude suivant peut alors être refusé et
    // l'article retenu pour relecture humaine. Éteinte : le cumul total, comme avant.
    // Fonctions différées : éteint, le lecteur « hors vérification » n'est jamais touché.
    const cumulEquipe = cumulRedaction(
      contentType,
      (jobId: string) => coutCumuleJobUsd(jobId),
      (jobId: string) => coutHorsVerificationWebJobUsd(jobId),
    );
    const suiviEquipe =
      equipeOrchestree && !carteEchec
        ? new SuiviEquipe(
            () => cumulEquipe(contentGenJobId),
            Date.now,
            rallongeBudgetUsd(dbJob.inputPayload),
          )
        : undefined;
    // Plafond de 3,00 $ vérifié avant CHAQUE appel du routeur de ce job (générateur, réparation de
    // la réponse directe…). Retirée en sortie du traitement (finally plus bas).
    // Toujours inscrite : annulation d'abord, puis plafond de l'équipe s'il existe.
    const retirerPlafondJob = inscrirePlafondJob(contentGenJobId, async () => {
      await leverSiAnnule(contentGenJobId, jeton);
      if (suiviEquipe) await suiviEquipe.verifierPlafond("appel du routeur");
      appelPayantPossible = true;
    });
    cleanupPlafondJob = retirerPlafondJob;
    let briefEquipe: Brief | undefined;
    let decisionGardienEquipe: DecisionGardien | undefined;
    let angleGardien: string | undefined;
    let debutRegistreEquipe = 0;
    // Mot-clé verrouillé plus haut : relâché sur tout arrêt avant écriture (sinon il resterait
    // bloqué 30 min pour rien).
    const libererVerrouMotCle = async (): Promise<void> => {
      // Jeton = ce job : le verrou d'un autre job (ou repris après expiration) n'est jamais touché.
      if (resolvedKeyword) {
        await releaseKeywordLock(resolvedKeyword, contentGenJobId).catch(() => undefined);
      }
    };
    relacherVerrouMotCle = libererVerrouMotCle;
    // Fin sans écriture (annulé ou relancé pendant la chaîne). Annulé : le verrou du mot-clé est
    // libéré. Relancé : sa clé est le `jobId`, il appartient à la nouvelle exécution, on n'y touche pas.
    const sortirSansEcriture = async (): Promise<void> => {
      if ((await etatExecution(contentGenJobId, jeton)) === "annule") {
        await libererVerrouMotCle();
        // L'argent déjà payé reste visible sur le job annulé (comme à l'annulation en cours de route).
        await inscrireCoutJobAnnule(contentGenJobId, jeton);
      }
    };
    // Reprise de la boucle qualité : brief et angle du gardien déjà arbitrés, relus dans le journal.
    const equipePrecedente = prevOutput?.["equipe"] as
      { brief?: Brief; angle?: unknown } | undefined;
    const angleRepli =
      reprise && typeof equipePrecedente?.angle === "string" && equipePrecedente.angle
        ? equipePrecedente.angle
        : undefined;
    // `outputJsonRaw` d'un arrêt : en reprise, l'article est gardé et le journal conserve le brief
    // et l'angle (sinon la reprise suivante les perdrait).
    // Un texte déjà écrit (`bodyHtml`) n'est JAMAIS écrasé par `{ equipe }` seul, reprise ou non :
    // l'article et ses `versionsPrecedentes` restent (demande humaine arrêtée en route).
    const prevPorteUnTexte =
      typeof prevOutput?.["bodyHtml"] === "string" && prevOutput["bodyHtml"].trim() !== "";
    const sortieArret = (journal: JournalEquipe) =>
      ({
        ...(reprise || prevPorteUnTexte ? (prevOutput ?? {}) : {}),
        equipe: {
          ...journal,
          ...(reprise && equipePrecedente?.brief ? { brief: equipePrecedente.brief } : {}),
          ...(angleRepli ? { angle: angleRepli } : {}),
        },
      }) as never;
    // Arrêt DÉFINITIF (job terminé) : la vérification payée n'a plus de relance à servir. Une erreur
    // relancée par la file, elle, la garde (`journaliserPuisRelancer`).
    const sortieArretFinal = (journal: JournalEquipe) =>
      sansMemoireVerification(sortieArret(journal)) as never;
    // Reprise arrêtée avant ou pendant la réécriture : ce qui a été dépensé compte pour le plafond
    // mensuel de la boucle qualité (comme à la fin normale de l'exécution).
    const compterDepenseReprise = async (): Promise<void> => {
      if (!reprise || !suiviEquipe || depenseRepriseComptee) return;
      depenseRepriseComptee = true;
      let depenseUsd = await suiviEquipe.depenseExecutionUsd(debutRegistreEquipe);
      // AUD-L5b-6 — le cumul de l'équipe exclut la vérification web : le registre total la garde,
      // comme à la fin normale.
      if (verificationWebActive(contentType) && debutRegistreReprise !== undefined) {
        const total = await coutCumuleJobUsd(contentGenJobId).catch(() => undefined);
        if (total !== undefined) depenseUsd = Math.max(depenseUsd, total - debutRegistreReprise);
      }
      await addQualityLoopSpend(depenseUsd, contentGenJobId);
    };
    compterDepenseRepriseAnnulation = compterDepenseReprise;
    // Budget de l'article atteint : jamais `cancelled`. Avec un texte, relecture ; sinon attente
    // d'une rallonge (aucun balayage ne reprend `needs_review`). Une seule alerte.
    const attendreBudgetArticle = async (
      detail: string,
      sortie?: Prisma.InputJsonValue,
    ): Promise<void> => {
      leverSiDelaiDepasse(contentGenJobId);
      await leverSiAnnule(contentGenJobId, jeton);
      await mettreEnAttenteBudget(contentGenJobId, jeton, dbJob.inputPayload, {
        detail,
        avecTexte: reprise || aUnTexte(dbJob.outputJsonRaw),
        sortie,
      });
    };
    // Erreur avant la fin d'une étape de l'équipe : le journal est écrit AVANT l'échec du job
    // (le catch commun ne touche pas à `outputJsonRaw`), puis l'erreur repart telle quelle.
    const journaliserPuisRelancer = async (err: unknown): Promise<never> => {
      if (suiviEquipe) {
        const raison = err instanceof Error ? err.message : String(err);
        const journal = await suiviEquipe.journal("arret", 0, raison);
        await prisma.contentGenJob
          .updateMany({
            where: { id: contentGenJobId, startedAt: jeton, status: { not: "cancelled" } },
            data: { outputJsonRaw: sortieArret(journal) },
          })
          .catch(() => undefined);
      }
      throw err;
    };
    if (suiviEquipe) {
      const titreBrief = title || resolvedKeyword || contentType;
      const briefRepli = equipePrecedente?.brief;
      if (reprise) debutRegistreEquipe = await cumulEquipe(contentGenJobId).catch(() => 0);
      const avant = await avantEcriture(suiviEquipe, {
        // Reprise de la boucle qualité : même article, déjà arbitré (pas de second brief payé).
        brief: async () =>
          reprise
            ? {
                statut: "brief" as const,
                coutUsd: 0,
                brief:
                  briefRepli ??
                  ({
                    motCle: resolvedKeyword ?? titreBrief,
                    entites: [],
                    questions: [],
                  } as unknown as Brief),
              }
            : (await leverSiAnnule(contentGenJobId, jeton),
              (appelPayantPossible = true),
              produireBrief(
                {
                  jobId: contentGenJobId,
                  sujet: titreBrief,
                  ...(resolvedKeyword ? { motCleVise: resolvedKeyword } : {}),
                  siPossede: "mise-a-jour",
                },
                { carte: carte! },
              )),
        gardien: async (brief) =>
          reprise
            ? { decision: "feu_vert" as const, raison: "Reprise de la boucle qualité" }
            : deciderGardien(brief, {
                carte: carte!,
                // Aucun embedding du brief avant l'écriture : la carte des requêtes et la FAQ du
                // site font ce contrôle ; la comparaison sémantique reste faite par le dedup Voyage.
                voisins: async () => [],
              }),
        dossier: async () =>
          factCheckClaudeActif(contentType)
            ? constituerPhaseA()
            : { coutUsd: 0, detail: "sans fact-check" },
      }).catch(journaliserPuisRelancer);
      if (avant.statut === "arret") {
        const journal = await suiviEquipe.journal(avant.issue, 0, avant.raison);
        await logStep(
          contentGenJobId,
          "validation",
          `Équipe éditoriale : arrêt avant écriture (${avant.issue}) — ${avant.raison}`,
          {
            issue: avant.issue,
          },
        );
        leverSiDelaiDepasse(contentGenJobId);
        await leverSiAnnule(contentGenJobId, jeton);
        if (avant.issue === "plafond") {
          await attendreBudgetArticle(avant.raison, sortieArretFinal(journal));
          await compterDepenseReprise();
          if (!reprise) await libererVerrouMotCle();
          return;
        }
        await ecrireSiProprietaire(contentGenJobId, jeton, {
          // Reprise de la boucle qualité : l'article existe déjà, on le garde pour la relecture.
          status: reprise && avant.issue === "relecture_humaine" ? "needs_review" : "cancelled",
          errorMessage: `Équipe éditoriale (${avant.issue}) : ${avant.raison}`.slice(0, 1000),
          completedAt: new Date(),
          outputJsonRaw: sortieArretFinal(journal),
        });
        await compterDepenseReprise();
        if (reprise && avant.issue === "relecture_humaine") {
          if (!(await rendreFicheALaRelecture(contentGenJobId).catch(() => false))) {
            await prisma.reviewQueue
              .create({ data: { jobId: contentGenJobId, status: "pending" } })
              .catch(() => undefined);
          }
        } else {
          await libererVerrouMotCle();
        }
        return;
      }
      briefEquipe = avant.brief;
      // Reprise : le gardien n'est pas rejoué, l'angle persisté à la première passe est réutilisé.
      angleGardien = avant.angle ?? angleRepli;
      decisionGardienEquipe = angleGardien
        ? { decision: "reorienter", angle: angleGardien, raison: "gardien : angle proposé" }
        : { decision: "feu_vert", raison: "gardien passé" };
    } else if (!parChaine && equipeEditorialeActive() && factCheckClaudeActif(contentType)) {
      await constituerPhaseA();
    }

    // AUD-L5 — le cache des extraits de sources est chargé avant la première étape qui choisit des
    // liens externes (générateur, puis plancher d'intention), qui le lisent sans attendre. Réglage
    // éteint : aucune lecture.
    try {
      await attendreExtraits();
    } catch (err) {
      console.warn(
        "[gen] extraits de sources indisponibles, le job continue :",
        err instanceof Error ? err.message : String(err),
      );
    }

    const startedAt = Date.now();
    // F135 — colonnes du job qui décrivent le texte d'avant : elles suivent sa version.
    const nombreOuNull = (v: unknown): number | null =>
      v === null || v === undefined || !Number.isFinite(Number(v)) ? null : Number(v);
    const colonnesVersion = {
      qualityScore: nombreOuNull(dbJob.qualityScore),
      seoScore: nombreOuNull(dbJob.seoScore),
      readabilityScore: nombreOuNull(dbJob.readabilityScore),
      plagiarismScore: nombreOuNull(dbJob.plagiarismScore),
      doctrineCheckPassed: dbJob.doctrineCheckPassed ?? null,
      factCheckScore: nombreOuNull(dbJob.factCheckScore),
      editorialScore: nombreOuNull(dbJob.editorialScore),
    };
    const demandeHumaine = consigneEstDemandeHumaine(improvementFeedback);
    // Le texte d'avant est porté par l'objet `output` AVANT tout ce qui peut sauver un brouillon
    // (plafond Claude en aval) : sinon `sauvegarderBrouillon` l'écraserait sans copie.
    const avecVersions = (sortie: GeneratorOutput): GeneratorOutput => {
      const versions = versionsPourSortie(prevOutput, colonnesVersion, {
        ajouter: demandeHumaine,
        maintenant: new Date(),
      });
      const retirees =
        sortie.sourcesRetirees === undefined && Array.isArray(prevOutput?.["sourcesRetirees"])
          ? (prevOutput["sourcesRetirees"] as unknown[]).filter(
              (u): u is string => typeof u === "string",
            )
          : [];
      return {
        ...sortie,
        ...(versions.length > 0 ? { versionsPrecedentes: versions } : {}),
        ...(retirees.length > 0 ? { sourcesRetirees: retirees } : {}),
      };
    };
    const genererArticle = async (feedbackRenvoi?: string): Promise<GeneratorOutput> => {
      await leverSiAnnule(contentGenJobId, jeton);
      appelPayantPossible = true;
      // Demande humaine sur un type corrigeable : correction ciblée, tous les contrôles en aval
      // rejouent sur le texte corrigé. Tout autre cas : `generator.generate`, arguments inchangés.
      if (
        demandeHumaine &&
        feedbackRenvoi === undefined &&
        prevOutput !== null &&
        improvementFeedback !== undefined &&
        sortieCorrigeable(contentType, prevOutput)
      ) {
        return avecVersions(
          await corrigerArticle(
            {
              jobId: contentGenJobId,
              contentType,
              consigne: improvementFeedback,
              prev: prevOutput,
              ...(resolvedKeyword ? { primaryKeyword: resolvedKeyword } : {}),
              targetSearchIntent,
            },
            {
              generer: (requete) =>
                generateAvecRelance(routerGenerate, requete, {
                  coutDejaEngageUsd: 0,
                }),
              checkDoctrine: (texte) => checkDoctrine(texte),
            },
          ),
        );
      }
      return avecVersions(await generateArticleInitial(feedbackRenvoi));
    };
    const modeleTitre = modeleDuPayload(inputPayload);
    const generateArticleInitial = async (feedbackRenvoi?: string) => {
      return generator.generate({
        jobId: contentGenJobId,
        contentType,
        targetSearchIntent,
        ...(modeleTitre ? { modeleTitre } : {}),
        ...(dossierPreuves ? { dossierPreuves } : {}),
        ...(templateOverride ? { templateOverride } : {}),
        ...(dbJob.anchorVilleSlug ? { anchorVilleSlug: dbJob.anchorVilleSlug } : {}),
        ...(dbJob.anchorDepartementCode
          ? { anchorDepartementCode: dbJob.anchorDepartementCode }
          : {}),
        ...(dbJob.anchorRegionSlug ? { anchorRegionSlug: dbJob.anchorRegionSlug } : {}),
        // PH3b — secteur/vertical (pain-matrix), injectés par une campagne pilote
        // via inputPayload. Absents = pas de contexte douleur (augmentation no-op).
        ...(typeof inputPayload["targetSecteur"] === "string"
          ? { targetSecteur: inputPayload["targetSecteur"] }
          : {}),
        ...(typeof inputPayload["vertical"] === "string"
          ? { vertical: inputPayload["vertical"] }
          : {}),
        ...(guide.secteur && typeof inputPayload["targetSecteur"] !== "string"
          ? { targetSecteur: guide.secteur }
          : {}),
        ...(guide.targetPublic ? { targetPublic: guide.targetPublic } : {}),
        ...(guide.contenusRecentsSecteur.length > 0
          ? { contenusRecentsSecteur: guide.contenusRecentsSecteur }
          : {}),
        ...(dbJob.targetAudienceSize ? { targetAudienceSize: dbJob.targetAudienceSize } : {}),
        ...(dbJob.targetAudienceOrganisation
          ? { targetAudienceOrganisation: dbJob.targetAudienceOrganisation }
          : {}),
        ...(resolvedKeyword ? { primaryKeyword: resolvedKeyword } : {}),
        // F132 — réécriture seulement : le plan garde le titre et le metaTitle actuels.
        ...(reecriture && typeof prevOutput?.["title"] === "string" && prevOutput["title"].trim()
          ? { ancienTitre: prevOutput["title"].trim() }
          : {}),
        ...(reecriture &&
        typeof prevOutput?.["metaTitle"] === "string" &&
        prevOutput["metaTitle"].trim()
          ? { ancienMetaTitle: prevOutput["metaTitle"].trim() }
          : {}),
        ...(improvementFeedback || feedbackRenvoi || angleGardien
          ? {
              improvementFeedback: [
                improvementFeedback,
                angleGardien
                  ? `Angle à adopter (le gardien a repéré un risque de doublon avec le site) : ${angleGardien}`
                  : undefined,
                feedbackRenvoi,
              ]
                .filter((x): x is string => Boolean(x))
                .join("\n\n"),
            }
          : {}),
        ...(rssSourceName ? { rssSourceName } : {}),
        ...(rssItemTitle ? { rssItemTitle } : {}),
        ...(rssItemSummary ? { rssItemSummary } : {}),
        ...(rssItemLink ? { rssItemLink } : {}),
        ...(rssItemPublishedAt ? { rssItemPublishedAt } : {}),
      });
    };
    let output: GeneratorOutput;
    let brouillonASauvegarder = false;
    if (parChaine && sujetChaine) {
      await leverSiAnnule(contentGenJobId, jeton);
      appelPayantPossible = true;
      const r = await produireParChaine({
        jobId: contentGenJobId,
        contentType,
        sujet: sujetChaine,
        essai: estEssaiPlan2027(inputPayload),
      });
      // La chaîne peut avaler l'erreur d'annulation (porte « en attente », abandon « autre ») :
      // on relit l'état avant d'agir sur son issue.
      await leverSiAnnule(contentGenJobId, jeton);
      if (r.issue === "deja_traite") {
        // Idempotence : issue déjà écrite, rien à repayer, rien à perdre. L'aval a échoué après
        // l'écriture : le job part en relecture humaine (ou reste annulé), jamais en `failed`.
        await logStep(contentGenJobId, "validation", `chaîne : déjà traité (${r.etat})`, {});
        const repris = await reprendreEnAvalChaine(contentGenJobId, r.etat, dbJob.status, jeton);
        if (!repris) {
          await sortirSansEcriture();
          return;
        }
        await libererVerrouMotCle();
        return;
      }
      if (r.issue !== "a_relire") {
        const ecrit = await terminerJobChaine(contentGenJobId, r, startedAt, jeton);
        // Rien n'a été écrit : annulé ou relancé entre-temps. Ni report, ni nouveau verrou touché.
        if (!ecrit) {
          await sortirSansEcriture();
          return;
        }
        await libererVerrouMotCle();
        if (r.issue === "reporte") {
          // Reporté au lendemain matin, aucun essai BullMQ consommé ; reprise aux points de reprise.
          await job.moveToDelayed(
            prochainMatinParis(new Date(), sujetChaine.n % 90).getTime(),
            token,
          );
          throw new DelayedError();
        }
        return;
      }
      output = r.sortie;
      // Écrit AVANT toute étape suivante (délai compris) : la sortie complète est en base.
      articleChaine = r.sortie;
      texteChaineEcrit = await ecrireArticleChaine(contentGenJobId, r.sortie, jeton, {
        targetSearchIntent,
      });
    } else if (suiviEquipe && reprendreBrouillon(prevOutput, improvementFeedback) !== null) {
      // R5 — le brouillon payé est repris : la première écriture de l'équipe (plan, rédaction) n'est
      // pas refaite, une erreur base ou plagiat survenue après elle ne la fait plus repayer.
      output = reprendreBrouillon(prevOutput, improvementFeedback)!;
      await logStep(
        contentGenJobId,
        "llm_call",
        "Équipe éditoriale : reprise du brouillon déjà écrit (aucun nouvel appel au modèle)",
        { cout_usd_deja_depense: output.totalCostUsd },
      );
    } else if (suiviEquipe) {
      const premiere = await premiereEcriture(suiviEquipe, async () => {
        const o = await genererArticle();
        return { output: o, decision: "écrit", coutUsd: o.totalCostUsd };
      }).catch(journaliserPuisRelancer);
      if ("arret" in premiere) {
        const journal = await suiviEquipe.journal("plafond", 0, premiere.arret);
        await logStep(contentGenJobId, "validation", `Équipe éditoriale : ${premiere.arret}`, {
          issue: "plafond",
        });
        await attendreBudgetArticle(premiere.arret, sortieArretFinal(journal));
        await compterDepenseReprise();
        if (!reprise) await libererVerrouMotCle();
        return;
      }
      output = premiere.output;
      // R5 — sauvegardée plus bas (après le contrôle du délai), comme sur le chemin sans équipe.
      brouillonASauvegarder = improvementFeedback === undefined;
    } else {
      // Constat 2 — une génération déjà payée (brouillon marqué) est reprise, pas refaite.
      const brouillon = reprendreBrouillon(prevOutput, improvementFeedback);
      if (brouillon) {
        output = brouillon;
        await logStep(
          contentGenJobId,
          "llm_call",
          "Reprise du brouillon déjà généré (aucun nouvel appel au modèle)",
          { cout_usd_deja_depense: brouillon.totalCostUsd },
        );
      } else {
        // Constat 5 — budget cumulé du job, toutes tentatives confondues. Chemin Claude actif :
        // le plafond vaut au moins celui d'un article (PLAFOND_COUT_ARTICLE_USD).
        const plancherUsd =
          interrupteurBlogClaude() && typeClaudeAutorise(contentType)
            ? PLAFOND_COUT_ARTICLE_USD
            : 0;
        try {
          await verifierBudgetJob(
            contentGenJobId,
            // AUD-L5b-4 — vérification web active : ses réservations ne mangent pas le budget de
            // rédaction. Éteinte : le cumul d'avant.
            verificationWebActive(contentType) ? coutHorsVerificationWebJobUsd : coutCumuleJobUsd,
            plafondJobUsd(process.env, plancherUsd) + rallongeBudgetUsd(dbJob.inputPayload),
          );
        } catch (err) {
          if (!(err instanceof BudgetJobEpuiseError)) throw err;
          // Dépassement : jamais d'erreur (relancée, elle écraserait le job en `failed`).
          await logStep(contentGenJobId, "validation", err.message, { issue: "plafond_job" });
          await attendreBudgetArticle(err.message);
          if (!reprise) await libererVerrouMotCle();
          return;
        }
        output = await genererArticle();
        // Sauvegarde de la sortie payée : écrite plus bas, APRÈS `leverSiDelaiDepasse`.
        brouillonASauvegarder = improvementFeedback === undefined;
      }
    }
    // Délai maximal : si le job a été abandonné pendant la génération, on s'arrête ici
    // (aucune étape en aval, donc aucun coût ni écriture supplémentaire).
    leverSiDelaiDepasse(contentGenJobId);
    await leverSiAnnule(contentGenJobId, jeton);
    sortieEcrite = output;
    // Photo déjà posée (réécriture ou reprise) : gardée pour un brouillon sauvé avant sa résolution.
    if (reecriture || contexteRepris !== null) photoBrouillon = photoDeLaSortie(prevOutput);
    contexteBrouillon = {
      ...(resolvedKeyword ? { resolvedKeyword } : {}),
      targetSearchIntent,
      ...(templateOverride ? { templateId: templateOverride.templateId } : {}),
    };

    // Constat 2 — sortie payée sauvegardée (après le contrôle du délai, par `updateMany` limité
    // aux statuts « en cours » : un job clos entre-temps n'est jamais écrasé).
    if (brouillonASauvegarder) {
      await sauvegarderBrouillon(
        prisma,
        contentGenJobId,
        output,
        {
          ...(resolvedKeyword ? { resolvedKeyword } : {}),
          targetSearchIntent,
          ...(templateOverride ? { templateId: templateOverride.templateId } : {}),
        },
        jeton,
        clesVerificationPayee(),
      );
    }

    // AUD-L5b-6 — réécriture : la note déjà payée suit le nouveau texte, sans nouvel appel.
    if (improvementFeedback !== undefined && !parChaine && verificationWebActive(contentType)) {
      output = reporterNote(prevOutput as Partial<GeneratorOutput> | null, output);
      sortieEcrite = output;
    }

    // AUD-L5b-4 — vérification web élargie (ÉTEINTE par défaut), toujours APRÈS la sauvegarde du
    // brouillon payé ; elle note, elle ne retient rien. Un brouillon déjà noté n'est pas repayé.
    const contexteSauvegarde = contexteBrouillon;
    // Vérification finale : le lot payé est rangé aussitôt avec le texte vérifié. Ni la chaîne (sa
    // relance ne vérifie pas de nouveau) ni une réécriture (texte neuf à chaque relance).
    const memoireVerification = (texteVerifie: GeneratorOutput) =>
      plafondVerificationActif() && !parChaine && improvementFeedback === undefined
        ? {
            memoire: {
              lire: () => verificationPayee,
              enregistrer: async (m: MemoireVerification) => {
                verificationPayee = m;
                sortieEcrite = texteVerifie;
                await sauvegarderBrouillon(
                  prisma,
                  contentGenJobId,
                  texteVerifie,
                  contexteSauvegarde,
                  jeton,
                  { ...clesPhotoDuBrouillon(photoBrouillon), ...clesVerificationPayee() },
                );
              },
            },
          }
        : {};
    const verifierWeb = async (): Promise<void> => {
      if (
        !verificationWebActive(contentType) ||
        parChaine ||
        output.verificationWeb !== undefined ||
        output.verificationWebAbandonnee !== undefined
      ) {
        return;
      }
      await leverSiAnnule(contentGenJobId, jeton);
      try {
        const { verifierSortie } =
          await import("@/server/content-gen/fact-check/verification-web-elargie");
        output = await verifierSortie(
          output,
          { jobId: contentGenJobId, contentType },
          {
            tempsRestantMs,
            estAnnule: async () => (await etatExecution(contentGenJobId, jeton)) !== "a_nous",
            // AUD-L5b-6 — hors réécriture, un paiement perdu reste compté dans le coût du contenu.
            compterDejaPaye: improvementFeedback === undefined,
            // AUD-L5b-6 — relance : si le registre refuse, l'ancienne note est gardée.
            ancienne: prevOutput as Partial<GeneratorOutput> | null,
          },
        );
        sortieEcrite = output;
        // Note et coût (déjà ajouté au total) gardés avec le brouillon : une reprise ne repaie pas.
        if (improvementFeedback === undefined) {
          await sauvegarderBrouillon(
            prisma,
            contentGenJobId,
            output,
            contexteSauvegarde,
            jeton,
            clesVerificationPayee(),
          );
        }
      } catch (err) {
        const raison = err instanceof Error ? err.message : String(err);
        console.warn(
          JSON.stringify({ event: "verification_web.abandon", jobId: contentGenJobId, raison }),
        );
        await logStep(
          contentGenJobId,
          "validation",
          `Vérification web élargie non faite, article gardé : ${raison}`,
          {},
        );
      }
    };
    // Briques complétées plus bas (`retoucherSortie`) : on vérifie APRÈS, sur le texte complet. Sinon
    // la FAQ, l'avis ou la réponse directe ajoutés échapperaient à une note dite « complète ».
    const verifierApresBriques = completionBriquesAllumee();
    if (!verifierApresBriques) await verifierWeb();

    // B.5 — Validation keyword dans le titre (warning si absent, pas de blocage).
    if (resolvedKeyword && output.title) {
      const kwInTitle = validateKeywordInTitle(output.title, resolvedKeyword);
      if (!kwInTitle) {
        await logStep(
          contentGenJobId,
          "keyword_validation",
          `Keyword absent du titre (non-bloquant): "${resolvedKeyword}"`,
          { keyword: resolvedKeyword, title: output.title },
        );
      }
    }

    // B.6 P0-4 — Assignment hero image depuis image-bank (doctrine 0 IA generative).
    // Pour blog_from_rss, on conserve la hero image RSS si presente (heroImageUrl).
    // Pour les autres contentTypes, on selectionne dans l'image-bank par module/city/keyword.
    const heroFromRss = contentType === "blog_from_rss" && Boolean(output.heroImage);
    // D1 fix (2026-06-15) — `campaignSector` n'existe PAS sur ContentGenJob : le
    // cast ci-dessous renvoyait TOUJOURS undefined → la hero était sélectionnée
    // sans vertical (mauvais ciblage image-bank). On dérive le vertical du
    // `serviceSector` de la campagne, comme le fait déjà la sélection keyword.
    const campaignSectorForHero = dbJob.campaignId
      ? ((
          await prisma.coverageCampaign.findUnique({
            where: { id: dbJob.campaignId },
            select: { serviceSector: true },
          })
        )?.serviceSector ?? undefined)
      : undefined;
    // 2026-07-04 — Hero Unsplash pour les NEWS RSS. Avant, `!resolvedKeyword`
    // court-circuitait selectHeroImage pour toute news `blog_from_rss` (l'ingestion
    // RSS ne fournit jamais de `primaryKeyword`) → `featuredImage` restait null sur
    // 100 % des news → détail sans photo hero ET cartes du hub /actualites sans
    // miniature (« blocosse », trop textuel). On dérive donc une requête Unsplash du
    // TITRE RSS (fallback : titre généré) pour les news, exactement comme le blog
    // obtient sa photo. `selectHeroImage` est agnostique du contentType et garantit
    // une photo via sa cascade + requête générique de dernier recours.
    const heroKeyword =
      resolvedKeyword ??
      (contentType === "blog_from_rss" ? (rssItemTitle ?? output.title ?? undefined) : undefined);
    await leverSiAnnule(contentGenJobId, jeton);
    // F129 — photo d'en-tête COMPLÈTE déjà posée (sortie précédente d'une réécriture, ou article ciblé
    // d'une régénération) : reprise telle quelle, sans recherche, réservation ni téléchargement.
    // Photo : `resoudrePhoto` (module sans file ni base) reprend la photo de la sortie précédente
    // (réécriture ou reprise de brouillon) ou celle de l'article ciblé ; la recherche n'a lieu
    // qu'en première génération.
    const { reprise: photoReprise, hero } = await resoudrePhoto<SelectedHero>({
      heroFromRss,
      reecriture,
      reprise: contexteRepris !== null,
      prevOutput,
      refreshArticleId: inputPayload["refreshArticleId"],
      heroKeyword,
      titre: output.title || resolvedKeyword || "",
      lireArticle: (id) =>
        prisma.article.findUnique({
          where: { id },
          select: {
            featuredImage: true,
            featuredImageAltFr: true,
            featuredImagePhotographerName: true,
            featuredImagePhotographerUrl: true,
          },
        }),
      chercher: () =>
        selectHeroImage({
          jobId: contentGenJobId,
          contentType,
          ...(campaignSectorForHero ? { vertical: campaignSectorForHero } : {}),
          primaryKeyword: heroKeyword ?? "",
          ...(dbJob.anchorVilleSlug ? { anchorVilleSlug: dbJob.anchorVilleSlug } : {}),
          ...(dbJob.anchorRegionSlug ? { anchorRegionSlug: dbJob.anchorRegionSlug } : {}),
        }),
    });
    // Photo reprise ou tout juste trouvée (déjà réservée) : rangée dans le brouillon qu'un plafond
    // Claude sauverait plus loin, sinon la reprise la refuserait comme « déjà utilisée ».
    photoBrouillon = hero;
    // Lot 10D : alt descriptif en français (éteint par défaut ; repli sur l'alt du fournisseur).
    // F122 : actif PAR DÉFAUT quand l'alt du fournisseur est en anglais ; repli français sinon.
    const heroAlt = photoReprise
      ? photoReprise.alt
      : hero
        ? altImageDeHero(
            hero,
            await altImageDescriptif({
              altActuel: hero.alt,
              ...(output.title ? { titre: output.title } : {}),
              jobId: contentGenJobId,
              contentType,
            }),
            output.title || resolvedKeyword || "article",
          )
        : null;
    if (hero && heroAlt) photoBrouillon = { ...hero, alt: heroAlt };
    if (hero) {
      await logStep(contentGenJobId, "hero_image_assigned", `Hero image (${hero.source})`, {
        ...(photoReprise ? { reprise: true } : {}),
        source: hero.source,
        asset_id: hero.assetId,
        photographer: hero.photographerName,
      });
    } else if (!heroFromRss) {
      await logStep(
        contentGenJobId,
        "hero_image_pending",
        "Pas de photo (aucune photo pertinente, ou photos coupées) — Article.featuredImage reste vide, la page affiche l'illustration de sa rubrique",
        { vertical: campaignSectorForHero ?? null },
      );
    }

    await logStep(contentGenJobId, "llm_call", "Generator output ready", {
      duration_ms: Date.now() - startedAt,
      quality_score: output.qualityScore,
      seo_score: output.seoScore,
      readability_score: output.readabilityScore,
      total_tokens: output.totalTokens,
      total_cost_usd: output.totalCostUsd,
    });

    // Retouches déterministes du texte (réparation directAnswer, plancher d'intent) : une
    // fonction pour pouvoir les rejouer sur le texte d'un renvoi de l'équipe éditoriale.
    const retoucherSortie = async (entree: GeneratorOutput): Promise<GeneratorOutput> => {
      let output = entree;
      // Hors du try (fail-open) : l'annulation n'est pas une panne à avaler.
      await leverSiAnnule(contentGenJobId, jeton);
      // 4bis-pre0. Réparation directAnswer (P0 auto-publish 2026-07-03) — le gate de
      // complétude `data-quality-gate` exige ≥ 40 mots ; le PLAN des générateurs le
      // rend parfois trop court et la boucle d'expansion n'étoffe QUE le corps. On
      // ré-génère UNIQUEMENT le directAnswer sous plancher via un appel LLM court.
      // Fail-open & non-régressif (cf. ensure-direct-answer.ts) : aucune altération
      // si déjà conforme, jamais plus court que l'original.
      // Trop longue pour la porte qualité : on retire d'abord la dernière phrase ; si cela ne suffit
      // pas, on la fait réécrire (le texte d'origine est gardé si la réécriture n'est pas conforme).
      // Texte corrigé à la demande d'un relecteur : jamais de réécriture, la coupe est journalisée.
      const corrigeParHumain = output.correctionHumaine !== undefined;
      if (estArticleDeBlog(contentType) && output.directAnswer) {
        const bornee = bornerReponseDirecte(output.directAnswer);
        if (bornee !== output.directAnswer) {
          output = { ...output, directAnswer: bornee };
          await logStep(
            contentGenJobId,
            "direct_answer_repair",
            "Réponse directe ramenée à 60 mots au plus (dernières phrases retirées)",
          );
        }
      }
      const aRaccourcir =
        estArticleDeBlog(contentType) &&
        !corrigeParHumain &&
        reponseDirecteTropLongue(output.directAnswer ?? "");
      try {
        const daRepair = await ensureDirectAnswer({
          current: aRaccourcir ? "" : output.directAnswer,
          title: output.title || resolvedKeyword || rssItemTitle || "",
          bodyText: output.bodyText,
          generate: async (req) => {
            const r = await routerGenerate({
              jobId: contentGenJobId,
              contentType,
              role: "text",
              blogClaudeRole: "court",
              systemPrompt: req.systemPrompt,
              userPrompt: req.userPrompt,
              maxTokens: req.maxTokens,
              temperature: req.temperature,
            });
            return { output: r.output, costUsd: r.costUsd };
          },
        });
        if (aRaccourcir && reponseDirecteTropLongue(daRepair.directAnswer)) {
          output = { ...output, totalCostUsd: output.totalCostUsd + daRepair.costUsd };
        } else if (daRepair.repaired) {
          output = {
            ...output,
            directAnswer: daRepair.directAnswer,
            totalCostUsd: output.totalCostUsd + daRepair.costUsd,
          };
          await logStep(
            contentGenJobId,
            "direct_answer_repair",
            `directAnswer ré-généré (${daRepair.directAnswer.split(/\s+/).filter(Boolean).length} mots, +$${daRepair.costUsd.toFixed(4)})`,
            { cost_usd: daRepair.costUsd },
          );
        }
      } catch {
        // Fail-open : aucune altération si la réparation échoue.
      }

      // 4bis-pre. Intent enforcement déterministe (2026-06-27) — plancher AVANT la
      // validation d'intent : garantit ≥ 3 sources externes (intents AEO/info) + un
      // CTA reconnu (transactional). Évite que des contenus par ailleurs bons soient
      // déviés en needs_review (blockingFail → tier_3) sur des faux positifs de
      // détection. Fail-open : aucune altération si la sélection échoue. NB : on ne
      // touche QUE bodyHtml/citations (navigationnel) — bodyText (prose) reste tel
      // quel pour le plagiat/readability déjà scorés par le generator.
      try {
        const enforced = enforceIntentRequirements({
          intent: targetSearchIntent,
          bodyHtml: output.bodyHtml,
          citations: output.citations,
          sujet: [output.title, resolvedKeyword].filter(Boolean).join(" "),
          ...(output.selectedExternalLinkIds
            ? { excludeLinkIds: output.selectedExternalLinkIds }
            : {}),
          ...(output.sourcesRetirees && output.sourcesRetirees.length > 0
            ? { excludeUrls: output.sourcesRetirees }
            : {}),
          ...(dbJob.anchorVilleSlug ? { anchorVilleSlug: dbJob.anchorVilleSlug } : {}),
          ...(dbJob.anchorRegionSlug ? { anchorRegionSlug: dbJob.anchorRegionSlug } : {}),
        });
        if (enforced.changed) {
          output = { ...output, bodyHtml: enforced.bodyHtml, citations: enforced.citations };
          await logStep(
            contentGenJobId,
            "intent_enforcement",
            `Plancher intent appliqué (+${enforced.sourcesInjected} sources, CTA=${enforced.ctaInjected})`,
            {
              intent: targetSearchIntent,
              sources_injected: enforced.sourcesInjected,
              cta_injected: enforced.ctaInjected,
            },
          );
        }
      } catch (err) {
        await logStep(contentGenJobId, "intent_enforcement", "Enforcement skipped (fail-open)", {
          error: err instanceof Error ? err.message : String(err),
        });
      }
      // Trois pages internes liées au moins (exigence de la porte qualité).
      if (estArticleDeBlog(contentType)) {
        const avecLiens = garantirLiensInternes(output.bodyHtml, getCatalogue());
        if (avecLiens !== output.bodyHtml) {
          output = { ...output, bodyHtml: avecLiens };
          await logStep(
            contentGenJobId,
            "intent_enforcement",
            "Liens internes complétés (3 pages)",
          );
        }
      }
      // C40 : la forme se corrige seule juste avant la porte (metaTitle, méta, réponse sous le H1).
      // Texte déjà présent seulement ; le fond reste jugé tel quel. Jamais sur un texte corrigé à la main.
      if (estArticleDeBlog(contentType) && !corrigeParHumain) {
        const forme = reparerFormeSansRisque(output as unknown as Record<string, unknown>, {
          contentType,
        });
        if (forme.erreur !== undefined) {
          await logStep(
            contentGenJobId,
            "intent_enforcement",
            `Réparation de forme ignorée (erreur) : ${forme.erreur}`,
          ).catch(() => undefined);
        } else if (forme.reparations.length > 0) {
          output = forme.sortie as unknown as typeof output;
          await logStep(
            contentGenJobId,
            "intent_enforcement",
            `Forme réparée avant la porte : ${forme.reparations.join(", ")}`,
          );
        }
      }
      // PQ-BRIQUES : point clé, avis, FAQ, réponse directe et sources exigés par la porte de complétude
      // sont complétés ici ; ce qui manque encore est journalisé, l'article n'est jamais abandonné.
      // Appels payants : éteint tant que CONTENU_COMPLETER_BRIQUES_V1 ne vaut pas « true ».
      if (completionBriquesAllumee()) {
        await leverSiAnnule(contentGenJobId, jeton);
        const briques = await completerBriques({
          contentType,
          sortie: output,
          catalogue: ALL_EXTERNAL_LINKS,
          doctrineOk: async (texte) => (await checkDoctrine(texte)).passed,
          generer: async (req) => {
            const r = await routerGenerate({
              jobId: contentGenJobId,
              contentType,
              role: "text",
              blogClaudeRole: "court",
              responseFormatJson: true,
              systemPrompt: req.systemPrompt,
              userPrompt: req.userPrompt,
              maxTokens: maxTokensChemin(contentType, 1_800, 6_000),
              temperature: 0.4,
            });
            return { output: r.output, costUsd: r.costUsd };
          },
        });
        output = briques.sortie;
        if (briques.completees.length > 0 || briques.manquantes.length > 0) {
          await logStep(
            contentGenJobId,
            "validation",
            `Briques complétées : ${briques.completees.join(", ") || "aucune"}${briques.manquantes.length > 0 ? ` ; encore manquantes : ${briques.manquantes.join(" ; ")}` : ""}`,
            {
              briques_completees: briques.completees,
              briques_manquantes: briques.manquantes,
              cost_usd: briques.coutUsd,
            },
          );
        }
      }
      return output;
    };
    if (!repriseDejaVerifiee) output = await retoucherSortie(output);
    if (verifierApresBriques) await verifierWeb();

    // PR 12 — suite de l'équipe éditoriale : vérificateur (phase B) → mailleur → éditeur SEO →
    // conformité (sur le texte final) → rédacteur en chef (publier / renvoyer / abandonner).
    // Elle remplace, sans les doubler, le fact-check et la fidélité par Claude plus bas.
    // Éteint : `suiviEquipe` est absent, ce bloc est ignoré.
    let journalEquipe: JournalEquipe | undefined;
    const barrieresEquipe: BarriereRelecture[] = [];
    let sourcesFactCheck: ReadonlyArray<{ url: string; title: string }> | null = null;
    let factCheckClaudeAboutiSansReserve = false;
    let affirmationsCouvertesFc: number | undefined;
    /** Promesses et clients nommés, sans chiffre, montrés au vérificateur : une note, jamais une barrière. */
    let phrasesSansPreuveVues: ReadonlyArray<PhraseSansPreuveVerifiee> | undefined;
    let coutFactCheckUsd = 0;
    const nomCampagneJourneeIA = dbJob.campaignId
      ? ((
          await prisma.coverageCampaign
            .findUnique({ where: { id: dbJob.campaignId }, select: { name: true } })
            .catch(() => null)
        )?.name ?? null)
      : null;
    if (suiviEquipe && briefEquipe) {
      const briefFin = briefEquipe;
      let liensRapport: ReadonlyArray<LienControle> = [];
      let barriereB: BarriereRelecture | null = null;
      const depsFidelite = {
        rechercherFiches: rechercherFichesPertinentes,
        juger: jugerAvecClaude,
        faitsOffre: faitsReferenceOffre,
      };
      await leverSiAnnule(contentGenJobId, jeton);
      const fin = await apresEcriture<GeneratorOutput>(suiviEquipe, output, {
        verificateurB: async (o) => {
          // Le fact-check et le juge ne passent pas par le routeur : la garde d'annulation
          // n'y est pas posée. Sans cette ligne, un job annulé paierait encore ce modèle.
          await leverSiAnnule(contentGenJobId, jeton);
          if (!factCheckClaudeActif(contentType)) {
            return { output: o, decision: "fact-check Claude éteint" };
          }
          const d = await decisionFactCheckClaude(
            {
              jobId: contentGenJobId,
              contentType,
              texte: [o.title, o.directAnswer, o.bodyHtml, ...o.faq.map((f) => f.answer)].join(
                ". ",
              ),
            },
            undefined,
            { ...(dossierPreuves ? { dossier: dossierPreuves } : {}), ...memoireVerification(o) },
          );
          sourcesFactCheck = d.sources;
          coutFactCheckUsd += d.coutUsd;
          factCheckClaudeAboutiSansReserve = d.barriere === null;
          affirmationsCouvertesFc = d.affirmationsCouvertes;
          phrasesSansPreuveVues = d.phrasesSansPreuve;
          barriereB = d.barriere;
          await logStep(
            contentGenJobId,
            "validation",
            d.barriere
              ? `Fact-check par Claude : ${d.barriere.libelle}`
              : `Fact-check par Claude : ${d.affirmations} affirmation(s) vérifiée(s), ${d.sources.length} source(s)`,
            { affirmations: d.affirmations, recherches: d.recherches, cout_usd: d.coutUsd },
          );
          return {
            output: o,
            decision: d.barriere ? "non vérifié" : "vérifié",
            coutUsd: d.coutUsd,
            ...(d.barriere ? { detail: d.barriere.libelle } : {}),
          };
        },
        mailleur: async (o) => {
          const r = await mailler(o);
          liensRapport = r.liens;
          return r;
        },
        editeurSeo: (o) => editerSeoSortie(contentGenJobId, o, briefFin, { contentType }),
        conformite: async (o) => {
          await leverSiAnnule(contentGenJobId, jeton);
          return conformiteSortie(contentGenJobId, contentType, o, depsFidelite, {
            financementPublicAutorise: financementPublicCitable(),
          });
        },
        enChef: async (o, ctx) => {
          await leverSiAnnule(contentGenJobId, jeton);
          return enChefSortie(o, {
            jobId: contentGenJobId,
            contentType,
            brief: briefFin,
            dossier: dossierPreuves,
            gardien: decisionGardienEquipe,
            liens: liensRapport,
            conformite: ctx.conformite,
            renvoisFaits: ctx.renvoisFaits,
            coutDepenseUsd: ctx.coutDepenseUsd,
            journeeIA: {
              output: o,
              inputPayload: dbJob.inputPayload,
              campaignName: nomCampagneJourneeIA,
            },
          });
        },
        renvoyer: async (o, renvois) => {
          await leverSiAnnule(contentGenJobId, jeton);
          const reecrire = renvois.some((r) =>
            ["redacteur", "architecte", "verificateur"].includes(r.role),
          );
          if (o.correctionHumaine !== undefined) {
            // F135 — texte issu d'une correction ciblée : un renvoi régénérerait tout l'article.
            throw new Error(
              "Renvoi sans réécriture possible (texte corrigé à la demande d'un relecteur) : relecture humaine",
            );
          }
          if (!reecrire) {
            // Mailleur / éditeur SEO seuls : rien à réécrire, un nouveau tour payerait pour le même texte.
            throw new Error(
              "Renvoi sans réécriture possible (mailleur / éditeur SEO) : relecture humaine",
            );
          }
          // Le texte va changer : la vérification du tour précédent ne vaut plus pour lui. Sans
          // cette remise à zéro, un arrêt avant la phase B du tour suivant (plafond, erreur) laisserait
          // le marqueur « fact-check abouti » et les sources de l'ancien texte sur un texte non vérifié.
          factCheckClaudeAboutiSansReserve = false;
          affirmationsCouvertesFc = undefined;
          sourcesFactCheck = null;
          barriereB = null;
          leverSiDelaiDepasse(contentGenJobId);
          await leverSiAnnule(contentGenJobId, jeton);
          const nouveau = await retoucherSortie(await genererArticle(consigneRenvoi(renvois)));
          return {
            // AUD-L5b-6 — la note déjà payée suit le texte régénéré, sans nouvel appel.
            output: verificationWebActive(contentType)
              ? reporterNote(o, nouveau, { sansVerdict: true })
              : nouveau,
            decision: "réécrit",
            coutUsd: nouveau.totalCostUsd,
            detail: renvois.map((r) => `${r.role}:${r.criteres.join("+")}`).join(" ; "),
          };
        },
      });
      output = fin.output;
      // Abandon par le rédacteur en chef APRÈS écriture : l'article reste en relecture, donc le
      // verrou du mot-clé est GARDÉ (il expire seul, ou est relâché à la publication).
      if (fin.statut === "stop") {
        barrieresEquipe.push({
          code: "equipe-editoriale",
          libelle: `Équipe éditoriale (${fin.issue}) : ${fin.raison}`,
          detail: { issue: fin.issue, causes: fin.causes.slice(0, 5) },
        });
      }
      if (barriereB) barrieresEquipe.push(barriereB);
      journalEquipe = await suiviEquipe.journal(
        fin.statut === "publier" ? "publier" : fin.issue,
        fin.renvois,
        fin.statut === "stop" ? fin.raison : undefined,
      );
      await logStep(
        contentGenJobId,
        "validation",
        `Équipe éditoriale : ${journalEquipe.issue} (${fin.renvois} renvoi(s), ${journalEquipe.coutTotalUsd.toFixed(2)} $)`,
        { issue: journalEquipe.issue, renvois: fin.renvois, cout_usd: journalEquipe.coutTotalUsd },
      );
    }

    // 4bis. Anti-plagiarism shingling Jaccard (§ 10.1 master prompt v1.7).
    // Comparaison vs top 50 articles publiés récents. Seuils DB-managed via
    // ContentGenConfig.policies (plagiat 0.30 interne / 0.10 RSS).
    const policies = await readContentGenConfig<PoliciesConfig>("policies", {});
    const plagiarismThreshold =
      contentType === "blog_from_rss"
        ? (policies.plagiarismJaccardRss ?? PLAGIARISM_THRESHOLD_RSS_DEFAULT)
        : (policies.plagiarismJaccardInternal ?? PLAGIARISM_THRESHOLD_DEFAULT);
    // F130 — refresh : l'article remplacé sort des trois corpus (plagiat,
    // plan, sujet). Hors refresh : `null`, aucun changement.
    const exclusionRefresh = exclusionRefreshDe(inputPayload);
    const corpus = await loadPlagiarismCorpus(
      policies.plagiarismCorpusSize ?? PLAGIARISM_CORPUS_SIZE,
      exclusionRefresh,
    );
    const plagiarism = checkPlagiarism(output.bodyText, corpus, plagiarismThreshold);
    await logStep(
      contentGenJobId,
      "plagiarism_check",
      plagiarism.passed
        ? `Plagiarism OK (max=${plagiarism.maxSimilarity.toFixed(3)} < ${plagiarismThreshold})`
        : `Plagiarism BLOCKED (max=${plagiarism.maxSimilarity.toFixed(3)} ≥ ${plagiarismThreshold})`,
      {
        max_similarity: plagiarism.maxSimilarity,
        threshold: plagiarismThreshold,
        passed: plagiarism.passed,
        top_matches: plagiarism.topMatches.map((m) => ({
          corpus_id: m.corpusId,
          similarity: m.similarity,
        })),
        corpus_size: corpus.size,
      },
    );

    // 4ter. Intent alignment validator (§ 26.3 master prompt v1.7).
    // hardFails downgrade tier → tier_3_noindex_nofollow. Warnings = info only.
    const intent = validateIntentAlignment({
      intent: targetSearchIntent,
      slug: output.slug,
      title: output.title,
      metaDescription: output.metaDescription,
      bodyHtml: output.bodyHtml,
      hasLocalBusinessJsonLd: targetSearchIntent === "local" && Boolean(dbJob.anchorVilleSlug),
      hasGeoMeta: Boolean(dbJob.anchorVilleSlug || dbJob.anchorRegionSlug),
      hasComparisonTable: /<table[\s>]/i.test(output.bodyHtml),
      // SSOT détection CTA — reconnaît les vraies pages de conversion Axion-IA
      // (/audit, /formations, /interventions, /implementations, /un-a-un…) en plus
      // de reserver/appel/contact, et le CTA de repli injecté par l'enforcement.
      hasPrimaryCta: hasRecognizedCta(output.bodyHtml),
      // CORRECTIF 2026-06-20 — le tableau `output.citations` n'est rempli que si
      // le LLM remplit explicitement le champ JSON `citations` (quasi jamais), ce
      // qui faisait échouer le hard-gate « Intent informational sans citations »
      // ALORS QUE le body contient bien ≥4 liens d'autorité injectés par
      // `appendSourcesSection`/`injectExternalLinks` → demote tier_3_noindex +
      // needs_review à tort. On prend le max avec le nombre RÉEL de liens externes
      // présents dans le body rendu (aligné avec le scorer SEO + le commentaire du
      // validator « max(citationCount, liens externes) »).
      citationCount: Math.max(
        output.citations.length,
        (output.bodyHtml.match(/<a\b[^>]*href=["']https?:\/\//gi) ?? []).length,
      ),
    });
    await logStep(
      contentGenJobId,
      "intent_check",
      intent.aligned
        ? `Intent aligned (${intent.warnings.length} warnings)`
        : `Intent MISALIGNED (${intent.hardFails.length} hardFails)`,
      {
        aligned: intent.aligned,
        intent: targetSearchIntent,
        warnings: intent.warnings,
        hard_fails: intent.hardFails,
      },
    );

    // B.7 P0-6 — Couche A.3 outline SimHash dedup (post-IA pre-publish).
    // Compare outline (sequence h2/h3) vs corpus 1000 derniers publies sur 365j.
    // Verdict duplicate_template (Hamming <= 4) → flag pour review humain
    // (downgrade tier_3 + status pending). Similar (5-8) → publish OK + log warn.
    const outlineDedup = await checkOutlineDedup({
      bodyHtml: output.bodyHtml,
      ...(exclusionRefresh ? { exclusionRefresh } : {}),
    });
    await logStep(
      contentGenJobId,
      "dedup_check",
      outlineDedup.verdict === "duplicate_template"
        ? `Outline DUPLICATE (Hamming ${outlineDedup.minDistance} vs ${outlineDedup.matchedArticleId})`
        : `Outline ${outlineDedup.verdict} (Hamming ${outlineDedup.minDistance})`,
      {
        verdict: outlineDedup.verdict,
        outline_simhash: outlineDedup.outlineSimhash,
        min_distance: outlineDedup.minDistance,
        matched_article_id: outlineDedup.matchedArticleId,
      },
    );
    // 2026-07-04 — Les NEWS (`blog_from_rss`) partagent LÉGITIMEMENT une structure
    // de brève (directAnswer AEO + 3-6 h2 + FAQ + point clé), ce qui produit un
    // outline SimHash quasi identique (Hamming 0) d'une news à l'autre. L'outline-
    // dedup — conçu contre le template-farming doorway des pages LONGUES (villes) —
    // les classait donc TOUTES `duplicate_template` → `blockingFail` → tier_3 +
    // needs_review, alors que ce sont des CONTENUS distincts (plagiat ~0.04,
    // topic-fingerprint distinct, anti-régurgitation RSS OK). C'était la cause du
    // backlog de news non auto-publiées. On EXEMPTE les news de ce gate : leur
    // anti-duplication reste couverte par le plagiat lexical Jaccard + le dedup
    // sémantique Voyage (topicDuplicateFail) + l'anti-régurgitation source RSS.
    const outlineBlockingFail =
      outlineDedup.verdict === "duplicate_template" && contentType !== "blog_from_rss";

    // P0 2026-06-13 (décision Will) — Gate « fautes DURES » : un contenu avec une
    // donnée fausse ne doit PAS être publié (même en noindex), car une donnée
    // fausse indexée érode la confiance SEO du domaine entier. On RETIENT
    // l'article pour correction humaine (needs_review) au lieu de le publier.
    //
    // Fautes dures retenues :
    //   - Interdits de doctrine sur TOUTE la surface (titre, méta, slug, réponse
    //     directe, FAQ, point clé, avis d'expert, tags, alt/title, corps) :
    //     Qualiopi, CPF, financement 100 %, faux partenariats, Grenoble,
    //     « garanti »… (module `lib/contenu/interdits-publication`). Audit
    //     24/10/2026 : seul le SIREN bloquait, le reste baissait seulement la note.
    //   - SIREN/SIRET/RCS : un identifiant légal inventé est un problème de
    //     conformité/confiance (le vrai n'est qu'un placeholder). Quasi zéro
    //     faux-positif (9/14 chiffres consécutifs en prose = rare).
    //   - Prix non-SSOT : DÉSACTIVÉ par défaut (`hard_fault_gate.retainNonSsotPrice`)
    //     car `findNonSsotPrices` extrait le chiffre de TOUT montant € (ex.
    //     « 35 millions d'euros » → 35), omniprésent en contenu RGPD/AI Act →
    //     faux-positifs massifs. Ces prix restent en tier_3 noindex (non publié
    //     à l'index) via le generator. Flippable par Will si besoin.
    // Les autres écarts doctrine (naming, ratio, hype) gardent le comportement
    // actuel (downgrade tier, publication normale).
    const hardFaultGate = await readContentGenConfig<{ retainNonSsotPrice?: boolean }>(
      "hard_fault_gate",
      {},
    );
    const doctrine = await checkDoctrine(output.bodyText);
    const violationsSurface = detecterInterditsSurface(surfaceDepuisSortie(output), {
      actualite: contentType === "blog_from_rss",
      financementPublicAutorise: financementPublicCitable(),
    });
    const doctrineHardFaults = [
      ...fautesDures(doctrine, violationsSurface, {
        retainNonSsotPrice: hardFaultGate.retainNonSsotPrice === true,
      }),
      // Formules refusées dans un titre, le metaTitle, la méta ou un intertitre : relecture.
      ...fautesFormulesRefusees(output),
      // Anciens slogans : seulement pour un contenu NEUF, jamais pour la régénération d'un article existant.
      ...fautesAnciensSlogans(output, { nouveauContenu: !idArticleARefaire }),
    ];
    const doctrineHardFail = doctrineHardFaults.length > 0;
    await logStep(
      contentGenJobId,
      "doctrine_check",
      doctrineHardFail
        ? `Doctrine HARD FAULT → retenu pour correction : ${doctrineHardFaults.map((v) => (v.champ ? `${v.code}@${v.champ}` : v.code)).join(", ")}`
        : "Doctrine hard-fault OK (interdits/SIREN/prix)",
      {
        hard_fault: doctrineHardFail,
        faults: doctrineHardFaults.map((v) => (v.champ ? `${v.code}@${v.champ}` : v.code)),
      },
    );

    // Audit 24/10/2026 (lot L2) — barrières de RELECTURE : section indisponible,
    // sections manquantes au plan, soft-404, moins de 850 mots (articles longs),
    // aucun fait de la base, accroche trop proche d'un article publié. Elles
    // envoient en `needs_review` (via `blockingFail`) et ne touchent JAMAIS au
    // niveau d'indexation (décision Will « tout indexable »).
    // Porte qualité allumée : le texte final (après les retouches de ce worker) est aussi jugé à
    // blanc ; une retenue certaine est annoncée ici, avec sa cause, au lieu d'attendre l'approbation.
    const porteBarriere =
      process.env.CONTENT_PORTE_QUALITE === "true"
        ? {
            porte: {
              reglages: reglagesDepuisConfig(
                await readContentGenConfigDirect<unknown>(CLE_CONFIG_PORTE, null).catch(() => null),
              ),
              entreeJob: (dbJob.inputPayload ?? null) as Record<string, unknown> | null,
              catalogue: getCatalogue(),
              maintenant: new Date(),
              env: process.env,
            },
          }
        : {};
    const barrieresRelecture = evaluerBarrieresRelecture({
      contentType,
      output,
      corpus,
      ancreVille: Boolean(dbJob.anchorVilleSlug),
      ...porteBarriere,
    });
    barrieresRelecture.push(...barrieresEquipe);

    // G2-4 — actualité trop proche de sa source (`ACTUALITES_PART_PROPRE_ENABLED`, ÉTEINT par
    // défaut) : relecture et alerte, jamais de publication automatique.
    const barriereCopie = barriereActualitePartPropre({
      contentType,
      bodyHtml: output.bodyHtml,
      source: rssItemSummary,
      env: process.env,
    });
    if (barriereCopie) {
      barrieresRelecture.push(barriereCopie);
      void alertActualiteRecopiee(contentGenJobId, barriereCopie.libelle).catch(() => undefined);
    }

    // Lot 6 (16/12/2026) — contrôle RÉEL de la hero et de l'og:image : existence, type, dimensions,
    // poids. Une anomalie envoie en relecture avec le motif (libellé + détail de la barrière, donc
    // journal et file de relecture) ; jamais de refus. Seulement quand une hero était attendue
    // (mot-clé de recherche d'image), jamais sur les contenus déjà en ligne.
    // F122 : une photo Unsplash créditée est admise ; sans crédit, barrière. L'absence de photo
    // n'est pas un défaut (illustration de rubrique).
    if (controleImageHeroActif() && hero) {
      try {
        const barriereImage = barriereImageHero(
          await controlerImageHero({
            image: hero?.url ?? null,
            origine: SITE_URL,
            credit: { nom: hero?.photographerName ?? null, url: hero?.photographerUrl ?? null },
          }),
        );
        if (barriereImage) barrieresRelecture.push(barriereImage);
      } catch (e) {
        console.warn("[content-gen] contrôle image hero ignoré :", e);
      }
    }

    // Vague 3 (11/11/2026) — contrôle de FIDÉLITÉ aux fiches (`CONTENT_FIDELITY_CHECK`, ÉTEINT
    // par défaut ; « dry-run » = journal seul). Actif : envoie en RELECTURE, jamais de
    // suppression ni de dépublication. Fail-open. Cf. docs/knowledge/CONTROLE-FIDELITE.md.
    const modeFidelite = modeControleFidelite();
    if (modeFidelite !== "eteint") {
      try {
        const decision = await decisionFidelite({
          mode: modeFidelite,
          kbEntryIds: output.kbEntryIds,
          bodyHtml: output.bodyHtml,
          lireFiches: async (ids) => {
            const fichesKb = await prisma.knowledgeTranslation.findMany({
              where: { entryId: { in: [...ids] }, locale: "fr" },
              select: { entryId: true, title: true, body: true, bodyText: true },
            });
            return fichesKb.map((t) => ({
              id: t.entryId,
              titre: t.title,
              texte: t.bodyText || t.body,
            }));
          },
        });
        if (decision.executee) {
          const barriereFidelite = decision.barriere;
          await logStep(
            contentGenJobId,
            "validation",
            barriereFidelite
              ? `Contrôle de fidélité (${modeFidelite === "actif" ? "actif" : "essai à blanc, sans effet"}) : ${barriereFidelite.libelle}`
              : `Contrôle de fidélité (${modeFidelite}) : aucune affirmation à relire (${decision.fiches} fiches)`,
            { mode: modeFidelite, fiches: decision.fiches, ...(barriereFidelite?.detail ?? {}) },
          );
          if (decision.aAjouter) barrieresRelecture.push(decision.aAjouter);
        }
      } catch (err) {
        await logStep(
          contentGenJobId,
          "validation",
          `Contrôle de fidélité ignoré (erreur de lecture des fiches) : ${err instanceof Error ? err.message : String(err)}`,
          { mode: modeFidelite, erreur: true },
        );
      }
    }

    // K5 — contrôle de fidélité PAR CLAUDE (`CONTENT_FIDELITY_CHECK` = exactement « true » ;
    // ÉTEINT par défaut : aucun appel, aucune clé ajoutée). FAIL-CLOSED : contradiction, erreur,
    // plafond atteint ou réponse inexploitable ajoutent une barrière → needs_review, jamais de
    // publication par défaut. Coût compté dans le budget Claude existant (porte blog-claude).
    let coutFideliteLlmUsd = 0;
    let statutFideliteLlm: string | null = null;
    await leverSiAnnule(contentGenJobId, jeton);
    if (controleFideliteLlmActif() && !suiviEquipe) {
      let d: DecisionFideliteLlm;
      try {
        d = await decisionFideliteLlm(
          {
            actif: true,
            jobId: contentGenJobId,
            contentType,
            output,
            kbEntryIds: output.kbEntryIds,
          },
          {
            rechercherFiches: rechercherFichesPertinentes,
            juger: jugerAvecClaude,
            faitsOffre: faitsReferenceOffre,
          },
        );
      } catch (err) {
        d = {
          executee: true,
          fiches: 0,
          verdict: null,
          coutUsd: 0,
          barriere: barriereFideliteLlm({
            erreur: err instanceof Error ? err.message : String(err),
          }),
        };
      }
      coutFideliteLlmUsd = d.coutUsd;
      statutFideliteLlm = d.verdict?.statut ?? "erreur";
      await logStep(
        contentGenJobId,
        "validation",
        d.barriere
          ? `Contrôle de fidélité par Claude : ${d.barriere.libelle}`
          : `Contrôle de fidélité par Claude : conforme (${d.fiches} fiches)`,
        { fiches: d.fiches, cout_usd: d.coutUsd, ...(d.barriere?.detail ?? {}) },
      );
      if (d.barriere) barrieresRelecture.push(d.barriere);
    } else if (modeFidelite === "actif" && !suiviEquipe) {
      await logStep(
        contentGenJobId,
        "validation",
        "Contrôle de fidélité par Claude éteint : CONTENT_FIDELITY_CHECK doit valoir exactement « true »",
        {},
      );
    }

    // PR 5 — fact-check par Claude avec recherche web (`CONTENT_GEN_FACTCHECK_CLAUDE`, ÉTEINT
    // par défaut : le bloc ne s'exécute pas et rien ne change). Allumé : une affirmation non
    // vérifiée, une erreur, un plafond atteint ou une recherche indisponible ajoutent une
    // barrière de relecture (article NON publié) ; jamais de repli sur OpenAI/Perplexity.
    // Les sources trouvées (URL) sont gardées dans `sourcesFactCheck` du résultat persisté.
    await leverSiAnnule(contentGenJobId, jeton);
    if (factCheckClaudeActif(contentType) && !suiviEquipe) {
      const decisionFc = await decisionFactCheckClaude(
        {
          jobId: contentGenJobId,
          contentType,
          texte: [
            output.title,
            output.directAnswer,
            output.bodyHtml,
            ...output.faq.map((f) => f.answer),
          ].join(". "),
        },
        undefined,
        { ...(dossierPreuves ? { dossier: dossierPreuves } : {}), ...memoireVerification(output) },
      );
      sourcesFactCheck = decisionFc.sources;
      coutFactCheckUsd = decisionFc.coutUsd;
      factCheckClaudeAboutiSansReserve = decisionFc.barriere === null;
      affirmationsCouvertesFc = decisionFc.affirmationsCouvertes;
      phrasesSansPreuveVues = decisionFc.phrasesSansPreuve;
      await logStep(
        contentGenJobId,
        "validation",
        decisionFc.barriere
          ? `Fact-check par Claude : ${decisionFc.barriere.libelle}`
          : `Fact-check par Claude : ${decisionFc.affirmations} affirmation(s) vérifiée(s), ${decisionFc.sources.length} source(s)`,
        {
          affirmations: decisionFc.affirmations,
          recherches: decisionFc.recherches,
          cout_usd: decisionFc.coutUsd,
          ...(decisionFc.barriere?.detail ?? {}),
        },
      );
      if (decisionFc.barriere) barrieresRelecture.push(decisionFc.barriere);
    }

    // Offre « Journée IA » : jamais de publication automatique, quelle que soit la note.
    // Le job part en relecture humaine (`blockingFail`), l'approbation manuelle reste possible.
    const barriereJourneeIa = barriereJourneeIA({
      output,
      inputPayload: dbJob.inputPayload,
      campaignName: nomCampagneJourneeIA,
    });
    if (barriereJourneeIa) barrieresRelecture.push(barriereJourneeIa);

    // C44 lot 2 : seules les barrières de FOND retiennent ; les autres sont notées au journal.
    const { bloquantes: barrieresBloquantes, avertissements: barrieresAvertissements } =
      separerBarrieres(barrieresRelecture);
    const barrieresFail = barrieresBloquantes.length > 0;
    if (barrieresAvertissements.length > 0) {
      await logStep(
        contentGenJobId,
        "validation",
        `Avertissements (n'empêchent pas la publication) : ${barrieresAvertissements.map((b) => b.code).join(", ")}`,
        {
          avertissements: barrieresAvertissements.map((b) => ({
            code: b.code,
            libelle: b.libelle,
            ...(b.detail ?? {}),
          })),
        },
      );
    }
    if (barrieresFail) {
      await logStep(
        contentGenJobId,
        "validation",
        `Barrières de relecture : ${barrieresBloquantes.map((b) => b.code).join(", ")}`,
        {
          barrieres: barrieresBloquantes.map((b) => ({
            code: b.code,
            libelle: b.libelle,
            ...(b.detail ?? {}),
          })),
        },
      );
    }

    // Observation du vouvoiement (lot R6, 08/11/2026) : JOURNALISÉE seulement. Elle n'entre
    // ni dans `barrieresFail`, ni dans `blockingFail` : la publication automatique et le
    // niveau d'indexation ne changent pas.
    const tutoiement = observerTutoiement(output);
    if (tutoiement) {
      await logStep(
        contentGenJobId,
        "validation",
        `Observation (sans effet sur la publication) : texte au tutoiement, ${tutoiement.occurrences} occurrences`,
        { observation: "tutoiement", ...tutoiement },
      );
    }

    // #2 2026-06-14 — Dedup SÉMANTIQUE cross-entry (topic-fingerprint Voyage).
    // Détecte la redondance THÉMATIQUE (même sujet, mots différents) que le
    // plagiat lexical Jaccard rate — notamment 2 sources RSS couvrant le même
    // événement, rédigées différemment. Fail-soft : sans clé Voyage / embedding
    // stub / erreur réseau → fingerprint null → aucun blocage (zéro régression).
    // Comparé à TOUT l'historique publié porteur d'un fingerprint (cap 50 000 =
    // ~7 ans à 20/j). Anti-doublon DURABLE : une relance même des mois/années
    // plus tard est comparée aux anciens articles, pas seulement aux ~300
    // récents (~15 j). Hamming 64-bit = négligeable même sur des dizaines de
    // milliers de fingerprints ; la requête ne tourne qu'1×/génération.
    await leverSiAnnule(contentGenJobId, jeton);
    const topicText = `${output.title}\n\n${output.bodyText}`.slice(0, 4000);
    const topicFingerprint = await computeTopicFingerprint(topicText, {
      jobId: contentGenJobId,
    });
    let topicDuplicateFail = false;
    if (topicFingerprint) {
      // Corpus léger (fingerprint + id) pour la comparaison de masse ; le
      // titre/slug de l'article le plus proche n'est résolu qu'en cas de doublon
      // (1 requête ciblée) → pas de jointure sur 50 000 lignes à chaque job.
      const recentFp = await prisma.article.findMany({
        where: {
          status: "published",
          topicFingerprint: { not: null },
          // `NOT (generatedByJobId = X)` exclurait aussi les NULL en SQL : OR explicite.
          AND: [
            { OR: [{ generatedByJobId: null }, { generatedByJobId: { not: contentGenJobId } }] },
          ],
          NOT: conditionsHorsRefresh(exclusionRefresh),
        },
        orderBy: { publishedAt: "desc" },
        take: 50_000,
        select: { topicFingerprint: true, id: true },
      });
      const fpCorpus = recentFp
        .filter(
          (r): r is { topicFingerprint: string; id: string } =>
            typeof r.topicFingerprint === "string",
        )
        .map((r) => ({ fingerprint: r.topicFingerprint, id: r.id }));
      const topicVerdict = classifyTopicDuplicateWithSource(topicFingerprint, fpCorpus);
      topicDuplicateFail = topicVerdict.verdict === "duplicate";
      const similarityPct = hammingToSimilarityPct(topicVerdict.minDistance);
      // Log LISIBLE : « bloqué car trop proche de « <titre> » (X %) » au lieu de
      // « Hamming 6 ». On résout le titre/slug FR de l'article le plus proche
      // UNIQUEMENT quand il y en a un (doublon ou similaire) — 1 requête ciblée.
      let nearestTitle: string | null = null;
      let nearestSlug: string | null = null;
      if (topicVerdict.nearest && topicVerdict.verdict !== "ok") {
        const near = await prisma.articleTranslation.findFirst({
          where: { articleId: topicVerdict.nearest.id, locale: "fr" },
          select: { slug: true, title: true },
        });
        if (near) {
          nearestTitle = near.title;
          nearestSlug = near.slug;
        }
      }
      const nearestLabel = nearestTitle
        ? `« ${nearestTitle} » (/${nearestSlug})`
        : "un article existant";
      const dedupMessage =
        topicVerdict.verdict === "duplicate"
          ? `Dedup sémantique (Voyage) : trop similaire à ${nearestLabel} — ${similarityPct} % → déclassé en noindex`
          : topicVerdict.verdict === "similar"
            ? `Dedup sémantique (Voyage) : proche de ${nearestLabel} — ${similarityPct} % (à surveiller)`
            : "Dedup sémantique (Voyage) : sujet original, aucun doublon proche";
      await logStep(contentGenJobId, "dedup_check", dedupMessage, {
        verdict: topicVerdict.verdict,
        min_distance: topicVerdict.minDistance,
        similarity_pct: similarityPct,
        nearest_slug: nearestSlug,
        nearest_title: nearestTitle,
      });
    }

    // PH1+PH2 (plan §2/§4) — Profil qualité + benefit-gate COMMERCIAL-ONLY.
    // DORMANT par défaut : flag `QUALITY_PROFILES_ENABLED` (profil) + config
    // `benefit_gate.enabled` (gate). Les 2 OFF ⇒ qualityProfile=null ⇒ AUCUNE
    // lecture config supplémentaire ⇒ benefitFail=false ⇒ blockingFail bit-à-bit
    // identique à l'actuel. Calculé AVANT blockingFail car le benefit-gate en est
    // un membre conditionnel.
    const qualityProfile =
      process.env.QUALITY_PROFILES_ENABLED === "true"
        ? resolveQualityProfile(contentType, targetSearchIntent)
        : null;
    // Config gate lue UNIQUEMENT pour le profil commercial (zéro surcoût sinon).
    const benefitGateConfig =
      qualityProfile === "commercial"
        ? await readContentGenConfig<{ enabled: boolean; minScore?: number; llmJudge?: boolean }>(
            "benefit_gate",
            { enabled: false },
          )
        : { enabled: false, minScore: undefined as number | undefined, llmJudge: false };
    // PH2 — benefit-concreteness UNIQUEMENT commercial + gate ON. fail-open : un
    // score faible ne bloque QUE s'il a été évalué (le corpus informationnel/AEO
    // n'est jamais évalué → jamais désindexé).
    const benefitGateActive = qualityProfile === "commercial" && benefitGateConfig.enabled === true;
    const benefit = benefitGateActive ? evaluateBenefitConcreteness(output.bodyText) : null;
    const benefitMin =
      benefitGateConfig.minScore ?? QUALITY_PROFILE_GATES.commercial.benefitMin ?? 70;
    // PH3 — juge LLM COST-TRACKÉ (provider-router), DORMANT : seulement si benefit
    // évalué (commercial + gate ON) ET flag `benefit_gate.llmJudge` ON ET un
    // sectorPainContext résolu (pain-matrix) depuis le job (targetSecteur + vertical
    // que le pilote injecte). fail-open : juge null (skip/erreur réseau) → ignoré.
    const painCtx =
      benefit !== null &&
      benefitGateConfig.llmJudge === true &&
      typeof inputPayload["targetSecteur"] === "string" &&
      typeof inputPayload["vertical"] === "string"
        ? getSectorPainContext(
            inputPayload["targetSecteur"] as Secteur,
            inputPayload["vertical"] as Verticale,
          )
        : undefined;
    const benefitJudge = painCtx
      ? await judgeBenefitConcreteness({
          content: output.bodyText,
          context: {
            painStatement: painCtx.painStatement,
            benefitMeasured: painCtx.benefitMeasured,
            sectorLexicon: painCtx.sectorLexicon,
          },
          jobId: contentGenJobId,
          contentType,
        })
      : null;
    const benefitFail =
      benefit !== null &&
      (benefit.score < benefitMin || (benefitJudge !== null && !benefitJudge.passed));
    if (qualityProfile) {
      await logStep(contentGenJobId, "validation", `Quality profile: ${qualityProfile}`, {
        quality_profile: qualityProfile,
        content_type: contentType,
        search_intent: targetSearchIntent,
        benefit_gate_active: benefitGateActive,
        benefit_score: benefit?.score ?? null,
        benefit_fail: benefitFail,
      });
    }

    // Tier final : downgrade tier_3 si plagiat OR intent hardFails OR outline dup
    // OR faute dure doctrine OR doublon sémantique OR benefit-gate (commercial).
    // Sinon indexationTier generator.
    const blockingFail =
      !plagiarism.passed ||
      !intent.aligned ||
      outlineBlockingFail ||
      doctrineHardFail ||
      topicDuplicateFail ||
      barrieresFail ||
      benefitFail;
    const finalIndexationTier = blockingFail ? "tier_3_noindex_nofollow" : output.indexationTier;

    // Log LISIBLE de la CAUSE du déclassement noindex — dit clairement QUI a
    // déclassé (Voyage vs plagiat vs structure vs doctrine vs …), en français
    // simple, pour le pilotage admin. Ne s'affiche qu'en cas de déclassement.
    if (blockingFail) {
      const blockCauses: string[] = [];
      if (topicDuplicateFail)
        blockCauses.push("Dedup sémantique Voyage (même sujet qu'un article existant)");
      if (!plagiarism.passed) blockCauses.push("Plagiat lexical (texte trop proche d'un existant)");
      if (outlineBlockingFail) blockCauses.push("Structure trop proche (plan H2/H3 d'un existant)");
      if (!intent.aligned) blockCauses.push("Intention de recherche non respectée");
      if (doctrineHardFail)
        blockCauses.push(
          "Doctrine (mots interdits : Qualiopi, CPF, financement, partenariat, garanti, SIREN, prix…)",
        );
      for (const b of barrieresBloquantes) blockCauses.push(b.libelle);
      if (benefitFail) blockCauses.push("Bénéfice concret insuffisant");
      // Fix 2026-08-15 — le journal annonçait un déclassement « en noindex »
      // qui n'a plus lieu à la publication : `content-publish-worker.ts` force
      // `tier_1_indexable` depuis la décision Will du 2026-06-17. Ce que ce
      // verdict produit réellement, c'est un `blockingFail` → le job part en
      // `needs_review` au lieu de s'auto-publier. Le message le dit désormais.
      await logStep(
        contentGenJobId,
        "validation",
        `Publication automatique refusée — cause${blockCauses.length > 1 ? "s" : ""} : ${blockCauses.join(" + ")}`,
        {
          causes: blockCauses,
          computed_tier: "tier_3_noindex_nofollow",
          auto_publish_blocked: true,
        },
      );
    }

    // 5. Update job + persist outputs (Sprint 2 Day 5 — Article DB row insert).
    // `outputJsonRaw` est la source de vérité que `content-publish-worker.ts`
    // lit pour créer la row Article. Sans ça, la publication throwait
    // « ContentGenJob has no outputJsonRaw » en prod.
    const persistedOutput = {
      // Adresse choisie par une personne : gardée d'une réécriture à l'autre, jamais lue du modèle.
      ...garderAdresseCorrigee({ ...output }, dbJob.outputJsonRaw),
      // F129 — le contexte (mot-clé, intention, gabarit) survit à la passe : la réécriture suivante
      // le relit au lieu de resélectionner.
      ...(contexteBrouillon && Object.keys(contexteBrouillon).length > 0
        ? { [CLE_CONTEXTE_GENERATION]: contexteBrouillon }
        : {}),
      // PH1/PH2 dormant : présents UNIQUEMENT si flag(s) ON (sinon clés ABSENTES
      // ⇒ persistedOutput bit-à-bit identique à l'actuel). `qualityProfile` et le
      // calcul benefit sont résolus plus haut (avant blockingFail).
      ...(qualityProfile ? { qualityProfile } : {}),
      ...(benefit ? { benefitConcretenessScore: benefit.score } : {}),
      finalIndexationTier,
      intentAligned: intent.aligned,
      intentWarnings: intent.warnings,
      intentHardFails: intent.hardFails,
      plagiarismMaxSimilarity: plagiarism.maxSimilarity,
      plagiarismThreshold,
      plagiarismCorpusSize: corpus.size,
      // Hero image — Unsplash primaire (Option A 2026-06-16) ou image-bank fallback.
      // content-publish-worker lit ces champs et les persiste dans Article.featuredImage
      // + featuredImagePhotographerName/Url (attribution CGU §6, Unsplash uniquement).
      heroImageAssetId: hero?.assetId ?? null,
      heroImageFilePath: hero?.url ?? null,
      heroImageAlt: heroAlt,
      heroImageSource: hero?.source ?? null,
      heroImagePhotographerName: hero?.photographerName ?? null,
      heroImagePhotographerUrl: hero?.photographerUrl ?? null,
      // B.7 P0-6 — Outline SimHash + verdict dedup.
      outlineSimhash: outlineDedup.outlineSimhash,
      outlineDedupVerdict: outlineDedup.verdict,
      outlineDedupMatchedArticleId: outlineDedup.matchedArticleId,
      // #2 2026-06-14 — Fingerprint sémantique (persisté sur Article au publish
      // pour alimenter la dedup cross-entry des prochaines générations).
      topicFingerprint,
      // PR 5 — sources du fact-check par Claude (clé ABSENTE tant que le drapeau est éteint).
      ...(sourcesFactCheck ? { sourcesFactCheck, coutFactCheckUsd } : {}),
      // PR 12 — journal de l'équipe éditoriale (clé ABSENTE tant que le drapeau est éteint).
      // `angle` (facultatif) : l'angle du gardien, relu par la reprise de la boucle qualité.
      ...(journalEquipe
        ? {
            equipe: {
              ...journalEquipe,
              brief: briefEquipe,
              ...(angleGardien ? { angle: angleGardien } : {}),
            },
          }
        : {}),
      ...(statutFideliteLlm
        ? { fideliteLlm: { statut: statutFideliteLlm, coutUsd: coutFideliteLlmUsd } }
        : {}),
      // Preuve de vérification : seule sa présence permet de sauter le fact-check d'avant
      // et de publier (cf. content-publish-worker, content-fact-check-worker).
      ...(factCheckClaudeAboutiSansReserve ? { [MARQUEUR_FACT_CHECK_CLAUDE]: true } : {}),
      ...(factCheckClaudeAboutiSansReserve && affirmationsCouvertesFc !== undefined
        ? { [CLE_AFFIRMATIONS_VERIFIEES]: affirmationsCouvertesFc }
        : {}),
      // Verdicts sur les phrases sans chiffre (clé ABSENTE quand le texte n'en porte pas).
      ...(phrasesSansPreuveVues ? { [CLE_PHRASES_SANS_PREUVE]: phrasesSansPreuveVues } : {}),
      // Lot L2 — barrières de relecture franchies (traçabilité console).
      ...(barrieresFail ? { barrieresRelecture: barrieresAPersister(barrieresRelecture) } : {}),
      // P0 2026-06-13 — Traçabilité des fautes dures (SIREN/prix non-SSOT) ayant
      // retenu l'article pour correction humaine.
      doctrineHardFaults: doctrineHardFaults.map((v) => ({
        pattern: v.code,
        reason: [v.champ ? `champ « ${v.champ} »` : null, v.extrait ? `« ${v.extrait} »` : null]
          .filter(Boolean)
          .join(" : "),
      })),
    };

    // 5bis. Décision orchestration post-gen (§ 14 + § 27 + § 14.2 master prompt) :
    //   - Boucle qualité (§ 27) : si score < seuil ET quality_loop.enabled ET
    //     attempts < maxAttemptsAuto → bascule `quality_improving` + enqueue
    //     worker dédié (re-prompt sections faibles). Skip auto-pub + skip review.
    //   - Auto-pub RSS (§ 14.2) : si contentType=blog_from_rss ET autoPublish
    //     ET score ≥ rssAutoPublishMinScore ET pas blockingFail → ReviewQueue
    //     direct en `approved` + enqueue content-publish (tier-2 noindex).
    //   - Sinon (cas par défaut) → `needs_review` + ReviewQueue.pending pour
    //     validation humaine Will.
    const qualityLoop = await readContentGenConfig<QualityLoopConfig>("quality_loop", {});
    const qualityLoopEnabled = qualityLoop.enabled !== false; // default ON
    const qualityThreshold = qualityLoop.minScoreThreshold ?? QUALITY_LOOP_THRESHOLD_DEFAULT;
    const qualityMaxAttempts = qualityLoop.maxAttemptsAuto ?? QUALITY_LOOP_MAX_ATTEMPTS_DEFAULT;
    const score = output.qualityScore ?? 0;
    // Un article de la chaîne ne retourne jamais au générateur d'avant : la boucle qualité le
    // réécrirait et écraserait l'objet `chaine`. Il part en relecture humaine.
    const eligibleQualityLoop =
      !parChaine &&
      !estArticleChaine(output) &&
      qualityLoopEnabled &&
      !blockingFail &&
      score > 0 &&
      score < qualityThreshold &&
      dbJob.qualityImprovementAttempts < qualityMaxAttempts;

    const isRss = contentType === "blog_from_rss";

    // 2026-07-01 — Auto-publication des NEWS pilotée par un interrupteur DÉDIÉ
    // `policies.newsAutoPublish` (page admin Actualités, pôle Lancer), indépendant
    // du full-auto global. Remplace l'ancien gate qui dépendait du flag par-source
    // `inputPayload.autoPublish` : désormais UN seul interrupteur Google News.
    //   newsAutoPublish=true  → news auto-publiées tier_1 dès score ≥ seuil RSS.
    //   newsAutoPublish=false → news → review queue (modération humaine).
    const rssAutoPublishMinScore =
      policies.rssAutoPublishMinScore ?? RSS_AUTOPUBLISH_MIN_SCORE_DEFAULT;
    // C2 (2026-11) : relecture d'abord. L'actualité RSS n'est plus publiée sur sa seule note ;
    // il faut l'autorisation explicite (relecture-obligatoire.ts). Sinon → file de relecture.
    const newsAutoPublishEnabled = autoPublicationNewsActive(policies);
    const rssAutoPublishRequested =
      isRss && newsAutoPublishEnabled && !blockingFail && score >= rssAutoPublishMinScore;

    // 2026-06-14 (décision Will « full auto ») — Publication automatique de TOUS
    // les types de contenu, sans relecture humaine, dès lors que la policy
    // `factoryAutoPublishAllBlogTypes` n'est pas explicitement désactivée
    // (défaut TRUE désormais). La policy EST l'opt-in (pas besoin du flag
    // autoPublish dans le payload). Les blocages DURS de doctrine (`blockingFail`)
    // divergent vers needs_review.
    //
    // P1-1 (audit content-gen 2026-06-15) — PLANCHER DE QUALITÉ. L'auto-publish
    // exige désormais `score >= qualityThreshold` (même seuil que la boucle
    // qualité, 75 par défaut — corrigé 2026-08-15, le commentaire disait « 60 »
    // alors que QUALITY_LOOP_THRESHOLD_DEFAULT vaut 75). Sans ce plancher, deux
    // trous laissaient passer du
    // contenu faible/indexable sans relecture :
    //   (a) `score === 0` (scorer raté/absent) : NON éligible à la boucle
    //       (qui exige score>0) → était auto-publié tel quel.
    //   (b) `0 < score < seuil` mais boucle épuisée (attempts ≥ max) : idem.
    // Ce plancher est ALIGNÉ avec l'intention de Will (« la boucle améliore
    // d'abord les contenus faibles ») : un contenu encore faible après la boucle
    // (ou non scoré) part en needs_review au lieu d'être indexé. Les contenus
    // ≥ seuil restent en full-auto (throughput préservé). RSS garde son propre
    // plancher `rssAutoPublishMinScore` (60 par défaut — corrigé 2026-08-15, le
    // commentaire disait « 75 » alors que RSS_AUTOPUBLISH_MIN_SCORE_DEFAULT
    // vaut 60).
    //
    // 2026-07-01 — Les NEWS (`blog_from_rss`) sont EXCLUES du full-auto global :
    // elles ont leur gate dédié `rssAutoPublishRequested` (toggle newsAutoPublish).
    // Sinon une news se publierait via le full-auto même toggle news désactivé.
    // C2 (2026-11) : idem pour tous les autres types (blog, pages gabaritées…).
    const fullAutoPublishEnabled = autoPublicationBlogActive(policies);
    const fullAutoPublishRequested =
      !isRss && fullAutoPublishEnabled && !blockingFail && score >= qualityThreshold;

    // 2026-07-03 — Priorité auto-publish NEWS sur la boucle qualité.
    // Bug corrigé : une news (`blog_from_rss`) scorée entre `rssAutoPublishMinScore`
    // (60) et le seuil de boucle qualité (75 par défaut — corrigé 2026-08-15, le
    // commentaire disait « 65 ») partait d'abord en `quality_improving`
    // (la boucle était prioritaire), PUIS restait piégée en `needs_review` à la
    // sortie de la boucle — le worker `content-quality-improver-worker` ne
    // réapplique JAMAIS la décision auto-publish RSS. Résultat concret : 0 news
    // publiée sur /actualites malgré `newsAutoPublish=true` (6 news bloquées).
    // Fix : une news qui remplit déjà les critères d'auto-publication publie
    // directement via le chemin `approved` (ci-dessous, déjà éprouvé), SANS détour
    // par la boucle. Les news encore sous le seuil RSS continuent de passer par la
    // boucle (regénération ciblée) et publient automatiquement dès qu'une passe
    // repasse au-dessus du seuil. Comportement des types non-RSS inchangé
    // (`rssAutoPublishRequested` est faux hors RSS).
    // Plan 365 (CONTENT_PLAN_365_PUBLICATION_AUTO) : approuvé sans humain seulement si le réglage
    // est allumé, si la relecture obligatoire est levée dans la console, la vérification des faits a abouti sans réserve et il n'y a aucun blocage dur
    // ni note sous le seuil. La porte qualité est rejouée par le worker de publication.
    const plan365AutoRequested =
      !isRss &&
      !blockingFail &&
      score >= qualityThreshold &&
      sansRelectureAutorisee(policies) &&
      verifierConditionsAvantPorte({
        inputPayload,
        contentType,
        output: persistedOutput,
        env: process.env,
      }).autorise;
    let nextStatus: "quality_improving" | "approved" | "needs_review" = "needs_review";
    if (rssAutoPublishRequested) nextStatus = "approved";
    else if (eligibleQualityLoop) nextStatus = "quality_improving";
    else if (fullAutoPublishRequested || plan365AutoRequested) nextStatus = "approved";
    // Fiche `needs_edits` (demande d'un relecteur) ou illisible : ni nouvelle boucle ni publication.
    nextStatus = await statutSortieSelonFiche(nextStatus, contentGenJobId, debut);
    // Même règle portée par la consigne BRUTE de cette exécution : après un essai échoué la fiche
    // est repassée `pending` (catch), mais la sortie précédente garde la demande du relecteur.
    // Relecture humaine, quel que soit l'état de la fiche. Le marqueur disparaît avec la sortie
    // précédente dès que cette exécution écrit la sienne.
    if (consigneEstDemandeHumaine(improvementFeedback)) nextStatus = "needs_review";
    // Annulé par un humain puis relancé sans fiche : la marque est lue en BASE (jamais dans
    // `job.data`, que la relance ne porte pas toujours) et impose la relecture humaine.
    if (relectureHumaineExigee(dbJob.inputPayload)) nextStatus = "needs_review";
    // Article marqué « à relire » par la chaîne : aucune note ni aucun interrupteur ne l'approuve.
    // Seule exception, réglage de console éteint par défaut : article de la chaîne sans aucune réserve.
    if (relectureChaineExigee(output, policies)) {
      nextStatus = "needs_review";
    }
    // Article test du plan 2027 (C24) : brouillon, jamais approuvé ni publié par un score ou un
    // interrupteur, même par la chaîne. Lu en BASE comme la marque ci-dessus.
    if (estEssaiPlan2027(dbJob.inputPayload) || estEssaiPlan2027(inputPayload)) {
      nextStatus = "needs_review";
    }

    // Dépense de CETTE exécution (coût du job + boucle qualité). Équipe allumée, le registre est
    // cumulatif sur toutes les passes du job : on prend max(somme déclarée par cette exécution,
    // registre − registre au début de l'exécution), jamais les deux additionnés, ni les passes
    // précédentes recomptées. Éteinte : somme d'avant, inchangée.
    // Dernier point avant l'écriture du résultat : un job abandonné par le délai ne
    // passe jamais en `approved`/`needs_review` (donc jamais publié par erreur).
    leverSiDelaiDepasse(contentGenJobId);
    await leverSiAnnule(contentGenJobId, jeton);
    const depenseDeclareeUsd = output.totalCostUsd + coutFactCheckUsd + coutFideliteLlmUsd;
    // AUD-L5b-6 — équipe et vérification web : son cumul exclut la vérification, le coût final du
    // job la garde (registre total).
    const debutTotalUsd = reprise ? debutRegistreReprise : 0;
    const totalJobUsd =
      suiviEquipe &&
      journalEquipe &&
      verificationWebActive(contentType) &&
      debutTotalUsd !== undefined
        ? await coutCumuleJobUsd(contentGenJobId).catch(() => undefined)
        : undefined;
    const depenseExecutionUsd =
      suiviEquipe && journalEquipe
        ? Math.max(
            depenseDeclareeUsd,
            await suiviEquipe.depenseExecutionUsd(debutRegistreEquipe),
            totalJobUsd === undefined || debutTotalUsd === undefined
              ? 0
              : totalJobUsd - debutTotalUsd,
          )
        : depenseDeclareeUsd;
    // Cause de la retenue à la génération (barrière « porte-qualite »), ou effacement d'une cause
    // `porte_…` périmée (régénération conforme après « Demander des modifications »).
    const codePorteGeneration = codePorteControleGeneration(barrieresRelecture);
    if (!codePorteGeneration) await purgerMessagePorteObsolete(contentGenJobId);
    const retenuPourBudget =
      !!journalEquipe &&
      (journalEquipe.issue === "plafond" ||
        barrieresEquipe.some((b) => /plafond de coût par article/i.test(JSON.stringify(b))));
    await ecrireSiProprietaire(contentGenJobId, jeton, {
      status: nextStatus,
      completedAt: nextStatus === "quality_improving" ? null : new Date(),
      durationMs: Date.now() - startedAt,
      qualityScore: output.qualityScore,
      seoScore: output.seoScore,
      readabilityScore: output.readabilityScore,
      plagiarismScore: plagiarism.maxSimilarity,
      doctrineCheckPassed: !blockingFail,
      tokensInput: 0, // détaillé via CostLedger
      tokensOutput: output.totalTokens,
      // Coût affiché : toutes les passes du contenu (registre), jamais seulement la dernière.
      // Équipe éditoriale : règle propre inchangée (cumul de l'exécution, AUD-L5b-6).
      costUsd:
        suiviEquipe && journalEquipe
          ? depenseExecutionUsd
          : await coutToutesPasses(contentGenJobId, depenseExecutionUsd, coutCumuleJobUsd),
      outputJsonRaw: persistedOutput as never,
      ...(codePorteGeneration
        ? { errorMessage: codePorteGeneration }
        : retenuPourBudget
          ? { errorMessage: motifAttenteBudget(true, journalEquipe?.raison ?? "équipe éditoriale") }
          : // Réussite : l'ancien motif (« reportée », budget…) ne reste pas affiché.
            { errorMessage: null }),
    });
    if (retenuPourBudget) {
      await signalerBudgetArticle(contentGenJobId, dbJob.inputPayload, true);
    }
    // La sortie finale est en base : un échec plus loin ne la remplace jamais par le brouillon.
    texteChaineEcrit = true;
    await logStep(contentGenJobId, "validation", `Job persisted to ${nextStatus}`, {
      blocking_fail: blockingFail,
      final_tier: finalIndexationTier,
      quality_score: score,
      quality_threshold: qualityThreshold,
      quality_loop_eligible: eligibleQualityLoop,
      rss_auto_publish: rssAutoPublishRequested,
    });

    // Porte qualité EN OBSERVATION (Q7) : note la sortie persistée, écrit son verdict dans
    // `content_quality_verdicts` et ne décide de rien (statut, revue, publication inchangés).
    // Interrupteur CONTENT_PORTE_OBSERVATION, éteint par défaut ; ne lève jamais.
    await observerJobPorte(contentGenJobId, contentType, persistedOutput);

    // Fix 2026-08-15 (audit e2e, C5) — si cette exécution est une RE-génération
    // demandée par la boucle qualité (feedback juge injecté), son coût LLM EST
    // une dépense de la boucle : on l'ajoute au compteur mensuel que le cap
    // `monthlyBudgetCapUsd` (100 $/mois) du quality-improver compare. Jusqu'ici,
    // AUCUN code n'incrémentait cette clé — le cap était une garde morte.
    // Fail-open dans le helper : un échec d'écriture ne casse jamais le job.
    if (improvementFeedback !== undefined) {
      depenseRepriseComptee = true;
      await addQualityLoopSpend(depenseExecutionUsd, contentGenJobId);
    }

    if (nextStatus === "quality_improving") {
      // Enqueue quality-improver-worker (le worker pickera, ré-évaluera ou
      // basculera vers needs_review/failed selon cap auto). § 27 master prompt.
      const queue = getQualityImproverQueue();
      if (queue) {
        // Fix 2026-08-15 (audit e2e, C1 BLOQUANT) — le jobId était FIXE
        // (`quality-<id>`) : le job Redis de la passe 1 restant en mémoire
        // (removeOnComplete count:1000), BullMQ ignorait SILENCIEUSEMENT le
        // `add` de la passe 2 → le ContentGenJob restait `quality_improving` à
        // vie (56 cas en prod depuis le 20/07). On suffixe par le numéro de
        // tentative : chaque passe a sa propre clé, plus aucune collision.
        // ⚠️ Format `quality-<id>-a<attempts>` = EXACTEMENT celui du balayage de
        // reprise (recovery/backlog-recovery.ts, sweepStrandedQualityJobs) —
        // toute divergence recréerait des doublons ou des trous.
        await queue.add(
          "improve",
          { contentGenJobId, previousScore: score },
          { jobId: `quality-${contentGenJobId}-a${dbJob.qualityImprovementAttempts}` },
        );
        await logStep(contentGenJobId, "quality_check", "Enqueued quality-improver", {
          previous_score: score,
          target_threshold: qualityThreshold,
        });
      } else {
        // Redis absent — fail-soft : remet le job en needs_review pour ne pas
        // bloquer le pipeline (Will pourra le valider manuellement).
        await ecrireSiProprietaire(contentGenJobId, jeton, {
          status: "needs_review",
          completedAt: new Date(),
        });
        await prisma.reviewQueue
          .create({ data: { jobId: contentGenJobId, status: "pending" } })
          .catch(() => undefined);
      }
      return; // skip review-queue insert + publish
    }

    // 6. Insert ReviewQueue row (status=pending OU approved si auto-pub RSS).
    // Sans cette row, /review-queue/[id] ne trouve rien et le flow approve/promote
    // n'a pas de cible. Idempotent via unique jobId.
    const reviewStatus = nextStatus === "approved" ? "approved" : "pending";
    // Échec de création : JAMAIS relancé (le job serait écrasé en `failed` et l'article repayé).
    // Journalisé ; le balayage des fiches manquantes (needs_review ET approved) la recrée.
    await creerFicheRelecture(
      prisma,
      contentGenJobId,
      {
        status: reviewStatus,
        ...(nextStatus === "approved"
          ? {
              reviewedAt: new Date(),
              reviewNotes: rssAutoPublishRequested
                ? `[auto-pub RSS] score ${score} ≥ seuil ${rssAutoPublishMinScore}`
                : plan365AutoRequested && !fullAutoPublishRequested
                  ? "[auto-pub plan 365] vérification des faits réussie ; porte qualité rejouée à la publication"
                  : `[auto-pub] score ${score} ≥ seuil ${qualityThreshold}`,
            }
          : {}),
      },
      (message, err) =>
        logStepError(contentGenJobId, "error", message, {
          error_name: err instanceof Error ? err.name : "Unknown",
        }),
    );

    if (nextStatus === "needs_review") {
      // C2 : après « Demander des modifications » (fiche `needs_edits`) puis régénération, la
      // création ci-dessus échoue (la ligne existe) : sans cette remise la fiche resterait en
      // `needs_edits`, état que ni approuver ni refuser n'acceptent.
      await prisma.reviewQueue
        .updateMany({
          where: { jobId: contentGenJobId, status: "needs_edits" },
          data: { status: "pending", reviewedBy: null, reviewedAt: null },
        })
        .catch(() => undefined);
      // Fiche approuvée (ou promue) AVANT cette exécution : elle porte l'ANCIEN texte, qu'une
      // publication différée pourrait encore publier. Une approbation donnée pendant l'exécution
      // (reviewedAt ≥ début) n'est pas touchée. Second updateMany, séparé du précédent.
      await prisma.reviewQueue
        .updateMany({
          where: {
            jobId: contentGenJobId,
            status: { in: ["approved", "promoted_t1"] },
            reviewedAt: { lt: debut },
          },
          data: { status: "pending", reviewedBy: null, reviewedAt: null },
        })
        .catch(() => undefined);
      // Simple note pour la personne qui relit : ne bloque rien, ne lève jamais.
      await ajouterNotePhrasesSansPreuve(prisma, contentGenJobId, {
        contentType,
        output: persistedOutput,
        inputPayload,
      });
    }

    if (nextStatus === "approved") {
      // ⚠️ Fix 2026-08-15 — CE QUE `shouldPromoteTier1` FAIT RÉELLEMENT.
      //
      // Ce drapeau ne décide PLUS du tier de l'article. Depuis la décision Will
      // du 2026-06-17, `content-publish-worker.ts` force `tier_1_indexable` pour
      // TOUTE publication, quel que soit `promoteToTier1`. Le seul effet restant
      // du drapeau est le PING d'indexation (IndexNow + Google) : à false,
      // l'article est publié, entre au sitemap et sert `index,follow` — il n'est
      // simplement pas signalé activement aux moteurs.
      //
      // Les commentaires et journaux qui promettaient ici un déclassement en
      // `tier_2_noindex_follow` étaient donc faux depuis deux mois : le
      // garde-fou anti-doorway décrit ci-dessous n'existe plus côté publication.
      // Ils sont réécrits plutôt que supprimés, pour que la prochaine lecture ne
      // reparte pas sur la même croyance. Le comportement, lui, est INCHANGÉ :
      // c'est une décision métier, pas un bug à corriger ici.
      const autoPromoteTier1MinScore = policies.factoryAutoPromoteTier1MinScore ?? 50;
      const shouldPromoteTier1 =
        score >= autoPromoteTier1MinScore && finalIndexationTier !== "tier_3_noindex_nofollow";

      const review = await prisma.reviewQueue.findUnique({
        where: { jobId: contentGenJobId },
        select: { id: true },
      });
      if (review) {
        // Constat 8 — passe par `enqueuePublish` (garde anti-zombie : un ancien job `publish-<id>`
        // terminé ne fait plus ignorer silencieusement la nouvelle approbation).
        try {
          await enqueuePublish(review.id, shouldPromoteTier1);
        } catch (err) {
          // Fiche `approved` non enfilée : le rattrapage des fiches approuvées la reprend. Le job,
          // lui, a réussi : ne pas le rejouer (ce serait payer la génération pour rien).
          console.error(`[content-gen-worker] publication non enfilée review=${review.id}:`, err);
          await logStepError(
            contentGenJobId,
            "error",
            `Publication non enfilée (rattrapage attendu) : ${err instanceof Error ? err.message : String(err)}`,
            { review_queue_id: review.id },
          ).catch(() => undefined);
        }
        await logStep(
          contentGenJobId,
          "publish",
          shouldPromoteTier1
            ? `Auto-publication tier-1 indexable + ping moteurs (score ${score} >= ${autoPromoteTier1MinScore})`
            : // Le journal disait « tier-2 » ; c'était faux (le publish force
              // tier-1). Seul le ping est omis.
              `Auto-publication tier-1 indexable SANS ping moteurs (score ${score} < ${autoPromoteTier1MinScore})`,
          {
            review_queue_id: review.id,
            score,
            threshold_publish: rssAutoPublishMinScore,
            threshold_tier1: autoPromoteTier1MinScore,
            promote_to_tier_1: shouldPromoteTier1,
            content_type: contentType,
          },
        );
      }
    }

    // P1-17 fix audit opérationnel — Telegram alert "Nouveau contenu en review".
    // Seuil 5 (anti-spam) : on n'alerte que si pendingCount == multiple de 5.
    if (nextStatus === "needs_review") {
      // Une alerte ratée ne doit rien changer au résultat.
      const pendingCount = await prisma.reviewQueue
        .count({ where: { status: "pending" } })
        .catch(() => 0);
      if (pendingCount > 0 && pendingCount % 5 === 0) {
        void alertNewReview(contentType, pendingCount).catch(() => undefined);
      }
    }
  } catch (err) {
    // Report voulu (chaîne) : le job est déjà `queued`, rien n'a échoué.
    if (err instanceof Error && err.name === "DelayedError") throw err;
    const texteAGarder = (): Record<string, unknown> | undefined =>
      articleChaine && !texteChaineEcrit
        ? (brouillonDepuisSortie(articleChaine, contexteBrouillon ?? {}) as Record<string, unknown>)
        : undefined;
    // Délai dépassé : l'enveloppe a déjà écrit `failed` et le journal. Ne rien réécrire : une
    // relance réutilise le même job et ne doit pas être écrasée par ce travail abandonné.
    if (messageDelaiDepasse(contentGenJobId)) {
      // La dépense de cette exécution compte quand même (le drapeau interne évite tout double compte).
      await compterDepenseArret().catch(() => undefined);
      if (articleChaine) {
        const cout = await coutAEnregistrerPourEchec(contentGenJobId, coutCumuleJobUsd).catch(
          () => undefined,
        );
        await garderArticleChaine(
          contentGenJobId,
          jeton,
          err instanceof Error ? err.message : String(err),
          texteAGarder(),
          cout,
        ).catch(() => undefined);
      }
      throw err;
    }
    // Annulation ou relance pendant l'exécution : cette exécution s'arrête, quelle que soit l'erreur
    // levée (fournisseur, plafond, `JobAnnuleError`). Le `return` clôt l'entrée BullMQ : ni nouvel
    // essai, ni `failed`, ni Sentry. `errorMessage` n'est pas touché (`reprise.ts` s'en sert pour
    // ne pas reprendre une annulation manuelle).
    const etat = await etatExecution(contentGenJobId, jeton);
    if (etat === "relance") {
      // Relance : verrou et réservation ont la même clé (`jobId`), la nouvelle exécution les tient
      // dès qu'elle a commencé ; encore en file, la réservation est rendue ici.
      if (porteur?.derniere?.() !== true) reservationJourPosee = false;
      appelPayantPossible = true;
      return;
    }
    if (etat === "annule") {
      await inscrireCoutJobAnnule(contentGenJobId, jeton);
      await compterDepenseArret().catch(() => undefined);
      if (relacherVerrouMotCle) await relacherVerrouMotCle().catch(() => undefined);
      else if (motCleVerrouille) {
        await releaseKeywordLock(motCleVerrouille, contentGenJobId).catch(() => undefined);
      }
      return;
    }
    // Un `JobAnnuleError` sans annulation constatée (lecture en panne) : l'écriture conditionnelle
    // a refusé, donc le job n'est plus le nôtre — on sort sans alerte.
    if (err instanceof JobAnnuleError) return;
    // Un article de la chaîne existe : quelle que soit l'erreur, il part en relecture avec son
    // texte. Si même cette écriture échoue, l'erreur repart : la file rejoue, et la chaîne répond
    // « déjà traité » sans rien repayer.
    if (articleChaine) {
      const motif = err instanceof Error ? err.message : String(err);
      const cout = await coutAEnregistrerPourEchec(contentGenJobId, coutCumuleJobUsd).catch(
        () => undefined,
      );
      try {
        await garderArticleChaine(contentGenJobId, jeton, motif, texteAGarder(), cout);
      } catch {
        throw err;
      }
      await compterDepenseArret().catch(() => undefined);
      return;
    }
    // Budget de CET article atteint en cours de route (registre, routeur, équipe) : ni `failed` ni
    // `cancelled`, aucune relance BullMQ. Le texte déjà écrit est gardé.
    if (estErreurBudgetArticle(err)) {
      const detail = err instanceof Error ? err.message : String(err);
      if (sortieEcrite !== undefined) {
        await sauvegarderBrouillon(
          prisma,
          contentGenJobId,
          sortieEcrite,
          contexteBrouillon ?? {},
          jeton,
          { ...clesPhotoDuBrouillon(photoBrouillon), ...clesVerificationPayee() },
        );
      }
      await logStep(contentGenJobId, "validation", detail, { issue: "plafond_job" }).catch(
        () => undefined,
      );
      try {
        await mettreEnAttenteBudget(contentGenJobId, jeton, dbJob.inputPayload, {
          detail,
          avecTexte: sortieEcrite !== undefined || aUnTexte(dbJob.outputJsonRaw),
        });
      } catch (e) {
        if (e instanceof JobAnnuleError) return;
        throw e;
      }
      await compterDepenseArret().catch(() => undefined);
      if (relacherVerrouMotCle) await relacherVerrouMotCle().catch(() => undefined);
      return;
    }
    // R3 — plafond du jour ou du mois atteint (Claude, réserve Qualiopi, plafond mensuel d'un
    // fournisseur) : JAMAIS un échec définitif. Le brouillon déjà payé est sauvé, le job repasse
    // `queued` et est reporté (sans limite, étalé, avec alerte) : ni l'argent dépensé n'est perdu,
    // ni l'article ne reste en `needs_review` ou `failed` pour toujours.
    const motifBudget = motifReportBudget(err);
    if (motifBudget !== null) {
      const message = err instanceof Error ? err.message : String(err);
      // Refus Claude au mois : bannière de la console. Le plafond d'un fournisseur a déjà la sienne.
      if (motifBudget === "plafond_mois" && !(err instanceof PlafondMensuelError)) {
        await signalerBudget({ budget: "blog_mois", niveau: "bloque" }).catch(() => undefined);
      }
      if (sortieEcrite !== undefined) {
        await sauvegarderBrouillon(
          prisma,
          contentGenJobId,
          sortieEcrite,
          contexteBrouillon ?? {},
          jeton,
          { ...clesPhotoDuBrouillon(photoBrouillon), ...clesVerificationPayee() },
        );
      }
      await logStep(contentGenJobId, "validation", `${message} — report, brouillon conservé`, {
        issue: motifBudget,
      }).catch(() => undefined);
      // Dépense de cette exécution comptée avant le report (une seule fois : drapeau interne).
      await compterDepenseArret().catch(() => undefined);
      await reporterBorne(job, {
        contentGenJobId,
        contentType,
        campaignId: dbJob.campaignId,
        motif: motifBudget,
        jeton,
        ...(relacherVerrouMotCle ? { apresArret: relacherVerrouMotCle } : {}),
      });
      await inscrireCoutJobAnnule(contentGenJobId, jeton);
      return;
    }
    // F135 — correction ciblée impossible : l'ancien texte reste intact (sans le retour du juge), la
    // fiche revient à la relecture, aucune relance BullMQ (donc aucun second paiement).
    if (err instanceof CorrectionImpossibleError) {
      await logStepError(contentGenJobId, "error", err.message, { error_name: err.name });
      const coutCorrectionUsd = await coutAEnregistrerPourEchec(contentGenJobId, coutCumuleJobUsd);
      const sortieAvant = dbJob.outputJsonRaw;
      const { judgeIssues: _retire, ...ancienTexte } =
        sortieAvant !== null && typeof sortieAvant === "object" && !Array.isArray(sortieAvant)
          ? (sortieAvant as Record<string, unknown>)
          : {};
      void _retire;
      try {
        await ecrireSiProprietaire(contentGenJobId, jeton, {
          status: "needs_review",
          errorMessage: err.message.slice(0, 1000),
          completedAt: new Date(),
          ...(coutCorrectionUsd !== undefined ? { costUsd: coutCorrectionUsd } : {}),
          outputJsonRaw: ancienTexte,
        });
      } catch (e) {
        if (e instanceof JobAnnuleError) return;
        throw e;
      }
      await rendreFicheALaRelecture(contentGenJobId).catch(() => undefined);
      await compterDepenseArret().catch(() => undefined);
      return;
    }
    const errMsg = err instanceof Error ? err.message : String(err);
    await logStepError(contentGenJobId, "error", errMsg, {
      error_name: err instanceof Error ? err.name : "Unknown",
    });
    // Appels déjà payés avant l'échec : le coût du registre est inscrit sur le job (sinon la
    // console affiche « Coût : — » alors que de l'argent est parti).
    const coutEchecUsd = await coutAEnregistrerPourEchec(contentGenJobId, coutCumuleJobUsd);
    try {
      await ecrireSiProprietaire(contentGenJobId, jeton, {
        status: "failed",
        errorMessage: errMsg,
        completedAt: new Date(),
        ...(coutEchecUsd !== undefined ? { costUsd: coutEchecUsd } : {}),
      });
    } catch (e) {
      // Annulé ou relancé entre la lecture d'état et l'écriture : on sort sans alerte et sans
      // toucher à la fiche de relecture.
      if (e instanceof JobAnnuleError) return;
      throw e;
    }
    // Régénération demandée par un humain qui échoue : la fiche ne reste pas bloquée en needs_edits.
    // Seulement si l'écriture d'échec a réussi (le job est bien le nôtre).
    await rendreFicheALaRelecture(contentGenJobId).catch(() => undefined);
    // Réécriture échouée : la dépense de cette exécution compte pour le plafond mensuel, comme
    // pour une annulation (une seule fois).
    await compterDepenseArret().catch(() => undefined);
    // P1-17 — alerte batch fail : si 5 jobs failed consécutifs sur même type
    // (5 dernières heures), trigger Telegram pour pause manuelle Will.
    try {
      const fiveHoursAgo = new Date(Date.now() - 5 * 60 * 60 * 1000);
      const recentFails = await prisma.contentGenJob.count({
        where: {
          contentType,
          status: "failed",
          completedAt: { gte: fiveHoursAgo },
        },
      });
      if (recentFails >= 5 && recentFails % 5 === 0) {
        void alertBatchFail(contentType, dbJob.campaignId, recentFails).catch(() => undefined);
      }
    } catch {
      // best-effort
    }
    // Chemin Claude (interrupteur allumé + type blog) : un refus de la porte ou une
    // erreur Anthropic n'est jamais rejoué par BullMQ (attempts > 1) : échec définitif.
    // Le comportement OpenAI (autres fournisseurs, interrupteur éteint) ne change pas.
    // Erreur transitoire de l'équipe avant écriture : BullMQ réessaie (rien d'écrit, rien de payé deux fois).
    if (err instanceof ErreurEquipeTransitoire) throw err;
    const convertie =
      erreurNonRelancableCheminClaude(err, contentType) ?? erreurNonRelancableOpenAI(err);
    if (convertie) throw convertie;
    throw err;
  } finally {
    // Garde de plafond du routeur (équipe éditoriale) : jamais laissée en place après le job.
    cleanupPlafondJob?.();
    // Délai dépassé puis relance : verrou, réservation et place ont la même clé (`jobId`), la
    // nouvelle exécution les tient. Encore en file, elle n'a rien réservé : la réservation du jour
    // de cette exécution est rendue.
    if (
      signalDuJob(contentGenJobId)?.aborted &&
      (await etatExecution(contentGenJobId, jeton)) === "relance"
    ) {
      // Lu APRÈS l'attente, juste avant la libération : une relance commencée entre-temps compte.
      if (porteur?.derniere?.() !== true) reservationJourPosee = false;
      appelPayantPossible = true;
    }
    // R6 — réservation du jour relâchée : la dépense réelle est désormais au registre.
    if (reservationJourPosee) await portReservation.liberer(contentGenJobId).catch(() => undefined);
    // Arrêté avant tout appel payant (annulation, doublon, erreur) : la place d'article est rendue.
    if (!appelPayantPossible) await placeArticle.rendre();
  }
}

let workerInstance: Worker<ContentGenJobPayload> | null = null;

/**
 * Démarre le worker BullMQ (V1 concurrency 5 hardcoded — V2 DB-managed).
 * À appeler depuis `src/server/queue/index.ts` au démarrage de l'app.
 */
export function startContentGenWorker(): Worker<ContentGenJobPayload> {
  if (workerInstance) return workerInstance;
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) {
    throw new Error("REDIS_URL not set — content-gen-worker cannot start");
  }
  workerInstance = new Worker<ContentGenJobPayload>(
    QUEUE_NAME,
    (job, token) => processJob(job, token),
    {
      connection: { url: redisUrl },
      concurrency: 5,
      limiter: { max: 10, duration: 60_000 }, // 10/min — alignée OpenAI tier 5
      // Lock BullMQ étendu à 2min pour éviter stall sur jobs LLM long (génération
      // peut prendre 30-90s selon provider). Défaut BullMQ = 30s insuffisant.
      lockDuration: 120_000,
      // P2-23 audit indexation 2026-05-18 — bornage retention Redis :
      // garde 1000 jobs completed + 5000 jobs failed max (BullMQ purge auto).
      // Évite saturation Redis long-terme sur high-volume workers.
      removeOnComplete: { count: 1000 },
      removeOnFail: { count: 5000 },
    },
  );
  workerInstance.on("failed", (job, err) => {
    console.error(`[content-gen-worker] job ${job?.id} failed:`, err);
    void enregistrerEchecStalled(job, err);
    // Relecture d'un dépôt épuisée : l'article part en relecture humaine, jamais caché en `running_qa`.
    if (
      job?.name === NOM_TACHE_RELECTURE &&
      job.attemptsMade >= (job.opts.attempts ?? 1) &&
      typeof job.data?.contentGenJobId === "string"
    ) {
      void replierEnRelectureHumaine(job.data.contentGenJobId, "chaine_echec").catch(
        () => undefined,
      );
    }
    // Sprint S+4-C (audit content-gen deep 2026-05-18 P1-7) — Sentry capture
    // additif. Kill-switch est volontairement skip (équivalent business pause,
    // pas un bug). KbNotReady déjà Telegram-alerted via alertKbNotReady — on
    // capture quand même côté Sentry pour suivi groupé (fréquence vs cause).
    const errMsg = err instanceof Error ? err.message : String(err);
    const errName = err instanceof Error ? err.name : "Error";
    if (
      errName !== "KillSwitchActiveError" &&
      errMsg !== "Kill switch content-gen actif — job requeue"
    ) {
      captureWorkerError("gen", QUEUE_NAME, job, err);
    }
  });
  // Journal seul : l'échec définitif éventuel arrive par `failed` (`enregistrerEchecStalled`).
  workerInstance.on("stalled", (jobId) => {
    console.warn(`[content-gen-worker] job ${jobId} calé (stalled), repris par la file`);
  });
  workerInstance.on("completed", (job) => {
    console.log(`[content-gen-worker] job ${job.id} completed`);
  });
  return workerInstance;
}

export async function stopContentGenWorker(): Promise<void> {
  if (workerInstance) {
    await workerInstance.close();
    workerInstance = null;
  }
}
