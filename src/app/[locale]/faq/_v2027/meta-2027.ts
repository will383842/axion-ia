/**
 * Métadonnées des pages FAQ et AI Act v2027 : mêmes URL, mêmes canoniques, mêmes hreflang que les anciennes pages
 * (`buildProductMetadata`) ; titres et descriptions de FICHE-SEO. La marque est ajoutée UNE fois par le gabarit.
 * Le flux RSS reste annoncé sur le hub et les fiches (il n'est pas dans la maquette, il est conservé).
 */
import type { Metadata } from "next";

import { buildProductMetadata, truncateMetaDescription } from "@/lib/seo";

import { AI_ACT, CHEMIN_FAQ, HUB, SLUG_AI_ACT, THEMATIQUES } from "./contenu-2027";
import { enBref, themeParSlug, type QuestionFaq2027 } from "./donnees-2027";
import { METAS_FICHES_FAQ_2027 } from "./metas-fiches-2027";

const FLUX = "https://axion-ia.com/fr/faq/feed.xml";

export async function metaHub(): Promise<Metadata> {
  const meta = await buildProductMetadata({
    locale: "fr",
    path: CHEMIN_FAQ,
    title: HUB.titreMeta,
    description: HUB.descriptionMeta,
  });
  return { ...meta, alternates: { ...meta.alternates, types: { "application/rss+xml": FLUX } } };
}

export async function metaThematique(slug: string): Promise<Metadata> {
  const theme = themeParSlug(slug);
  if (!theme) return {};
  return buildProductMetadata({
    locale: "fr",
    path: `${CHEMIN_FAQ}/par-thematique/${slug}`,
    title: theme.titre.replace(/\s·\sAxion-IA\.com$/, ""),
    description: theme.meta,
  });
}

/** Description d'une fiche : texte propre (`metas-fiches-2027`), sinon celui du corpus, sinon le début de la réponse. */
export function descriptionFiche(q: QuestionFaq2027): string {
  return truncateMetaDescription(
    METAS_FICHES_FAQ_2027[q.id]?.description ?? q.metaDescription ?? enBref(q.reponse),
  );
}

export async function metaFiche(q: QuestionFaq2027): Promise<Metadata> {
  const meta = await buildProductMetadata({
    locale: "fr",
    path: `${CHEMIN_FAQ}/${q.id}`,
    title: (METAS_FICHES_FAQ_2027[q.id]?.titre ?? q.metaTitre ?? q.q).replace(
      /\s·\sAxion-IA\.com$/,
      "",
    ),
    description: descriptionFiche(q),
    rssFeed: "/fr/faq/feed.xml",
  });
  return meta;
}

export async function metaAiAct(): Promise<Metadata> {
  return buildProductMetadata({
    locale: "fr",
    path: `${CHEMIN_FAQ}/${SLUG_AI_ACT}`,
    title: AI_ACT.titreMeta,
    description: AI_ACT.descriptionMeta,
    ogImageAlt: AI_ACT.ogAlt,
    rssFeed: "/fr/faq/feed.xml",
  });
}

export async function metaThematiques(): Promise<Metadata> {
  return buildProductMetadata({
    locale: "fr",
    path: `${CHEMIN_FAQ}/par-thematique`,
    title: THEMATIQUES.titreMeta,
    description: THEMATIQUES.descriptionMeta,
  });
}
