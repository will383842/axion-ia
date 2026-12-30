/**
 * Plan 2027 ou chaîne éteints : un titre du plan DÉJÀ REPORTÉ attend, il n'est pas écrit par
 * l'ancien générateur à son réveil. Rien n'est écrit ni réservé avant cette décision.
 *
 * - Report de la chaîne (`chaine_reportee`) : attend tant que le plan OU la chaîne est éteint.
 * - Autre report (budget, place du jour…) : attend seulement si le plan est éteint. Plan allumé et
 *   chaîne éteinte, l'ancien générateur est une voie voulue.
 */
import { chaineDoitTraiter } from "@/server/content-gen/chaine/branchement/selection";
import {
  chaineTraiteCeJob,
  sujetDepuisCharge,
} from "@/server/content-gen/chaine/branchement/execution-io";
import { estEssaiPlan2027 } from "@/server/content-gen/plan-365/marqueur-essai";
import { planAllumePourPublicationIo } from "@/server/content-gen/plan-365/plan-365-io";
import { estJobDuPlan } from "@/server/content-gen/plan-365/controle-doublon-io";

export const MARQUE_REPORT_CHAINE = "chaine_reportee";
/** Reports posés par `reporterBorne` (`report_<motif>`). */
const MARQUE_REPORT_AUTRE = "report_";

export interface TitreAuReveil {
  readonly inputPayload: unknown;
  readonly errorMessage: string | null;
  /** Charge du job en file : porte la marque d'un lancement à la main. */
  readonly data: unknown;
  readonly brouillonDejaPaye: boolean;
}

export interface PortsAttentePlan {
  readonly planAllume: () => Promise<boolean>;
  readonly chaineAllumee: (inputPayload: unknown) => Promise<boolean>;
}

export const portsAttentePlanReels: PortsAttentePlan = {
  planAllume: () => planAllumePourPublicationIo(process.env),
  chaineAllumee: async (charge) =>
    sujetDepuisCharge(charge) !== null &&
    (await chaineTraiteCeJob(chaineDoitTraiter(charge, process.env))),
};

/** Motif d'attente à écrire au journal, ou `null` (le job se traite comme d'habitude). */
export async function motifAttentePlan(
  t: TitreAuReveil,
  ports: PortsAttentePlan = portsAttentePlanReels,
): Promise<string | null> {
  const message = t.errorMessage ?? "";
  const parChaine = message.startsWith(MARQUE_REPORT_CHAINE);
  if (!parChaine && !message.startsWith(MARQUE_REPORT_AUTRE)) return null;
  if (!estJobDuPlan(t.inputPayload) || estEssaiPlan2027(t.inputPayload)) return null;
  if (t.brouillonDejaPaye) return null;
  if ((t.data as { lancementManuel?: unknown } | null)?.lancementManuel === true) return null;
  if (!(await ports.planAllume())) return "plan 2027 éteint";
  if (parChaine && !(await ports.chaineAllumee(t.inputPayload))) return "chaîne éditoriale éteinte";
  return null;
}
