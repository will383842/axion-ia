// Famille (couleur) d'un contenu. Fonction PURE : une seule définition pour toute la console.
//   Actualité : `isNews` ou type `blog_from_rss`
//   Ville     : ancrage ville renseigné, ou l'un des types locaux
//   Guide     : tout le reste

export type Famille = "guide" | "ville" | "actualite";

export const LIBELLE_FAMILLE: Readonly<Record<Famille, string>> = {
  guide: "Guide",
  ville: "Ville",
  actualite: "Actualité",
};

/** Classe CSS de couleur de chaque famille (voir `contenus.css`). */
export const CLASSE_FAMILLE: Readonly<Record<Famille, string>> = {
  guide: "cc-g",
  ville: "cc-v",
  actualite: "cc-ac",
};

const TYPES_VILLE: ReadonlySet<string> = new Set([
  "landing_ville",
  "faq_geo",
  "case_study_local",
  "top_x_in_y",
  "how_to_x_in_y",
  "best_for_x_in_y",
]);

export interface EntreeFamille {
  readonly isNews?: boolean | null;
  readonly contentType?: string | null;
  readonly anchorVilleSlug?: string | null;
}

export function familleDe(e: EntreeFamille): Famille {
  if (e.isNews === true || e.contentType === "blog_from_rss") return "actualite";
  if (
    (typeof e.anchorVilleSlug === "string" && e.anchorVilleSlug !== "") ||
    (typeof e.contentType === "string" && TYPES_VILLE.has(e.contentType))
  ) {
    return "ville";
  }
  return "guide";
}
