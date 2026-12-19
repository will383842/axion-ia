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

export type VerdictRegenerable =
  | { readonly ok: true }
  | {
      readonly ok: false;
      readonly motif:
        | "article_introuvable"
        | "origine_inconnue"
        | "job_source_introuvable"
        | "depot_manuel"
        | "refresh_deja_en_file";
      readonly message: string;
    };

/**
 * @param jobCourant côté worker : le job de refresh qui s'exécute. Un AUTRE refresh plus ancien,
 *   encore actif, sur le même article le fait refuser (jamais deux générations payantes).
 */
export async function articleRegenerable(
  articleId: string,
  jobCourant?: { readonly id: string; readonly createdAt: Date },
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
    select: { createdBy: true },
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
  if (jobCourant) {
    const autre = await prisma.contentGenJob.findFirst({
      where: {
        id: { not: jobCourant.id },
        createdAt: { lt: jobCourant.createdAt },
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
