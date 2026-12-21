/**
 * Plan 365 — vue de la console « Plan 365 » (module PUR). Un sujet reporté, en reprise, bloqué ou
 * au titre périmé n'est jamais silencieux : il est listé avec sa raison et, si une personne peut
 * le remettre en jeu, avec ce qu'il faut pour le faire.
 */

import { jourParis, sujetsDus, sujetsPerimes } from "./plan-365";
import {
  diagnostiquerJobPlan,
  ESSAIS_REPRISE_PLAN_MAX,
  type CategorieJobPlan,
  type JobPlanVue,
} from "./reprise";
import type { SujetPlan365 } from "./types";

export interface LigneSujetVue {
  readonly id: string;
  readonly n: number;
  readonly jourCible: string;
  readonly question: string;
}
export interface LigneReporteVue extends LigneSujetVue {
  readonly joursDeRetard: number;
}
export interface LigneJobVue extends LigneSujetVue {
  readonly jobId: string;
  readonly categorie: CategorieJobPlan;
  readonly raison: string;
  readonly essais: number;
  readonly essaisMax: number;
}
/** Job du plan que la voie API de la chaîne a reporté (visible : il repart au matin suivant). */
export interface LigneReportChaineVue extends LigneSujetVue {
  readonly jobId: string;
  readonly detail: string;
}
export interface VuePlan365 {
  readonly jour: string;
  /** Jobs reportés par la chaîne (`chaine_reportee`), jamais silencieux. */
  readonly reportesVoieApi: ReadonlyArray<LigneReportChaineVue>;
  /** Dus, jamais enfilés, jour cible dépassé : partiront dans l'ordre, les plus anciens d'abord. */
  readonly reportes: ReadonlyArray<LigneReporteVue>;
  /** Interrompus, repris automatiquement et en priorité. */
  readonly enReprise: ReadonlyArray<LigneJobVue>;
  /** Plus repris seuls : raison + bouton « Remettre en jeu ». */
  readonly bloques: ReadonlyArray<LigneJobVue>;
  /** Titre daté dépassé : à remettre en jeu à la main (ou à retitrer dans le plan). */
  readonly perimes: ReadonlyArray<LigneSujetVue & { readonly joursDeRetard: number }>;
}

function ligne(s: SujetPlan365): LigneSujetVue {
  return { id: s.id, n: s.n, jourCible: s.jourCible, question: s.question };
}

function ecart(depuis: string, jusqua: string): number {
  return Math.round(
    (Date.parse(`${jusqua}T00:00:00Z`) - Date.parse(`${depuis}T00:00:00Z`)) / 86_400_000,
  );
}

export function construireVuePlan365(e: {
  readonly plan: ReadonlyArray<SujetPlan365>;
  readonly jobs: ReadonlyArray<JobPlanVue>;
  readonly dejaEnfiles: ReadonlySet<string>;
  readonly remisEnJeu: ReadonlySet<string>;
  readonly maintenant: Date;
  /** Jobs `queued` dont le message commence par `chaine_reportee` (facultatif). */
  readonly reportesVoieApi?: ReadonlyArray<JobPlanVue>;
}): VuePlan365 {
  const jour = jourParis(e.maintenant);
  const parId = new Map(e.plan.map((s) => [s.id, s] as const));
  const lignesJobs = e.jobs.flatMap((j) => {
    const s = parId.get(j.idSujet);
    if (!s) return [];
    const d = diagnostiquerJobPlan(j);
    return [
      {
        reprenable: d.reprenable,
        v: {
          ...ligne(s),
          jobId: j.id,
          categorie: d.categorie,
          raison: d.raison,
          essais: j.retryCount,
          essaisMax: ESSAIS_REPRISE_PLAN_MAX,
        } satisfies LigneJobVue,
      },
    ];
  });
  const parN = (a: LigneSujetVue, b: LigneSujetVue): number => a.n - b.n;
  return {
    jour,
    reportesVoieApi: (e.reportesVoieApi ?? [])
      .flatMap((j) => {
        const s = parId.get(j.idSujet);
        return s
          ? [
              {
                ...ligne(s),
                jobId: j.id,
                detail: (j.errorMessage ?? "").replace(/^chaine_reportee:\s*/, "").slice(0, 240),
              },
            ]
          : [];
      })
      .sort(parN),
    reportes: sujetsDus(e.plan, jour, e.dejaEnfiles, e.remisEnJeu)
      .filter((s) => s.jourCible < jour && s.prioritaire !== true)
      .map((s) => ({ ...ligne(s), joursDeRetard: ecart(s.jourCible, jour) })),
    enReprise: lignesJobs
      .filter((l) => l.reprenable)
      .map((l) => l.v)
      .sort(parN),
    bloques: lignesJobs
      .filter((l) => !l.reprenable)
      .map((l) => l.v)
      .sort(parN),
    perimes: sujetsPerimes(e.plan, jour, e.dejaEnfiles, e.remisEnJeu).map((s) => ({
      ...ligne(s),
      joursDeRetard: ecart(s.jourCible, jour),
    })),
  };
}
