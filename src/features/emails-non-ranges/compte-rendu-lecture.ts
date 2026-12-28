// Lecture en base du compte rendu, pour que le relevé y ajoute son passage.

import { prisma } from "@/lib/prisma";
import { lireCompteRendu, type CompteRendu } from "./compte-rendu-releve";

/** Clé du compte rendu dans la table `settings`. */
export const CLE_COMPTE_RENDU = "emails-non-ranges.compte-rendu";

export async function chargerCompteRendu(): Promise<CompteRendu> {
  const ligne = await prisma.setting.findUnique({
    where: { key: CLE_COMPTE_RENDU },
    select: { value: true },
  });
  return lireCompteRendu(ligne?.value);
}
