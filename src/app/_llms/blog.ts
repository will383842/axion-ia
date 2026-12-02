// Section « ## Blog » de `llms.txt` et `llms-full.txt` (02/12/2026) : les articles publiés du
// blog, avec titre, URL et résumé court. Aucune liste en dur.
//
// 🔑 SOURCE UNIQUE : la liste des articles est celle du sitemap des articles
// (`/sitemap-blog.xml`), obtenue en appelant le MÊME builder (`sitemap({ id: "blog" })`, comme
// le fait la route du sitemap). Mêmes filtres (publié, tier 1, plancher de qualité, slugs
// routables, retrait des études de cas non conformes), mêmes URL canoniques : un article hors
// sitemap n'entre pas ici, et inversement. Seuls le titre et le résumé sont lus ensuite en base.
//
// Stub-aware (ADR 0026) : au build, `DATABASE_URL=stub.invalid` → section vide ; la route est
// en ISR (revalidate), le stub n'est donc jamais figé. Jamais d'exception : une base muette
// donne une section absente, pas un `llms.txt` en erreur.

import sitemap from "@/app/sitemap";
import { prisma } from "@/lib/prisma";

export interface ArticleBlogLlms {
  readonly titre: string;
  readonly url: string;
  readonly resume: string;
}

/** Nombre maximal d'articles listés (le sitemap en admet 45 000 ; un fichier de texte non). */
export const BLOG_LLMS_MAX = 500;
const RESUME_MAX = 180;

/** Un article du blog = `/fr/blog/<slug>` (un seul segment après `blog` ; les taxonomies en ont deux). */
const MOTIF_ARTICLE = /\/fr\/blog\/([^/?#]+)$/;

/** Texte d'une ligne de liste : une seule ligne, sans crochets, borné à `max` caractères. */
export function resumeCourt(texte: string | null | undefined, max = RESUME_MAX): string {
  const t = (texte ?? "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (t.length <= max) return t;
  const coupe = t.slice(0, max - 1);
  const dernierEspace = coupe.lastIndexOf(" ");
  return `${(dernierEspace > 60 ? coupe.slice(0, dernierEspace) : coupe).trimEnd()}…`;
}

function titreSansCrochets(titre: string): string {
  return titre.replace(/[[\]]/g, "").replace(/\s+/g, " ").trim();
}

export async function articlesBlogPourLlms(): Promise<ReadonlyArray<ArticleBlogLlms>> {
  if (process.env.DATABASE_URL?.includes("stub.invalid")) return [];
  try {
    const entrees = await sitemap({ id: Promise.resolve("blog") });
    const parSlug = new Map<string, { url: string; date: number }>();
    for (const e of entrees) {
      const m = MOTIF_ARTICLE.exec(e.url);
      const slug = m?.[1];
      if (!slug || parSlug.has(slug)) continue;
      const d = e.lastModified ? new Date(e.lastModified).getTime() : 0;
      parSlug.set(slug, { url: e.url, date: Number.isNaN(d) ? 0 : d });
    }
    if (parSlug.size === 0) return [];
    const lignes = await prisma.articleTranslation.findMany({
      where: { locale: "fr", slug: { in: [...parSlug.keys()] } },
      select: { slug: true, title: true, excerpt: true, metaDescription: true },
    });
    return lignes
      .filter((l) => parSlug.has(l.slug))
      .sort((a, b) => (parSlug.get(b.slug)?.date ?? 0) - (parSlug.get(a.slug)?.date ?? 0))
      .slice(0, BLOG_LLMS_MAX)
      .map((l) => ({
        titre: titreSansCrochets(l.title),
        url: parSlug.get(l.slug)?.url ?? "",
        resume: resumeCourt(l.excerpt || l.metaDescription),
      }))
      .filter((a) => a.titre !== "" && a.url !== "");
  } catch {
    return [];
  }
}

/** Section « ## Blog » ; chaîne vide quand aucun article n'est publié (aucune mention du blog). */
export function sectionBlogLlms(articles: ReadonlyArray<ArticleBlogLlms>, siteUrl: string): string {
  if (articles.length === 0) return "";
  const site = siteUrl.replace(/\/+$/, "");
  const lignes = articles.map((a) => `- [${a.titre}](${a.url})${a.resume ? `: ${a.resume}` : ""}`);
  return `## Blog\n\nLes articles publiés du blog, du plus récent au plus ancien. Tous les articles : ${site}/fr/blog. Flux RSS : ${site}/fr/blog/feed.xml\n\n${lignes.join("\n")}\n\n`;
}
