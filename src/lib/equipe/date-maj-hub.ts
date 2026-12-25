/** Date de mise à jour du hub (module PUR, sans import : les tests de page qui simulent `hub.ts` ne la masquent pas). */

/**
 * Date de mise à jour du hub : la plus récente des fiches listées (jour UTC, `AAAA-MM-JJ`). Liste vide
 * (ou dates illisibles) : la valeur de repli fixe, jamais « aujourd'hui » (la page serait « modifiée » à
 * chaque rendu). Sert au « Mis à jour le » visible ET au `dateModified` du JSON-LD : une seule date.
 */
export function dateMajHub(membres: ReadonlyArray<{ updatedAt: Date }>, repli: string): string {
  let max = 0;
  for (const m of membres) {
    const t = m.updatedAt instanceof Date ? m.updatedAt.getTime() : Number.NaN;
    if (Number.isFinite(t) && t > max) max = t;
  }
  return max > 0 ? new Date(max).toISOString().slice(0, 10) : repli;
}
