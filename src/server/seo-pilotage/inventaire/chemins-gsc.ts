/**
 * Liste des chemins DISTINCTS de Search Analytics (V2-4 a) : un `GROUP BY chemin` côté SQL, aucun clic ni
 * aucune impression lus. Module à part pour que le test « source unique des chiffres » ne déclare canonique
 * que ce fichier, et non toute la tâche d'inventaire (un vrai cumul de clics y serait alors passé inaperçu).
 */
export const PAGE_GSC = 5_000;

export interface PrismaGscChemins {
  // Forme étroite de `groupBy` (le générique de Prisma ne se résout pas à travers un `Pick`).
  readonly gscPageJour: {
    groupBy(args: {
      by: ["chemin"];
      where: { date: { gte: Date }; chemin?: { gt: string } };
      orderBy: { chemin: "asc" };
      take: number;
    }): Promise<Array<{ chemin: string }>>;
  };
}

/** Chemins distincts de Search Analytics sur 16 mois : par pages de 5 000, curseur sur le chemin. */
export async function lireCheminsGsc(prisma: PrismaGscChemins, depuis: Date): Promise<string[]> {
  const out: string[] = [];
  let apres: string | null = null;
  for (;;) {
    // `groupBy` = GROUP BY côté SQL. Jamais `findMany({ distinct })` : sans `nativeDistinct`, Prisma
    // dédoublonne EN MÉMOIRE après avoir lu toutes les lignes (des millions sur 16 mois).
    const page: Array<{ chemin: string }> = await prisma.gscPageJour.groupBy({
      by: ["chemin"],
      where: { date: { gte: depuis }, ...(apres !== null ? { chemin: { gt: apres } } : {}) },
      orderBy: { chemin: "asc" },
      take: PAGE_GSC,
    });
    for (const l of page) out.push(l.chemin);
    if (page.length < PAGE_GSC) return out;
    apres = page[page.length - 1]!.chemin;
  }
}
