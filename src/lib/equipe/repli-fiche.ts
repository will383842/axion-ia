import "server-only";

import { cache } from "react";
import { permanentRedirect, redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { collaborateurSollicitable } from "@/server/reviews/collaborateur-actif";
import { estSlugRedirige } from "./redirections";
import { CIBLE_REPLI, natureRepli, slugBienForme, type NatureRepli } from "./repli-fiche-regles";

function baseStub(): boolean {
  return process.env.DATABASE_URL?.includes("stub.invalid") ?? false;
}

/** Nature du renvoi d'une adresse. Ne lève jamais : au moindre doute, « temporaire » (307). */
export async function lireNatureRepli(slug: string): Promise<NatureRepli> {
  if (baseStub() || !slugBienForme(slug)) return "temporaire";
  try {
    const ligne = await prisma.teamMember.findFirst({
      where: { OR: [{ slug }, { previousSlugs: { has: slug } }] },
      select: { status: true, withdrawnBy: true, erasureRequestedAt: true },
    });
    if (ligne) return natureRepli({ ligne, empreinte: false });
    return natureRepli({ ligne: null, empreinte: await estSlugRedirige(prisma, slug) });
  } catch {
    return "temporaire";
  }
}

/** Page d'un apporteur servie ? Faux seulement si le contrat a pris fin, classé ou effacé. Erreur : vrai. */
export async function ficheApporteurSollicitable(
  apporteurReseauId: string | null,
): Promise<boolean> {
  if (!apporteurReseauId || baseStub()) return true;
  try {
    return await collaborateurSollicitable(apporteurReseauId);
  } catch {
    return true;
  }
}

/** Identifiant d'apporteur de la fiche publiée (une lecture par rendu). Jamais exposé dans l'objet de rendu. */
export const apporteurDeLaFiche = cache(async (slug: string): Promise<string | null> => {
  if (baseStub()) return null;
  try {
    const l = await prisma.teamMember.findFirst({
      where: { slug, status: "publie", erasureRequestedAt: null },
      select: { apporteurReseauId: true },
    });
    return l?.apporteurReseauId ?? null;
  } catch {
    return null;
  }
});

/** Renvoie vers le formulaire d'Axion-IA.com : 308 si la fin est certaine, 307 sinon. */
export async function allerAuRepli(slug: string): Promise<never> {
  if (!slugBienForme(slug)) redirect(CIBLE_REPLI);
  const nature = await lireNatureRepli(slug);
  if (nature === "definitif") permanentRedirect(CIBLE_REPLI);
  redirect(CIBLE_REPLI);
}
