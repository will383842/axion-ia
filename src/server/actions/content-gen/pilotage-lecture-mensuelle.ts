/**
 * Pilotage SEO — dépôt de la lecture mensuelle (lot 20). Formulaire natif de l'onglet « Équipe SEO ».
 * Revérifie le rôle admin AVANT toute lecture, valide TOUTE la saisie, puis écrit la fiche dans une
 * clé Redis durable (aucune migration). Rien n'est écrit si la saisie est refusée.
 */
"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { redis } from "@/lib/redis";
import {
  brutDepuisFormulaire,
  deposerFiche,
} from "@/server/seo-pilotage/ecran/lecture-manuelle-stockage";
import { requireAdminWriteRateLimited } from "./_auth";

function base(): string {
  return `/fr/${process.env.ADMIN_URL_PREFIX ?? "admin"}/content-gen/pilotage`;
}

export async function deposerLectureMensuelleSeo(formData: FormData): Promise<void> {
  await requireAdminWriteRateLimited("seo-lecture-mensuelle");
  let resultat: string;
  try {
    const r = await deposerFiche(redis, brutDepuisFormulaire(formData));
    resultat = r.ok ? "lecture_deposee" : "lecture_refusee";
  } catch {
    resultat = "lecture_indisponible";
  }
  revalidatePath(base());
  return redirect(`${base()}?onglet=equipe&resultat=${encodeURIComponent(resultat)}`);
}
