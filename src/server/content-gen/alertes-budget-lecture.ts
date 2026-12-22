/**
 * C33 — Lecture des bannières « budget » pour l'en-tête de la console contenus.
 * Une bannière dont l'heure de reprise est passée ne s'affiche plus (le budget est reparti).
 */
import { prisma } from "@/lib/prisma";

export interface BanniereBudgetLue {
  readonly budget: string;
  readonly niveau: string;
  readonly message: string;
  readonly ecran: string;
}

export async function lireBannieresBudget(
  maintenant: Date = new Date(),
): Promise<BanniereBudgetLue[]> {
  const lignes = await prisma.contentGenConfig.findMany({
    where: { key: { startsWith: "budget_bloque_" } },
    select: { value: true },
  });
  const sortie: BanniereBudgetLue[] = [];
  for (const l of lignes) {
    const v = l.value as {
      actif?: boolean;
      budget?: string;
      niveau?: string;
      message?: string;
      ecran?: string;
      valableJusquAu?: string;
    } | null;
    if (!v?.actif || !v.message || !v.valableJusquAu) continue;
    if (Date.parse(v.valableJusquAu) <= maintenant.getTime()) continue;
    sortie.push({
      budget: v.budget ?? "",
      niveau: v.niveau ?? "bloque",
      message: v.message,
      ecran: v.ecran ?? "settings/policies",
    });
  }
  return sortie;
}
