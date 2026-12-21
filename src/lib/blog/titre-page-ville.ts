import { aVille } from "@/content/villes/journee-ia-locale";
import { clampTitle } from "@/server/content-gen/quality/article-quality";

const norm = (s: string): string =>
  s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[-’']/g, " ");

const sansArticle = (v: string): string => v.replace(/^(?:le|les)\s+/iu, "");
/** Mot(s) entier(s), article initial ignoré (« au Havre » contient « Le Havre »). */
const nomme = (titre: string, ville: string): boolean =>
  ` ${norm(titre)} `.includes(` ${norm(sansArticle(ville))} `);

/**
 * `<title>` d'un article de blog. Des articles de villes différentes ont été
 * enregistrés avec le même `metaTitle` : l'ancien clampTitle coupait la fin du
 * titre, donc le nom de la ville. Les lignes en base ne sont pas modifiées ;
 * au rendu, si l'article est ancré sur une ville et que le titre choisi ne la
 * nomme plus, on la remet (sans écriture, sans migration).
 */
export function titrePageAvecVille(args: {
  metaTitle: string | null;
  title: string;
  nomVille: string | null | undefined;
}): string {
  const base = args.metaTitle?.trim() || args.title;
  const ville = args.nomVille?.trim();
  if (!ville || nomme(base, ville)) return base;
  // Règle de titre unique : d'abord une forme entière de 45 caractères au plus (la page ajoute la
  // marque), sans coupe. À défaut, comportement d'avant, qui ne sert qu'aux anciennes lignes en base.
  const entiere = `${base} ${aVille(ville)}`;
  if (entiere.length <= 45) return entiere;
  if (nomme(args.title, ville) && args.title.length <= 60) return args.title;
  return clampTitle(`${base} ${aVille(ville)}`, 60);
}
