// Récapitulatif avant de lancer un brouillon ou de reprendre une campagne en pause. PUR : aucune
// base, aucun Next. Les coûts portent sur ce qui reste à écrire, le rythme est abaissé à ce que le
// plafond commun ET le budget du jour laissent (l'écran le dit, la confirmation le répète).

import { controlerActivation } from "@/server/content-gen/campaigns/controle-lancement-pur";
import { mentionneJourneeIA } from "@/server/content-gen/quality/relecture-journee-ia";
import { coutAfficheUsd } from "@/server/content-gen/shared/cout-affiche";
import { ajouteJours, aujourdhuiParis } from "../dates-paris";
import { COUT_MAX_PAR_CONTENU_USD, type ContexteNouvelle } from "./nouvelle-pure";
import { empreinteTitres } from "./titres-pure";
import {
  OFFRE_JOURNEE_IA,
  problemesTitres,
  refusTitres,
  type EtatTitres,
  type ProblemeTitre,
} from "@/server/content-gen/campaigns/titres-regles";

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
  /** Liste de titres rangée à part ; absente = campagne ordinaire. */
  readonly titres?: EtatTitres;
}

/** Ce que l'écran montre d'une campagne à titres, refusée ou non. */
export interface VueTitres {
  readonly id: string;
  readonly titres: ReadonlyArray<string>;
  readonly problemes: ReadonlyArray<ProblemeTitre>;
  /** Seul un brouillon se modifie. */
  readonly modifiable: boolean;
  readonly coutEstimeUsd: number;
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
  /** `null` = campagne sans liste de titres. */
  readonly titresEmpreinte: string | null;
  /** Instant de la mise en pause (ISO), vide hors reprise : un vieux formulaire ne la relance pas. */
  readonly pauseDepuis: string;
}

export type PlanLancement = (
  | { readonly ok: true; readonly recap: RecapLancement }
  | { readonly ok: false; readonly message: string; readonly reprise?: boolean }
) & { readonly titres?: VueTitres };

const centimes = (usd: number): number => Math.round(usd * 100) / 100;

const FR_JOUR = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

function vueTitres(c: CampagneALancer): VueTitres | undefined {
  const etat = c.titres;
  if (!etat || etat.etat === "absente") return undefined;
  const titres = etat.etat === "ok" ? etat.liste.titres : [];
  return {
    id: c.id,
    titres,
    problemes: problemesTitres(titres),
    modifiable: c.status === "draft" && c.archivedAt === null,
    coutEstimeUsd: coutAfficheUsd(titres.length),
  };
}

export function planifierLancement(
  c: CampagneALancer | null,
  ctx: ContexteNouvelle,
): PlanLancement {
  if (!c) return { ok: false, message: "Cette campagne n'existe plus." };
  const titres = vueTitres(c);
  const plan = planifier(c, ctx);
  return titres ? { ...plan, titres } : plan;
}

function planifier(c: CampagneALancer, ctx: ContexteNouvelle): PlanLancement {
  const reprise = c.status === "paused";
  const refus = (message: string): PlanLancement => ({
    ok: false,
    message,
    ...(reprise ? { reprise } : {}),
  });
  if ((c.status !== "draft" && c.status !== "paused") || c.archivedAt !== null) {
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
  const restant =
    c.durationMode === "unlimited"
      ? null
      : Math.max(0, c.totalTargetCount - c.generatedCount) + c.nonEcrits;
  if (restant === 0) return refus("Cette campagne n'a plus d'article à écrire.");

  const etat = c.titres ?? { etat: "absente" as const };
  const invalides = refusTitres(etat, c);
  if (invalides !== null) return refus(invalides);

  const controle = controlerActivation(c, ctx, { reduire: true });
  if (!controle.ok) return refus(controle.message);

  const coutMaxParContenuUsd = ctx.coutMaxParContenuUsd ?? COUT_MAX_PAR_CONTENU_USD;
  // Mêmes règles que la bascule : une campagne jamais démarrée, datée dans le futur, est programmée.
  const departImmediat = !(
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
      relectureObligatoire:
        ctx.relectureObligatoire ||
        mentionneJourneeIA(c.name) ||
        (etat.etat === "ok" && etat.liste.offre === OFFRE_JOURNEE_IA),
      pauseDepuis: reprise ? (c.pausedAt?.toISOString() ?? "") : "",
      titresEmpreinte: etat.etat === "ok" ? empreinteTitres(etat.liste.titres) : null,
    },
  };
}
