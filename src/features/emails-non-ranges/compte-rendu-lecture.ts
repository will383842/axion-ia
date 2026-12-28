// Lecture en base du compte rendu du relevé. Côté serveur (console et worker), jamais dans le navigateur.

import { prisma } from "@/lib/prisma";
import { lireCompteRendu, type CompteRendu } from "./compte-rendu";

/** Clé du compte rendu dans la table `settings`. */
export const CLE_COMPTE_RENDU = "emails-non-ranges.compte-rendu";

/** `db` : la transaction qui va réécrire le compte rendu, le cas échéant. */
export async function chargerCompteRendu(
  db: Pick<typeof prisma, "setting"> = prisma,
): Promise<CompteRendu> {
  const ligne = await db.setting.findUnique({
    where: { key: CLE_COMPTE_RENDU },
    select: { value: true },
  });
  return lireCompteRendu(ligne?.value);
}
