/**
 * Content Generator — Policies (admin /settings/policies, /settings/batches,
 * /settings/llms-txt, /settings/quality-loop, /settings/qa-policies,
 * /settings/search-intent-distribution).
 *
 * Stockage : `ContentGenConfig` table (key/value Json). § 12.5 master prompt.
 * Tous les défauts sont définis ici pour rester centralisés — modifiables admin
 * sans déploiement code.
 */

"use server";

import { QUALITY_LOOP_DEFAUTS } from "@/server/content-gen/quality/reglages-boucle-defauts";
import { ACTUALITES_MAX_PAR_SEMAINE_DEFAUT } from "@/server/content-gen/rss/utilite-dirigeant";
import * as Sentry from "@sentry/nextjs";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ContentType } from "../../../../prisma/generated/client";
import { requireAdmin } from "./_auth";
import {
  MESSAGE_VALEURS_INVALIDES,
  messageReglage,
  refusEditeur,
  type ResultatAction,
} from "./_roles";
import { readContentGenConfig, writeContentGenConfig } from "./_settings";
import {
  BORNES,
  BUDGET_JOUR_USD_DEFAUT,
  CLE_BUDGET_JOUR_USD,
  CLE_PLAFOND_GENERATION,
  CLE_PLAFOND_PUBLICATION,
  GENERATION_JOUR_DEFAUT,
  appliqueBudget,
  appliqueGeneration,
  appliquePublication,
  nombrePositif,
} from "../../content-gen/plafonds-console";
import { BORNES_ARTICLES_SOUS_RELECTURE } from "../../content-gen/quality/relecture-obligatoire";
import { CLE_PLAFOND_SECURITE } from "../../content-gen/porte-qualite/plafond-securite";
import { CONTENT_TYPES_ALL } from "./policies-constants";
import {
  resolveIntentDistribution,
  toPourcentages,
} from "../../content-gen/intent-distribution-schema";

// Sprint Final P1-3 — Zod runtime validation des inputs Server Actions.
// Schemas structurels — règles métier (somme=100, target_must_be_higher) restent
// en code applicatif après parse() pour messages d'erreur stables.
const ContentTypeKeySchema = z.enum([
  "landing_ville",
  "blog_article",
  "blog_from_rss",
  "blog_from_keywords",
  "blog_from_title",
  "comparison",
  "guide_pilier",
  "qa_derived",
  "faq_standalone",
]);
const BatchSettingsSchema = z
  .object({
    workersConcurrency: z.number().int().min(1).max(20),
    retryMaxAttempts: z.number().int().min(0).max(10),
    retryBackoffMs: z.number().int().min(0).max(3_600_000),
    dailyTargetByType: z.record(ContentTypeKeySchema, z.number().min(0).max(100)),
    antiBurstEnabled: z.boolean(),
  })
  .strict();
const MaxPublishPerDaySchema = z.number().int().min(1).max(1000);
const ContentPoliciesSchema = z
  .object({
    // `skipVilleIfCopyExists` retiré (2026-07-18) : le réglage n'a JAMAIS été lu
    // par aucun worker — case morte en UI depuis sa création. La dédup réelle est
    // assurée par le dedup sémantique + topic-fingerprint du content-gen-worker.
    // Une clé résiduelle en DB est inoffensive (readContentGenConfig ne valide pas).
    rssAutoPublishMinScore: z.number().min(0).max(100),
    plagiarismJaccardInternal: z.number().min(0).max(1),
    plagiarismJaccardRss: z.number().min(0).max(1),
    tier3RetentionDays: z.number().int().min(1).max(730),
    // 2026-06-14 — Full auto-publish (tous types, sans relecture) + promotion
    // tier-1 directe. Exposés dans la console pour piloter/réversibiliser.
    factoryAutoPublishAllBlogTypes: z.boolean(),
    factoryAutoPromoteTier1MinScore: z.number().int().min(0).max(100),
    // 2026-06-14 — Cap journalier de news RSS (0-200). Le worker content-rss-fetch
    // n'enqueue plus au-delà de ce nombre de blog_from_rss par jour (UTC).
    rssMaxPerDay: z.number().int().min(0).max(200),
    // R1 (2026-12-19) — actualités par semaine (7 jours glissants), 0 à 7, défaut 2. 0 = pause.
    rssMaxPerWeek: z.number().int().min(0).max(7),
    // Fenêtre de fraîcheur (jours) : une news datée plus vieille est abandonnée
    // (jamais générée en news périmée). Sélection = la plus récente d'abord.
    rssMaxAgeDays: z.number().int().min(1).max(30),
    // 2026-07-01 — Interrupteur DÉDIÉ « publier automatiquement les news en
    // Actualités (Google News) ». Indépendant du full-auto global : gate propre
    // aux `blog_from_rss`. true = news auto-publiées tier_1 dès score ≥
    // rssAutoPublishMinScore ; false = news → review queue (modération humaine).
    newsAutoPublish: z.boolean(),
    // C2 (2026-11) — autorisation de publier SANS relecture (retour arrière). Optionnelle :
    // absent = non autorisé. Les deux interrupteurs ci-dessus n'agissent que si elle vaut true.
    publicationSansRelectureAutorisee: z.boolean().optional(),
    // C44 lot 2 (R7) : publication automatique des articles du blog. Absent = éteinte.
    publicationAutoBlog: z.boolean().optional(),
    // Titres 2027 de la nouvelle chaîne sans relecture : absent = éteint.
    publicationAutoChaine: z.boolean().optional(),
    // « Articles par jour sous relecture » : absent = 3. N'agit que sous relecture obligatoire.
    articlesMaxJourSousRelecture: z
      .number()
      .int()
      .min(BORNES_ARTICLES_SOUS_RELECTURE.min)
      .max(BORNES_ARTICLES_SOUS_RELECTURE.max)
      .optional(),
  })
  .strict();
const LlmsTxtSchema = z.string().max(50_000);
const QualityLoopSettingsSchema = z
  .object({
    enabled: z.boolean(),
    minScoreThreshold: z.number().min(0).max(100),
    targetScore: z.number().min(0).max(100),
    maxAttemptsAuto: z.number().int().min(0).max(5),
    monthlyBudgetCapUsd: z.number().min(0).max(5000),
  })
  .strict();
const QaPoliciesSchema = z
  .object({
    autoCreatePages: z.boolean(),
    minWordsPerAnswer: z.number().int().min(10).max(500),
    promoteTier1MinCtr: z.number().min(0).max(20),
  })
  .strict();
const SearchIntentDistributionSchema = z
  .object({
    informational: z.number().min(0).max(100),
    commercial: z.number().min(0).max(100),
    local: z.number().min(0).max(100),
    transactional: z.number().min(0).max(100),
    navigational: z.number().min(0).max(100),
  })
  .strict();

// ────────────────────────────────────────────────────────────────────
// /settings/batches
// ────────────────────────────────────────────────────────────────────

// `CONTENT_TYPES_ALL` déplacée dans `./policies-constants.ts` car Next.js 16+
// interdit l'export de symboles non-async dans "use server".

/** Target/jour par type (Sprint 7 V2). 0 = type désactivé en mode V2. */
export type DailyTargetByType = Partial<Record<ContentType, number>>;

export interface BatchSettings {
  readonly workersConcurrency: number;
  readonly retryMaxAttempts: number;
  readonly retryBackoffMs: number;
  /** Sprint 7 V2 : cibles/jour par type (override per-campaign dailyArticles). */
  readonly dailyTargetByType: DailyTargetByType;
  /** Sprint 7 V2 : étalement uniforme sur 24h (vs burst d'un coup). */
  readonly antiBurstEnabled: boolean;
}

const BATCH_DEFAULTS: BatchSettings = {
  workersConcurrency: 3,
  retryMaxAttempts: 3,
  retryBackoffMs: 30_000,
  dailyTargetByType: {},
  antiBurstEnabled: true,
};

export async function getBatchSettings(): Promise<BatchSettings> {
  // Fix 2026-08-15 (audit e2e, E5) — "use server" fait de chaque export un
  // endpoint POST public : lectures gardées comme les mutations. Les workers
  // BullMQ ne passent PAS par ici (ils lisent `readContentGenConfig` en direct).
  await requireAdmin();
  const raw = await readContentGenConfig<Partial<BatchSettings>>("batches", BATCH_DEFAULTS);
  return {
    workersConcurrency: raw.workersConcurrency ?? BATCH_DEFAULTS.workersConcurrency,
    retryMaxAttempts: raw.retryMaxAttempts ?? BATCH_DEFAULTS.retryMaxAttempts,
    retryBackoffMs: raw.retryBackoffMs ?? BATCH_DEFAULTS.retryBackoffMs,
    dailyTargetByType: raw.dailyTargetByType ?? BATCH_DEFAULTS.dailyTargetByType,
    antiBurstEnabled: raw.antiBurstEnabled ?? BATCH_DEFAULTS.antiBurstEnabled,
  };
}

export async function updateBatchSettings(input: BatchSettings): Promise<ResultatAction> {
  const session = await requireAdmin();
  const refus = refusEditeur(session.role);
  if (refus) return refus;
  if (!BatchSettingsSchema.safeParse(input).success)
    return { ok: false, message: MESSAGE_VALEURS_INVALIDES };
  try {
    if (input.workersConcurrency < 1 || input.workersConcurrency > 20)
      throw new Error("concurrency_range");
    if (input.retryMaxAttempts < 0 || input.retryMaxAttempts > 10) throw new Error("retry_range");

    // Sprint 7 V2 : validation per-type targets
    let totalByType = 0;
    for (const [type, target] of Object.entries(input.dailyTargetByType)) {
      if (!CONTENT_TYPES_ALL.includes(type as ContentType)) throw new Error("type_unknown");
      if (typeof target !== "number" || target < 0 || target > 100) throw new Error("target_range");
      totalByType += target;
    }
    if (totalByType > 500) throw new Error("total_per_type_too_high");

    await writeContentGenConfig("batches", input, session.userId, "Réglages batches & workers");
    revalidatePath(`/fr/${process.env.ADMIN_URL_PREFIX ?? "admin"}/content-gen/settings/batches`);
    return { ok: true };
  } catch (e) {
    Sentry.captureException(e, { tags: { area: "content-gen", action: "updateBatchSettings" } });
    const message = messageReglage(e);
    if (message) return { ok: false, message };
    throw e;
  }
}

// ────────────────────────────────────────────────────────────────────
// MAX_PUBLISH_PER_DAY — cap global publications/jour (D-P5-5 Sprint P5)
// ────────────────────────────────────────────────────────────────────

export async function getMaxPublishPerDay(): Promise<number> {
  // Fix 2026-08-15 (audit e2e, E5) — endpoint POST public sans garde sinon.
  await requireAdmin();
  return readContentGenConfig<number>("MAX_PUBLISH_PER_DAY", 30);
}

export async function updateMaxPublishPerDay(value: number): Promise<ResultatAction> {
  const session = await requireAdmin();
  const refus = refusEditeur(session.role);
  if (refus) return refus;
  // Sprint Final P1-3 — Zod runtime validation.
  if (!MaxPublishPerDaySchema.safeParse(value).success)
    return { ok: false, message: MESSAGE_VALEURS_INVALIDES };
  try {
    if (!Number.isInteger(value) || value < 1 || value > 1000) {
      throw new Error("max_publish_range");
    }
    await writeContentGenConfig(
      "MAX_PUBLISH_PER_DAY",
      value,
      session.userId,
      `Cap articles/jour mis à jour : ${value}`,
    );
    revalidatePath(`/fr/${process.env.ADMIN_URL_PREFIX ?? "admin"}/content-gen/settings/batches`);
    return { ok: true };
  } catch (e) {
    Sentry.captureException(e, { tags: { area: "content-gen", action: "updateMaxPublishPerDay" } });
    const message = messageReglage(e);
    if (message) return { ok: false, message };
    throw e;
  }
}

// ────────────────────────────────────────────────────────────────────
// Volume et budget du jour (écran /settings/policies) — sans variable d'environnement
// ────────────────────────────────────────────────────────────────────

export interface LigneVolumeBudget {
  /** Valeur saisie en console ; `null` = rien de saisi (repli habituel). */
  readonly saisie: number | null;
  /** Valeur réellement appliquée ; `null` = montée en charge automatique (publication). */
  readonly appliquee: number | null;
  /** Qui bride, en français. */
  readonly brideur: string;
}

export interface VolumeBudget {
  readonly generation: LigneVolumeBudget;
  readonly publication: LigneVolumeBudget;
  readonly budgetUsd: LigneVolumeBudget;
  readonly valeurDefaut: { readonly generation: number; readonly budgetUsd: number };
}

export async function getVolumeBudget(): Promise<VolumeBudget> {
  await requireAdmin();
  const [gen, pub, bud, porte, politiques] = await Promise.all([
    readContentGenConfig<unknown>(CLE_PLAFOND_GENERATION, null),
    readContentGenConfig<unknown>(CLE_PLAFOND_PUBLICATION, null),
    readContentGenConfig<unknown>(CLE_BUDGET_JOUR_USD, null),
    readContentGenConfig<unknown>(CLE_PLAFOND_SECURITE, null),
    readContentGenConfig<Partial<ContentPolicies>>("policies", {}),
  ]);
  const entrees = {
    genereBase: gen,
    publieBase: pub,
    budgetBase: bud,
    porteBase: porte,
    politiques,
    env: process.env,
  };
  const genSaisie = nombrePositif(
    typeof gen === "object" && gen !== null ? (gen as { maxPerDay?: unknown }).maxPerDay : gen,
  );
  const ligne = (
    saisie: number | null,
    r: { valeur: number | null; brideur: string },
  ): LigneVolumeBudget => ({ saisie, appliquee: r.valeur, brideur: r.brideur });
  return {
    generation: ligne(genSaisie, appliqueGeneration(entrees)),
    publication: ligne(nombrePositif(pub), appliquePublication(entrees)),
    budgetUsd: ligne(nombrePositif(bud), appliqueBudget(entrees)),
    valeurDefaut: { generation: GENERATION_JOUR_DEFAUT, budgetUsd: BUDGET_JOUR_USD_DEFAUT },
  };
}

/** `null` = champ vide (on revient au repli) ; `undefined` = ne pas toucher. */
export interface SaisieVolumeBudget {
  readonly generation: number | null;
  readonly publication: number | null;
  readonly budgetUsd: number | null;
}

const entierBorne = (b: { min: number; max: number }) =>
  z.number().int().min(b.min).max(b.max).nullable();
const SaisieVolumeBudgetSchema = z
  .object({
    generation: entierBorne(BORNES.generation),
    publication: entierBorne(BORNES.publication),
    budgetUsd: z.number().min(BORNES.budgetUsd.min).max(BORNES.budgetUsd.max).nullable(),
  })
  .strict();

export async function updateVolumeBudget(input: SaisieVolumeBudget): Promise<ResultatAction> {
  const session = await requireAdmin();
  const refus = refusEditeur(session.role);
  if (refus) return refus;
  const parse = SaisieVolumeBudgetSchema.safeParse(input);
  if (!parse.success) {
    return {
      ok: false,
      message:
        "Valeurs invalides : articles et publications par jour = entier de 1 à 1000 ; budget = de 1 à 1000 $ ; laissez vide pour revenir au réglage habituel.",
    };
  }
  try {
    const avant = await getVolumeBudget();
    // On n'écrit que ce qui change : rien de saisi = aucune ligne créée, aucun comportement modifié.
    // « Vider » écrit 0, que chaque lecteur traite déjà comme « non réglé ».
    const v = parse.data;
    if ((v.generation ?? null) !== avant.generation.saisie) {
      await writeContentGenConfig(
        CLE_PLAFOND_GENERATION,
        { maxPerDay: v.generation ?? 0 },
        session.userId,
        v.generation === null
          ? "Articles générés par jour : retour au réglage habituel"
          : `Articles générés par jour : ${v.generation}`,
      );
    }
    if ((v.publication ?? null) !== avant.publication.saisie) {
      await writeContentGenConfig(
        CLE_PLAFOND_PUBLICATION,
        v.publication ?? 0,
        session.userId,
        v.publication === null
          ? "Publications par jour : retour au réglage habituel"
          : `Publications par jour : ${v.publication}`,
      );
    }
    if ((v.budgetUsd ?? null) !== avant.budgetUsd.saisie) {
      await writeContentGenConfig(
        CLE_BUDGET_JOUR_USD,
        v.budgetUsd ?? 0,
        session.userId,
        v.budgetUsd === null
          ? "Budget du générateur par jour : retour au réglage habituel"
          : `Budget du générateur par jour : ${v.budgetUsd} $`,
      );
    }
    revalidatePath(`/fr/${process.env.ADMIN_URL_PREFIX ?? "admin"}/content-gen/settings/policies`);
    return { ok: true };
  } catch (e) {
    Sentry.captureException(e, { tags: { area: "content-gen", action: "updateVolumeBudget" } });
    const message = messageReglage(e);
    if (message) return { ok: false, message };
    throw e;
  }
}

// ────────────────────────────────────────────────────────────────────
// /settings/policies — skip-existing, RSS auto-publish, plagiat, retention
// ────────────────────────────────────────────────────────────────────

export interface ContentPolicies {
  readonly rssAutoPublishMinScore: number;
  readonly plagiarismJaccardInternal: number;
  readonly plagiarismJaccardRss: number;
  readonly tier3RetentionDays: number;
  /** Full auto-publish de TOUS les types de contenu, sans relecture humaine. */
  readonly factoryAutoPublishAllBlogTypes: boolean;
  /** Score min pour promotion tier-1 indexable (0 = tout indexable). */
  readonly factoryAutoPromoteTier1MinScore: number;
  /** Cap journalier de news RSS générées (jobs blog_from_rss / jour, UTC). */
  readonly rssMaxPerDay: number;
  /** Actualités RSS max sur 7 jours glissants (0 à 7, défaut 2 ; 0 = pause). Au plus 1 par jour. */
  readonly rssMaxPerWeek: number;
  /** Fenêtre de fraîcheur news RSS (jours) : au-delà, la news est abandonnée. */
  readonly rssMaxAgeDays: number;
  /**
   * Interrupteur dédié « auto-publier les news en Actualités (Google News) ».
   * true → news `blog_from_rss` auto-publiées tier_1 dès score ≥
   * rssAutoPublishMinScore ; false → review queue (modération humaine avant mise
   * en ligne). Indépendant de `factoryAutoPublishAllBlogTypes` (qui ne concerne
   * plus les news).
   */
  readonly newsAutoPublish: boolean;
  /**
   * C2 (2026-11, « arrêter la publication faible ») — retour arrière. Sans `true`, aucun
   * contenu généré ne se publie sans relecture humaine, même si les deux interrupteurs
   * d'auto-publication sont cochés (config enregistrée avant C2). Défaut : false.
   */
  readonly publicationSansRelectureAutorisee?: boolean;
  /** C44 lot 2 (R7) : publication automatique du blog sans relecture ; absent = éteinte, seul `true` l'allume. */
  readonly publicationAutoBlog?: boolean;
  /** Titres 2027 de la nouvelle chaîne, sans réserve, publiés sans relecture ; absent = éteint. */
  readonly publicationAutoChaine?: boolean;
  /** Articles par jour tant que la relecture est obligatoire (1 à 60). Absent = 3. */
  readonly articlesMaxJourSousRelecture?: number;
}

const POLICIES_DEFAULTS: ContentPolicies = {
  rssAutoPublishMinScore: 75,
  plagiarismJaccardInternal: 0.3,
  plagiarismJaccardRss: 0.1,
  tier3RetentionDays: 90,
  // C2 (2026-11, décision Will : qualité avant volume) — plus d'auto-publication par défaut.
  // Les deux interrupteurs passent à faux ; `publicationSansRelectureAutorisee` (absent = faux)
  // couvre aussi les configs déjà enregistrées avec « true ». Retour arrière : console.
  factoryAutoPublishAllBlogTypes: false,
  factoryAutoPromoteTier1MinScore: 0,
  // 2026-06-14 — Cap news RSS/jour + fenêtre fraîcheur (défaut 3 j).
  // 2026-07-04 (Will) — défaut abaissé 20 → 5 : le volume de news RSS/jour visé est
  // 5, pas 20. NB : ce défaut ne s'applique qu'en l'absence de config `policies`
  // persistée ; la valeur effective en prod est celle stockée (réglable dans la page
  // admin « Actualités / News RSS » /content-gen/news, champ « max/jour »).
  rssMaxPerDay: 5,
  rssMaxPerWeek: ACTUALITES_MAX_PAR_SEMAINE_DEFAUT,
  rssMaxAgeDays: 3,
  // 2026-07-01 — Auto-publication des news activée par défaut (aligné sur la
  // stratégie « veille IA → Google News »). Réversible depuis la page Actualités.
  newsAutoPublish: false,
  publicationSansRelectureAutorisee: false,
};

export async function getPolicies(): Promise<ContentPolicies> {
  // Fix 2026-08-15 (audit e2e, E5) — endpoint POST public sans garde sinon.
  await requireAdmin();
  // Fusion avec les défauts : une config `policies` persistée AVANT l'ajout d'un
  // champ (ex. `newsAutoPublish` 2026-07-01) ne le contient pas → sans merge,
  // `cfg.newsAutoPublish` serait `undefined` (case décochée en UI alors que le
  // worker le traite comme ON). Le merge garantit une valeur définie par champ.
  const stored = await readContentGenConfig<Partial<ContentPolicies>>("policies", {});
  return { ...POLICIES_DEFAULTS, ...stored };
}

export async function updatePolicies(input: ContentPolicies): Promise<ResultatAction> {
  const session = await requireAdmin();
  const refus = refusEditeur(session.role);
  if (refus) return refus;
  // Sprint Final P1-3 — Zod runtime validation (structurel) avant checks métier.
  if (!ContentPoliciesSchema.safeParse(input).success)
    return { ok: false, message: MESSAGE_VALEURS_INVALIDES };
  try {
    if (input.rssAutoPublishMinScore < 0 || input.rssAutoPublishMinScore > 100)
      throw new Error("score_range");
    if (input.plagiarismJaccardInternal < 0 || input.plagiarismJaccardInternal > 1)
      throw new Error("plagiat_internal_range");
    if (input.plagiarismJaccardRss < 0 || input.plagiarismJaccardRss > 1)
      throw new Error("plagiat_rss_range");
    if (input.tier3RetentionDays < 1 || input.tier3RetentionDays > 730)
      throw new Error("retention_range");
    await writeContentGenConfig("policies", input, session.userId, "Policies content-gen");
    revalidatePath(`/fr/${process.env.ADMIN_URL_PREFIX ?? "admin"}/content-gen/settings/policies`);
    return { ok: true };
  } catch (e) {
    Sentry.captureException(e, { tags: { area: "content-gen", action: "updatePolicies" } });
    const message = messageReglage(e);
    if (message) return { ok: false, message };
    throw e;
  }
}

// ────────────────────────────────────────────────────────────────────
// /settings/llms-txt
// ────────────────────────────────────────────────────────────────────

const LLMS_TXT_DEFAULT = `# Axion-IA.com, entreprise française de l'IA

> Entreprise française de l'IA, pour les TPE et les PME.
> Auteur principal : Manon (IA disclosed, doctrine éditoriale v2.1).
> Périmètre : audit IA, intervention, implémentation, conseil stratégique.

## Pages canoniques
- /fr — accueil
- /fr/formations — formations IA
- /fr/audit — audit IA opérationnel
- /fr/implementation — implémentation IA
- /fr/methodologie — méthodologie 5 étapes
`;

/**
 * @deprecated Texte jamais servi publiquement ; l'écran est en lecture seule depuis le 04/12/2026.
 * La clé « llms_txt » reste en base (aucune donnée supprimée).
 */
export async function getLlmsTxt(): Promise<string> {
  // Fix 2026-08-15 (audit e2e, E5) — endpoint POST public sans garde sinon.
  // La route publique /llms.txt ne passe pas par ici (vérifié par grep : seuls
  // les écrans admin importent cette action).
  await requireAdmin();
  return readContentGenConfig<string>("llms_txt", LLMS_TXT_DEFAULT);
}

/**
 * @deprecated Texte jamais servi publiquement ; l'écran est en lecture seule depuis le 04/12/2026.
 * Plus aucun appelant : conservée sans suppression de données.
 */
export async function updateLlmsTxt(content: string): Promise<ResultatAction> {
  const session = await requireAdmin();
  const refus = refusEditeur(session.role);
  if (refus) return refus;
  // Sprint Final P1-3 — Zod runtime validation.
  if (!LlmsTxtSchema.safeParse(content).success)
    return { ok: false, message: MESSAGE_VALEURS_INVALIDES };
  if (content.length > 50_000)
    return { ok: false, message: messageReglage(new Error("llms_txt_too_long"))! };
  try {
    await writeContentGenConfig("llms_txt", content, session.userId, "llms.txt édité admin");
    revalidatePath(`/fr/${process.env.ADMIN_URL_PREFIX ?? "admin"}/content-gen/settings/llms-txt`);
    revalidatePath("/llms.txt");
    return { ok: true };
  } catch (e) {
    Sentry.captureException(e, { tags: { area: "content-gen", action: "updateLlmsTxt" } });
    const message = messageReglage(e);
    if (message) return { ok: false, message };
    throw e;
  }
}

// ────────────────────────────────────────────────────────────────────
// /settings/quality-loop
// ────────────────────────────────────────────────────────────────────

export interface QualityLoopSettings {
  readonly enabled: boolean;
  readonly minScoreThreshold: number; // ≤ score → quality_improving
  readonly targetScore: number; // arrête quand atteint
  readonly maxAttemptsAuto: number;
  readonly monthlyBudgetCapUsd: number;
}

// Défauts PARTAGÉS avec le worker de boucle et les actions de relecture (75/85).
const QUALITY_LOOP_DEFAULTS: QualityLoopSettings = QUALITY_LOOP_DEFAUTS;

export async function getQualityLoop(): Promise<QualityLoopSettings> {
  // Fix 2026-08-15 (audit e2e, E5) — endpoint POST public sans garde sinon.
  await requireAdmin();
  return readContentGenConfig<QualityLoopSettings>("quality_loop", QUALITY_LOOP_DEFAULTS);
}

export async function updateQualityLoop(input: QualityLoopSettings): Promise<ResultatAction> {
  const session = await requireAdmin();
  const refus = refusEditeur(session.role);
  if (refus) return refus;
  // Sprint Final P1-3 — Zod runtime validation (structurel) avant checks métier.
  if (!QualityLoopSettingsSchema.safeParse(input).success)
    return { ok: false, message: MESSAGE_VALEURS_INVALIDES };
  try {
    if (input.minScoreThreshold < 0 || input.minScoreThreshold > 100)
      throw new Error("min_score_range");
    if (input.targetScore <= input.minScoreThreshold) throw new Error("target_must_be_higher");
    if (input.maxAttemptsAuto < 0 || input.maxAttemptsAuto > 5)
      throw new Error("max_attempts_range");
    if (input.monthlyBudgetCapUsd < 0 || input.monthlyBudgetCapUsd > 5000)
      throw new Error("budget_range");
    await writeContentGenConfig("quality_loop", input, session.userId, "Boucle qualité v1.7");
    revalidatePath(
      `/fr/${process.env.ADMIN_URL_PREFIX ?? "admin"}/content-gen/settings/quality-loop`,
    );
    return { ok: true };
  } catch (e) {
    Sentry.captureException(e, { tags: { area: "content-gen", action: "updateQualityLoop" } });
    const message = messageReglage(e);
    if (message) return { ok: false, message };
    throw e;
  }
}

// ────────────────────────────────────────────────────────────────────
// /settings/qa-policies — Q/R post-process auto
// ────────────────────────────────────────────────────────────────────

export interface QaPolicies {
  readonly autoCreatePages: boolean;
  readonly minWordsPerAnswer: number;
  readonly promoteTier1MinCtr: number;
}

const QA_DEFAULTS: QaPolicies = {
  autoCreatePages: true,
  minWordsPerAnswer: 40,
  promoteTier1MinCtr: 1.5,
};

export async function getQaPolicies(): Promise<QaPolicies> {
  // Fix 2026-08-15 (audit e2e, E5) — endpoint POST public sans garde sinon.
  await requireAdmin();
  return readContentGenConfig<QaPolicies>("qa_policies", QA_DEFAULTS);
}

export async function updateQaPolicies(input: QaPolicies): Promise<ResultatAction> {
  const session = await requireAdmin();
  const refus = refusEditeur(session.role);
  if (refus) return refus;
  // Sprint Final P1-3 — Zod runtime validation (structurel) avant checks métier.
  if (!QaPoliciesSchema.safeParse(input).success)
    return { ok: false, message: MESSAGE_VALEURS_INVALIDES };
  try {
    if (input.minWordsPerAnswer < 10 || input.minWordsPerAnswer > 500)
      throw new Error("min_words_range");
    if (input.promoteTier1MinCtr < 0 || input.promoteTier1MinCtr > 20) throw new Error("ctr_range");
    await writeContentGenConfig("qa_policies", input, session.userId, "Q/R post-process v1.7");
    revalidatePath(
      `/fr/${process.env.ADMIN_URL_PREFIX ?? "admin"}/content-gen/settings/qa-policies`,
    );
    return { ok: true };
  } catch (e) {
    Sentry.captureException(e, { tags: { area: "content-gen", action: "updateQaPolicies" } });
    const message = messageReglage(e);
    if (message) return { ok: false, message };
    throw e;
  }
}

// ────────────────────────────────────────────────────────────────────
// /settings/search-intent-distribution
// ────────────────────────────────────────────────────────────────────

export interface SearchIntentDistribution {
  readonly informational: number;
  readonly commercial: number;
  readonly local: number;
  readonly transactional: number;
  readonly navigational: number;
}

export async function getSearchIntentDistribution(): Promise<SearchIntentDistribution> {
  // Fix 2026-08-15 (audit e2e, E5) — endpoint POST public sans garde sinon.
  await requireAdmin();
  // 🔴 `readContentGenConfig` fait un `as unknown as T` NON VÉRIFIÉ : les
  // valeurs par défaut ne servent que si la LIGNE EST ABSENTE, jamais si elle
  // est mal formée. Or celle de production porte `commercial_investigation` et
  // des fractions de somme 1, là où cet écran attend `commercial` et des
  // pourcentages de somme 100 — d'où « Somme actuelle : NaN % » et un champ
  // vide, constatés le 2026-08-03. On passe donc par le validateur partagé,
  // qui replie l'alias, puis on ramène à l'échelle de l'écran.
  // ⚠️ Défaut `{}` OBLIGATOIRE — surtout pas la répartition par défaut. Une
  // répartition se lit d'un bloc : fusionner des défauts en pourcentages avec
  // une configuration stockée en fractions donne un hybride absurde (vérifié
  // en production le 2026-08-04 : la part commerciale s'affichait à 97,1 %).
  // Les défauts s'appliquent EN BLOC dans `resolveIntentDistribution`, et
  // seulement si rien d'exploitable n'est stocké.
  const brut = await readContentGenConfig<unknown>("search_intent_distribution", {});
  // `resolve` garantit une somme non nulle : `toPourcentages` ne peut plus
  // renvoyer `{}`, donc plus de « Somme actuelle : NaN % ».
  const pct = toPourcentages(resolveIntentDistribution(brut));
  const lu = (cle: keyof SearchIntentDistribution): number => pct[cle] ?? 0;
  return {
    informational: lu("informational"),
    commercial: lu("commercial"),
    local: lu("local"),
    transactional: lu("transactional"),
    navigational: lu("navigational"),
  };
}

export async function updateSearchIntentDistribution(
  input: SearchIntentDistribution,
): Promise<ResultatAction> {
  const session = await requireAdmin();
  const refus = refusEditeur(session.role);
  if (refus) return refus;
  // Sprint Final P1-3 — Zod runtime validation (structurel) avant check somme=100.
  if (!SearchIntentDistributionSchema.safeParse(input).success)
    return { ok: false, message: MESSAGE_VALEURS_INVALIDES };
  try {
    const sum =
      input.informational +
      input.commercial +
      input.local +
      input.transactional +
      input.navigational;
    if (Math.abs(sum - 100) > 0.5) throw new Error("sum_must_be_100");
    await writeContentGenConfig(
      "search_intent_distribution",
      input,
      session.userId,
      "Distribution intentions de recherche v1.7",
    );
    revalidatePath(
      `/fr/${process.env.ADMIN_URL_PREFIX ?? "admin"}/content-gen/settings/search-intent-distribution`,
    );
    return { ok: true };
  } catch (e) {
    Sentry.captureException(e, {
      tags: { area: "content-gen", action: "updateSearchIntentDistribution" },
    });
    const message = messageReglage(e);
    if (message) return { ok: false, message };
    throw e;
  }
}
