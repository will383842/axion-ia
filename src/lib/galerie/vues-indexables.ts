/**
 * Vues « voir tout » du hub `/fr/galerie` annoncées dans le plan du site d'images : les rubriques,
 * les tâches de la mise en place (`theme`) et les régions des villes (`region`) — exactement ce que
 * `vueIndexable` (`filtres.ts`) laisse indexer, ni plus ni moins. Les autres vues restent servies
 * en `noindex,follow` et n'y figurent pas.
 */
import { THEMES, THEME_DES_IMAGES } from "@/content/galerie/classement";
import { REGIONS_AVEC_VILLES, estGrenoble, regionDeImage } from "@/lib/galerie/villes-par-region";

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

/** Image publiée et indexable, telle que le plan d'images la connaît. */
export interface ImageDeVue {
  slug: string;
  module: string | null;
  targetCity: string | null;
  geoPlacename: string | null;
  /** Date de la dernière modification de l'image (jamais nulle : repli sur publication, création). */
  date: Date;
}

export interface VueDatee {
  chemin: string;
  lastmod: Date;
}

/** Date la plus récente d'une liste d'images, ou `null` si elle est vide. */
export function dateLaPlusRecente(images: ReadonlyArray<Pick<ImageDeVue, "date">>): Date | null {
  return images.reduce<Date | null>((a, i) => (a === null || i.date > a ? i.date : a), null);
}

/**
 * Vues indexables qui contiennent au moins une image, chacune avec la date de son image la plus
 * récente. Une vue vide (tâche ou région sans image, base absente au build) n'est pas annoncée.
 * Mêmes appartenances que la page (`THEME_DES_IMAGES`, `regionDeImage`) ; Grenoble n'y figure jamais.
 */
export function vuesIndexablesDatees(images: ReadonlyArray<ImageDeVue>): VueDatee[] {
  const visibles = images.filter((i) => !estGrenoble(i));
  const vues: VueDatee[] = [];
  for (const chemin of cheminsVuesIndexables()) {
    const p = new URLSearchParams(chemin);
    const rubrique = p.get("module");
    const theme = p.get("theme");
    const region = p.get("region");
    const dedans = visibles.filter((i) => {
      if (i.module !== rubrique) return false;
      if (theme) return THEME_DES_IMAGES[i.slug] === theme;
      if (region) return regionDeImage({ ...i }) === region;
      return true;
    });
    const lastmod = dateLaPlusRecente(dedans);
    if (lastmod) vues.push({ chemin, lastmod });
  }
  return vues;
}
