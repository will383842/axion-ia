"use server";

// Observatoire IA 2026 — Server Actions ADMIN (requireAdmin + Sentry).
// Lecture des stats + recalcul du snapshot. (La génération d'articles
// `barometer_insight` est ajoutée avec le générateur — cf. tranche 8.)

import { SOURCE_SCORE_NON_VERIFIEE } from "@/lib/score-ia-pme/constantes";
import * as Sentry from "@sentry/nextjs";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import type { ResultatAction } from "@/server/actions/content-gen/_roles";
import { requireAdmin } from "@/server/actions/content-gen/_auth";
import { enqueueDirectGen } from "@/server/actions/content-gen/enqueue";
import {
  recomputeAndPersistSnapshot,
  readLatestSnapshot,
  countRealResponses,
  type BarometerSnapshotPayload,
} from "@/server/observatoire/snapshot";
import { generateAndPersistAnalysis, readLatestAnalysis } from "@/server/observatoire/analysis";
import { SNAPSHOT_KEY_LATEST } from "@/content/observatoire/study";

export interface BarometerAdminStats {
  readonly totalResponses: number;
  readonly seededResponses: number;
  readonly realResponses: number;
  /** Réponses sans vérification anti-robot, écartées des chiffres et de l'analyse. */
  readonly nonVerifiedResponses: number;
  readonly lastComputedAt: string | null;
  readonly snapshot: BarometerSnapshotPayload | null;
  /** Couverture des breakdowns par segment (nombre de segments publiés par dimension). */
  readonly segmentCounts: { companySize: number; sector: number; region: number };
  /** Nombre de points d'historique (courbes d'évolution). */
  readonly historyCount: number;
  /** Synthèse LLM en cache (null si jamais générée). */
  readonly analysis: {
    generatedAt: string;
    basedOnTotal: number;
    overview: string;
  } | null;
}

/** Stats admin : effectifs réels vs seedés + snapshot + segments + analyse LLM. */
export async function getBarometerStats(): Promise<BarometerAdminStats> {
  await requireAdmin();
  try {
    const [total, seeded, nonVerifiees, snapshotRow, historyCount, analysis] = await Promise.all([
      prisma.barometerResponse.count(),
      prisma.barometerResponse.count({ where: { visitorId: { startsWith: "seed:" } } }),
      prisma.barometerResponse.count({ where: { source: SOURCE_SCORE_NON_VERIFIEE } }),
      prisma.barometerSnapshot.findUnique({ where: { key: SNAPSHOT_KEY_LATEST } }),
      prisma.barometerSnapshotHistory.count(),
      readLatestAnalysis(),
    ]);
    const snapshot = (snapshotRow?.payload as unknown as BarometerSnapshotPayload) ?? null;
    const seg = snapshot?.segments;
    return {
      totalResponses: total,
      seededResponses: seeded,
      realResponses: total - seeded - nonVerifiees,
      nonVerifiedResponses: nonVerifiees,
      lastComputedAt: snapshotRow?.computedAt.toISOString() ?? null,
      snapshot,
      segmentCounts: {
        companySize: seg?.companySize?.length ?? 0,
        sector: seg?.sector?.length ?? 0,
        region: seg?.region?.length ?? 0,
      },
      historyCount,
      analysis: analysis
        ? {
            generatedAt: analysis.generatedAt,
            basedOnTotal: analysis.basedOnTotal,
            overview: analysis.payload.overview,
          }
        : null,
    };
  } catch (e) {
    Sentry.captureException(e, { tags: { area: "observatoire", action: "getBarometerStats" } });
    return {
      totalResponses: 0,
      seededResponses: 0,
      realResponses: 0,
      nonVerifiedResponses: 0,
      lastComputedAt: null,
      snapshot: null,
      segmentCounts: { companySize: 0, sector: 0, region: 0 },
      historyCount: 0,
      analysis: null,
    };
  }
}

export type RecomputeState = { ok: true; total: number } | { ok: false; error: string };

/** Recalcule et persiste `BarometerSnapshot("latest")`, puis revalide les pages. */
export async function recomputeBarometerSnapshot(): Promise<RecomputeState> {
  await requireAdmin();
  try {
    const payload = await recomputeAndPersistSnapshot();
    // Revalide la page publique (FR + EN pré-rendues) et la presse.
    revalidatePath("/fr/observatoire-ia");
    revalidatePath("/en/observatoire-ia");
    revalidatePath("/fr/presse");
    revalidatePath("/en/presse");
    return { ok: true, total: payload.totalResponses };
  } catch (e) {
    Sentry.captureException(e, {
      tags: { area: "observatoire", action: "recomputeBarometerSnapshot" },
    });
    return { ok: false, error: "Le recalcul a échoué." };
  }
}

/** Wrapper compatible `<form action>` (ignore le FormData). */
export async function recomputeBarometerSnapshotForm(_formData: FormData): Promise<void> {
  await recomputeBarometerSnapshot();
}

export type RegenerateAnalysisState =
  { ok: true; regenerated: boolean } | { ok: false; error: string };

/** (Re)génère la synthèse LLM (force) + revalide les pages publiques. */
export async function regenerateBarometerAnalysis(): Promise<RegenerateAnalysisState> {
  await requireAdmin();
  try {
    const res = await generateAndPersistAnalysis({ force: true });
    if (!res.ok) {
      return {
        ok: false,
        error:
          res.reason === "no-real-responses"
            ? "Aucune réponse réelle — analyse impossible."
            : `Échec de génération (${res.reason}).`,
      };
    }
    revalidatePath("/fr/observatoire-ia");
    revalidatePath("/en/observatoire-ia");
    return { ok: true, regenerated: res.regenerated };
  } catch (e) {
    Sentry.captureException(e, {
      tags: { area: "observatoire", action: "regenerateBarometerAnalysis" },
    });
    return { ok: false, error: "La régénération a échoué." };
  }
}

/** Wrapper compatible `<form action>`. */
export async function regenerateBarometerAnalysisForm(_formData: FormData): Promise<void> {
  await regenerateBarometerAnalysis();
}

// Lecture directe du snapshot (utilitaire admin).
export async function getLatestSnapshot(): Promise<BarometerSnapshotPayload | null> {
  await requireAdmin();
  return readLatestSnapshot();
}

const INSIGHT_ANGLE: Record<string, string> = {
  competitors_use_ai: "concurrence et adoption de l'IA dans les entreprises françaises",
  no_formal_strategy: "stratégie IA des entreprises françaises en 2026",
  rgpd_concern: "souveraineté des données et IA en France",
  investment_intent: "intentions d'investissement IA des entreprises françaises",
};

export type GenerateArticleState = { ok: true; jobId: string } | { ok: false; error: string };

/**
 * Crée un job de génération d'article `barometer_insight` (review-queue).
 * INTÉGRITÉ : refuse si aucun échantillon réel — jamais d'article sans chiffres.
 */
export async function generateBarometerArticle(insightKey?: string): Promise<GenerateArticleState> {
  await requireAdmin();
  try {
    // Garde d'intégrité : on s'appuie sur le compte RÉEL (hors seed), pas sur
    // `snap.totalResponses` qui inclut la fixture dev — sinon le seed pourrait
    // être publié comme une vraie étude (risque L121-2).
    const [snap, realResponses] = await Promise.all([readLatestSnapshot(), countRealResponses()]);
    if (!snap || realResponses === 0) {
      return {
        ok: false,
        error: "Aucune réponse réelle — impossible de générer un article sans chiffres vérifiés.",
      };
    }
    const primaryKeyword =
      (insightKey && INSIGHT_ANGLE[insightKey]) ||
      "état de l'adoption de l'IA dans les entreprises françaises 2026";
    const res = await enqueueDirectGen({
      contentType: "barometer_insight",
      targetSearchIntent: "ai_overview",
      primaryKeyword,
    });
    // Refus de lancement (file injoignable, coupe-circuit…) : la phrase est montrée telle quelle.
    if (!res.ok) return { ok: false, error: res.message };
    return { ok: true, jobId: res.jobId };
  } catch (e) {
    Sentry.captureException(e, {
      tags: { area: "observatoire", action: "generateBarometerArticle" },
    });
    return { ok: false, error: "La génération a échoué." };
  }
}

/**
 * Wrapper pour `useActionState` (voir `FormulaireAvecRefus`) — lit l'angle optionnel `insightKey`.
 * Un refus est RENVOYÉ `{ ok:false, message }` : Next masque le texte d'une erreur levée.
 */
export async function generateBarometerArticleForm(
  _etat: ResultatAction | null,
  formData: FormData,
): Promise<ResultatAction> {
  const k = formData.get("insightKey");
  const res = await generateBarometerArticle(typeof k === "string" && k.length > 0 ? k : undefined);
  return res.ok ? { ok: true } : { ok: false, message: res.error };
}
