/**
 * Registre unique (P-autonomie-8) : `SeoModification` garde aussi des lignes qui ne sont PAS la
 * modification d'une page. Elles ne partent pas à IndexNow, n'offrent pas « annuler » et n'entrent
 * dans la mesure d'aucune page. Module PUR. Une colonne vide veut dire « inconnu ».
 */
export const CIBLES_HORS_PAGE = ["pr", "gabarit"] as const;

/**
 * À appeler AVANT tout effet (appel payant, alerte, retrait, annulation) par une tâche qui écrit ces
 * colonnes. Si la migration n'est pas encore passée, la lecture échoue ici : la tâche s'arrête sans
 * rien avoir fait et reprend au passage suivant.
 */
export async function exigerColonnesRegistre(prisma: {
  readonly seoModification: { findMany(a: never): Promise<unknown[]> };
}): Promise<void> {
  await prisma.seoModification.findMany({
    take: 1,
    select: {
      recette: true,
      indicateur: true,
      pool: true,
      prNumero: true,
      shaDeploye: true,
      temoinGele: true,
      verdict: true,
    },
  } as never);
}
