// Récapitulatif avant de lancer un brouillon ou de reprendre une campagne en pause. PUR : aucune
// base, aucun Next. Les coûts portent sur ce qui reste à écrire, le rythme est abaissé à ce que le
// plafond commun ET le budget du jour laissent (l'écran le dit, la confirmation le répète).

import { controlerActivation } from "@/server/content-gen/campaigns/controle-lancement-pur";
import { mentionneJourneeIA } from "@/server/content-gen/quality/relecture-journee-ia";
import { coutAfficheUsd } from "@/server/content-gen/shared/cout-affiche";
import { ajouteJours, aujourdhuiParis } from "../dates-paris";
import { COUT_MAX_PAR_CONTENU_USD, type ContexteNouvelle } from "./nouvelle-pure";

/** Travaux qui doivent encore être écrits (et donc payés). */
export const STATUTS_NON_ECRITS = [
  "queued",
  "running",
  "generating_text",
  "generating_image",
  "running_qa",
  "quality_improving",
] as const;

export interface CampagneALancer {
  readonly id: string;
  readonly name: string;
  readonly status: string;
  readonly dailyArticles: number;
  readonly totalTargetCount: number;
  /** Compte les MISES EN FILE, pas les articles écrits : voir `nonEcrits`. */
  readonly generatedCount: number;
  readonly nonEcrits: number;
  readonly durationMode: string;
  readonly startDate: Date | null;
  readonly startedAt: Date | null;
  readonly archivedAt: Date | null;
}

export interface RecapLancement {
  readonly id: string;
  readonly nom: string;
  readonly statut: "draft" | "paused";
  /** `null` = sans limite. */
  readonly restant: number | null;
  readonly coutEstimeUsd: number | null;
  readonly coutMaxUsd: number | null;
  readonly coutMaxParContenuUsd: number;
  readonly rythmeDemande: number;
  readonly rythmeReel: number;
  readonly plafond: number;
  /** Rythme déjà pris par les autres campagnes. */
  readonly autres: number;
  readonly departImmediat: boolean;
  readonly debutJour: string;
  readonly finEstimeeJour: string | null;
  readonly relectureObligatoire: boolean;
}

export type PlanLancement =
  | { readonly ok: true; readonly recap: RecapLancement }
  | { readonly ok: false; readonly message: string };

const refus = (message: string): PlanLancement => ({ ok: false, message });

export function planifierLancement(
  c: CampagneALancer | null,
  ctx: ContexteNouvelle,
): PlanLancement {
  if (!c) return refus("Cette campagne n'existe plus.");
  if ((c.status !== "draft" && c.status !== "paused") || c.archivedAt !== null) {
    return refus("Cette campagne n'est plus un brouillon : elle ne peut pas être lancée d'ici.");
  }
  const restant =
    c.durationMode === "unlimited"
      ? null
      : Math.max(0, c.totalTargetCount - c.generatedCount) + c.nonEcrits;
  if (restant === 0) return refus("Cette campagne n'a plus d'article à écrire.");

  const controle = controlerActivation(c, ctx, { reduire: true });
  if (!controle.ok) return refus(controle.message);

  const coutMaxParContenuUsd = ctx.coutMaxParContenuUsd ?? COUT_MAX_PAR_CONTENU_USD;
  // Mêmes règles que la bascule : une campagne jamais démarrée, datée dans le futur, est programmée.
  const departImmediat = !(
    c.startDate !== null &&
    c.startDate.getTime() > ctx.maintenant.getTime() &&
    (c.status === "draft" || c.startedAt === null)
  );
  const debutJour = aujourdhuiParis(departImmediat ? ctx.maintenant : c.startDate!);
  return {
    ok: true,
    recap: {
      id: c.id,
      nom: c.name,
      statut: c.status,
      restant,
      coutEstimeUsd: restant === null ? null : coutAfficheUsd(restant),
      coutMaxUsd: restant === null ? null : restant * coutMaxParContenuUsd,
      coutMaxParContenuUsd,
      rythmeDemande: Math.max(1, c.dailyArticles),
      rythmeReel: controle.rythme,
      plafond: ctx.plafondGenerationJour,
      autres: ctx.dejaUtiliseJour,
      departImmediat,
      debutJour,
      finEstimeeJour:
        restant === null ? null : ajouteJours(debutJour, Math.ceil(restant / controle.rythme) - 1),
      relectureObligatoire: ctx.relectureObligatoire || mentionneJourneeIA(c.name),
    },
  };
}
