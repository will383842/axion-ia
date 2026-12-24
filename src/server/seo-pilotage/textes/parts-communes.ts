/**
 * Texte commun entre plusieurs textes, à partir de leurs suites de mots (shingles). Module PUR,
 * partagé par le relevé des articles « ville » (P-dc-5) et celui des articles explorés (O8-1).
 */

export interface PartCommune {
  /** `null` : texte trop court pour être mesuré, jamais 0. */
  readonly part: number | null;
  readonly proche: number | null;
}

/**
 * Pour chaque texte : la plus grande part de ses suites de mots présente dans un autre texte.
 * `seulement` : ne comparer qu'aux textes de ces indices (absent : à tous les autres).
 */
export function partsCommunes(
  ensembles: ReadonlyArray<Set<string>>,
  seulement?: ReadonlySet<number>,
): PartCommune[] {
  const index = new Map<string, number[]>();
  ensembles.forEach((s, i) => {
    if (seulement && !seulement.has(i)) return;
    for (const suite of s) {
      const l = index.get(suite);
      if (l) l.push(i);
      else index.set(suite, [i]);
    }
  });
  return ensembles.map((s, i) => {
    if (s.size === 0) return { part: null, proche: null };
    const communs = new Uint32Array(ensembles.length);
    for (const suite of s) for (const j of index.get(suite) ?? []) communs[j]! += 1;
    let max = 0;
    let proche: number | null = null;
    for (let j = 0; j < ensembles.length; j += 1) {
      if (j !== i && communs[j]! > max) {
        max = communs[j]!;
        proche = j;
      }
    }
    return { part: max / s.size, proche };
  });
}
