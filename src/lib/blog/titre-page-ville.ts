import { clampTitle } from "@/server/content-gen/quality/article-quality";

const norm = (s: string): string =>
  s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[-’']/g, " ");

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
  const base = args.metaTitle ?? args.title;
  const ville = args.nomVille?.trim();
  if (!ville || norm(base).includes(norm(ville))) return base;
  if (norm(args.title).includes(norm(ville)) && args.title.length <= 60) return args.title;
  return clampTitle(`${base} à ${ville}`, 60);
}
