/**
 * Pilotage SEO — décisions de l'administrateur sur « Corrections d'indexation proposées » (V2-8, K10).
 * Deux actions de formulaire : Valider et Écarter. Réservées à `super_admin` et `admin` (jamais `editor`),
 * revérifiées AVANT toute lecture. Elles ne changent QUE `etat` (`traitee` / `ecartee`) d'une ligne `m` encore
 * ouverte : aucune redirection, aucune 410, aucun envoi. Valider ouvre un chantier pour l'équipe, rien de plus.
 * Troisième action : « Remettre au plan » une adresse retirée par K10-auto.
 * EXCEPTION, éteinte par défaut (`SEO_REDIRECTIONS_ENABLED`) : « Valider » une proposition de redirection
 * crée la 301, et « Annuler la redirection » la retire.
 */
"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { revalidateAndPurge } from "@/server/cache/revalidate-and-purge";
import { redirectionsSeoActives } from "@/lib/seo/redirections-regles";
import { annulerRedirection, validerRedirection } from "@/server/seo-pilotage/redirections";
import { remettreAuPlan } from "@/server/seo-pilotage/corrections-auto/tache";
import { requireAdminWriteRateLimited } from "./_auth";

const ID_MAX = 60;
/** Deux envois à moins d'une minute : un double clic. Le second rend le résultat du premier. */
const DOUBLE_CLIC_MS = 60_000;

function base(): string {
  return `/fr/${process.env.ADMIN_URL_PREFIX ?? "admin"}/content-gen/pilotage`;
}

async function exigerDecideur(): Promise<string> {
  const session = await requireAdminWriteRateLimited("seo-corrections-indexation", { limit: 60 });
  if (session.role !== "super_admin" && session.role !== "admin") throw new Error("forbidden");
  return session.userId;
}

/**
 * La correction vient-elle d'être mise dans cet état ? Une redirection est à part : « traitée » y veut dire
 * que le site a changé, `validerRedirection` répond déjà pour elle.
 */
async function vientDEtreDecidee(id: string, etat: "traitee" | "ecartee"): Promise<boolean> {
  const l = await prisma.seoOpportunite.findFirst({
    where: {
      id,
      detecteur: "m",
      etat,
      misAJourLe: { gt: new Date(Date.now() - DOUBLE_CLIC_MS) },
    },
    select: { details: true },
  });
  if (!l) return false;
  const action = (l.details as { action?: unknown } | null)?.action;
  return !(etat === "traitee" && action === "redirection_301" && redirectionsSeoActives());
}

async function decider(
  formData: FormData,
  etat: "traitee" | "ecartee",
  resultat: string,
): Promise<void> {
  await exigerDecideur();
  const v = formData.get("correctionId");
  const id = typeof v === "string" && v.length > 0 && v.length <= ID_MAX ? v : null;
  let sortie = "correction_introuvable";
  if (id) {
    try {
      const r = await prisma.seoOpportunite.updateMany({
        where: { id, detecteur: "m", etat: "ouverte" },
        data: { etat },
      });
      if (r.count > 0 || (await vientDEtreDecidee(id, etat))) sortie = resultat;
    } catch {
      sortie = "correction_indisponible";
    }
  }
  revalidatePath(base());
  return redirect(`${base()}?onglet=equipe&resultat=${encodeURIComponent(sortie)}`);
}

function sortir(resultat: string): never {
  revalidatePath(base());
  return redirect(`${base()}?onglet=equipe&resultat=${encodeURIComponent(resultat)}`);
}

export async function validerCorrectionIndexation(formData: FormData): Promise<void> {
  if (redirectionsSeoActives()) {
    const auteur = await exigerDecideur();
    const id = formData.get("correctionId");
    if (typeof id === "string" && id.length > 0 && id.length <= ID_MAX) {
      let sortie: string | null;
      try {
        const r = await validerRedirection({ prisma }, id, auteur);
        if (r.ok) await revalidateAndPurge([r.source], revalidatePath);
        // Toute autre action garde le geste habituel, ci-dessous.
        if (r.ok) sortie = "redirection_creee";
        else if (r.motif === "autre_action") sortie = null;
        else if (r.motif === "introuvable" && (await vientDEtreDecidee(id, "traitee")))
          sortie = "correction_validee";
        else sortie = `redirection_${r.motif}`;
      } catch {
        sortie = "correction_indisponible";
      }
      if (sortie) return sortir(sortie);
    }
  }
  return decider(formData, "traitee", "correction_validee");
}

export async function ecarterCorrectionIndexation(formData: FormData): Promise<void> {
  return decider(formData, "ecartee", "correction_ecartee");
}

/** K10-auto : remet au plan du site une adresse retirée, quel que soit l'état de sa proposition. */
export async function remettreAuPlanIndexation(formData: FormData): Promise<void> {
  await exigerDecideur();
  const v = formData.get("chemin");
  const chemin = typeof v === "string" && v.startsWith("/") && v.length <= 1000 ? v : null;
  let sortie = "correction_introuvable";
  if (chemin) {
    try {
      const plan = await remettreAuPlan(prisma, chemin);
      if (plan) {
        await revalidateAndPurge([plan], revalidatePath);
        sortie = "correction_remise";
      }
    } catch {
      sortie = "correction_indisponible";
    }
  }
  revalidatePath(base());
  return redirect(`${base()}?onglet=equipe&resultat=${encodeURIComponent(sortie)}`);
}

/** K10 : annule une redirection 301. La ligne reste en base, son état change. */
export async function annulerRedirectionIndexation(formData: FormData): Promise<void> {
  const auteur = await exigerDecideur();
  const id = formData.get("redirectionId");
  let sortie = "redirection_introuvable";
  if (typeof id === "string" && id.length > 0 && id.length <= ID_MAX) {
    try {
      const r = await annulerRedirection(prisma, id, auteur);
      if (r) {
        // Fusion : l'article revient aussi dans la liste du blog et dans son plan.
        const listes = r.article ? ["/fr/blog", "/sitemap-blog.xml"] : [];
        await revalidateAndPurge([r.source, ...listes], revalidatePath);
        sortie =
          r.article === "reste_archive" ? "fusion_annulee_article_archive" : "redirection_annulee";
      }
    } catch {
      sortie = "correction_indisponible";
    }
  }
  return sortir(sortie);
}
