// Fiche locale par département (LOCAL-2, 2.7) : pages à rafraîchir quand une fiche est publiée.
// Aucun nom de personne : seulement des chemins construits depuis les identifiants publics des pages.

import { getRegionByDepartement } from "@/content/villes/core";
import { cheminDepartement } from "@/lib/equipe/zone";
import { prisma } from "@/lib/prisma";

import { codeValide } from "./schema";

/**
 * Page du département, sa région, `/fr/equipe`, puis la page de chaque personne du département (page générique
 * ou page finale). Ne lève jamais : si la liste est illisible, les trois premières seulement.
 */
export async function cheminsApresPublication(code: string): Promise<string[]> {
  if (!codeValide(code)) return [];
  const chemins: string[] = ["/fr/equipe"];
  const region = getRegionByDepartement(code);
  if (region) {
    chemins.push(`/fr/implantations/${region.slug}`, cheminDepartement(region.slug, code));
  }
  try {
    const membres = await prisma.teamMember.findMany({
      where: { departmentCode: code, category: "apporteur" },
      select: { slug: true },
      take: 500,
    });
    for (const m of membres) chemins.push(`/fr/equipe/${m.slug}`);
  } catch {
    // Liste illisible : on rafraîchit au moins les pages du département.
  }
  return [...new Set(chemins)];
}
