/**
 * Panel IA v2 (P-ia-5) : 3 tirages par question et par mois, sur des jours différents. Pur.
 *
 * Le tirage du jour se déduit des tirages déjà partis dans le mois (`registre-tirages.ts`) : un jour
 * perdu (plafond atteint) est rattrapé sur les jours ouvrés restants. Il ne dépend que des
 * jours PRÉCÉDENTS : une relance le même jour retombe sur la même liste.
 */
import type { QuestionPanel } from "./panel-questions";

export const TIRAGES_PAR_MOIS = 3;
/** Borne absolue d'un jour par moteur ; `borneDuJour` est plus basse (5 ou 6 pour 30 questions). */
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

/**
 * Rattrapage borné à un tirage de plus que le rythme d'un mois entier : allumé en fin de mois, le panel
 * ne vide pas en quelques jours le sous-plafond partagé du pilotage. Le mois entamé reste incomplet.
 */
export function borneDuJour(nbQuestions: number, jour: string): number {
  const ouvres = joursOuvresRestants(`${jour.slice(0, 7)}-01`);
  return Math.min(Math.ceil((TIRAGES_PAR_MOIS * nbQuestions) / ouvres) + 1, MAX_TIRAGES_JOUR);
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
  const quota = Math.min(
    Math.ceil(aTirer / joursOuvresRestants(jour)),
    borneDuJour(questions.length, jour),
  );
  // Les moins tirées d'abord (tri stable) : les trois tirages s'étalent sur le mois.
  return restantes
    .sort((a, b) => a.n - b.n)
    .slice(0, quota)
    .map((x) => x.question);
}
