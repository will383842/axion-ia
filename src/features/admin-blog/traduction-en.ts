/**
 * Version anglaise d'un article : facultative.
 *
 * Trois états, lus sur le titre, l'adresse, le texte, l'extrait et les champs SEO :
 *  - `vide`     : rien n'est rempli → on n'écrit rien en anglais (une traduction déjà
 *                 en base n'est NI supprimée NI vidée) ;
 *  - `complete` : titre, adresse et texte sont remplis → comportement habituel ;
 *  - `partielle`: quelque chose est rempli mais pas les trois essentiels → refus.
 *
 * Module pur.
 */

export interface SaisieEn {
  readonly title?: string | null | undefined;
  readonly slug?: string | null | undefined;
  readonly body?: string | null | undefined;
  readonly excerpt?: string | null | undefined;
  readonly metaTitle?: string | null | undefined;
  readonly metaDescription?: string | null | undefined;
  readonly ogImage?: string | null | undefined;
}

export type EtatTraductionEn = "vide" | "complete" | "partielle";

export const MESSAGE_EN_PARTIEL =
  "La version anglaise est incomplète : remplissez le titre, l'adresse et le texte, ou videz tous les champs anglais.";

const ENTITES_VIDES = /&(?:nbsp|#160|#xa0|ensp|emsp|thinsp|#8203|zwnj|zwj);/gi;

/** Vrai si le texte HTML montre quelque chose : un mot, ou une image. */
export function aContenuVisible(html: string | null | undefined): boolean {
  if (!html) return false;
  if (/<(?:img|picture|video|iframe|svg)\b/i.test(html)) return true;
  const texte = html
    .replace(/<[^>]*>/g, " ")
    .replace(ENTITES_VIDES, " ")
    .replace(/[\s\u00a0\u200b\u200c\u200d\ufeff]+/g, "");
  return texte.length > 0;
}

function rempli(v: string | null | undefined): boolean {
  return typeof v === "string" && v.replace(/[\s\u00a0\u200b\ufeff]+/g, "").length > 0;
}

export function classerTraductionEn(s: SaisieEn): EtatTraductionEn {
  const titre = rempli(s.title);
  const adresse = rempli(s.slug);
  const texte = aContenuVisible(s.body);
  const autres =
    rempli(s.excerpt) || rempli(s.metaTitle) || rempli(s.metaDescription) || rempli(s.ogImage);
  if (!titre && !adresse && !texte && !autres) return "vide";
  if (titre && adresse && texte) return "complete";
  return "partielle";
}

/** Premier essentiel laissé vide dans une version anglaise incomplète. */
export function champEnManquant(essentiels: Readonly<Record<string, string>>): string | undefined {
  return Object.keys(essentiels).find((champ) => !aContenuVisible(essentiels[champ]));
}
