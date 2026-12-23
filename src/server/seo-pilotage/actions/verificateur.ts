/**
 * Vérificateur J+7 / J+14 / J+28 (fiche O6). Module PUR, extension de la mesure d'effet (P15).
 *
 * ÉTEINT PAR DÉFAUT : `SEO_VERIFICATEUR_ENABLED` (worker), valeur exacte `true`. Éteint, la mesure
 * garde ses relevés J+21 / J+28. Une ligne commencée sur un calendrier le termine toujours.
 *
 * Verdict chiffré : `provisoire` avant J+28 ; ensuite `efficace`, `neutre`, `nuisible`,
 * `indetermine` (signal absent, un seul signal, ou témoins qui bougent autant que la page) ou
 * `perturbe` (la fenêtre chevauche une mise à jour de Google : ni succès, ni échec).
 */
import type { MiseAJourGoogle } from "../donnees/mises-a-jour-google";
import { calculerEffet, rapportClics, mediane, type Releve, type Verdict } from "./mesure";

export const RELEVES_HISTORIQUES: ReadonlyArray<number> = [21, 28];
export const RELEVES_VERIFICATEUR: ReadonlyArray<number> = [7, 14, 28];
/** En dessous, la page n'a pas bougé PAR RAPPORT aux témoins (ou les témoins ont bougé seuls). */
export const ECART_NOTABLE = 0.2;

export type EtatVerificateur =
  "provisoire" | "efficace" | "neutre" | "nuisible" | "indetermine" | "perturbe";

export interface VerdictChiffre {
  readonly etat: EtatVerificateur;
  readonly jour: number;
  readonly rapport: number | null;
  readonly clicsPerdus: number | null;
  readonly positionsPerdues: number | null;
  readonly temoins: number;
}

export function verificateurActif(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["SEO_VERIFICATEUR_ENABLED"] === "true";
}

/** Calendrier d'UNE ligne : ce qui est déjà relevé prime sur l'interrupteur. */
export function calendrierReleves(
  faits: ReadonlySet<number>,
  actif: boolean,
): ReadonlyArray<number> {
  if (faits.has(7) || faits.has(14)) return RELEVES_VERIFICATEUR;
  if (faits.has(21)) return RELEVES_HISTORIQUES;
  return actif ? RELEVES_VERIFICATEUR : RELEVES_HISTORIQUES;
}

export function fenetrePerturbee(
  debut: string,
  fin: string,
  misesAJour: ReadonlyArray<MiseAJourGoogle>,
): boolean {
  return misesAJour.some((m) => m.debut <= fin && m.fin >= debut);
}

export function verdictChiffre(e: {
  readonly jour: number;
  readonly final: boolean;
  readonly releve: Releve;
  readonly verdict: Verdict;
  readonly perturbe: boolean;
}): VerdictChiffre {
  const effet = calculerEffet(e.releve);
  const medianeTemoins = mediane(
    e.releve.temoins
      .map((t) => rapportClics(t.avant, t.apres))
      .filter((x): x is number => x !== null),
  );
  const portes =
    medianeTemoins !== null &&
    Math.abs(medianeTemoins - 1) >= ECART_NOTABLE &&
    effet.rapport !== null &&
    Math.abs(effet.rapport - 1) < ECART_NOTABLE;
  let etat: EtatVerificateur;
  if (e.perturbe) etat = "perturbe";
  else if (!e.final) etat = "provisoire";
  else if (portes) etat = "indetermine";
  else if (e.verdict === "degradation_confirmee") etat = "nuisible";
  else if (e.verdict === "amelioration") etat = "efficace";
  else if (e.verdict === "neutre") etat = "neutre";
  else etat = "indetermine";
  return {
    etat,
    jour: e.jour,
    rapport: effet.rapport,
    clicsPerdus: effet.clicsPerdus,
    positionsPerdues: effet.positionsPerdues,
    temoins: effet.temoinsUtilises,
  };
}
