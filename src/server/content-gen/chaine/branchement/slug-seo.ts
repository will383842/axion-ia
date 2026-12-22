/**
 * Slug d'URL des FUTURS articles de la chaîne (lot 10C). Module PUR : aucune entrée-sortie.
 *
 * Minuscules sans accents, mots vides français retirés (liste LOCALE : la liste de `@/lib/slug`
 * reste intacte), ordre des mots conservé, jamais de mot coupé : on s'arrête au dernier mot entier
 * qui tient dans `maxLen`. Si rien ne reste, repli sur `slugify` (SSOT). Ne s'applique à aucun
 * contenu déjà en ligne : leurs slugs ne sont pas recalculés.
 */

import { slugify } from "@/lib/slug";

export const SLUG_SEO_LONGUEUR_MAX = 60;

/** Jamais de slug vide : mot-clé sans lettre ni chiffre (ou vide) → ce repli (un doublon sera refusé en aval). */
export const SLUG_SEO_REPLI = "article";

/** Mots vides du slug (lecture seule, partagés avec la règle de titre unique). */
export const MOTS_VIDES: ReadonlySet<string> = new Set([
  "le",
  "la",
  "les",
  "l",
  "un",
  "une",
  "des",
  "de",
  "du",
  "d",
  "et",
  "ou",
  "a",
  "au",
  "aux",
  "en",
  "dans",
  "pour",
  "par",
  "sur",
  "avec",
  "sans",
  "ce",
  "cet",
  "cette",
  "ces",
  "se",
  "sa",
  "son",
  "ses",
  "que",
  "qui",
  "est",
  "y",
]);

export function slugSeo(motCle: string, maxLen: number = SLUG_SEO_LONGUEUR_MAX): string {
  const mots = motCle
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .split(/[^a-z0-9]+/)
    .filter((m) => m.length > 0 && !MOTS_VIDES.has(m));

  const gardes: string[] = [];
  let longueur = 0;
  for (const mot of mots) {
    const suite = longueur + (gardes.length > 0 ? 1 : 0) + mot.length;
    if (suite > maxLen) break;
    gardes.push(mot);
    longueur = suite;
  }
  const slug = gardes.join("-");
  // Vide : seulement des mots vides, ou un premier mot plus long que `maxLen`. Jamais de slug vide.
  return slug.length > 0 ? slug : slugify(motCle, { maxLen, fallback: SLUG_SEO_REPLI });
}
