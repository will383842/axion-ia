import { slugify } from "@/lib/slug";
import { SLUG_SEO_REPLI, slugSeo } from "../chaine/branchement/slug-seo";

/**
 * Slug d'un NOUVEL article généré — refus des doublons (2026-09-26).
 *
 * Avant : un slug déjà pris était suffixé `-2`, `-3`, … (anti-collision du
 * 2026-07-01, pour éviter le crash sur `@@unique([locale, slug])`). Mesuré le
 * 2026-09-26 via Search Console : ces suffixes publiaient de VRAIS doublons —
 * `meilleures-certifications-ia-france-2026-comparatif` existait en 5 versions
 * au titre quasi identique, `formation-ia-dirigeants-pme` en 3. Le keyword-lock
 * n'empêche que la génération CONCURRENTE : une fois le premier article publié,
 * le lock est relâché et le même sujet peut revenir des semaines plus tard.
 * Google n'indexe pas ces quasi-doublons et ils diluent la confiance du site.
 *
 * Désormais : un slug déjà pris = sujet déjà couvert → on refuse de publier
 * (retour `null`), l'appelant marque le job en échec avec la raison.
 */
export async function resolveNewArticleSlug(
  candidate: string,
  slugTaken: (slug: string) => Promise<boolean>,
): Promise<string | null> {
  // Un slug vide n'est jamais accepté (il serait publié à la racine de /blog/).
  if (candidate.trim().length === 0) return null;
  return (await slugTaken(candidate)) ? null : candidate;
}

/** `ArticleTranslation.slug` est en VarChar(255) (schema.prisma). */
export const SLUG_COLONNE_MAX = 255;
export const SLUG_ASCII_PROPRE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Slug ASCII d'un article généré (`[a-z0-9-]`). Le slug proposé par le générateur
 * peut porter des accents (cas `plan-trump-autorégulation-tech-risques-ia`, illisible
 * pour tout navigateur) : on le normalise toujours, puis on retombe sur le titre,
 * puis sur `article-<repli>`.
 */
export function slugAsciiArticle(slugPropose: unknown, titre: string, repli: string): string {
  // Un slug DÉJÀ ASCII est gardé tel quel, même au-delà de la coupe à 80 de
  // `slugify` : la colonne `ArticleTranslation.slug` est en VarChar(255), et des
  // slugs ASCII de 81 à 255 caractères existent. Les couper ferait croire à un
  // renommage (donc un 301 inutile) sur un refresh dont le générateur renvoie le
  // même slug. Seul un slug accentué ou mal formé passe par `slugify`.
  if (
    typeof slugPropose === "string" &&
    slugPropose.length <= SLUG_COLONNE_MAX &&
    SLUG_ASCII_PROPRE.test(slugPropose)
  ) {
    return slugPropose;
  }
  const propose = typeof slugPropose === "string" ? slugify(slugPropose) : "";
  const secours = SLUG_ASCII_PROPRE.test(repli) ? repli : slugify(repli);
  // Jamais de slug vide, même si le titre et le repli n'ont ni lettre ni chiffre.
  return propose || slugify(titre) || secours || "article";
}

/**
 * Slug d'un NOUVEL article (règle de titre unique, 21 types) : `slugSeo(motCle)` quand le mot-clé
 * en donne un (mots vides retirés, mots entiers), sinon le slug proposé par le générateur, puis le
 * titre, puis le repli (`slugAsciiArticle`). Jamais appelé sur le chemin REFRESH : une URL déjà
 * publiée n'est pas renommée.
 */
export function slugNouvelArticle(
  motCle: string | null | undefined,
  slugPropose: unknown,
  titre: string,
  repli: string,
): string {
  const mot = (motCle ?? "").trim();
  if (mot !== "") {
    const seo = slugSeo(mot);
    if (seo !== "" && seo !== SLUG_SEO_REPLI) return seo;
  }
  return slugAsciiArticle(slugPropose, titre, repli);
}

/**
 * Rename effectif d'un slug sur le chemin REFRESH. Un slug ASCII propre déjà publié n'est
 * JAMAIS renommé (une URL de moins dans Google), même si le générateur en propose un autre
 * ou n'en propose aucun (repli sur le titre) ; seul un slug accentué ou mal formé l'est.
 */
export function refreshRenommeLeSlug(slugConserve: string | null, slugRegenere: string): boolean {
  return (
    slugConserve !== null && !SLUG_ASCII_PROPRE.test(slugConserve) && slugRegenere !== slugConserve
  );
}
