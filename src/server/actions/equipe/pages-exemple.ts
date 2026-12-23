"use server";

/**
 * Réglage « Pages d'exemple » (EXEMPLE-1). Ce n'est PAS un interrupteur : aucune clé de
 * `CLES_EQUIPE`. Écriture réservée au `super_admin`, revérifiée ici ; la lecture est ouverte
 * à tout administrateur par la page.
 */
import { revalidatePath } from "next/cache";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import {
  CLE_PAGES_EXEMPLE,
  NB_PAGES_EXEMPLE_MAX,
  slugExempleValide,
} from "@/lib/equipe/page-exemple";
import { conditionPagePubliee } from "@/server/equipe/page-exemple-serveur";

export type ResultatPagesExemple = { ok: true } | { ok: false; erreur: string };

/** Une ligne : « slug », « /fr/equipe/slug » ou adresse complète → le slug. */
function slugDeLigne(ligne: string): string {
  const sansParam = ligne.split(/[?#]/)[0]!.replace(/\/+$/, "");
  const morceaux = sansParam.split("/");
  return (morceaux[morceaux.length - 1] ?? "").toLowerCase();
}

export async function enregistrerPagesExempleAction(
  _prev: unknown,
  fd: FormData,
): Promise<ResultatPagesExemple> {
  const session = await auth();
  const userId = session?.user?.id;
  const role = (session?.user as { role?: string } | undefined)?.role;
  if (!userId || role !== "super_admin") {
    return { ok: false, erreur: "Seul un super administrateur peut modifier ce réglage." };
  }

  const brut = fd.get("adresses");
  const lignes = (typeof brut === "string" ? brut : "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lignes.length > NB_PAGES_EXEMPLE_MAX) {
    return { ok: false, erreur: "Trois pages au plus." };
  }

  const slugs: string[] = [];
  for (const ligne of lignes) {
    const slug = slugDeLigne(ligne);
    const publiee = slugExempleValide(slug)
      ? (await prisma.teamMember.findFirst({
          where: conditionPagePubliee(slug),
          select: { id: true },
        })) !== null
      : false;
    if (!publiee) return { ok: false, erreur: `Cette page n'est pas en ligne : ${slug}` };
    if (!slugs.includes(slug)) slugs.push(slug);
  }

  const commun = {
    category: "general" as const,
    description: "Chantier pages des collaborateurs — pages d'exemple (réglage)",
    updatedByAdminId: userId,
  };
  const value = { slugs };
  await prisma.siteSetting.upsert({
    where: { key: CLE_PAGES_EXEMPLE },
    create: { key: CLE_PAGES_EXEMPLE, value, ...commun },
    update: { value, ...commun },
  });
  try {
    await prisma.activityLog.create({
      data: {
        adminUserId: userId,
        action: "equipe.pages_exemple",
        targetType: "site_setting",
        // Jamais la valeur : seulement le nombre de pages réglées.
        changes: { nombre: slugs.length },
      },
    });
  } catch {
    // Journal en échec : le réglage est déjà écrit.
  }
  revalidatePath("/[locale]/[adminPrefix]/collaborateurs", "page");
  return { ok: true };
}
