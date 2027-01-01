// Ce qu'il faut pour les gestes sur un article en ligne ou retiré : lecture seule, réservée à la
// page de la fiche pour les rôles qui écrivent (le contrôle est fait par la page, puis par chaque action).

import { prisma } from "@/lib/prisma";
import { textesFaq } from "@/server/content-gen/publication/remplacer-hors-corps";

export interface GestesArticle {
  readonly id: string;
  readonly statut: string;
  readonly surGoogle: boolean;
  /** `updatedAt` vu à l'affichage : un texte changé entre-temps fait refuser l'enregistrement. */
  readonly majVue: string;
  readonly titre: string;
  readonly slug: string;
  readonly extrait: string;
  readonly metaTitre: string;
  readonly metaDescription: string;
  readonly corps: string;
  readonly horsCorps: ReadonlyArray<{
    readonly nom: string;
    readonly textes: ReadonlyArray<string>;
  }>;
}

export async function lireGestes(id: string): Promise<GestesArticle | null> {
  const a = await prisma.article.findUnique({
    where: { id },
    include: { translations: { where: { locale: "fr" }, take: 1 } },
  });
  const t = a?.translations[0];
  if (!a || !t) return null;
  return {
    id: a.id,
    statut: a.status,
    surGoogle: a.indexationTier === "tier_1_indexable",
    majVue: a.updatedAt.toISOString(),
    titre: t.title,
    slug: t.slug,
    extrait: t.excerpt ?? "",
    metaTitre: t.metaTitle ?? "",
    metaDescription: t.metaDescription ?? "",
    corps: t.body,
    horsCorps: [
      { nom: "Point clé", textes: a.keyTakeaway ? [a.keyTakeaway] : [] },
      { nom: "Questions-réponses", textes: textesFaq(a.faqJson) },
      { nom: "Citation d'expert", textes: a.expertQuoteText ? [a.expertQuoteText] : [] },
      { nom: "Réponse directe", textes: a.directAnswer ? [a.directAnswer] : [] },
      { nom: "Extrait", textes: t.excerpt ? [t.excerpt] : [] },
    ],
  };
}
