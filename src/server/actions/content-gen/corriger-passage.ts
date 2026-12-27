/**
 * « Corriger un passage » sur une fiche à relire : la sortie d'un article de chaîne (ou d'un dépôt)
 * refusé, corrigée à la main, sans appel de modèle. La fiche reste en attente.
 */
"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { peutEcrire } from "@/server/auth/habilitations";
import { prisma } from "@/lib/prisma";
import { empreinteSortie } from "@/server/content-gen/porte-qualite/empreinte";
import {
  adresseCorrigee,
  adresseFinale,
  refusDePublication,
  type JobAPublier,
} from "@/server/content-gen/publication/adresse-finale";
import {
  corrigerPassage,
  type OptionsCorrection,
} from "@/server/content-gen/publication/corriger-passage";
import { logActivity } from "@/server/content-gen/shared/activity-log";

import { requireAdmin } from "./_auth";
import type { ResultatAction } from "./_roles";

const STATUTS_EN_REECRITURE: ReadonlyArray<string> = [
  "queued",
  "running",
  "generating_text",
  "generating_image",
  "running_qa",
  "quality_improving",
];

// `ReviewQueue.id` est un cuid : même schéma que les approbations (`review.ts`).
const IdSchema = z.string().min(1).max(64);
const SaisieSchema = z.object({
  ancien: z.string().max(5000),
  nouveau: z.string().max(5000),
});

const CHANGEE = "La fiche ou son texte vient de changer : rechargez la page. Rien n'a été modifié.";

export async function corrigerPassageRelecture(
  id: string,
  ancien: string,
  nouveau: string,
  endroit?: string,
  empreinteTexteVu?: string,
  options: OptionsCorrection = {},
): Promise<ResultatAction> {
  const session = await requireAdmin();
  if (!peutEcrire(session.role)) {
    return { ok: false, message: "Votre rôle permet de lire cette page, pas d'y décider." };
  }
  if (!IdSchema.safeParse(id).success) {
    return { ok: false, message: "Identifiant de fiche invalide : rechargez la page." };
  }
  const saisie = SaisieSchema.safeParse({ ancien, nouveau });
  if (!saisie.success) {
    return { ok: false, message: "Saisie trop longue : 5 000 caractères au plus." };
  }

  type Issue = ResultatAction & { jobId?: string; job?: JobAPublier };
  const issue = await prisma.$transaction(async (tx): Promise<Issue> => {
    // Verrou de fiche D'ABORD, lecture ensuite : deux corrections simultanées ne s'écrasent pas.
    const verrou = await tx.reviewQueue.updateMany({
      where: { id, status: "pending" },
      data: { status: "pending" },
    });
    if (verrou.count === 0) return { ok: false, message: CHANGEE };
    const fiche = await tx.reviewQueue.findUnique({
      where: { id },
      select: {
        status: true,
        jobId: true,
        reviewNotes: true,
        job: {
          select: {
            status: true,
            contentType: true,
            inputPayload: true,
            outputJsonRaw: true,
            outputBlogPostId: true,
          },
        },
      },
    });
    if (!fiche || fiche.status !== "pending" || !fiche.job) return { ok: false, message: CHANGEE };
    if (STATUTS_EN_REECRITURE.includes(fiche.job.status)) {
      return {
        ok: false,
        message: "Ce texte est en cours de réécriture : attendez qu'il finisse.",
      };
    }
    if (fiche.job.outputBlogPostId) {
      return {
        ok: false,
        message: "Cet article existe déjà : corrigez-le depuis sa page d'article.",
      };
    }
    if (empreinteTexteVu && empreinteSortie(fiche.job.outputJsonRaw) !== empreinteTexteVu) {
      return { ok: false, message: CHANGEE };
    }
    const avant: JobAPublier = { ...fiche.job, id: fiche.jobId };
    const adresseAvant = adresseFinale(avant);
    const r = corrigerPassage(avant.outputJsonRaw, ancien, nouveau, endroit, options, adresseAvant);
    if (!r.ok) return r;
    const apres: JobAPublier = { ...avant, outputJsonRaw: r.sortie };
    // L'adresse contrôlée est celle qui sera publiée. Mise à jour d'un article en ligne (`null`) :
    // l'adresse ne change pas, seul le slug proposé est regardé, comme avant.
    const slug = adresseFinale(apres) ?? r.sortie["slug"];
    const ancienSlug = adresseAvant ?? (avant.outputJsonRaw as { slug?: unknown }).slug;
    const adresseChoisie = adresseCorrigee(r.sortie) !== adresseCorrigee(avant.outputJsonRaw);
    if (typeof slug === "string" && (slug !== ancienSlug || adresseChoisie)) {
      const pris =
        (await tx.articleTranslation.findFirst({
          where: { locale: "fr", slug },
          select: { id: true },
        })) ??
        (await tx.articleSlugHistory.findFirst({
          where: { oldLocale: "fr", oldSlug: slug },
          select: { id: true },
        }));
      if (pris) {
        return {
          ok: false,
          message: `L'adresse « ${slug} » est un nom déjà utilisé (article ou redirection) : choisissez-en une autre. Rien n'a été modifié.`,
        };
      }
    }

    const note =
      `[correction à la main] ${session.email} : ` +
      (r.retires
        ? `éléments cachés retirés : ${r.retires.join(" | ")}`
        : `« ${ancien.trim()} » ` +
          (nouveau.trim() ? `remplacé par « ${nouveau.trim()} »` : "retiré"));
    const prise = await tx.reviewQueue.updateMany({
      where: { id, status: "pending" },
      data: { reviewNotes: fiche.reviewNotes ? `${fiche.reviewNotes}\n${note}` : note },
    });
    if (prise.count === 0) return { ok: false, message: CHANGEE };
    const ecrit = await tx.contentGenJob.updateMany({
      where: { id: fiche.jobId, status: fiche.job.status },
      data: { outputJsonRaw: r.sortie as never },
    });
    // Le job a changé d'état : la transaction entière est annulée.
    if (ecrit.count === 0) throw new Error("correction_job_change");
    return { ok: true, jobId: fiche.jobId, job: apres };
  });
  if (!issue.ok) return { ok: false, message: issue.message };

  await logActivity({
    session,
    action: "content-gen.review.corriger-passage",
    targetType: "ReviewQueue",
    targetId: id,
    changes: { ancien, nouveau, endroit: endroit ?? null, ...options },
  });
  revalidatePath(`/fr/${process.env.ADMIN_URL_PREFIX ?? "admin"}/content-gen/review-queue/${id}`);
  const reste = refusDePublication(issue.job!);
  return {
    ok: true,
    message: reste
      ? `Passage corrigé. Il reste à corriger : ${reste}`
      : "Passage corrigé. Relisez, puis approuvez.",
  };
}
