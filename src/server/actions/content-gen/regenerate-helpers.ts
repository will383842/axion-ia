/**
 * Helpers PURS de la régénération en place (séparés de regenerate.ts qui est
 * `"use server"` — lequel n'autorise que des exports async). Testables sans DB.
 */

import crypto from "node:crypto";
import type {
  CompanySize,
  ContentType,
  Locale,
  OrganisationType,
  ProviderKey,
  SearchIntent,
  ServiceSector,
} from "../../../../prisma/generated/client";
import { motCleDuJob } from "@/server/content-gen/queue/mot-cle-du-job";
import { contexteDuBrouillon } from "@/server/content-gen/queue/contexte-brouillon";

// Types à générateur direct (aligné sur enqueueDirectGen / generators/index.ts).
// `landing_ville` exclu (CLI-only, hors REGISTRY) → pas régénérable par cette voie.
export const REGENERABLE_CONTENT_TYPES: ReadonlySet<string> = new Set<ContentType>([
  "blog_article",
  "blog_from_rss",
  "blog_from_keywords",
  "blog_from_title",
  "comparison",
  "guide_pilier",
  "qa_derived",
  "faq_standalone",
  "barometer_insight",
]);

// Statuts NON terminaux : si un job de refresh dans un de ces états cible déjà
// l'article, on ne ré-enqueue pas (anti-doublon en vol).
// ⚠️ Ces libellés DOIVENT correspondre exactement à l'enum Prisma
// `ContentGenJobStatus` (schema.prisma). Ils étaient castés `as never` dans les
// requêtes → aucune validation TS ; deux valeurs étaient fausses
// (`generating_images` au lieu de `generating_image`, `fact_checking` inexistant
// → `running_qa`), ce qui faisait échouer TOUTE régénération avec
// « Invalid value for argument `in`. Expected ContentGenJobStatus » (audit blog
// 2026-07-03). Liste = tous les statuts NON terminaux (terminaux exclus :
// published, failed, cancelled, quarantined_critical, quarantined_factcheck).
export const NON_TERMINAL_STATUSES = [
  "queued",
  "running",
  "generating_text",
  "generating_image",
  "running_qa",
  "quality_improving",
  "needs_review",
  "approved",
  "publishing",
] as const;

/** Shape minimal du job source nécessaire pour reconstruire un job de refresh. */
export interface RegenSourceJob {
  readonly contentType: ContentType;
  readonly targetSearchIntent: SearchIntent;
  readonly targetLocale: Locale;
  readonly anchorVilleSlug: string | null;
  readonly anchorRegionSlug: string | null;
  readonly anchorDepartementCode: string | null;
  readonly templateId: string | null;
  readonly serviceSector: ServiceSector | null;
  readonly campaignId: string | null;
  readonly primaryProvider: ProviderKey;
  readonly fallbackProvider: ProviderKey;
  /** F132 — audience du job source, recopiée sur le job de refresh. */
  readonly targetAudienceSize?: CompanySize | null;
  readonly targetAudienceOrganisation?: OrganisationType | null;
  readonly inputPayload: unknown;
  /** Sortie brute du job source : porte le mot-clé résolu par le worker (campagnes). */
  readonly outputJsonRaw?: unknown;
}

/**
 * Construit (PUR) le `data` de création du ContentGenJob de refresh + sa clé
 * d'idempotence. `slotMs` est injecté pour testabilité (slot de 60s).
 */
export function buildRegenerationJobData(params: {
  articleId: string;
  preservedSlug: string | null;
  sourceJob: RegenSourceJob;
  createdBy: string;
  slotMs: number;
}): {
  idempotencyKey: string;
  inputPayload: Record<string, unknown>;
  data: Record<string, unknown>;
} {
  const { articleId, preservedSlug, sourceJob, createdBy, slotMs } = params;

  // Idempotence : un seul refresh par article par fenêtre de 60s (anti double-clic).
  const slot = Math.floor(slotMs / 60_000);
  const idempotencyKey = crypto
    .createHash("sha256")
    .update(["refresh", articleId, slot].join("::"))
    .digest("hex")
    .slice(0, 32);

  const basePayload =
    sourceJob.inputPayload &&
    typeof sourceJob.inputPayload === "object" &&
    !Array.isArray(sourceJob.inputPayload)
      ? { ...(sourceJob.inputPayload as Record<string, unknown>) }
      : {};
  const inputPayload: Record<string, unknown> = {
    ...basePayload,
    // Marqueur consommé par content-publish-worker → UPDATE en place.
    refreshArticleId: articleId,
    refreshOfSlug: preservedSlug ?? null,
  };

  const data: Record<string, unknown> = {
    idempotencyKey,
    contentType: sourceJob.contentType,
    status: "queued",
    priority: 4, // refresh : sous la gen user (3), au-dessus des campagnes (5)
    ...(sourceJob.templateId ? { templateId: sourceJob.templateId } : {}),
    ...(sourceJob.serviceSector ? { serviceSector: sourceJob.serviceSector } : {}),
    ...(sourceJob.campaignId ? { campaignId: sourceJob.campaignId } : {}),
    ...(sourceJob.anchorVilleSlug ? { anchorVilleSlug: sourceJob.anchorVilleSlug } : {}),
    ...(sourceJob.anchorRegionSlug ? { anchorRegionSlug: sourceJob.anchorRegionSlug } : {}),
    ...(sourceJob.anchorDepartementCode
      ? { anchorDepartementCode: sourceJob.anchorDepartementCode }
      : {}),
    ...(sourceJob.targetAudienceSize ? { targetAudienceSize: sourceJob.targetAudienceSize } : {}),
    ...(sourceJob.targetAudienceOrganisation
      ? { targetAudienceOrganisation: sourceJob.targetAudienceOrganisation }
      : {}),
    inputPayload,
    targetLocale: sourceJob.targetLocale,
    targetSearchIntent: sourceJob.targetSearchIntent,
    primaryProvider: sourceJob.primaryProvider,
    fallbackProvider: sourceJob.fallbackProvider,
    createdBy,
  };

  return { idempotencyKey, inputPayload, data };
}

/**
 * Option B (2026-06-25) — dérive un `RegenSourceJob` depuis l'ARTICLE quand le job
 * source a été purgé (`content_gen_job` supprimé après complétion → 0 article
 * régénérable autrement). Rend TOUT article régénérable, jobs purgés inclus.
 *
 * Dérivation volontairement conservatrice (l'article ne stocke ni le mot-clé, ni
 * les anchors, ni le secteur — seulement search_intent + titre) :
 * - contentType = `blog_from_keywords` : fallback universel qui ne requiert QUE
 *   `primaryKeyword` (les autres types ont des dépendances : RSS source, etc.).
 * - primaryKeyword = « lead » du titre (partie avant « : » / « – » / « | »),
 *   CONDENSÉ (« Intelligence Artificielle » → « IA ») pour rester un mot-clé SEO
 *   court et compatible avec les gates metaTitle/H1 (un mot-clé de 40+ car. ne
 *   tient pas dans un metaTitle de 50-60 car. → boucle qualité bloquée).
 * - intent = celui de l'article (défaut informational) ; locale fr ; providers défaut.
 *
 * Les anchors/secteur d'origine sont perdus → acceptable : le but est de
 * RE-GÉNÉRER un contenu de qualité (grounding KB + prompts durcis) sur le même
 * sujet, en PRÉSERVANT le slug (URL stable). Si le job source existe encore, on
 * l'utilise (params exacts) — ce fallback ne sert qu'aux jobs disparus.
 */
export function deriveSourceJobFromArticle(article: {
  searchIntent: SearchIntent | null;
  title: string | null;
}): RegenSourceJob {
  const rawTitle = (article.title ?? "").trim();
  const lead = rawTitle.split(/\s[:–—|-]\s/)[0]?.trim() ?? rawTitle;
  // Condense « Intelligence Artificielle » → « IA » : mot-clé SEO court qui tient
  // dans un metaTitle 50-60 car. (sinon les gates metaTitle/H1 échouent à chaque
  // passe et la boucle qualité n'atteint jamais l'enforcement de longueur).
  const condensed = lead
    .replace(/intelligence artificielle/gi, "IA")
    .replace(/\s+/g, " ")
    .trim();
  const primaryKeyword = condensed.length >= 3 ? condensed : rawTitle || "IA entreprise";
  return {
    contentType: "blog_from_keywords",
    targetSearchIntent: article.searchIntent ?? "informational",
    targetLocale: "fr",
    anchorVilleSlug: null,
    anchorRegionSlug: null,
    anchorDepartementCode: null,
    templateId: null,
    serviceSector: null,
    campaignId: null,
    primaryProvider: "anthropic",
    fallbackProvider: "openai",
    inputPayload: { primaryKeyword },
  };
}

/** Message lisible à l'écran quand l'article n'a aucun sujet à reprendre. */
export const MESSAGE_REGENERATION_SANS_SUJET =
  "Régénération impossible : le sujet de cet article est introuvable (ni mot-clé, ni titre français). Rien n'a été lancé, aucune dépense.";

/** Types dont le worker ne choisit jamais de mot-clé : la règle du sujet ne les concerne pas. */
const TYPES_SANS_MOT_CLE: ReadonlySet<string> = new Set(["blog_from_rss"]);

function texteNonVide(v: unknown): string | null {
  return typeof v === "string" && v.trim().length > 0 ? v.trim() : null;
}

/**
 * Sujet d'une régénération (PUR). Un job de campagne n'a pas de `primaryKeyword` : le worker le
 * choisit plus tard ; il reste dans la sortie (voir `motCleDuJob`). Sans lui, le job de refresh
 * tirerait un NOUVEAU mot-clé et changerait le sujet sous la même URL.
 * Ordre : mot-clé du payload, mot-clé de la sortie du job source, mot-clé résolu rangé dans le
 * brouillon (`contexteGeneration.resolvedKeyword`, F132), titre français de l'article.
 */
export function sujetDeRegeneration(params: {
  contentType: string;
  inputPayload: unknown;
  outputJsonRaw: unknown;
  titreFr: string | null;
}):
  | { readonly ok: true; readonly primaryKeyword: string | null }
  | { readonly ok: false; readonly skippedReason: string; readonly message: string } {
  if (TYPES_SANS_MOT_CLE.has(params.contentType)) return { ok: true, primaryKeyword: null };
  const payload =
    params.inputPayload &&
    typeof params.inputPayload === "object" &&
    !Array.isArray(params.inputPayload)
      ? (params.inputPayload as Record<string, unknown>)
      : {};
  const duPayload = texteNonVide(payload["primaryKeyword"]);
  if (duPayload) return { ok: true, primaryKeyword: duPayload };
  const sortie =
    params.outputJsonRaw &&
    typeof params.outputJsonRaw === "object" &&
    !Array.isArray(params.outputJsonRaw)
      ? (params.outputJsonRaw as Record<string, unknown>)
      : null;
  const resolu = texteNonVide(motCleDuJob(params.contentType, payload, sortie));
  if (resolu) return { ok: true, primaryKeyword: resolu };
  const duBrouillon = texteNonVide(contexteDuBrouillon(sortie).resolvedKeyword);
  if (duBrouillon) return { ok: true, primaryKeyword: duBrouillon };
  const titre = texteNonVide(params.titreFr);
  if (titre) return { ok: true, primaryKeyword: titre };
  return {
    ok: false,
    skippedReason: "sujet_introuvable",
    message: MESSAGE_REGENERATION_SANS_SUJET,
  };
}
