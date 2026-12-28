// Contrôle de budget et de plafond commun d'une campagne qui va devenir active (lancement,
// reprise, programmation). PUR : aucune base, aucun import Next. Une seule règle pour toutes les voies.

import {
  alerteBudget,
  COUT_MAX_PAR_CONTENU_USD,
  messagePlafondEpuise,
  resteJourUsd,
  type ContexteNouvelle,
} from "@/features/console-contenus/campagnes/nouvelle-pure";
import { coutAfficheUsd } from "@/server/content-gen/shared/cout-affiche";
import { evaluerDepense, type AvertissementDepense } from "./confirmation-depense";

export interface CampagneAControler {
  readonly status: string;
  readonly dailyArticles: number;
  readonly totalTargetCount: number;
  /** Compte les MISES EN FILE, pas les articles écrits : voir `nonEcrits`. */
  readonly generatedCount: number;
  readonly nonEcrits: number;
  readonly durationMode: string;
}

export type Controle =
  | {
      readonly ok: true;
      readonly rythme: number;
      /** Dépense à confirmer ; le coût ne refuse jamais. */
      readonly avertissement: AvertissementDepense | null;
    }
  | { readonly ok: false; readonly message: string };

/** Articles qui restent à payer ; `null` = sans limite. */
export function articlesRestants(c: CampagneAControler): number | null {
  if (c.durationMode === "unlimited") return null;
  return Math.max(0, c.totalTargetCount - c.generatedCount) + c.nonEcrits;
}

/**
 * `ctx` compte déjà les campagnes running et scheduled. `reduire` : le rythme est abaissé à ce que
 * le plafond commun laisse ; sans lui, on refuse sans jamais réduire. Le budget ne refuse ni ne
 * réduit rien : il rend un avertissement à confirmer.
 */
export function controlerActivation(
  c: CampagneAControler,
  ctx: Pick<
    ContexteNouvelle,
    | "plafondGenerationJour"
    | "dejaUtiliseJour"
    | "budgetJour"
    | "coutMaxParContenuUsd"
    | "depenseJourUsd"
    | "resteJourClaudeUsd"
    | "resteMoisUsd"
  >,
  options: { readonly reduire?: boolean } = {},
): Controle {
  const demande = c.dailyArticles >= 1 ? c.dailyArticles : 1;
  // Le rythme RÉEL de la campagne (celui que la somme du contexte compte), 0 compris.
  const propre =
    c.status === "scheduled" || c.status === "running" ? Math.max(0, c.dailyArticles || 0) : 0;
  const autres = Math.max(0, ctx.dejaUtiliseJour - propre);
  const plafond = ctx.plafondGenerationJour;
  const reste = plafond - autres;
  const reprise = c.status === "paused";
  if (reste < 1) return { ok: false, message: messagePlafondEpuise(plafond, autres, reprise) };

  let rythme = demande;
  if (options.reduire) {
    rythme = Math.min(demande, reste);
  } else if (demande > reste) {
    if (demande > plafond) {
      return {
        ok: false,
        message: `Cette campagne demande ${demande} articles par jour, plus que le plafond commun de ${plafond}. Baissez son rythme, puis réessayez.`,
      };
    }
    return {
      ok: false,
      message: `Cette campagne demande ${demande} articles par jour, mais il n'en reste que ${reste} sur le plafond commun de ${plafond}. Mettez une autre campagne en pause, puis réessayez.`,
    };
  }

  const restant = articlesRestants(c);
  const avertissement = evaluerDepense({
    estimeUsd: restant === null ? null : coutAfficheUsd(restant),
    maxUsd:
      restant === null ? null : restant * (ctx.coutMaxParContenuUsd ?? COUT_MAX_PAR_CONTENU_USD),
    resteJourUsd: resteJourUsd(ctx),
    resteMoisUsd: ctx.resteMoisUsd ?? null,
    alerteReservation: alerteBudget({ ...ctx, dejaUtiliseJour: autres }, rythme),
  });
  return { ok: true, rythme, avertissement };
}
