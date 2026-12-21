/**
 * Plan 365 : « Changer la date » d'un sujet prévu (F156 L8).
 *
 * PUR : aucun import Prisma, Next ni BullMQ. `jourCible` est le jour à partir duquel le worker
 * peut ÉCRIRE le sujet. Les dates déplacées vivent dans `ContentGenConfig` (clé
 * `plan365_jours_deplaces`, valeur `{ v: 1, jours: { <idSujet>: "AAAA-MM-JJ" } }`), lues par le
 * worker à chaque tick et par les écrans. Aucune migration.
 */

import {
  ecartEnJours,
  estJourCalendaire,
  HORIZON_DEPLACEMENT_JOURS,
  plusJours,
} from "./jours-calendrier";
import { PEREMPTION_TITRE_DATE_JOURS } from "./plan-365";
import type { SujetPlan365 } from "./types";

export const CLE_JOURS_DEPLACES_PLAN_365 = "plan365_jours_deplaces";
export const JOURS_DEPLACES_MAX = 600;
export { estJourCalendaire, HORIZON_DEPLACEMENT_JOURS, plusJours };

export interface LectureJoursDeplaces {
  readonly jours: ReadonlyMap<string, string>;
  /** Renseignée quand la valeur entière a été ignorée (jamais de demi-lecture). */
  readonly raison?: string;
}

/** Lecture détaillée : la même règle que `lireJoursDeplaces`, avec la raison d'un rejet total. */
export function lireJoursDeplacesDetail(
  valeur: unknown,
  plan: ReadonlyArray<Pick<SujetPlan365, "id">>,
): LectureJoursDeplaces {
  const vide = new Map<string, string>();
  if (valeur === null || typeof valeur !== "object" || Array.isArray(valeur)) {
    return { jours: vide };
  }
  const v = valeur as { v?: unknown; jours?: unknown };
  if (v.v !== 1) return { jours: vide, raison: "version inconnue" };
  if (v.jours === null || typeof v.jours !== "object" || Array.isArray(v.jours)) {
    return { jours: vide, raison: "forme illisible" };
  }
  const entrees = Object.entries(v.jours as Record<string, unknown>);
  if (entrees.length > JOURS_DEPLACES_MAX) {
    return { jours: vide, raison: "trop d'entrées" };
  }
  const connus = new Set(plan.map((s) => s.id));
  const jours = new Map<string, string>();
  for (const [id, jour] of entrees) {
    if (!connus.has(id) || !estJourCalendaire(jour)) continue;
    jours.set(id, jour);
  }
  return { jours };
}

/** Tolérant : id inconnu, date fausse, version ≠ 1 ou plus de 600 entrées → ignoré. */
export function lireJoursDeplaces(
  valeur: unknown,
  plan: ReadonlyArray<Pick<SujetPlan365, "id">>,
): ReadonlyMap<string, string> {
  return lireJoursDeplacesDetail(valeur, plan).jours;
}

/** Carte vide → le MÊME tableau (comportement d'avant à l'identique). */
export function appliquerJoursDeplaces(
  plan: ReadonlyArray<SujetPlan365>,
  jours: ReadonlyMap<string, string>,
): ReadonlyArray<SujetPlan365> {
  if (jours.size === 0) return plan;
  return plan.map((s) => {
    const nouveau = jours.get(s.id);
    return nouveau === undefined || nouveau === s.jourCible
      ? s
      : { ...s, jourCible: nouveau, jourOrigine: s.jourOrigine ?? s.jourCible };
  });
}

export type ResultatValidation =
  { readonly ok: true } | { readonly ok: false; readonly raison: string };

export function validerDeplacement(args: {
  readonly sujet: Pick<SujetPlan365, "titreDate" | "jourCible"> | undefined | null;
  readonly nouveauJour: string;
  /** Jour de Paris, `AAAA-MM-JJ`. */
  readonly aujourdhui: string;
  readonly dejaEnfile: boolean;
}): ResultatValidation {
  const { sujet, nouveauJour, aujourdhui, dejaEnfile } = args;
  if (!sujet) return { ok: false, raison: "Sujet inconnu" };
  if (dejaEnfile) {
    return { ok: false, raison: "Ce sujet est déjà écrit ou en cours : sa date ne se change plus" };
  }
  if (!estJourCalendaire(nouveauJour)) return { ok: false, raison: "Date invalide" };
  if (nouveauJour <= aujourdhui) {
    return { ok: false, raison: "Choisissez une date à partir de demain" };
  }
  if (ecartEnJours(aujourdhui, nouveauJour) > HORIZON_DEPLACEMENT_JOURS) {
    return { ok: false, raison: "Choisissez une date dans les douze prochains mois" };
  }
  if (sujet.titreDate && ecartEnJours(sujet.jourCible, nouveauJour) > PEREMPTION_TITRE_DATE_JOURS) {
    return {
      ok: false,
      raison: `Ce titre porte une date : il ne peut pas partir plus de ${PEREMPTION_TITRE_DATE_JOURS} jours après sa date prévue`,
    };
  }
  return { ok: true };
}

/**
 * Nouvelle carte des jours déplacés : l'entrée disparaît quand on remet la date d'origine ;
 * les ids absents du plan sont nettoyés.
 */
export function avecDeplacement(
  jours: ReadonlyMap<string, string> | Readonly<Record<string, string>>,
  id: string,
  nouveauJour: string,
  jourOrigine: string,
  plan?: ReadonlyArray<Pick<SujetPlan365, "id">>,
): Record<string, string> {
  const base: Record<string, string> =
    jours instanceof Map
      ? Object.fromEntries(jours as ReadonlyMap<string, string>)
      : { ...(jours as Readonly<Record<string, string>>) };
  const connus = plan ? new Set(plan.map((s) => s.id)) : null;
  const sortie: Record<string, string> = {};
  for (const [k, v] of Object.entries(base)) {
    if (k === id) continue;
    if (connus && !connus.has(k)) continue;
    sortie[k] = v;
  }
  if (nouveauJour !== jourOrigine) sortie[id] = nouveauJour;
  return sortie;
}

/** Nombre de sujets du plan effectif prévus ce jour-là et pas encore enfilés. */
export function sujetsLeJour(
  planEffectif: ReadonlyArray<Pick<SujetPlan365, "id" | "jourCible">>,
  jour: string,
  enfiles: ReadonlySet<string>,
): number {
  return planEffectif.filter((s) => s.jourCible === jour && !enfiles.has(s.id)).length;
}
