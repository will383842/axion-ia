/**
 * Redirections 301 validées à l'écran (K10) : interrupteur et règles d'adresse, partagés par le proxy,
 * la liste publique et la console. Module PUR : aucun import.
 *
 * ÉTEINT PAR DÉFAUT : `SEO_REDIRECTIONS_ENABLED="true"` exact, sur le SITE.
 *
 * Famille FERMÉE : `/fr/blog/<article>` vers `/fr/blog/<article>`. C'est la seule que l'outil sait
 * proposer (historique des adresses d'articles), et elle exclut par construction l'accueil, la console,
 * les espaces privés, les API et tout site externe.
 */
export const MAX_REDIRECTIONS = 2_000;

const RE_ARTICLE = /^\/fr\/blog\/[a-z0-9]+(?:-[a-z0-9]+)*$/;
const CHEMIN_MAX = 500;

export function redirectionsSeoActives(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["SEO_REDIRECTIONS_ENABLED"] === "true";
}

export function adressePermise(chemin: string): boolean {
  return chemin.length <= CHEMIN_MAX && RE_ARTICLE.test(chemin);
}

export function couplePermis(source: string, cible: string): boolean {
  return source !== cible && adressePermise(source) && adressePermise(cible);
}

export interface RedirectionServie {
  readonly source: string;
  readonly cible: string;
}

/** Un seul saut : une redirection dont l'arrivée est elle-même redirigée n'est jamais servie. */
export function sansChaine<T extends RedirectionServie>(lignes: ReadonlyArray<T>): T[] {
  const sources = new Set(lignes.map((l) => l.source));
  return lignes.filter((l) => !sources.has(l.cible));
}
