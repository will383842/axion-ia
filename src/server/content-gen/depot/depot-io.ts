/**
 * Dépôt — ports réels (Prisma). Aucune migration : `ContentGenJob`, `ReviewQueue` et
 * `ContentQualityVerdict` existants. Aucun appel payant, aucune file BullMQ.
 */

import { prisma } from "@/lib/prisma";
import { readContentGenConfigDirect } from "@/server/content-gen/config-store";
import { checkDedup, checkOutlineDedup } from "../quality/dedup-guard";
import { checkDoctrine } from "../quality/doctrine-check";
import { financementPublicCitable } from "@/server/qualiopi/config/financing";
import { CLE_CONFIG_PORTE } from "../porte-qualite/observation";
import { chargeUtilePlan365 } from "../plan-365/plan-365";
import { CREATEUR_DEPOT, type PortsDepot } from "./depot";

const estContrainteUnique = (e: unknown): boolean =>
  typeof e === "object" && e !== null && (e as { code?: unknown }).code === "P2002";

export function creerPortsDepot(): PortsDepot {
  return {
    env: process.env,
    maintenant: () => new Date(),
    jobExistant: async (cle) =>
      prisma.contentGenJob.findUnique({
        where: { idempotencyKey: cle },
        select: { id: true, status: true },
      }),
    articlesPublies: async () => {
      const lignes = await prisma.articleTranslation.findMany({
        where: { locale: "fr", article: { status: "published" } },
        select: { title: true, slug: true },
      });
      return lignes.map((l) => ({ titre: l.title, slug: l.slug }));
    },
    doublonJobs: async (titre, motCle) => {
      const r = await checkDedup({ title: titre, primaryKeyword: motCle });
      return { passed: r.passed, ...(r.reason ? { reason: r.reason } : {}) };
    },
    structureTropProche: async (bodyHtml) =>
      (await checkOutlineDedup({ bodyHtml })).verdict === "duplicate_template",
    corpusPublie: async () => {
      const rows = await prisma.article.findMany({
        where: {
          status: "published",
          indexationTier: { in: ["tier_1_indexable", "tier_2_noindex_follow"] },
        },
        orderBy: { publishedAt: "desc" },
        take: 200,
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
        const texte =
          tr.bodyText ??
          tr.body
            .replace(/<[^>]+>/g, " ")
            .replace(/\s+/g, " ")
            .trim();
        if (texte.length > 100) corpus.set(tr.slug, texte);
      }
      return corpus;
    },
    doctrine: (texte) => checkDoctrine(texte),
    configPorte: () => readContentGenConfigDirect<unknown>(CLE_CONFIG_PORTE, {}),
    financementPublicAutorise: () => financementPublicCitable(),
    creer: async (d) => {
      const c = chargeUtilePlan365(d.sujet);
      const maintenant = new Date();
      let jobId: string;
      try {
        // Job et fiche de relecture ensemble : jamais l'un sans l'autre.
        jobId = await prisma.$transaction(async (tx) => {
          const job = await tx.contentGenJob.create({
            data: {
              idempotencyKey: d.cle,
              contentType: c.contentType,
              status: "needs_review",
              priority: 4,
              inputPayload: c.inputPayload as never,
              targetLocale: "fr",
              targetSearchIntent: c.targetSearchIntent,
              targetAudienceSize: c.targetAudienceSize,
              primaryProvider: "anthropic",
              modelUsed: CREATEUR_DEPOT,
              startedAt: maintenant,
              completedAt: maintenant,
              durationMs: 0,
              qualityScore: d.scores.quality,
              seoScore: d.scores.seo,
              readabilityScore: d.scores.readability,
              doctrineCheckPassed: d.scores.doctrinePassee,
              costUsd: 0,
              outputJsonRaw: d.sortie as never,
              createdBy: CREATEUR_DEPOT,
            },
            select: { id: true },
          });
          await tx.reviewQueue.create({ data: { jobId: job.id, status: "pending" } });
          return job.id;
        });
      } catch (e) {
        if (estContrainteUnique(e)) return "deja_present";
        throw e;
      }
      if (d.verdictPorte) {
        // Verdict de la porte : consigné après coup, jamais bloquant (table absente = ignorée).
        const v = d.verdictPorte;
        await prisma.contentQualityVerdict
          .create({
            data: {
              jobId,
              contentKind: v.contentKind,
              versionPorte: v.versionPorte,
              mode: v.mode,
              verdict: v.verdict,
              note: v.note,
              criteres: v.criteres as never,
              seuilsFiges: v.seuilsFiges as never,
            },
          })
          .catch(() => undefined);
      }
      return "cree";
    },
  };
}
