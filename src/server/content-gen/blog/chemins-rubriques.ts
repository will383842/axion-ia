import { BLOG_CATEGORY_SLUGS } from "@/server/content-gen/lib/category-mapper";

const CHEMIN_BLOG = "/fr/blog";
const CHEMIN_RUBRIQUES = "/fr/blog/categorie";

/**
 * Pages de rubrique à invalider en même temps que l'accueil du blog.
 *
 * Elles lisent les mêmes articles en base et sont pré-rendues VIDES au build (stub.invalid,
 * ADR 0026). Avec `revalidate = 3600` et des mises en ligne plus rapprochées qu'une heure, elles
 * restaient sur « Cette rubrique se remplit » : l'accueil du blog était revalidé, pas elles.
 *
 * Rend les seuls chemins à AJOUTER (jamais un chemin déjà demandé) ; liste vide si la demande ne
 * porte pas sur l'accueil du blog.
 */
export function cheminsRubriquesAAjouter(chemins: ReadonlyArray<string>): string[] {
  if (!chemins.includes(CHEMIN_BLOG)) return [];
  const demandes = new Set(chemins);
  return [CHEMIN_RUBRIQUES, ...BLOG_CATEGORY_SLUGS.map((s) => `${CHEMIN_RUBRIQUES}/${s}`)].filter(
    (c) => !demandes.has(c),
  );
}
