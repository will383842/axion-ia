// Dépense du mois face au total des plafonds mensuels des fournisseurs.

import type { CostsStats } from "@/server/actions/content-gen/geo";

export interface BudgetDuMois {
  readonly depense: number;
  /** `null` : aucun plafond mensuel réglé. */
  readonly plafond: number | null;
  readonly pourcent: number | null;
}

export function budgetDuMois(stats: CostsStats): BudgetDuMois {
  const total = stats.providers.reduce((s, p) => s + Math.max(0, p.monthlyCapUsd), 0);
  const plafond = total > 0 ? total : null;
  return {
    depense: stats.totalMonthUsd,
    plafond,
    pourcent: plafond === null ? null : Math.round((stats.totalMonthUsd / plafond) * 100),
  };
}
