/**
 * Pilotage SEO — liste des concurrents suivis dans les réponses d'IA (G8). Formulaire natif de l'onglet
 * « IA et Bing ». Réservé à super_admin et admin, limité en débit. La liste vit en base, jamais dans le
 * dépôt : voir `panel-geo/concurrents.ts`. Rien n'est écrit si UNE ligne est refusée.
 */
"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { deciderEnregistrementConcurrents } from "@/server/content-gen/seo/panel-geo/depot-concurrents";
import { requireAdminWriteRateLimited } from "./_auth";

function base(): string {
  return `/fr/${process.env.ADMIN_URL_PREFIX ?? "admin"}/content-gen/pilotage`;
}

export async function enregistrerConcurrentsSeo(formData: FormData): Promise<void> {
  const session = await requireAdminWriteRateLimited("seo-geo-concurrents");
  const resultat = await deciderEnregistrementConcurrents({
    role: session.role,
    liste: formData.get("liste"),
    actif: formData.get("actif") === "on",
    prisma,
  });
  revalidatePath(base());
  return redirect(`${base()}?onglet=ia-bing&resultat=${encodeURIComponent(resultat)}`);
}
