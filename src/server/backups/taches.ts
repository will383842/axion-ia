/**
 * Tâches de sauvegarde planifiées, et ce que leur silence veut dire. Module PUR.
 *
 * Une tâche qui ne tourne plus n'envoie aucun compte rendu : son retard ne peut donc se calculer qu'à la
 * LECTURE, jamais à la réception. Une tâche = un composant ET une cadence : sans cela, la copie du dimanche
 * cacherait une copie quotidienne arrêtée.
 *
 * Retirer une tâche exprès : ôter sa ligne ici et dans `scripts/vps/crontab.snapshot.txt` (un test compare
 * les deux). Un dernier compte rendu « Ignoré » vaut aussi arrêt volontaire.
 */

import type { BackupComponentValue, BackupStatusValue } from "./types";

export type CadenceTache = "daily" | "weekly" | "monthly";

const HEURE = 60;
const JOUR = 24 * HEURE;

/** Écart normal entre deux passages, et marge : durée variable d'une copie, site en redémarrage. */
export const CADENCES: Record<
  CadenceTache,
  { periodeMin: number; margeMin: number; nom: string; attendu: string }
> = {
  daily: { periodeMin: JOUR, margeMin: 3 * HEURE, nom: "Quotidienne", attendu: "un par jour" },
  weekly: {
    periodeMin: 7 * JOUR,
    margeMin: 6 * HEURE,
    nom: "Hebdomadaire",
    attendu: "un par semaine",
  },
  // 31 jours : le plus long écart entre deux premiers du mois.
  monthly: {
    periodeMin: 31 * JOUR,
    margeMin: 12 * HEURE,
    nom: "Mensuelle",
    attendu: "un par mois",
  },
};

/** Les tâches du serveur qui envoient un compte rendu. */
export const TACHES_PLANIFIEES: Partial<Record<BackupComponentValue, readonly CadenceTache[]>> = {
  postgres: ["daily", "weekly", "monthly"],
  files_utilisateurs: ["daily", "weekly", "monthly"],
  docuseal: ["daily", "weekly", "monthly"],
  files_documents: ["daily"],
  secrets: ["daily"],
  plausible_pg: ["daily"],
  plausible_clickhouse: ["daily"],
};

export type SituationTache = "a_l_heure" | "en_echec" | "arretee" | "jamais_vue" | "suspendue";

export interface DernierPassage {
  startedAt: Date;
  status: BackupStatusValue;
}

export interface EtatTache {
  component: BackupComponentValue;
  cadence: CadenceTache;
  situation: SituationTache;
  dernier: DernierPassage | null;
  /** Minutes au-delà de la période ET de la marge ; 0 si à l'heure. */
  retardMin: number;
}

export function evaluerTache(
  component: BackupComponentValue,
  cadence: CadenceTache,
  dernier: DernierPassage | null,
  now: Date,
): EtatTache {
  const base = { component, cadence, dernier, retardMin: 0 };
  if (!dernier) return { ...base, situation: "jamais_vue" };
  if (dernier.status === "skipped") return { ...base, situation: "suspendue" };
  const { periodeMin, margeMin } = CADENCES[cadence];
  const ecoule = Math.floor((now.getTime() - dernier.startedAt.getTime()) / 60_000);
  const retardMin = Math.max(0, ecoule - periodeMin - margeMin);
  if (retardMin > 0) return { ...base, retardMin, situation: "arretee" };
  // Un échec reste dit sur SA tâche : la copie d'une autre cadence, réussie depuis, ne l'efface pas.
  return { ...base, situation: dernier.status === "failed" ? "en_echec" : "a_l_heure" };
}
