/**
 * Pilotage SEO — dépôt d'un export « Pages » de la Search Console (V2-5). Formulaire natif de l'onglet
 * « Google » (aucun JavaScript client). Réservé aux rôles `super_admin` et `admin` (jamais `editor`).
 * Éteint par défaut : `SEO_IMPORT_GSC_ENABLED` (site) ; la taille est contrôlée AVANT toute lecture.
 */
"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { executerImport } from "@/server/seo-pilotage/import-gsc/executer";
import { requireAdminWriteRateLimited } from "./_auth";

function base(): string {
  return `/fr/${process.env.ADMIN_URL_PREFIX ?? "admin"}/content-gen/pilotage`;
}

export async function importerExportGsc(formData: FormData): Promise<void> {
  const session = await requireAdminWriteRateLimited("seo-import-gsc", { limit: 10 });
  if (session.role !== "super_admin" && session.role !== "admin") throw new Error("forbidden");
  const champ = formData.get("fichier");
  const depot =
    champ instanceof File
      ? {
          nom: champ.name,
          taille: champ.size,
          octets: async () => new Uint8Array(await champ.arrayBuffer()),
        }
      : null;
  let resultat: string;
  try {
    resultat = await executerImport(depot, { prisma, importePar: session.userId });
  } catch {
    resultat = "import_indisponible";
  }
  revalidatePath(base());
  return redirect(`${base()}?onglet=google&resultat=${encodeURIComponent(resultat)}`);
}
