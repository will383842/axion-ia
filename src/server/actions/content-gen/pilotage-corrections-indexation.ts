/**
 * Pilotage SEO — décisions de l'administrateur sur « Corrections d'indexation proposées » (V2-8, K10).
 * Deux actions de formulaire : Valider et Écarter. Réservées à `super_admin` et `admin` (jamais `editor`),
 * revérifiées AVANT toute lecture. Elles ne changent QUE `etat` (`traitee` / `ecartee`) d'une ligne `m` encore
 * ouverte : aucune redirection, aucune 410, aucun envoi. Valider ouvre un chantier pour l'équipe, rien de plus.
 */
"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireAdminWriteRateLimited } from "./_auth";

const ID_MAX = 60;

function base(): string {
  return `/fr/${process.env.ADMIN_URL_PREFIX ?? "admin"}/content-gen/pilotage`;
}

async function decider(
  formData: FormData,
  etat: "traitee" | "ecartee",
  resultat: string,
): Promise<void> {
  const session = await requireAdminWriteRateLimited("seo-corrections-indexation", { limit: 60 });
  if (session.role !== "super_admin" && session.role !== "admin") throw new Error("forbidden");
  const v = formData.get("correctionId");
  const id = typeof v === "string" && v.length > 0 && v.length <= ID_MAX ? v : null;
  let sortie = "correction_introuvable";
  if (id) {
    try {
      const r = await prisma.seoOpportunite.updateMany({
        where: { id, detecteur: "m", etat: "ouverte" },
        data: { etat },
      });
      sortie = r.count > 0 ? resultat : "correction_introuvable";
    } catch {
      sortie = "correction_indisponible";
    }
  }
  revalidatePath(base());
  return redirect(`${base()}?onglet=equipe&resultat=${encodeURIComponent(sortie)}`);
}

export async function validerCorrectionIndexation(formData: FormData): Promise<void> {
  return decider(formData, "traitee", "correction_validee");
}

export async function ecarterCorrectionIndexation(formData: FormData): Promise<void> {
  return decider(formData, "ecartee", "correction_ecartee");
}
