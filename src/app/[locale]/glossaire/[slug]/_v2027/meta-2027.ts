import type { Metadata } from "next";
import { buildProductMetadata } from "@/lib/seo";
import { METAS_FICHES_2027 } from "@/content/contenu-2027/glossaire-ressources";
import {
  getGlossaryTermBySlug,
  glossaryMetaDescription,
  glossaryMetaTitle,
  isGlossaryTermIndexable,
} from "@/content/glossary-extension";

/** Métadonnées d'une fiche : title identique à l'ancien ; méta écrite à la main (surcouche) sinon méta actuelle. */
export async function metaFiche2027(slug: string): Promise<Metadata> {
  const term = getGlossaryTermBySlug(slug);
  if (!term) return {};
  const meta = await buildProductMetadata({
    locale: "fr",
    path: `/glossaire/${slug}`,
    title: glossaryMetaTitle(term.term),
    description: METAS_FICHES_2027[slug] ?? glossaryMetaDescription(slug, term.definition),
    alternates: { fr: `/glossaire/${slug}`, en: `/glossary/${slug}` },
  });
  if (!isGlossaryTermIndexable(slug)) {
    return {
      ...meta,
      robots: { index: false, follow: true, googleBot: { index: false, follow: true } },
    };
  }
  return meta;
}
