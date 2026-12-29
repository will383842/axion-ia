/** Alerte « budget de l'article atteint » : une seule par article et par palier de budget. */
import { depsParDefaut } from "../alertes-budget";
import { alertBudgetArticle } from "../shared/content-gen-alerts";
import { rallongeBudgetUsd } from "./budget-article";

export interface DepsAlerteArticle {
  readonly poserMarqueur: (cle: string, ttlSec: number) => Promise<boolean>;
  readonly libererMarqueur: (cle: string) => Promise<void>;
  readonly alerter: (jobId: string, avecTexte: boolean) => Promise<boolean>;
}

function depsReelles(): DepsAlerteArticle {
  const { poserMarqueur, libererMarqueur } = depsParDefaut();
  return { poserMarqueur, libererMarqueur, alerter: alertBudgetArticle };
}

/** Ne lève jamais. Sans marqueur (Redis muet), rien ne part : mieux vaut se taire que répéter. */
export async function signalerBudgetArticle(
  jobId: string,
  charge: unknown,
  avecTexte: boolean,
  deps: DepsAlerteArticle = depsReelles(),
): Promise<void> {
  try {
    const cle = `alerte-budget-article:${jobId}:${rallongeBudgetUsd(charge)}`;
    if (!(await deps.poserMarqueur(cle, 90 * 86_400))) return;
    if (!(await deps.alerter(jobId, avecTexte))) await deps.libererMarqueur(cle);
  } catch (err) {
    console.warn(
      "[budget-article] alerte non envoyée:",
      err instanceof Error ? err.message : String(err),
    );
  }
}
