/**
 * Données structurées des pages FAQ et « Former vos équipes » v2027. Règle de Williams (16/12) : un `FAQPage` seulement là où la
 * réponse est VISIBLE, avec le même texte. Hub : `CollectionPage` + `ItemList`, et un `FAQPage` des SEULES questions
 * dont la réponse est à l'écran (les cartes « pour démarrer »), jamais des questions de l'index, qui n'ont pas de
 * réponse visible. Thématique : `CollectionPage` + `ItemList` des questions + `FAQPage` de toutes les questions.
 * Fiche : `WebPage` + `FAQPage` d'une question (plus de `QAPage`) + `Person` du fondateur (l'auteur cité par `@id`).
 * Former vos équipes : `WebPage` + `FAQPage` de six questions. Le `BreadcrumbList` est émis par `FilAriane`.
 */
import { FOUNDER_PERSON_ID } from "@/lib/brand";
import { noeudImageDePartage, type ImageDePartage } from "@/lib/seo/image-de-partage";
import { SITE_URL, buildCollectionPageJsonLd, buildFaqJsonLd, buildWebPageJsonLd } from "@/lib/seo";
import { buildPersonWilliamsJsonLd } from "@/lib/seo/williams-person";

import { AI_ACT, CHEMIN_FAQ, DATE_MAJ_ISO, HUB, SLUG_AI_ACT, resoudre, typo } from "./contenu-2027";
import {
  THEMES,
  questionParId,
  questionsDuTheme,
  resumeReponse,
  texteReponse,
  themeParSlug,
  type QuestionFaq2027,
} from "./donnees-2027";

const url = (chemin: string) => `${SITE_URL}/fr${chemin}`;
const SELECTEURS = ["#hero-heading", "[data-en-bref]"];

/**
 * Les questions du hub dont la réponse est VISIBLE : les cartes « pour démarrer ». Une seule source pour l'écran
 * (`CorpsHub`) et pour le `FAQPage` : même question, même texte au caractère près (espaces insécables compris).
 */
export function questionsVisiblesHub(): Array<{ id: string; q: string; r: string }> {
  return HUB.depart.flatMap((id) => {
    const q = questionParId(id);
    return q ? [{ id, q: q.q, r: typo(resoudre(HUB.departTexte[id] ?? resumeReponse(q))) }] : [];
  });
}

export function jsonLdHub(imagePartage?: ImageDePartage | null) {
  const visibles = questionsVisiblesHub();
  return [
    buildCollectionPageJsonLd({
      locale: "fr",
      path: CHEMIN_FAQ,
      // Image principale portée par CE nœud : jamais un second `CollectionPage` sur la page.
      ...(imagePartage
        ? { extra: { primaryImageOfPage: { "@id": `${imagePartage.url}#image` } } }
        : {}),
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
    ...(imagePartage
      ? [{ "@context": "https://schema.org", ...noeudImageDePartage(imagePartage) }]
      : []),
    ...(visibles.length > 0
      ? [
          {
            ...buildFaqJsonLd({
              items: visibles.map((v) => ({ question: v.q, answer: v.r })),
              dateModified: DATE_MAJ_ISO,
              speakable: false,
            }),
            "@id": `${url(CHEMIN_FAQ)}#faq`,
            isPartOf: { "@id": `${url(CHEMIN_FAQ)}#collectionpage` },
          },
        ]
      : []),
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
      // ItemList de l'ancienne page, rebranchée comme sur le hub : une entrée par question visible, vers sa fiche.
      mainEntity: {
        "@type": "ItemList",
        numberOfItems: questionsDuTheme(slug).length,
        itemListElement: questionsDuTheme(slug).map((q, i) => ({
          "@type": "ListItem",
          position: i + 1,
          name: q.q,
          url: url(`${CHEMIN_FAQ}/${q.id}`),
        })),
      },
    }),
    buildFaqJsonLd({
      items: questionsDuTheme(slug).map((q) => ({ question: q.q, answer: resumeReponse(q) })),
      dateModified: DATE_MAJ_ISO,
      speakable: false,
    }),
  ];
}

export function jsonLdFiche(q: QuestionFaq2027, description: string) {
  // `workLocation` écarté : son libellé porte le nom de marque sans « .com » (source : `lib/seo/williams-person`).
  const { workLocation: _lieu, ...fondateur } = buildPersonWilliamsJsonLd("fr");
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
    // `Person` de l'ancienne fiche, rebranché : l'auteur cité par `@id` est de nouveau défini sur la page.
    fondateur,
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
    }),
    buildFaqJsonLd({
      items: AI_ACT.faq.map((f) => ({ question: f.q, answer: f.r })),
      authorId: `${SITE_URL}/#organization`,
      dateModified: AI_ACT.majIso,
      speakable: false,
    }),
  ];
}
