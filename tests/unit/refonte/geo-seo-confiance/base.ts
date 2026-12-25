/**
 * Fausse base de données du lot : une brève et des fiches de connaissance d'EXEMPLE, tout le reste vide (comme au
 * build). Ces textes ne servent qu'à rendre les gabarits : ils ne sont publiés nulle part.
 */
const DATE = new Date("2026-12-15T09:00:00Z");
const FAIT =
  "En 2025, une part des entreprises de dix salariés ou plus utilise au moins une technologie d'IA. Le taux reste inégal selon la taille de l'entreprise. Il est relevé chaque année par la statistique publique.";

const traduction = (n: number) => ({
  slug: `fiche-${n}`,
  title: `Usage de l'IA dans les entreprises, relevé d'exemple numéro ${n}`,
  excerpt: FAIT,
  body: `<p>${FAIT}</p><p><em>Source : <a href="https://www.insee.fr/fr/statistiques/9025878">Insee Première</a></em></p>`,
  metaTitle: null,
  metaDescription: null,
  readingTime: 1,
  wordCount: 40,
  updatedAt: DATE,
});
const fiches = Array.from({ length: 60 }, (_, i) => ({
  id: `k${i + 1}`,
  type: "industry_use_case",
  publishedAt: DATE,
  translations: [traduction(i + 1)],
}));

const ARTICLE = {
  id: "a1",
  publishedAt: DATE,
  createdAt: DATE,
  readingTime: 3,
  newsSourceUrl: "https://exemple.invalid/source",
  newsSourceName: "Éditeur de l’outil",
  newsCategory: "Outils",
  publishedAtDateline: null,
  keyTakeaway: "À tester sur une seule boîte d’abord.",
  faqJson: [
    { question: "Qui décide de ce qui part ?", answer: "Vous. L’outil trie et propose." },
    { question: "Comment l’essayer ?", answer: "Sur une seule boîte, quelques jours." },
  ],
  featuredImage: null,
  featuredImageAltFr: null,
  featuredImagePhotographerName: null,
  featuredImagePhotographerUrl: null,
  indexationTier: "tier_1_indexable",
  category: { id: "c1", slug: "blog-audits-ia" },
  author: null,
};
const BREVE = {
  slug: "breve-1",
  title: "Trier ses e-mails avec un assistant IA",
  excerpt:
    "Un outil propose de classer la boîte mail par urgence. Il trie et suggère, la personne décide de ce qui part.",
  metaTitle: null,
  metaDescription: null,
  ogImage: null,
  body: "<h2>Ce que cela change</h2><p>Une boîte mail très remplie se lit mal.</p><h2>Ses limites</h2><p>Un message mal classé reste possible.</p>",
  bodyText: "Ce que cela change. Une boîte mail très remplie se lit mal.",
  updatedAt: DATE,
};

const CONNUS: Record<string, Record<string, unknown>> = {
  article: {
    findMany: async () => [{ ...ARTICLE, translations: [BREVE] }],
    count: async () => 1,
  },
  articleTranslation: { findFirst: async () => ({ ...BREVE, article: ARTICLE }) },
  knowledgeEntry: {
    findMany: async ({ take = 48, skip = 0 }: { take?: number; skip?: number }) =>
      fiches.slice(skip, skip + take),
    count: async () => fiches.length,
  },
  knowledgeTranslation: {
    findFirst: async () => ({ ...traduction(1), entry: fiches[0] }),
    findMany: async () => [],
  },
};
const vide = (methode: string): unknown =>
  methode === "count" ? 0 : methode.startsWith("find") && !/Many$/.test(methode) ? null : [];

export const fausseBase = () => ({
  prisma: new Proxy(
    {},
    {
      get: (_, modele: string) =>
        new Proxy(
          {},
          {
            get: (_m, methode: string) => CONNUS[modele]?.[methode] ?? (async () => vide(methode)),
          },
        ),
    },
  ),
});
