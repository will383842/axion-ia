// Budget du mois : le fournisseur le plus près de son plafond mensuel. Jamais une somme : chaque
// plafond arrête son propre fournisseur.

import type { CostsStats } from "@/server/actions/content-gen/geo";

export interface BudgetFournisseur {
  readonly nom: string;
  readonly depense: number;
  readonly plafond: number;
  /** Arrondi vers le bas : 100 seulement quand le plafond est atteint. */
  readonly pourcent: number;
  /** Coupé parce que son plafond est atteint. */
  readonly arrete: boolean;
}

/** `null` : aucun fournisseur en service n'a de plafond. */
export type BudgetDuMois = BudgetFournisseur | null;

const NOMS: Readonly<Record<string, string>> = {
  openai: "OpenAI",
  anthropic: "Claude (Anthropic)",
  perplexity: "Perplexity",
  unsplash: "Unsplash",
  gpt_image: "Images OpenAI",
};

export function budgetDuMois(stats: CostsStats): BudgetDuMois {
  const lignes = stats.providers
    // Désactivés écartés, sauf celui que son plafond vient de couper : c'est l'arrêt à montrer.
    .filter((p) => (p.enabled || p.coupeParPlafond) && p.monthlyCapUsd > 0)
    .map((p) => ({
      nom: NOMS[p.provider] ?? p.provider,
      depense: p.currentMonthSpentUsd,
      plafond: p.monthlyCapUsd,
      pourcent: Math.floor((p.currentMonthSpentUsd * 100) / p.monthlyCapUsd + 1e-9),
      arrete: p.coupeParPlafond,
      part: p.currentMonthSpentUsd / p.monthlyCapUsd,
    }))
    .sort((a, b) => Number(b.arrete) - Number(a.arrete) || b.part - a.part);
  const premier = lignes[0];
  if (!premier) return null;
  const { nom, depense, plafond, pourcent, arrete } = premier;
  return { nom, depense, plafond, pourcent, arrete };
}
