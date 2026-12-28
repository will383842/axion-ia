// Contrôle de budget et de plafond commun d'une campagne qui va devenir active (lancement,
// reprise, programmation). PUR : aucune base, aucun import Next. Une seule règle pour toutes les voies.

import {
  COUT_MAX_PAR_CONTENU_USD,
  messagePlafondEpuise,
  refusBudget,
  type ContexteNouvelle,
} from "@/features/console-contenus/campagnes/nouvelle-pure";

export interface CampagneAControler {
  readonly status: string;
  readonly dailyArticles: number;
}

export type Controle =
  { readonly ok: true; readonly rythme: number } | { readonly ok: false; readonly message: string };

/**
 * `ctx` compte déjà les campagnes running et scheduled. `reduire` : le rythme est abaissé à ce que
 * le plafond ET le budget laissent ; sans lui, on refuse sans jamais réduire.
 */
export function controlerActivation(
  c: CampagneAControler,
  ctx: Pick<
    ContexteNouvelle,
    "plafondGenerationJour" | "dejaUtiliseJour" | "budgetJour" | "coutMaxParContenuUsd"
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

  const sansMoi = { ...ctx, dejaUtiliseJour: autres };
  let rythme = demande;
  if (options.reduire) {
    rythme = Math.min(demande, reste);
    const budget = ctx.budgetJour?.valeur;
    // Budget absent, nul ou illisible : jamais de réduction, `refusBudget` refuse ci-dessous.
    if (budget != null && Number.isFinite(budget) && budget > 0) {
      const cout = ctx.coutMaxParContenuUsd ?? COUT_MAX_PAR_CONTENU_USD;
      const parBudget = Math.floor(budget / cout) - autres;
      // < 1 : on garde `rythme`, que `refusBudget` refuse avec son message.
      if (parBudget >= 1) rythme = Math.min(rythme, parBudget);
    }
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

  const refus = refusBudget(sansMoi, rythme, reprise);
  return refus === null ? { ok: true, rythme } : { ok: false, message: refus };
}
