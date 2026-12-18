/**
 * Statistiques de la boucle qualité sur une fenêtre de jours : calcul PUR, lecture seule.
 *
 * Aucune donnée n'est inventée : tout vient de ce que la boucle écrit déjà.
 *  - passage dans la boucle = au moins une ligne `quality_loop_pass` du journal de génération qui
 *    porte `previous_score` (la ligne « verdict du juge » du worker d'amélioration) ;
 *  - score AVANT = `previous_score` de la PREMIÈRE de ces lignes de la fenêtre pour le job ;
 *  - score APRÈS = note qualité actuelle du job (`ContentGenJob.qualityScore`) ;
 *  - passages utilisés = compteur du job (`qualityImprovementAttempts`) : un CUMUL sur toute la vie
 *    de l'article, pas seulement sur la fenêtre ;
 *  - « articles passés » = articles ENCORE présents en base qui ont une ligne dans la fenêtre (un
 *    article supprimé n'est compté dans aucune des mesures) ;
 *  - coût : la boucle ne tient qu'un cumul MENSUEL (`quality_loop_month_spent`), pas de coût par
 *    passage ni par jour : il est rendu « non disponible » sur 7 jours, avec la raison.
 * Seuil et cible sont ceux des réglages ACTUELS (pas ceux en vigueur le jour du passage).
 */

export const FENETRE_STATS_JOURS = 7;

export interface LigneJournalBoucle {
  readonly jobId: string;
  readonly horodatage: Date;
  readonly metadata: unknown;
}

export interface JobBoucle {
  readonly id: string;
  readonly qualityScore: number | null;
  readonly qualityImprovementAttempts: number;
}

export type Mesure<T> =
  | { readonly etat: "ok"; readonly valeur: T }
  | { readonly etat: "indisponible"; readonly raison: string };

export interface StatsBoucle {
  readonly fenetreJours: number;
  readonly passes: number;
  readonly corriges: Mesure<number>;
  readonly sousSeuil: Mesure<number>;
  readonly scoreMoyenAvant: Mesure<number>;
  readonly scoreMoyenApres: Mesure<number>;
  readonly passagesUtilises: number;
  readonly cout: Mesure<number>;
}

const nombre = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) ? v : null;

/** `previous_score` d'une ligne de verdict du juge, sinon `null`. */
export function scoreAvantDeLigne(metadata: unknown): number | null {
  if (typeof metadata !== "object" || metadata === null || Array.isArray(metadata)) return null;
  return nombre((metadata as Record<string, unknown>)["previous_score"]);
}

const moyenne = (xs: ReadonlyArray<number>): number | null =>
  xs.length === 0 ? null : Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10;

export function calculerStatsBoucle(a: {
  readonly lignes: ReadonlyArray<LigneJournalBoucle>;
  readonly jobs: ReadonlyArray<JobBoucle>;
  readonly seuilMin: number;
  readonly cible: number;
  /** Cumul du mois courant tel que la boucle l'écrit ; `null` = illisible. */
  readonly coutMoisUsd: number | null;
}): StatsBoucle {
  const parJob = new Map<string, { horodatage: number; avant: number }>();
  for (const l of a.lignes) {
    const avant = scoreAvantDeLigne(l.metadata);
    if (avant === null) continue;
    const t = l.horodatage.getTime();
    const deja = parJob.get(l.jobId);
    if (!deja || t < deja.horodatage) parJob.set(l.jobId, { horodatage: t, avant });
  }
  const jobs = a.jobs.filter((j) => parJob.has(j.id));
  const passes = jobs.length;
  const notes = jobs.map((j) => j.qualityScore).filter((n): n is number => n !== null);
  const raisonNote = "aucune note qualité enregistrée pour ces articles";
  const avant = moyenne(jobs.map((j) => parJob.get(j.id)!.avant));
  const apres = moyenne(notes);
  const passagesUtilises = jobs.reduce((s, j) => s + j.qualityImprovementAttempts, 0);
  return {
    fenetreJours: FENETRE_STATS_JOURS,
    passes,
    corriges:
      notes.length === 0
        ? {
            etat: "indisponible",
            raison: passes === 0 ? "aucun article dans la fenêtre" : raisonNote,
          }
        : { etat: "ok", valeur: notes.filter((n) => n >= a.cible).length },
    sousSeuil:
      notes.length === 0
        ? {
            etat: "indisponible",
            raison: passes === 0 ? "aucun article dans la fenêtre" : raisonNote,
          }
        : { etat: "ok", valeur: notes.filter((n) => n < a.seuilMin).length },
    scoreMoyenAvant:
      avant === null
        ? { etat: "indisponible", raison: "aucun article dans la fenêtre" }
        : { etat: "ok", valeur: avant },
    scoreMoyenApres:
      apres === null
        ? {
            etat: "indisponible",
            raison: passes === 0 ? "aucun article dans la fenêtre" : raisonNote,
          }
        : { etat: "ok", valeur: apres },
    passagesUtilises,
    cout: {
      etat: "indisponible",
      raison:
        a.coutMoisUsd === null
          ? "la boucle ne tient qu'un cumul mensuel, et il est illisible"
          : "la boucle ne tient qu'un cumul mensuel (pas de coût par passage ni par jour)",
    },
  };
}
