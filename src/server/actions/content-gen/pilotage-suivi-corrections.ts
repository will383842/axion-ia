/**
 * Pilotage SEO — geste « C'est fait » du suivi des corrections (V4-2). Administrateur seulement
 * (`super_admin` ou `admin`) : un éditeur est refusé AVANT toute lecture. N'écrit que `etat`.
 */
"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { exigerAdministrateur } from "@/server/equipe-garde";
import { validerMotifGsc } from "@/server/seo-pilotage/suivi-corrections/valider";

function base(): string {
  return `/fr/${process.env.ADMIN_URL_PREFIX ?? "admin"}/content-gen/pilotage`;
}

export async function marquerValideeGsc(formData: FormData): Promise<void> {
  await exigerAdministrateur();
  const brut = formData.get("motif");
  const motif = typeof brut === "string" && brut.length > 0 && brut.length <= 200 ? brut : null;
  let resultat: string;
  try {
    const n = await validerMotifGsc(prisma, motif);
    resultat = n > 0 ? "correction_validee" : "correction_deja_traitee";
  } catch {
    resultat = "correction_indisponible";
  }
  revalidatePath(base());
  return redirect(`${base()}?onglet=equipe&resultat=${encodeURIComponent(resultat)}`);
}
