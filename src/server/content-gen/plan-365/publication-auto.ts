/**
 * Plan 365 — publication AUTOMATIQUE sous double condition (décision du propriétaire, 2026-12-05).
 *
 * Un article du plan 365 (généré par l'API, ou déposé après rédaction hors application) se publie
 * sans relecture humaine SEULEMENT si la vérification des faits ET la porte qualité réussissent
 * toutes les deux. Sinon il attend sa décision (`needs_review`). Cette règle ne vaut QUE pour
 * l'origine `plan365` : elle n'ouvre rien aux autres contenus (la case
 * `publicationSansRelectureAutorisee` garde son sens pour eux, et ne libère toujours pas le plan).
 *
 * Réglage dédié `CONTENT_PLAN_365_PUBLICATION_AUTO`, ÉTEINT par défaut, « true » exact.
 * Module PUR : aucune base, aucun Redis. Échec fermé : toute donnée absente ou illisible = NON.
 *
 * Deux temps, une seule définition :
 *  1. `verifierConditionsAvantPorte` : origine, réglage, vérification des faits. Lu à la génération
 *     (pour router vers « approuvé ») ET à la publication (qui rejoue tout).
 *  2. `verifierPorteSansTolerance` : lu UNIQUEMENT à la publication, sur le verdict de la porte
 *     rendu par le point final (mode « réel », bloquant).
 */

import {
  factCheckClaudeActif,
  factCheckClaudePasse,
} from "../fact-check/fact-check-claude-drapeau";
import type { IssuePointFinal } from "../porte-qualite/point-final";
import { relectureExigeeParOrigine } from "../quality/relecture-obligatoire";

export const DRAPEAU_PUBLICATION_AUTO_PLAN_365 = "CONTENT_PLAN_365_PUBLICATION_AUTO";

type Env = Readonly<Record<string, string | undefined>>;

export function publicationAutoPlan365Allumee(env: Env): boolean {
  return env[DRAPEAU_PUBLICATION_AUTO_PLAN_365] === "true";
}

export type RefusPublicationAuto =
  | "pas_plan_365"
  | "reglage_eteint"
  | "fact_check_eteint"
  | "fact_check_absent"
  | "porte_eteinte"
  | "porte_non_publiable"
  | "porte_critere_tolere";

export interface DecisionPublicationAuto {
  readonly autorise: boolean;
  readonly refus: RefusPublicationAuto | null;
}

const refuse = (refus: RefusPublicationAuto): DecisionPublicationAuto => ({
  autorise: false,
  refus,
});
const OK: DecisionPublicationAuto = { autorise: true, refus: null };

/**
 * Temps 1. Vérification des faits : le marqueur n'existe que si elle a abouti SANS réserve
 * (aucune affirmation contredite, aucune non vérifiée, aucune manquante) ; son drapeau doit
 * en plus être allumé pour ce type au moment de la décision (éteint = NON).
 */
export function verifierConditionsAvantPorte(args: {
  readonly inputPayload: unknown;
  readonly contentType: string;
  readonly output: unknown;
  readonly env: Env;
}): DecisionPublicationAuto {
  if (!relectureExigeeParOrigine(args.inputPayload)) return refuse("pas_plan_365");
  if (!publicationAutoPlan365Allumee(args.env)) return refuse("reglage_eteint");
  if (!factCheckClaudeActif(args.contentType, args.env)) return refuse("fact_check_eteint");
  if (!factCheckClaudePasse(args.output)) return refuse("fact_check_absent");
  return OK;
}

/**
 * Temps 2. La porte doit avoir RENDU « publier » en mode réel : drapeau éteint (« inerte »),
 * report, retenue = NON. Et aucun critère toléré : verdict « publiable », aucun motif, aucun
 * critère hors « ok ».
 */
export function verifierPorteSansTolerance(porte: IssuePointFinal): DecisionPublicationAuto {
  if (porte.action === "inerte") return refuse("porte_eteinte");
  if (porte.action !== "publier") return refuse("porte_non_publiable");
  const v = porte.verdict;
  if (v.verdict !== "publiable") return refuse("porte_non_publiable");
  if (v.motifs.length > 0 || v.criteres.some((c) => c.statut !== "ok")) {
    return refuse("porte_critere_tolere");
  }
  return OK;
}
