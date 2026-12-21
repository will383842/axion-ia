/**
 * Données structurées des pages FAQ et AI Act v2027. Règle de Williams (16/12) : un `FAQPage` seulement là où la
 * réponse est VISIBLE, avec le même texte. Hub : `CollectionPage` + `ItemList` (aucun `FAQPage`). Thématique :
 * `CollectionPage` + `FAQPage` de toutes les questions. Fiche : `WebPage` + `FAQPage` d'une question (plus de `QAPage`).
 * AI Act : `WebPage` (sujet = le règlement) + `FAQPage` de six questions. Le `BreadcrumbList` est émis par `FilAriane`.
 */
import { FOUNDER_PERSON_ID } from "@/lib/brand";
import { SITE_URL, buildCollectionPageJsonLd, buildFaqJsonLd, buildWebPageJsonLd } from "@/lib/seo";

import { AI_ACT, CHEMIN_FAQ, DATE_MAJ_ISO, HUB, SLUG_AI_ACT } from "./contenu-2027";
import {
  THEMES,
  questionsDuTheme,
  resumeReponse,
  texteReponse,
  themeParSlug,
  type QuestionFaq2027,
} from "./donnees-2027";

const url = (chemin: string) => `${SITE_URL}/fr${chemin}`;
const SELECTEURS = ["#hero-heading", "[data-en-bref]"];

export function jsonLdHub() {
  return [
    buildCollectionPageJsonLd({
      locale: "fr",
      path: CHEMIN_FAQ,
      name: HUB.h1,
      description: HUB.descriptionMeta,
      dateModified: DATE_MAJ_ISO,
      breadcrumb: { "@id": `${url(CHEMIN_FAQ)}#breadcrumb` },
      speakable: { selectors: SELECTEURS },
      mainEntity: {
        "@type": "ItemList",
        itemListElement: THEMES.map((t, i) => ({
          "@type": "ListItem",
          position: i + 1,
          name: t.label,
          url: url(`${CHEMIN_FAQ}/par-thematique/${t.slug}`),
        })),
      },
    }),
  ];
}

export function jsonLdThematique(slug: string) {
  const theme = themeParSlug(slug);
  if (!theme) return [];
  const chemin = `${CHEMIN_FAQ}/par-thematique/${slug}`;
  return [
    buildCollectionPageJsonLd({
      locale: "fr",
      path: chemin,
      name: theme.h1,
      description: theme.meta,
      dateModified: DATE_MAJ_ISO,
      breadcrumb: { "@id": `${url(chemin)}#breadcrumb` },
      speakable: { selectors: SELECTEURS },
    }),
    buildFaqJsonLd({
      items: questionsDuTheme(slug).map((q) => ({ question: q.q, answer: resumeReponse(q) })),
      dateModified: DATE_MAJ_ISO,
      speakable: false,
    }),
  ];
}

export function jsonLdFiche(q: QuestionFaq2027, description: string) {
  const chemin = `${CHEMIN_FAQ}/${q.id}`;
  return [
    buildWebPageJsonLd({
      locale: "fr",
      path: chemin,
      name: q.q,
      description,
      dateModified: DATE_MAJ_ISO,
      breadcrumb: { "@id": `${url(chemin)}#breadcrumb` },
      speakable: { selectors: SELECTEURS },
      extra: { author: { "@id": FOUNDER_PERSON_ID } },
    }),
    buildFaqJsonLd({
      items: [{ question: q.q, answer: texteReponse(q) }],
      dateModified: DATE_MAJ_ISO,
      speakable: false,
    }),
  ];
}

export function jsonLdAiAct() {
  const chemin = `${CHEMIN_FAQ}/${SLUG_AI_ACT}`;
  return [
    buildWebPageJsonLd({
      locale: "fr",
      path: chemin,
      name: AI_ACT.h1Texte,
      description: AI_ACT.descriptionMeta,
      dateModified: DATE_MAJ_ISO,
      extra: { author: { "@id": `${SITE_URL}/#organization` } },
      breadcrumb: { "@id": `${url(chemin)}#breadcrumb` },
      speakable: { selectors: SELECTEURS },
      about: { "@type": "Legislation", name: AI_ACT.sourceNom, url: AI_ACT.sourceUrl },
    }),
    buildFaqJsonLd({
      items: AI_ACT.faq.map((f) => ({ question: f.q, answer: f.r })),
      authorId: `${SITE_URL}/#organization`,
      dateModified: AI_ACT.majIso,
      speakable: false,
    }),
  ];
}
