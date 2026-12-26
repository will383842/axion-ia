/**
 * Pilotage SEO — essai O8 « articles explorés, non indexés » : démarrer, « c'est enrichi », réécrire par
 * l'IA, fusionner, écarter, arrêter. Actions de formulaire réservées à `super_admin` et `admin`,
 * rôle vérifié AVANT toute lecture. Éteint (`SEO_EXPLOREES_ENABLED`, `SEO_REDIRECTIONS_ENABLED` pour une
 * fusion) : refus. La cible d'une fusion est celle figée dans l'essai, jamais celle du formulaire.
 * SEULE `reecrireExploree` peut coûter de l'argent : elle enfile un passage de `maj-articles`.
 */
"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { redis } from "@/lib/redis";
import { revalidateAndPurge } from "@/server/cache/revalidate-and-purge";
import { majArticlesActive } from "@/server/content-gen/quality/file-maj-articles";
import { jobDeValidation } from "@/server/content-gen/quality/source-opportunites";
import {
  arreterEssai,
  articleAReecrire,
  demarrerEssai,
  ecarterArticle,
  fusionnerDansEssai,
  marquerEnrichi,
} from "@/server/seo-pilotage/explorees/essai";
import { requireAdminWriteRateLimited } from "./_auth";
import { purgerArticleRetire } from "./article-purge";

const ID_MAX = 60;

async function exigerDecideur(): Promise<string> {
  const session = await requireAdminWriteRateLimited("seo-explorees", { limit: 60 });
  if (session.role !== "super_admin" && session.role !== "admin") throw new Error("forbidden");
  return session.userId;
}

/** Rôle, identifiant, geste, puis retour à l'écran. Une panne se dit, elle ne plante pas la page. */
async function agir(
  formData: FormData,
  champ: "themeId" | "articleId" | null,
  geste: (id: string, auteur: string) => Promise<string>,
): Promise<never> {
  const auteur = await exigerDecideur();
  const v = champ ? formData.get(champ) : "";
  let resultat = "refuse";
  if (typeof v === "string" && v.length <= ID_MAX && (!champ || v.length > 0)) {
    try {
      resultat = await geste(v, auteur);
    } catch {
      resultat = "indisponible";
    }
  }
  const base = `/fr/${process.env.ADMIN_URL_PREFIX ?? "admin"}/content-gen/pilotage`;
  revalidatePath(base);
  return redirect(`${base}?onglet=equipe&resultat=o8_${encodeURIComponent(resultat)}`);
}

export async function demarrerEssaiExplorees(formData: FormData): Promise<void> {
  await agir(formData, "themeId", (id, auteur) => demarrerEssai({ prisma }, id, auteur));
}

export async function marquerExploreeEnrichie(formData: FormData): Promise<void> {
  await agir(formData, "articleId", (id, auteur) => marquerEnrichi({ prisma }, id, auteur));
}

export async function ecarterExploree(formData: FormData): Promise<void> {
  await agir(formData, "articleId", (id, auteur) => ecarterArticle({ prisma }, id, auteur));
}

export async function arreterEssaiExplorees(formData: FormData): Promise<void> {
  await agir(formData, null, (_id, auteur) => arreterEssai({ prisma, redis }, auteur));
}

/** PAYANT. Ne vaut pas « enrichi » : la file peut ne rien publier. */
export async function reecrireExploree(formData: FormData): Promise<void> {
  await agir(formData, "articleId", async (id) => {
    if (!majArticlesActive()) return "ia_eteinte";
    const r = await articleAReecrire({ prisma }, id);
    if (r.issue !== "ok") return r.issue;
    const { majArticlesQueue } = await import("@/server/queue/queues");
    if (!majArticlesQueue) return "indisponible";
    await majArticlesQueue.add(
      "maj-articles-validation",
      jobDeValidation([r.slug], new Date().toISOString()),
      { jobId: r.jobId },
    );
    return "ia_demandee";
  });
}

export async function fusionnerExploree(formData: FormData): Promise<void> {
  await agir(formData, "articleId", async (id, auteur) => {
    const r = await fusionnerDansEssai({ prisma }, id, auteur);
    if (r.issue === "refus_fusion") return `fusion_${r.motif}`;
    if (r.issue !== "fusionne") return r.issue;
    // La fusion est faite : une purge en échec ne doit pas se lire comme un échec de la fusion.
    await purgerArticleRetire(
      { slug: r.source.slice(r.source.lastIndexOf("/") + 1), isNews: false },
      "fusion O8",
    );
    try {
      await revalidateAndPurge([r.cible, "/sitemap-blog.xml"], revalidatePath, "fusion O8");
    } catch {
      console.warn("[seo-pilotage] fusion O8 : purge en échec, le cache expirera seul");
    }
    return "fusionne";
  });
}
