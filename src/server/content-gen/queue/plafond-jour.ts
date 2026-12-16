import { prisma } from "@/lib/prisma";
import { lireDepensesGenerateurDepuisUsd } from "../../seo-pilotage/lecture-unique/depenses";
import { debutJourParis } from "../plan-365/plan-365";
import { readContentGenConfigDirect } from "../config-store";
import {
  BUDGET_JOUR_USD_DEFAUT,
  CLE_BUDGET_JOUR_USD,
  resoudreBudgetJourUsd,
} from "../plafonds-console";

/**
 * Plafond de dépense PAR JOUR du générateur de contenus (lignes dont `jobId` est un job de `content_gen_jobs` ; visio, Qualiopi,
 * équipe textes et photo, qui écrivent aussi dans `cost_ledger`, ne comptent pas).
 *
 * Lu sur le registre des coûts (`cost_ledger`) pour la journée de Paris, avant chaque génération.
 * Dépassement : le travail est REPORTÉ au lendemain matin sans consommer d'essai (même mécanisme
 * que le coupe-circuit : `moveToDelayed` + `DelayedError`). Un brouillon déjà payé qu'il reste à
 * terminer n'est jamais retenu : il ne coûte plus rien en génération. Registre illisible : on reporte.
 * Aucune migration, aucune forme de tâche BullMQ.
 */
export const PLAFOND_JOUR_USD_DEFAUT = BUDGET_JOUR_USD_DEFAUT;

/**
 * Plafond du jour. `valeurBase` (clé `generator_daily_budget_usd`, réglée depuis la console)
 * l'emporte ; sinon l'environnement ; sinon le défaut. Sans valeur en base : comportement inchangé.
 */
export function plafondJourUsd(
  env: Record<string, string | undefined> = process.env,
  valeurBase?: unknown,
): number {
  return resoudreBudgetJourUsd(env, valeurBase).valeur;
}

/** Lit la valeur de la console ; base illisible = repli sur l'environnement puis le défaut. */
export async function plafondJourUsdEffectif(
  env: Record<string, string | undefined> = process.env,
): Promise<number> {
  let base: unknown = null;
  try {
    base = await readContentGenConfigDirect<unknown>(CLE_BUDGET_JOUR_USD, null);
  } catch {
    base = null;
  }
  return plafondJourUsd(env, base);
}

export type VerdictPlafondJour =
  | { readonly retenu: false }
  | {
      readonly retenu: true;
      readonly motif: "plafond_atteint" | "registre_illisible";
      readonly message: string;
    };

/**
 * Faut-il retenir cette génération ? `depenseDuJour` lit le registre (peut lever ou rendre NaN).
 * `brouillonDejaPaye` : le job n'a plus qu'à terminer l'aval, il passe toujours.
 */
export async function verifierPlafondJour(
  depenseDuJour: () => Promise<number>,
  plafond: number,
  brouillonDejaPaye: boolean,
): Promise<VerdictPlafondJour> {
  if (brouillonDejaPaye) return { retenu: false };
  let depense: number;
  try {
    depense = await depenseDuJour();
  } catch {
    depense = Number.NaN;
  }
  if (!Number.isFinite(depense) || depense < 0) {
    return {
      retenu: true,
      motif: "registre_illisible",
      message:
        "Registre des coûts illisible — génération reportée au lendemain (aucun essai consommé)",
    };
  }
  if (depense >= plafond) {
    return {
      retenu: true,
      motif: "plafond_atteint",
      message: `Plafond du jour atteint : ${depense.toFixed(2)} $ dépensés (plafond ${plafond.toFixed(2)} $) — génération reportée au lendemain (aucun essai consommé)`,
    };
  }
  return { retenu: false };
}

/**
 * Dépense du jour de Paris : lignes du registre dont l'horodatage est ≥ minuit de Paris ET dont
 * `jobId` appartient à `content_gen_jobs` (même filtre que `seo-pilotage/alertes/tache.ts`).
 */
export async function depenseDuJourParisUsd(maintenant: Date = new Date()): Promise<number> {
  return lireDepensesGenerateurDepuisUsd(prisma, debutJourParis(maintenant));
}
