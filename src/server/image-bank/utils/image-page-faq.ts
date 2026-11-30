/**
 * FAQ de la page détail `/galerie/[slug]` — source UNIQUE du texte.
 *
 * La même liste alimente le rendu visible (la page) et le nœud `FAQPage`
 * du graphe JSON-LD (`buildImageDetailGraph`). Un seul tableau, donc un seul
 * texte : ce que Google lit dans les données structurées est exactement ce
 * que la personne voit à l'écran.
 *
 * Trois questions maximum, sans promesse commerciale ni prix (doctrine
 * éditoriale du site) : licence, citation, transparence IA.
 */

export type ImageFaqEntry = { question: string; answer: string };

export function buildImageFaq(args: { attribution: string }): ImageFaqEntry[] {
  return [
    {
      question: "Sous quelle licence cette image est-elle publiée ?",
      answer:
        "Cette image est publiée sous licence Creative Commons CC BY 4.0. Elle peut être réutilisée, y compris à des fins commerciales, à condition de créditer l'auteur et de conserver la mention de licence.",
    },
    {
      question: "Comment citer cette image ?",
      answer: `Recopiez la mention d'attribution affichée sur cette page : ${args.attribution}`,
    },
    {
      question: "Cette image a-t-elle été générée par une intelligence artificielle ?",
      answer:
        "Oui. Cette image a été générée par un outil d'intelligence artificielle, puis sélectionnée et publiée par Axion-IA. La création est attribuée à Williams Jullin.",
    },
  ];
}

export function buildFaqPageJsonLd(args: {
  pageUrl: string;
  entries: ImageFaqEntry[];
}): Record<string, unknown> {
  return {
    "@type": "FAQPage",
    "@id": `${args.pageUrl}#faq`,
    mainEntity: args.entries.map((entry) => ({
      "@type": "Question",
      name: entry.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: entry.answer,
      },
    })),
  };
}
