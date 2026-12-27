/**
 * Le texte français soumis est-il celui déjà en base ?
 *
 * Deux tolérances seulement, dues à l'envoi du formulaire et à la base : CRLF / CR
 * valent LF, et null / undefined / chaîne vide sont équivalents. Ni trim, ni casse,
 * ni espaces réduits : un caractère de différence est un texte changé.
 *
 * Module pur.
 */

type Valeur = string | null | undefined;

export interface TexteArticle {
  readonly title?: Valeur;
  readonly slug?: Valeur;
  readonly excerpt?: Valeur;
  readonly body?: Valeur;
  readonly metaTitle?: Valeur;
  readonly metaDescription?: Valeur;
}

const CHAMPS = ["title", "slug", "excerpt", "body", "metaTitle", "metaDescription"] as const;

const normaliser = (v: Valeur): string => (v ?? "").replace(/\r\n?/g, "\n");

export function memeTexte(a: Valeur, b: Valeur): boolean {
  return normaliser(a) === normaliser(b);
}

/** `enBase` absent (pas de traduction française) : jamais « inchangé ». */
export function texteFrInchange(
  soumis: TexteArticle,
  enBase: TexteArticle | null | undefined,
): boolean {
  if (!enBase) return false;
  return CHAMPS.every((champ) => memeTexte(soumis[champ], enBase[champ]));
}
