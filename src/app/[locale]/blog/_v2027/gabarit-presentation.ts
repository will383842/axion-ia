import type { GabaritArticle } from "@/server/content-gen/blog/gabarits";

/** Pastille affichée sous la rubrique (le gabarit « analyse » est le cas courant : pas de pastille). */
export const LIBELLE_GABARIT_2027: Record<GabaritArticle, string | null> = {
  analyse: null,
  guide: "Guide",
  comparatif: "Comparatif",
  selection: "Sélection",
  cas: "Démarche concrète",
  definition: "Définition",
  faq: "Questions-réponses",
  chiffres: "Chiffres clés",
};
