/**
 * Ressemblance entre deux pages par suites de 3 mots, texte propre par suites de 5 mots, phrases
 * communes (plan 13, B.8). Module pur.
 *
 * Le texte propre compare une page à TOUTES les autres : à 3 mots, « la Journée IA » ou « un
 * rendez-vous » suffisent à le faire baisser à chaque page ajoutée. À 5 mots, il ne reste que les
 * vraies reprises.
 */
export const TAILLE_TEXTE_PROPRE = 5;

export function mots(texte: string): string[] {
  return texte
    .toLowerCase()
    .replace(/[’']/g, " ")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

export function suites(textes: ReadonlyArray<string>, taille = 3): Set<string> {
  const s = new Set<string>();
  // Une suite ne passe jamais d'un bloc de texte au suivant.
  for (const t of textes) {
    const m = mots(t);
    for (let i = 0; i + taille <= m.length; i++) s.add(m.slice(i, i + taille).join(" "));
  }
  return s;
}

/** Part des suites de `a` qui se retrouvent dans `b`. */
export function ressemblance(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  if (a.size === 0) return 0;
  let n = 0;
  for (const x of a) if (b.has(x)) n++;
  return n / a.size;
}

/** Part des suites que la page est seule à avoir. */
export function textePropre(
  a: ReadonlySet<string>,
  autres: ReadonlyArray<ReadonlySet<string>>,
): number {
  if (a.size === 0) return 0;
  let n = 0;
  for (const x of a) if (!autres.some((s) => s.has(x))) n++;
  return n / a.size;
}

export function phrases(textes: ReadonlyArray<string>): Set<string> {
  const s = new Set<string>();
  for (const t of textes) {
    for (const p of t.split(/(?<=[.?!])\s+/)) {
      const m = mots(p);
      // Une étiquette de deux mots n'est pas une phrase.
      if (m.length >= 4) s.add(m.join(" "));
    }
  }
  return s;
}

export function communes(a: ReadonlySet<string>, b: ReadonlySet<string>): string[] {
  return [...a].filter((x) => b.has(x));
}
