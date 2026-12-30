/**
 * Purge de l'edge Cloudflare quand un article est RETIRÉ (archivage, rétrogradation,
 * rollback, suppression). Sans elle, `revalidatePath` ne rafraîchit que l'origine et
 * l'edge continue de servir le texte fautif (1 h sur les hubs, 24 h sur l'éditorial).
 *
 * Mêmes chemins que la publication (content-publish-worker) : page canonique (guide,
 * actualité ou blog), listes, sitemaps. Best-effort : un échec de purge ne doit jamais
 * faire échouer le retrait déjà écrit en base.
 *
 * Fichier SANS "use server" (helper interne, pas un point d'entrée).
 */

import { revalidatePath } from "next/cache";
import { revalidateAndPurge } from "@/server/cache/revalidate-and-purge";
import { prisma } from "@/lib/prisma";
import { buildArticlePath } from "@/server/content-gen/indexing/url-builder";

export function cheminsArticleRetire(input: {
  readonly slug: string;
  readonly isNews: boolean;
}): string[] {
  const canonique = buildArticlePath({ slug: input.slug, isNews: input.isNews });
  return Array.from(
    new Set([
      canonique,
      `/fr/blog/${input.slug}`,
      `/fr/guides/${input.slug}`,
      ...(input.isNews ? [`/fr/actualites/${input.slug}`, "/fr/actualites"] : []),
      "/fr/blog",
      "/fr/guides",
      "/sitemap.xml",
      "/sitemap-index.xml",
      ...(input.isNews ? ["/sitemap-news.xml"] : []),
    ]),
  );
}

export async function purgerArticleRetire(
  input: { readonly slug: string; readonly isNews: boolean },
  contexte: string,
): Promise<void> {
  try {
    await revalidateAndPurge(cheminsArticleRetire(input), (c) => revalidatePath(c), contexte);
  } catch (err) {
    console.warn(`[article-purge] ${contexte} — purge échouée pour ${input.slug} :`, err);
  }
}

/** Adresses des questions de FAQ publiées tirées d'un article. Panne : aucune, sans lever. */
export async function adressesFaqDeLArticle(articleId: string): Promise<string[]> {
  try {
    const lignes = await prisma.fAQ.findMany({
      where: { parentArticleId: articleId, status: "published" },
      select: { slug: true },
    });
    return lignes.map((l) => `/fr/faq/${l.slug}`);
  } catch (err) {
    console.warn(`[article-purge] questions de FAQ illisibles pour ${articleId} :`, err);
    return [];
  }
}

/**
 * Rafraîchit la FAQ publique après le retrait ou la remise en ligne d'un article : les lectures
 * publiques suivent l'état de l'article (`faq-article-en-ligne`), les pages en cache non. Au mieux.
 */
export async function rafraichirFaqDeLArticle(
  articleId: string,
  contexte: string,
  adresses?: ReadonlyArray<string>,
): Promise<void> {
  const pages = adresses ?? (await adressesFaqDeLArticle(articleId));
  if (pages.length === 0) return;
  try {
    await revalidateAndPurge(
      ["/fr/faq", "/fr/faq/par-thematique", "/fr/faq/par-thematique/general", ...pages],
      (c) => revalidatePath(c),
      `${contexte}-faq`,
    );
  } catch (err) {
    console.warn(`[article-purge] ${contexte} : FAQ non rafraîchie pour ${articleId} :`, err);
  }
}
