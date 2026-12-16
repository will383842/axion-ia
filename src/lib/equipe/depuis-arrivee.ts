/**
 * Mention « depuis » d'une fiche collaborateur : le MOIS et l'année de la contresignature du contrat
 * par Axion-IA.com (`ApporteurReseau.signeParSocieteAt`), jamais le jour. Fonctions PURES.
 *
 * - Sans date : rien (jamais de date inventée).
 * - Le mois se lit à l'heure de Paris (un 1er du mois à 00 h 30 Paris est encore le 30 ou le 31 en UTC).
 * - Le « depuis AAAA » seul est interdit dans un titre ou une méta (INTERDITS_TITRE_META_V3) : on écrit le mois.
 */
import type { Accord } from "./types";

const FUSEAU = "Europe/Paris";

export interface ArriveeCollaborateur {
  /** « décembre 2026 » */
  moisAnnee: string;
  /** « déc. 2026 » (repère chiffré) */
  moisAnneeCourt: string;
  /** « 2026-12 » (JSON-LD `startDate`) */
  aaaaMm: string;
  /** Année seule, à l'heure de Paris. */
  annee: number;
}

function composantes(d: Date): { annee: number; mois: number } {
  const p = new Intl.DateTimeFormat("fr-FR", {
    timeZone: FUSEAU,
    year: "numeric",
    month: "numeric",
  }).formatToParts(d);
  const lire = (t: string) => Number(p.find((x) => x.type === t)?.value);
  return { annee: lire("year"), mois: lire("month") };
}

/** Vrai si la valeur est une date exploitable. */
function valide(d: Date | null | undefined): d is Date {
  return d instanceof Date && !Number.isNaN(d.getTime());
}

/** Arrivée d'un collaborateur ; `null` sans date de contresignature. */
export function arriveeDepuis(d: Date | null | undefined): ArriveeCollaborateur | null {
  if (!valide(d)) return null;
  const { annee, mois } = composantes(d);
  const format = (month: "long" | "short") =>
    new Intl.DateTimeFormat("fr-FR", { timeZone: FUSEAU, month, year: "numeric" }).format(d);
  return {
    moisAnnee: format("long"),
    moisAnneeCourt: format("short"),
    aaaaMm: `${annee}-${String(mois).padStart(2, "0")}`,
    annee,
  };
}

/** « Collaboratrice d'Axion-IA.com » selon l'accord (neutre : les deux formes). */
export function roleCollaborateur(accord: Accord): string {
  return accord === "f"
    ? "Collaboratrice d'Axion-IA.com"
    : accord === "m"
      ? "Collaborateur d'Axion-IA.com"
      : "Collaboratrice ou collaborateur d'Axion-IA.com";
}

/** « Collaboratrice d'Axion-IA.com depuis décembre 2026 ». */
export function mentionDepuis(accord: Accord, a: ArriveeCollaborateur | null): string | null {
  return a ? `${roleCollaborateur(accord)} depuis ${a.moisAnnee}` : null;
}
