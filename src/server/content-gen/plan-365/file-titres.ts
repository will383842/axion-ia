/**
 * Plan 2027 — « file des titres » de la console (module PUR, lecture seule).
 * Montre les titres de la liste prioritaire avec leur jour cible, leur type (modèle) et leur état.
 * Ne modifie rien : aucun titre, aucun job.
 */

import { jourParis } from "./plan-365";
import { diagnostiquerJobPlan, type JobPlanVue } from "./reprise";
import type { SujetPlan365 } from "./types";

export type EtatTitre = "a_faire" | "en_cours" | "brouillon" | "publie" | "reporte" | "bloque";

export const LIBELLE_ETAT_TITRE: Readonly<Record<EtatTitre, string>> = {
  a_faire: "À faire",
  en_cours: "En cours",
  brouillon: "Brouillon",
  publie: "Publié",
  reporte: "Reporté",
  bloque: "Bloqué",
};

/** Un job du plan vu par la file : `status` est le statut brut du job. */
export type JobTitreVue = JobPlanVue;

export interface LigneFileTitre {
  readonly n: number;
  readonly id: string;
  readonly question: string;
  readonly jourCible: string;
  readonly modele: string;
  readonly etat: EtatTitre;
  /** Phrase courte pour « Reporté » et « Bloqué ». */
  readonly detail: string | null;
}

const STATUTS_EN_COURS = new Set([
  "queued",
  "running",
  "generating_text",
  "generating_image",
  "running_qa",
  "quality_improving",
  "approved",
  "publishing",
]);

function etatDuJob(j: JobTitreVue): { etat: EtatTitre; detail: string | null } {
  if (j.status === "published") return { etat: "publie", detail: null };
  if (j.status === "needs_review") return { etat: "brouillon", detail: null };
  if (STATUTS_EN_COURS.has(j.status)) return { etat: "en_cours", detail: null };
  if (j.status === "failed" || j.status === "cancelled") {
    const d = diagnostiquerJobPlan(j);
    return { etat: d.reprenable ? "reporte" : "bloque", detail: d.raison };
  }
  // quarantined_*, et tout statut inconnu : jamais présenté comme « à faire ».
  return { etat: "bloque", detail: `statut du job : ${j.status}` };
}

export function construireFileTitres(e: {
  readonly titres: ReadonlyArray<SujetPlan365>;
  readonly jobsParSujet: ReadonlyMap<string, JobTitreVue>;
  readonly maintenant: Date;
}): ReadonlyArray<LigneFileTitre> {
  const jour = jourParis(e.maintenant);
  return e.titres
    .slice()
    .sort((a, b) => a.n - b.n)
    .map((s): LigneFileTitre => {
      const base = {
        n: s.n,
        id: s.id,
        question: s.question,
        jourCible: s.jourCible,
        modele: s.modele,
      };
      const job = e.jobsParSujet.get(s.id);
      if (job) return { ...base, ...etatDuJob(job) };
      return s.jourCible < jour
        ? { ...base, etat: "reporte", detail: "jour cible dépassé, pas encore pris" }
        : { ...base, etat: "a_faire", detail: null };
    });
}

export function compterParEtat(
  lignes: ReadonlyArray<LigneFileTitre>,
): Readonly<Record<EtatTitre, number>> {
  const c: Record<EtatTitre, number> = {
    a_faire: 0,
    en_cours: 0,
    brouillon: 0,
    publie: 0,
    reporte: 0,
    bloque: 0,
  };
  for (const l of lignes) c[l.etat] += 1;
  return c;
}
