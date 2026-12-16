/**
 * Pilotage SEO — dépôt d'un export « IA générative » (Google) ou « AI Performance » (Bing) (G7).
 * Formulaire natif de l'onglet « IA et Bing ». Réservé à super_admin et admin (un éditeur lit, ne dépose
 * pas). Le type est DÉCLARÉ par le formulaire, le fichier est validé en entier, et rien n'est écrit si
 * une ligne essentielle manque. Sans migration : voir `ia-generative/stockage.ts`.
 */
"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { TAILLE_MAX_OCTETS } from "@/server/seo-pilotage/ia-generative/lecture-csv";
import { deciderDepotIa } from "@/server/seo-pilotage/ia-generative/depot";
import { requireAdminWriteRateLimited } from "./_auth";

function base(): string {
  return `/fr/${process.env.ADMIN_URL_PREFIX ?? "admin"}/content-gen/pilotage`;
}

export async function deposerIaGenerative(formData: FormData): Promise<void> {
  const session = await requireAdminWriteRateLimited("seo-ia-generative");
  const fichier = formData.get("fichier");
  const texte =
    fichier instanceof File && fichier.size > 0 && fichier.size <= TAILLE_MAX_OCTETS
      ? await fichier.text()
      : fichier instanceof File && fichier.size > TAILLE_MAX_OCTETS
        ? "x".repeat(TAILLE_MAX_OCTETS + 1)
        : "";
  const resultat = await deciderDepotIa({
    role: session.role,
    source: formData.get("source"),
    texte,
    prisma,
    maintenant: new Date(),
  });
  revalidatePath(base());
  return redirect(`${base()}?onglet=ia-bing&resultat=${encodeURIComponent(resultat)}`);
}
