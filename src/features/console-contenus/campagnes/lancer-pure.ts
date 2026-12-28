// Récapitulatif avant de lancer un brouillon ou de reprendre une campagne en pause. PUR : aucune
// base, aucun Next. Les coûts portent sur ce qui reste à écrire, le rythme est abaissé à ce que le
// plafond commun laisse. Le budget ne refuse rien : une dépense qui le dépasse se confirme.

import { type AvertissementDepense } from "@/server/content-gen/campaigns/confirmation-depense";
import {
  articlesRestants,
  controlerActivation,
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

const FR_JOUR = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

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
  const verbe = reprise ? "reprendre" : "lancer";
  if (c.dailyArticles < 1) {
    return refus(
      `Cette campagne est réglée à 0 article par jour : fixez son rythme avant de la ${verbe}.`,
    );
  }
  const restant = articlesRestants(c);
  if (restant === 0) return refus("Cette campagne n'a plus d'article à écrire.");

  const controle = controlerActivation(c, ctx, { reduire: true });
  if (!controle.ok) return refus(controle.message);

  const coutMaxParContenuUsd = ctx.coutMaxParContenuUsd ?? COUT_MAX_PAR_CONTENU_USD;
  // Mêmes règles que la bascule : une campagne jamais démarrée, datée dans le futur, est programmée.
  // « Démarrer maintenant » une campagne programmée la démarre tout de suite.
  const departImmediat = !(
    c.status !== "scheduled" &&
    c.startDate !== null &&
    c.startDate.getTime() > ctx.maintenant.getTime() &&
    (c.status === "draft" || c.startedAt === null)
  );
  const depart = departImmediat ? ctx.maintenant : c.startDate!;
  const debutJour = aujourdhuiParis(depart);
  const finCampagne = c.endDate ?? null;
  if (finCampagne !== null && finCampagne.getTime() <= depart.getTime()) {
    const jour = FR_JOUR.format(new Date(`${aujourdhuiParis(finCampagne)}T12:00:00.000Z`));
    return refus(
      finCampagne.getTime() <= ctx.maintenant.getTime()
        ? `La date de fin de cette campagne (${jour}) est déjà passée : repoussez-la avant de la ${verbe}.`
        : `La date de fin de cette campagne (${jour}) tombe avant son début : repoussez-la avant de la ${verbe}.`,
    );
  }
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
      autres: ctx.dejaUtiliseJour,
      departImmediat,
      debutJour,
      finEstimeeJour,
      relectureObligatoire: ctx.relectureObligatoire || mentionneJourneeIA(c.name),
      pauseDepuis: reprise ? (c.pausedAt?.toISOString() ?? "") : "",
    },
  };
}
