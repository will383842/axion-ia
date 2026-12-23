/**
 * Illustrations variées d'une liste d'articles : jamais la même deux fois de suite, ni l'une sous l'autre dans une
 * grille de trois colonnes. Sert seulement aux articles SANS photo (l'illustration de leur rubrique). Fonction pure.
 */
export type SceneListe =
  | "appel_offres"
  | "audit"
  | "coaching"
  | "conformite"
  | "formation"
  | "implementation"
  | "tpe"
  | "usine"
  | "web";

/** Par rubrique : la scène de la rubrique d'abord, puis celles qui racontent le même sujet. */
const SCENES_PAR_RUBRIQUE: Readonly<Record<string, ReadonlyArray<SceneListe>>> = {
  "blog-audits-ia": ["audit", "conformite", "appel_offres"],
  "blog-formations-ia": ["formation", "tpe", "coaching"],
  "blog-implementations-ia": ["implementation", "usine", "appel_offres"],
  "blog-coaching-1-to-1": ["coaching", "tpe", "formation"],
  "blog-sites-web-augmentes": ["web", "tpe", "implementation"],
};
const TOUTES: ReadonlyArray<SceneListe> = [
  "implementation",
  "usine",
  "audit",
  "formation",
  "coaching",
  "web",
  "tpe",
  "conformite",
  "appel_offres",
];

/**
 * Une scène par article, dans l'ordre de la liste. `null` pour un article qui a sa photo : il ne compte pas dans la
 * suite. `colonnes` = largeur de la grille : la scène diffère aussi de celle placée juste au-dessus.
 */
export function scenesVariees(
  articles: ReadonlyArray<{ categorySlug: string | null; photo?: unknown }>,
  colonnes = 3,
): Array<SceneListe | null> {
  const choisies: Array<SceneListe | null> = [];
  articles.forEach((a, i) => {
    if (a.photo) {
      choisies.push(null);
      return;
    }
    const avant = i > 0 ? choisies[i - 1] : null;
    const dessus = i >= colonnes ? choisies[i - colonnes] : null;
    const candidates = [...(SCENES_PAR_RUBRIQUE[a.categorySlug ?? ""] ?? []), ...TOUTES];
    choisies.push(
      candidates.find((s) => s !== avant && s !== dessus) ??
        candidates.find((s) => s !== avant) ??
        "implementation",
    );
  });
  return choisies;
}
