/**
 * F130 — « Cet article peut-il être régénéré par l'IA ? » Règle UNIQUE, appelée par l'action de
 * régénération, le lot tier-1 et le worker de génération (avant tout appel payant).
 *
 * Un article écrit à la main ne doit JAMAIS être réécrit. Dans le doute, on refuse :
 *  - `generatedByJobId` nul : origine inconnue (rien ne prouve qu'une IA l'a écrit) ;
 *  - job source introuvable (purgé) : origine inconnue, même raison ;
 *  - job source créé par le dépôt manuel : texte humain.
 */
import { prisma } from "@/lib/prisma";
import { REGENERABLE_CONTENT_TYPES } from "@/server/content-gen/lib/types-regenerables";
import { CREATEUR_DEPOT } from "@/server/content-gen/depot/depot";

/** Statuts d'un job encore actif (un refresh pour le même article y est « déjà en file »). */
const STATUTS_ACTIFS = [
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

export const MESSAGE_REFUS_DEPOT =
  "Article rédigé par un humain (dépôt manuel) : la régénération par l'IA est refusée, elle remplacerait son texte.";
export const MESSAGE_REFUS_ORIGINE_INCONNUE =
  "Régénération refusée : l'origine de cet article est inconnue (aucun job de génération IA ne lui est rattaché). Il a pu être écrit à la main : rien n'a été lancé.";
export const MESSAGE_REFUS_JOB_SOURCE_INTROUVABLE =
  "Régénération refusée : le job de génération d'origine de cet article est introuvable, donc on ne peut pas prouver qu'il a été écrit par l'IA. Rien n'a été lancé.";
export const MESSAGE_REFUS_ARTICLE_INTROUVABLE = "Régénération refusée : article introuvable.";
export const MESSAGE_REFUS_REFRESH_DEJA_EN_FILE =
  "Régénération refusée : une autre régénération de cet article est déjà en file ou en cours.";

export const MESSAGE_REFUS_TYPE_NON_REGENERABLE =
  "Régénération refusée : le type de contenu d'origine de cet article n'est pas régénérable. Rien n'a été lancé.";

export type VerdictRegenerable =
  | { readonly ok: true }
  | {
      readonly ok: false;
      readonly motif:
        | "article_introuvable"
        | "origine_inconnue"
        | "job_source_introuvable"
        | "depot_manuel"
        | "type_non_regenerable"
        | "refresh_deja_en_file";
      readonly message: string;
    };

/**
 * @param jobCourant côté worker : le job de refresh qui s'exécute. Un AUTRE refresh actif sur le
 *   même article le fait refuser s'il est plus ancien ou s'il n'est plus `queued` ; deux `queued`
 *   ensemble : le plus ancien continue, jamais de blocage mutuel (jamais deux générations payantes).
 * @param options `verifierType` : refuse un type de contenu d'origine hors liste (action et lot ;
 *   pas le worker de publication, qui ne doit pas bloquer un refresh légitime).
 */
export async function articleRegenerable(
  articleId: string,
  jobCourant?: { readonly id: string; readonly createdAt: Date },
  options?: { readonly verifierType?: boolean },
): Promise<VerdictRegenerable> {
  const article = await prisma.article.findUnique({
    where: { id: articleId },
    select: { generatedByJobId: true },
  });
  if (!article) {
    return { ok: false, motif: "article_introuvable", message: MESSAGE_REFUS_ARTICLE_INTROUVABLE };
  }
  if (!article.generatedByJobId) {
    return { ok: false, motif: "origine_inconnue", message: MESSAGE_REFUS_ORIGINE_INCONNUE };
  }
  const source = await prisma.contentGenJob.findUnique({
    where: { id: article.generatedByJobId },
    select: { createdBy: true, contentType: true },
  });
  if (!source) {
    return {
      ok: false,
      motif: "job_source_introuvable",
      message: MESSAGE_REFUS_JOB_SOURCE_INTROUVABLE,
    };
  }
  if (source.createdBy === CREATEUR_DEPOT) {
    return { ok: false, motif: "depot_manuel", message: MESSAGE_REFUS_DEPOT };
  }
  if (options?.verifierType && !REGENERABLE_CONTENT_TYPES.has(String(source.contentType))) {
    return {
      ok: false,
      motif: "type_non_regenerable",
      message: MESSAGE_REFUS_TYPE_NON_REGENERABLE,
    };
  }
  if (jobCourant) {
    // Bloque si l'autre est actif ET (plus ancien OU plus avancé que `queued`) : deux `queued`
    // ensemble, le plus ancien continue, l'autre est bloqué, jamais les deux.
    const autre = await prisma.contentGenJob.findFirst({
      where: {
        id: { not: jobCourant.id },
        OR: [{ createdAt: { lt: jobCourant.createdAt } }, { status: { not: "queued" as never } }],
        inputPayload: { path: ["refreshArticleId"], equals: articleId },
        status: { in: [...STATUTS_ACTIFS] as never },
      },
      select: { id: true },
    });
    if (autre) {
      return {
        ok: false,
        motif: "refresh_deja_en_file",
        message: MESSAGE_REFUS_REFRESH_DEJA_EN_FILE,
      };
    }
  }
  return { ok: true };
}
