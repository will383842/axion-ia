/**
 * Vues « voir tout » du hub `/fr/galerie` annoncées dans le plan du site d'images : les rubriques,
 * les tâches de la mise en place (`theme`) et les régions des villes (`region`) — exactement ce que
 * `vueIndexable` (`filtres.ts`) laisse indexer, ni plus ni moins. Les autres vues restent servies
 * en `noindex,follow` et n'y figurent pas.
 */
import { THEMES } from "@/content/galerie/classement";
import { REGIONS_AVEC_VILLES } from "@/lib/galerie/villes-par-region";

export function cheminsVuesIndexables(): string[] {
  const modules = [...new Set(THEMES.map((t) => t.module))];
  return [
    ...modules.map((m) => `?module=${m}`),
    ...THEMES.flatMap((t) =>
      t.module === "implementations" && t.theme ? [`?module=implementations&theme=${t.theme}`] : [],
    ),
    ...REGIONS_AVEC_VILLES.map((r) => `?module=ville&region=${r}`),
  ];
}
