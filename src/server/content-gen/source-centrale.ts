/**
 * F149 — Source centrale : ce que lisent TOUS les générateurs, et où cela se branche.
 *
 * Aucun code d'exécution ici : un inventaire (INGREDIENTS) et une matrice par type de contenu
 * (MATRICE). Le catalogue de situations (« exemples types », jamais des clients réels) entre par
 * le point d'entrée unique `blocGuideConviction` (prompt-augmentation.ts), derrière
 * `CONTENU_GUIDE_CONVICTION_V1` ET `CONTENU_SITUATIONS_V1`.
 */
import type { ContentType } from "../../../prisma/generated/client";

/** Ingrédient → module qui le porte (chemins relatifs à `src/server/content-gen/`). */
export const INGREDIENTS = {
  kb: "kb-client.ts (retrieve)",
  voix: "brand/brand-voice.ts",
  conviction: "brand/guide-conviction.ts",
  positionnement: "brand/positionnement.ts",
  chiffres: "kb/chiffres-verifies.ts",
  glossaire: "brand/glossary-context.ts",
  contenuUtile: "brand/consigne-contenu-utile.ts",
  fiches: "prompt-augmentation.ts (blocGuideConviction)",
  situations: "prompt-augmentation.ts (blocGuideConviction → blocSituations)",
} as const;

export interface RegleSituations {
  /** Le type de contenu reçoit-il des situations types quand les deux interrupteurs sont allumés ? */
  readonly situations: boolean;
  readonly raison?: string;
}

export const MATRICE: Record<ContentType, RegleSituations> = {
  landing_ville: { situations: false, raison: "gelé" },
  blog_article: { situations: true },
  blog_from_rss: { situations: false, raison: "actus neutres" },
  blog_from_keywords: { situations: true },
  blog_from_title: { situations: true },
  comparison: { situations: true },
  guide_pilier: { situations: true },
  qa_derived: { situations: true },
  faq_standalone: { situations: true },
  long_tail_keyword: { situations: true },
  pain_point_solution: { situations: true },
  vs_comparator: { situations: true },
  alternative_to: { situations: true },
  top_x_in_y: { situations: true },
  how_to_x_in_y: { situations: true },
  best_for_x_in_y: { situations: true },
  calculator_roi: { situations: true },
  glossary_term: { situations: true },
  what_is_x: { situations: true },
  faq_geo: { situations: true },
  case_study_local: { situations: true },
  barometer_insight: { situations: false, raison: "sans KB, voulu" },
};
