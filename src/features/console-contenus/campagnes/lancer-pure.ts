// Récapitulatif avant de lancer un brouillon ou de reprendre une campagne en pause. PUR : aucune
// base, aucun Next. Les coûts portent sur ce qui reste à écrire, le rythme est abaissé à ce que le
// plafond commun laisse. Le budget ne refuse rien : une dépense qui le dépasse se confirme.

import { type AvertissementDepense } from "@/server/content-gen/campaigns/confirmation-depense";
import {
  articlesRestants,
  controlerActivation,
  departPrevu,
  refusSansProduction,
} from "@/server/content-gen/campaigns/controle-lancement-pur";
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
  readonly endDate?: Date | null;
  readonly pausedAt?: Date | null;
}

export interface RecapLancement {
  readonly id: string;
  readonly nom: string;
  readonly statut: "draft" | "paused" | "scheduled";
  /** Dépense à confirmer par une case cochée ; `null` = rien à confirmer. */
  readonly avertissement: AvertissementDepense | null;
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
  /** Instant de la mise en pause (ISO), vide hors reprise : un vieux formulaire ne la relance pas. */
  readonly pauseDepuis: string;
}

export type PlanLancement =
  | { readonly ok: true; readonly recap: RecapLancement }
  | { readonly ok: false; readonly message: string; readonly reprise?: boolean };

const centimes = (usd: number): number => Math.round(usd * 100) / 100;

export function planifierLancement(
  c: CampagneALancer | null,
  ctx: ContexteNouvelle,
): PlanLancement {
  if (!c) return { ok: false, message: "Cette campagne n'existe plus." };
  const reprise = c.status === "paused";
  const refus = (message: string): PlanLancement => ({
    ok: false,
    message,
    ...(reprise ? { reprise } : {}),
  });
  if (
    (c.status !== "draft" && c.status !== "paused" && c.status !== "scheduled") ||
    c.archivedAt !== null
  ) {
    return refus(
      reprise
        ? "Cette campagne est archivée : elle ne peut pas être reprise d'ici."
        : "Cette campagne n'est plus un brouillon : elle ne peut pas être lancée d'ici.",
    );
  }
  const { immediat: departImmediat, depart } = departPrevu(c, ctx.maintenant);
  const sansProduction = refusSansProduction(c, ctx.maintenant, depart);
  if (sansProduction !== null) return refus(sansProduction);
  const restant = articlesRestants(c);

  const controle = controlerActivation(c, ctx, { reduire: true });
  if (!controle.ok) return refus(controle.message);

  const coutMaxParContenuUsd = ctx.coutMaxParContenuUsd ?? COUT_MAX_PAR_CONTENU_USD;
  const debutJour = aujourdhuiParis(depart);
  const finCampagne = c.endDate ?? null;
  let finEstimeeJour =
    restant === null ? null : ajouteJours(debutJour, Math.ceil(restant / controle.rythme) - 1);
  if (finEstimeeJour !== null && finCampagne !== null) {
    const borne = aujourdhuiParis(finCampagne);
    if (finEstimeeJour > borne) finEstimeeJour = borne;
  }
  return {
    ok: true,
    recap: {
      id: c.id,
      nom: c.name,
      statut: c.status,
      avertissement: controle.avertissement,
      restant,
      coutEstimeUsd: restant === null ? null : coutAfficheUsd(restant),
      coutMaxUsd: restant === null ? null : centimes(restant * coutMaxParContenuUsd),
      coutMaxParContenuUsd: centimes(coutMaxParContenuUsd),
      rythmeDemande: c.dailyArticles,
      rythmeReel: controle.rythme,
      plafond: ctx.plafondGenerationJour,
      autres: controle.autres,
      departImmediat,
      debutJour,
      finEstimeeJour,
      relectureObligatoire: ctx.relectureObligatoire || mentionneJourneeIA(c.name),
      pauseDepuis: reprise ? (c.pausedAt?.toISOString() ?? "") : "",
    },
  };
}
