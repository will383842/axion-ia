/**
 * Panel IA v2 (P-ia-5) : 3 tirages par question et par mois, sur des jours différents. Pur.
 *
 * Le tirage du jour se déduit des lignes déjà écrites dans le mois : un jour perdu (plafond atteint,
 * panne) est donc rattrapé sur les jours ouvrés restants, sans registre à part. Il ne dépend que des
 * jours PRÉCÉDENTS : une relance le même jour retombe sur la même liste.
 */
import type { QuestionPanel } from "./panel-questions";

export const TIRAGES_PAR_MOIS = 3;
/** Borne d'un jour par moteur, rattrapage compris (rythme normal : 3 à 5). Au-delà, le mois reste incomplet. */
export const MAX_TIRAGES_JOUR = 8;

export interface TirageFait {
  readonly questionId: string;
  /** AAAA-MM-JJ. */
  readonly jour: string;
}

/** Lu par la tâche (worker) et par l'écran (site). Éteint : rythme et écran d'avant. */
export function panelGeoV2Actif(): boolean {
  return process.env["PANEL_GEO_V2_ENABLED"] === "true";
}

/** Jours du lundi au vendredi, de `jour` inclus à la fin de son mois. */
export function joursOuvresRestants(jour: string): number {
  const d = new Date(`${jour}T00:00:00Z`);
  const mois = d.getUTCMonth();
  let n = 0;
  for (; d.getUTCMonth() === mois; d.setUTCDate(d.getUTCDate() + 1)) {
    if (d.getUTCDay() !== 0 && d.getUTCDay() !== 6) n += 1;
  }
  return n;
}

/** Questions à poser ce jour à UN moteur, d'après ses tirages `faits`. */
export function tiragesDuJour(
  questions: ReadonlyArray<QuestionPanel>,
  faits: ReadonlyArray<TirageFait>,
  jour: string,
): ReadonlyArray<QuestionPanel> {
  const dow = new Date(`${jour}T00:00:00Z`).getUTCDay();
  if (dow === 0 || dow === 6) return [];
  const avant = faits.filter((f) => f.jour.slice(0, 7) === jour.slice(0, 7) && f.jour < jour);
  const restantes = questions
    .map((question) => ({
      question,
      n: avant.filter((f) => f.questionId === question.id).length,
    }))
    .filter((x) => x.n < TIRAGES_PAR_MOIS);
  const aTirer = restantes.reduce((s, x) => s + TIRAGES_PAR_MOIS - x.n, 0);
  const quota = Math.min(Math.ceil(aTirer / joursOuvresRestants(jour)), MAX_TIRAGES_JOUR);
  // Les moins tirées d'abord (tri stable) : les trois tirages s'étalent sur le mois.
  return restantes
    .sort((a, b) => a.n - b.n)
    .slice(0, quota)
    .map((x) => x.question);
}
