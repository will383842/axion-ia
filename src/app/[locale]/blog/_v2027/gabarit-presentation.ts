import type { GabaritArticle } from "@/server/content-gen/blog/gabarits";
import { GABARITS_2027 } from "./gabarits";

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

/** Seuls ces types sont ajoutés au JSON-LD de la page : HowTo (guide) et ItemList (comparatif). */
const TYPE_PAR_GABARIT: Partial<Record<GabaritArticle, string>> = {
  guide: "HowTo",
  comparatif: "ItemList",
};

/**
 * JSON-LD propre au gabarit, calculé sur le corps du générateur (jamais modifié). Un seul nœud
 * du type attendu, sans `@context`, sans `BlogPosting` ni `BreadcrumbList` (déjà émis par la page).
 */
export function jsonLdDuGabarit2027(
  gabarit: GabaritArticle,
  e: { html: string; titre: string; pageUrl: string; categorySlug: string | null },
): Array<Record<string, unknown>> {
  const type = TYPE_PAR_GABARIT[gabarit];
  if (!type) return [];
  const sortie = GABARITS_2027[gabarit]({ ...e, villeNom: null });
  const noeud = sortie.jsonLdEnPlus.find((n) => n["@type"] === type);
  if (!noeud) return [];
  const { "@context": _contexte, ...reste } = noeud;
  return [reste];
}
