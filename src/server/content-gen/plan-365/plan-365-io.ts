/**
 * Plan 365 — ports réels (Prisma + file content-gen). docs/contenu/PROD-365-BRANCHEMENT.md § 4.3.
 * Aucune migration : `ContentGenJob` et `ContentGenConfig` existants.
 */

import type { Queue } from "bullmq";
import { prisma } from "@/lib/prisma";
import {
  chargeUtilePlan365,
  cleIdempotencePlan365,
  CLE_VERROU_JOUR_PLAN_365,
  PREFIXE_CLE_PLAN_365,
  SUJETS_PLAN_PAR_JOUR,
  type PortsPlan365,
  type RefusPreControle,
} from "./plan-365";
import type { SujetPlan365 } from "./types";

export async function prendreVerrouJourPlan365(
  jour: string,
  maxParJour: number = SUJETS_PLAN_PAR_JOUR,
): Promise<boolean> {
  // Création si absente (valeur vide). Deux workers au premier allumage : l'un perd la course
  // sur la clé unique (P2002), ce qui est sans gravité — on continue vers le compare-and-set (D4).
  try {
    await prisma.contentGenConfig.upsert({
      where: { key: CLE_VERROU_JOUR_PLAN_365 },
      create: { key: CLE_VERROU_JOUR_PLAN_365, value: { jour: "", n: 0 }, updatedBy: "plan-365" },
      update: {},
    });
  } catch (e) {
    if (!estContrainteUnique(e)) throw e;
  }
  // Compteur atomique, en SQL, en UNE instruction (le verrou de ligne sérialise deux ticks
  // simultanés : le second relit la valeur déjà incrémentée). Une place est prise si le jour
  // diffère (compteur remis à 1) ou si le compteur du jour est sous le maximum. `IS DISTINCT
  // FROM` traite aussi une valeur sans clé `jour` (D3). Ancien format `{jour}` sans `n` :
  // compté pour 1 place déjà prise (l'ancien verrou n'en laissait qu'une).
  const lignes = await prisma.$executeRaw`
    UPDATE content_gen_config
       SET value = jsonb_build_object(
             'jour', ${jour}::text,
             'n', CASE WHEN (value->>'jour') IS NOT DISTINCT FROM ${jour}::text
                       THEN COALESCE((value->>'n')::int, 1) + 1 ELSE 1 END),
           "updatedBy" = 'plan-365',
           "updatedAt" = now()
     WHERE key = ${CLE_VERROU_JOUR_PLAN_365}
       AND ((value->>'jour') IS DISTINCT FROM ${jour}::text
            OR COALESCE((value->>'n')::int, 1) < ${maxParJour}::int)`;
  return lignes === 1;
}

function estContrainteUnique(e: unknown): boolean {
  return typeof e === "object" && e !== null && (e as { code?: unknown }).code === "P2002";
}

export function creerPortsPlan365(queue: Queue | null): PortsPlan365 {
  return {
    env: process.env,
    maintenant: () => new Date(),
    compterEnAttenteRelecture: () =>
      prisma.contentGenJob.count({ where: { status: "needs_review" } }),
    compterPlanCreesDepuis: (debut) =>
      prisma.contentGenJob.count({
        where: {
          idempotencyKey: { startsWith: PREFIXE_CLE_PLAN_365 },
          createdAt: { gte: debut },
          status: { not: "cancelled" },
        },
      }),
    identifiantsDejaEnfiles: async () => {
      const lignes = await prisma.contentGenJob.findMany({
        where: { idempotencyKey: { startsWith: PREFIXE_CLE_PLAN_365 } },
        select: { idempotencyKey: true },
      });
      return new Set(lignes.map((l) => l.idempotencyKey.slice(PREFIXE_CLE_PLAN_365.length)));
    },
    prendreVerrouJour: prendreVerrouJourPlan365,
    articlesPublies: async () => {
      const lignes = await prisma.articleTranslation.findMany({
        where: { locale: "fr", article: { status: "published" } },
        select: { title: true, slug: true },
      });
      return lignes.map((l) => ({ titre: l.title, slug: l.slug }));
    },
    ecarter: async (s: SujetPlan365, refus: RefusPreControle) => {
      const c = chargeUtilePlan365(s);
      try {
        await prisma.contentGenJob.create({
          data: {
            idempotencyKey: cleIdempotencePlan365(s.id),
            contentType: c.contentType,
            status: "cancelled",
            priority: 4,
            inputPayload: c.inputPayload as never,
            targetLocale: "fr",
            targetSearchIntent: c.targetSearchIntent,
            targetAudienceSize: c.targetAudienceSize,
            primaryProvider: "openai",
            fallbackProvider: "anthropic",
            errorMessage: `plan365_${refus.code}: ${refus.detail}`.slice(0, 500),
            createdBy: "plan-365",
          },
        });
      } catch (e) {
        if (!estContrainteUnique(e)) throw e;
      }
    },
    enfiler: async (s: SujetPlan365) => {
      if (!queue) throw new Error("plan365 : file content-gen indisponible (Redis)");
      const c = chargeUtilePlan365(s);
      let id: string;
      try {
        const cree = await prisma.contentGenJob.create({
          data: {
            idempotencyKey: cleIdempotencePlan365(s.id),
            contentType: c.contentType,
            status: "queued",
            priority: 4,
            inputPayload: c.inputPayload as never,
            targetLocale: "fr",
            targetSearchIntent: c.targetSearchIntent,
            targetAudienceSize: c.targetAudienceSize,
            primaryProvider: "openai",
            fallbackProvider: "anthropic",
            createdBy: "plan-365",
          },
          select: { id: true },
        });
        id = cree.id;
      } catch (e) {
        if (estContrainteUnique(e)) return "deja_present";
        throw e;
      }
      await queue.add(
        "generate",
        {
          contentGenJobId: id,
          contentType: c.contentType,
          targetSearchIntent: c.targetSearchIntent,
          inputPayload: c.inputPayload,
        },
        { jobId: `gen-${id}` },
      );
      return "enfile";
    },
    // eslint-disable-next-line no-console
    journal: (evenement, detail) => console.log(`[plan365] ${evenement}`, JSON.stringify(detail)),
  };
}
