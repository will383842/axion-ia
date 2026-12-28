// Lectures de ce qui reste à dépenser, pour AVERTIR avant un lancement. Aucune écriture, aucun
// plafond appliqué ici. Une lecture en panne rend `null` (« non connu »), jamais un chiffre inventé.

import { prisma } from "@/lib/prisma";
import { depenseDuJourParisUsd } from "../queue/plafond-jour";
import { lireRestesClaude } from "../plan-365/plan-365-io";

export interface BudgetRestantLu {
  /** Dépense du générateur aujourd'hui (Paris) ; `null` = registre illisible. */
  readonly depenseJourUsd: number | null;
  /** Reste du jour des plafonds du contenu via Claude, s'ils sont posés. */
  readonly resteJourClaudeUsd: number | null;
  /** Le plus petit reste mensuel connu (fournisseurs de texte) ; `null` = non connu. */
  readonly resteMoisUsd: number | null;
}

async function depenseJour(maintenant: Date): Promise<number | null> {
  try {
    const d = await depenseDuJourParisUsd(maintenant);
    return Number.isFinite(d) && d >= 0 ? d : null;
  } catch {
    return null;
  }
}

async function restesFournisseurs(): Promise<number[]> {
  try {
    const lignes = await prisma.providerConfig.findMany({
      where: { provider: { in: ["openai", "anthropic"] } },
      select: {
        enabled: true,
        monthlyCapUsd: true,
        currentMonthSpentUsd: true,
        extraConfig: true,
      },
    });
    return lignes.flatMap((l) => {
      // Coupé par le plafond du mois : il ne reste rien. Coupé à la main : ce n'est pas un budget.
      const extra = l.extraConfig as Record<string, unknown> | null;
      if (!l.enabled) return extra?.["disabled_by_cost_cap"] ? [0] : [];
      const plafond = Number(l.monthlyCapUsd);
      const depense = Number(l.currentMonthSpentUsd);
      return plafond > 0 && Number.isFinite(depense) ? [plafond - depense] : [];
    });
  } catch {
    return [];
  }
}

export async function lireBudgetRestant(maintenant: Date): Promise<BudgetRestantLu> {
  const [depenseJourUsd, fournisseurs, claude] = await Promise.all([
    depenseJour(maintenant),
    restesFournisseurs(),
    lireRestesClaude(maintenant).catch(() => null),
  ]);
  const mois = [...fournisseurs, ...(claude ? [claude.resteMoisUsd] : [])];
  return {
    depenseJourUsd,
    resteJourClaudeUsd: claude ? Math.max(0, claude.resteJourUsd) : null,
    resteMoisUsd: mois.length === 0 ? null : Math.max(0, Math.min(...mois)),
  };
}
