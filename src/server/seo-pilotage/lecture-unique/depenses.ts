/**
 * SOURCE UNIQUE des dépenses (lot C4 du plan I, 2026-12-07) : toute somme lue dans `CostLedger`
 * passe par ce module, en DOLLARS (la colonne est `costUsd`). Avant : l'accueil de la génération
 * (« Coût 7 j »), l'écran des coûts, la charge des liens et d'autres refaisaient chacun leur
 * somme. Le test `source-unique-des-chiffres.spec.ts` échoue si une autre agrégation réapparaît.
 *
 * Lecture seule. Argent : ne jamais convertir ici (l'euro, s'il est affiché, est calculé plus haut,
 * jamais stocké). Les erreurs sont laissées à l'appelant : une panne n'est pas « 0 $ ».
 */
import type { Prisma, PrismaClient } from "../../../../prisma/generated/client";

export type LecteurDepenses = Pick<PrismaClient, "costLedger">;

export interface FiltreDepenses {
  /** Dépenses à partir de cet instant (inclus). */
  readonly depuis?: Date;
  /** Dépenses d'un seul travail de génération. */
  readonly jobId?: string;
}

function ou(f: FiltreDepenses): Prisma.CostLedgerWhereInput {
  return {
    ...(f.jobId === undefined ? {} : { jobId: f.jobId }),
    ...(f.depuis === undefined ? {} : { timestamp: { gte: f.depuis } }),
  };
}

/** Total en dollars. */
export async function lireDepensesUsd(
  db: LecteurDepenses,
  filtre: FiltreDepenses = {},
): Promise<number> {
  const r = await db.costLedger.aggregate({ _sum: { costUsd: true }, where: ou(filtre) });
  return r._sum.costUsd ? Number(r._sum.costUsd) : 0;
}

export interface DepenseFournisseur {
  readonly provider: string;
  readonly costUsd: number;
  readonly tokensInput: number;
  readonly tokensOutput: number;
}

/** Dépenses par fournisseur depuis un instant. */
export async function lireDepensesParFournisseur(
  db: LecteurDepenses,
  depuis: Date,
): Promise<DepenseFournisseur[]> {
  const lignes = await db.costLedger.groupBy({
    by: ["provider"],
    _sum: { costUsd: true, tokensInput: true, tokensOutput: true },
    where: ou({ depuis }),
  });
  return lignes.map((p) => ({
    provider: p.provider,
    costUsd: p._sum.costUsd ? Number(p._sum.costUsd) : 0,
    tokensInput: p._sum.tokensInput ?? 0,
    tokensOutput: p._sum.tokensOutput ?? 0,
  }));
}
