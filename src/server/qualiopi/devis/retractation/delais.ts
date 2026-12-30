/**
 * Règles de délai des devis — les dates (CGV art. 6.2 et 53.2), en jours de Paris.
 *
 * J = jour de la dernière signature. Argent possible à partir de J+8, 0 h. Renonciation possible
 * jusqu'à J+14 à minuit, reportée au premier jour ouvrable suivant si ce jour est un samedi, un
 * dimanche ou un jour férié de métropole. Date absente ou illisible : refus, jamais d'exception.
 *
 * Module PUR : utilisable par le worker.
 */

import { ajouterJours, estJourCivilOuvre } from "@/lib/jours-ouvres";
import { lireJourIso, minuitParisUtc } from "@/server/qualiopi/devis/date-validite";
import { debutDeJourneeParis } from "@/server/qualiopi/devis/delai-client";

export const JOURS_SANS_PAIEMENT = 7;
export const JOURS_RENONCIATION = 14;

export interface Delais {
  ok: true;
  /** Jours civils de Paris « AAAA-MM-JJ ». */
  jourContrat: string;
  argentPossibleLe: string;
  renonciationJusquAu: string;
  /** Premier instant où un paiement est possible. */
  argentPossibleInstant: Date;
  /** Premier instant APRÈS le délai de renonciation. */
  renonciationFinInstant: Date;
}

export interface DateIllisible {
  ok: false;
  motif: "date_illisible";
  message: string;
}

export type RefusPaiement =
  DateIllisible | { ok: false; motif: "delai_en_cours"; possibleLe: string; message: string };

const ILLISIBLE: DateIllisible = {
  ok: false,
  motif: "date_illisible",
  message: "La date du contrat est absente ou illisible : aucun paiement ne peut être demandé.",
};

const INSTANT_ISO =
  /^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;

const ANNEE_MIN = 2000;
const ANNEE_MAX = 2100;

/** Une `Date` valide, ou une chaîne ISO complète avec fuseau, de 2000 à 2100 ; sinon `null`. */
function lireInstant(valeur: unknown): Date | null {
  let d: Date;
  if (valeur instanceof Date) d = valeur;
  else if (typeof valeur === "string") {
    const m = INSTANT_ISO.exec(valeur);
    if (!m || !lireJourIso(m[1]!)) return null;
    d = new Date(valeur);
  } else return null;
  const annee = d.getUTCFullYear(); // NaN pour une date invalide : refusée ici aussi
  return annee >= ANNEE_MIN && annee <= ANNEE_MAX ? d : null;
}

function debutDuJour(jour: string): Date {
  const { y, mo, d } = lireJourIso(jour)!;
  return debutDeJourneeParis(y, mo, d);
}

export function calculerDelais(dateContrat: unknown): Delais | DateIllisible {
  const instant = lireInstant(dateContrat);
  if (!instant) return ILLISIBLE;
  const jourContrat = new Date(minuitParisUtc(instant)).toISOString().slice(0, 10);
  const argentPossibleLe = ajouterJours(jourContrat, JOURS_SANS_PAIEMENT + 1);
  let renonciationJusquAu = ajouterJours(jourContrat, JOURS_RENONCIATION);
  while (!estJourCivilOuvre(renonciationJusquAu)) {
    renonciationJusquAu = ajouterJours(renonciationJusquAu, 1);
  }
  return {
    ok: true,
    jourContrat,
    argentPossibleLe,
    renonciationJusquAu,
    argentPossibleInstant: debutDuJour(argentPossibleLe),
    renonciationFinInstant: debutDuJour(ajouterJours(renonciationJusquAu, 1)),
  };
}

/** `null` : un paiement peut être demandé ou reçu. Sinon le refus, avec sa raison. */
export function refusPaiementAvantDelai(
  dateContrat: unknown,
  maintenant: Date,
): RefusPaiement | null {
  const delais = calculerDelais(dateContrat);
  if (!delais.ok) return delais;
  if (!lireInstant(maintenant)) return ILLISIBLE;
  if (maintenant.getTime() >= delais.argentPossibleInstant.getTime()) return null;
  const [y, mo, d] = delais.argentPossibleLe.split("-");
  return {
    ok: false,
    motif: "delai_en_cours",
    possibleLe: delais.argentPossibleLe,
    message: `Aucun paiement avant le ${d}/${mo}/${y} (${JOURS_SANS_PAIEMENT} jours à compter de la signature du devis).`,
  };
}
