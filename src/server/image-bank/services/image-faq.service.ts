// G2 (Will, décision D1) — FAQ courte et vérifiable d'une image de la galerie.
//
// Les deux questions portent uniquement sur des faits de la fiche : la licence
// indiquée et la manière de citer l'image.
// Aucun prix, aucune promesse de résultat.
//
// Le texte visible et le JSON-LD `FAQPage` sortent de LA MÊME liste : ils ne
// peuvent pas diverger (exigence Google : réponse structurée identique au
// contenu affiché).

export type ImageFaqLocale = "fr" | "en";

export type ImageFaqItem = {
  question: string;
  answer: string;
};

/**
 * Construit les trois questions/réponses de la fiche.
 *
 * @param attribution  Ligne de crédit affichée sur la page (elle contient déjà
 *                     l'auteur, la licence et la source) — réutilisée telle
 *                     quelle pour que la réponse « comment citer » soit exacte.
 * @param licenseLabel Licence lisible de l'image (ex. « CC BY 4.0 »).
 */
export function buildImageFaqItems(args: {
  attribution: string;
  licenseLabel: string;
  locale: ImageFaqLocale;
}): ImageFaqItem[] {
  const { attribution, licenseLabel, locale } = args;

  if (locale === "en") {
    return [
      {
        question: "Is the image free to use?",
        answer: `Yes. It is published under the ${licenseLabel} license: you may reuse it, including commercially, provided you credit the author and the source.`,
      },
      {
        question: "How should I credit this image?",
        answer: attribution,
      },
    ];
  }

  return [
    {
      question: "L'image est-elle libre d'utilisation ?",
      answer: `Oui. Elle est publiée sous licence ${licenseLabel} : vous pouvez la réutiliser, y compris à des fins commerciales, à condition de créditer l'auteur et la source.`,
    },
    {
      question: "Comment citer cette image ?",
      answer: attribution,
    },
  ];
}

/**
 * Nœud `FAQPage` correspondant, destiné au `@graph` de la page.
 * Les libellés sont repris mot pour mot depuis `items` (visible = structuré).
 */
export function buildImageFaqJsonLd(args: {
  pageUrl: string;
  locale: ImageFaqLocale;
  items: ImageFaqItem[];
}): Record<string, unknown> & { "@type": "FAQPage"; "@id": string } {
  return {
    "@type": "FAQPage",
    "@id": `${args.pageUrl}#faq`,
    inLanguage: args.locale === "fr" ? "fr-FR" : "en-US",
    mainEntity: args.items.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };
}
