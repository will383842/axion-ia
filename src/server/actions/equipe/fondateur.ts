"use server";

/**
 * Écran « Page fondateur » (lot L2). Écriture réservée au `super_admin`, revérifiée ici.
 * Aucune clé d'interrupteur : ce sont des contenus, pas un allumage.
 */
import { revalidatePath } from "next/cache";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { CLE_CONTENU_FONDATEUR } from "@/lib/equipe/fondateur/champs";
import { contenuDepuisFormulaire } from "@/lib/equipe/fondateur/formulaire";

export type ResultatFondateur = { ok: true } | { ok: false; erreur: string };

export async function enregistrerContenuFondateurAction(
  _prev: unknown,
  fd: FormData,
): Promise<ResultatFondateur> {
  const session = await auth();
  const userId = session?.user?.id;
  const role = (session?.user as { role?: string } | undefined)?.role;
  if (!userId || role !== "super_admin") {
    return { ok: false, erreur: "Seul un super administrateur peut modifier ce contenu." };
  }

  const lu = contenuDepuisFormulaire(fd);
  if (!lu.ok) return { ok: false, erreur: lu.erreur };
  const c = lu.contenu;

  const commun = {
    category: "general" as const,
    description: "Chantier pages des collaborateurs — contenus de la page fondateur",
    updatedByAdminId: userId,
  };
  await prisma.siteSetting.upsert({
    where: { key: CLE_CONTENU_FONDATEUR },
    create: { key: CLE_CONTENU_FONDATEUR, value: c, ...commun },
    update: { value: c, ...commun },
  });
  try {
    await prisma.activityLog.create({
      data: {
        adminUserId: userId,
        action: "equipe.fondateur_contenu",
        targetType: "site_setting",
        // Jamais le texte : seulement le nombre d'éléments par bloc.
        changes: {
          cle: CLE_CONTENU_FONDATEUR,
          parcours: c.parcours.length,
          citations: c.citations.length,
          refus: c.refus.length,
          cas: c.cas.length,
          medias: c.medias.length,
          certifications: c.certifications.length,
          sameAsPlus: c.sameAsPlus.length,
          declic: c.declic ? 1 : 0,
          photoHeros: c.photoHeros ? 1 : 0,
          effectifs: c.effectifs ? 1 : 0,
        },
      },
    });
  } catch (e) {
    // Journal en échec : le contenu est déjà écrit ; l'échec ne doit pas rester muet.
    console.error("[equipe.fondateur] journal d'audit non écrit", e);
  }
  revalidatePath("/fr/equipe/williams");
  revalidatePath("/[locale]/[adminPrefix]/collaborateurs/fondateur", "page");
  return { ok: true };
}
