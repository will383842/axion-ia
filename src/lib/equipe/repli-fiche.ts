import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { collaborateurSollicitable } from "@/server/reviews/collaborateur-actif";
import { CIBLE_REPLI } from "./repli-fiche-regles";

function baseStub(): boolean {
  return process.env.DATABASE_URL?.includes("stub.invalid") ?? false;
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

/** Page en pause (réglage de l'information) ? Vrai = renvoi vers Axion-IA.com. Erreur ou base de stub : faux (la page reste servie). */
export const ficheEnPause = cache(async (slug: string): Promise<boolean> => {
  if (baseStub()) return false;
  try {
    const l = await prisma.teamMember.findFirst({
      where: { slug, status: "publie", erasureRequestedAt: null },
      select: { id: true },
    });
    if (!l) return false;
    const r = await prisma.teamMemberReglage.findUnique({
      where: { memberId: l.id },
      select: { information: true },
    });
    return r?.information === "pause";
  } catch {
    return false;
  }
});

/** Renvoie vers le formulaire d'Axion-IA.com : toujours 307, pour une adresse qui a été en ligne. */
export function allerAuRepli(): never {
  redirect(CIBLE_REPLI);
}
