// Rubrique du blog d'un titre 2027. La publication la lit sur `ContentGenJob.serviceSector`
// (content-publish-worker, `resolveCategoryIdForSector`) : on le pose à la création du job.
// Ce champ n'est lu ni par la sélection des titres, ni par les consignes de rédaction, ni par le
// générateur ; il n'entre pas dans la charge du job (`chargeUtilePlan365`). Module pur.
import type { ServiceSector } from "../../../../prisma/generated/client";
import type { SujetPlan365 } from "./types";

export const SECTEUR_PAR_ACTIVITE: Readonly<Record<string, ServiceSector>> = {
  implementation: "implementations",
  audit: "audits",
  "un-a-un": "un_a_un",
  "interventions-formations": "interventions_formations",
  "sites-web-augmentes": "sites_web_augmentes",
};

/** Rubrique « Implémentation & automatisation IA », quand rien d'autre ne convient. */
export const SECTEUR_PAR_DEFAUT: ServiceSector = "implementations";

/**
 * Champ à étaler dans la création du job. Liste prioritaire (titres 2027) seulement : le plan 365
 * garde son comportement d'avant (aucun secteur).
 */
export function secteurDuSujet(s: SujetPlan365): { serviceSector?: ServiceSector } {
  if (!s.prioritaire) return {};
  return { serviceSector: SECTEUR_PAR_ACTIVITE[s.activiteSlug ?? ""] ?? SECTEUR_PAR_DEFAUT };
}
