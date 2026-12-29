// Contrôle de budget et de plafond commun d'une campagne qui va devenir active (lancement,
// reprise, programmation). PUR : aucune base, aucun import Next. Une seule règle pour toutes les voies.

import {
  alerteBudget,
  COUT_MAX_PAR_CONTENU_USD,
  messagePlafondEpuise,
  resteJourUsd,
  type ContexteNouvelle,
} from "@/features/console-contenus/campagnes/nouvelle-pure";
import { aujourdhuiParis } from "@/features/console-contenus/dates-paris";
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
      /** Rythme déjà pris par les AUTRES campagnes (celle-ci retranchée). */
      readonly autres: number;
      /** Dépense à confirmer ; le coût ne refuse jamais. */
      readonly avertissement: AvertissementDepense | null;
    }
  | { readonly ok: false; readonly message: string };

/** Articles qui restent à payer ; `null` = sans limite. */
export function articlesRestants(c: CampagneAControler): number | null {
  if (c.durationMode === "unlimited") return null;
  return Math.max(0, c.totalTargetCount - c.generatedCount) + c.nonEcrits;
}

const FR_JOUR = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

export interface CampagneDatee extends CampagneAControler {
  readonly startDate?: Date | null;
  readonly startedAt?: Date | null;
  readonly endDate?: Date | null;
}

/**
 * Quand la production commencerait. Mêmes règles que la bascule : une campagne jamais démarrée,
 * datée dans le futur, est programmée ; une campagne programmée lancée d'ici démarre tout de suite.
 */
export function departPrevu(
  c: CampagneDatee,
  maintenant: Date,
): { readonly immediat: boolean; readonly depart: Date } {
  const debut = c.startDate ?? null;
  const programmee =
    c.status !== "scheduled" &&
    debut !== null &&
    debut.getTime() > maintenant.getTime() &&
    (c.status === "draft" || (c.startedAt ?? null) === null);
  return programmee ? { immediat: false, depart: debut } : { immediat: true, depart: maintenant };
}

/**
 * Motif pour lequel la campagne ne produirait rien (0 par jour, plus rien à écrire, date de fin
 * atteinte au départ), sinon `null`. Une seule règle pour le récapitulatif et l'ancien écran.
 */
export function refusSansProduction(
  c: CampagneDatee,
  maintenant: Date,
  depart: Date,
  geste?: string,
): string | null {
  const avant = geste ?? `de la ${c.status === "paused" ? "reprendre" : "lancer"}`;
  if (c.dailyArticles < 1) {
    return `Cette campagne est réglée à 0 article par jour : fixez son rythme avant ${avant}.`;
  }
  if (articlesRestants(c) === 0) return "Cette campagne n'a plus d'article à écrire.";
  const fin = c.endDate ?? null;
  if (fin === null || fin.getTime() > depart.getTime()) return null;
  const jour = FR_JOUR.format(new Date(`${aujourdhuiParis(fin)}T12:00:00.000Z`));
  return fin.getTime() <= maintenant.getTime()
    ? `La date de fin de cette campagne (${jour}) est déjà passée : repoussez-la avant ${avant}.`
    : `La date de fin de cette campagne (${jour}) tombe avant son début : repoussez-la avant ${avant}.`;
}

type ContexteDepense = Pick<
  ContexteNouvelle,
  | "plafondGenerationJour"
  | "dejaUtiliseJour"
  | "budgetJour"
  | "coutMaxParContenuUsd"
  | "depenseJourUsd"
  | "resteJourClaudeUsd"
  | "resteMoisUsd"
>;

/** Ce que la campagne peut encore dépenser, face aux budgets. `autres` = rythme des autres. */
export function chiffresDepense(
  c: CampagneAControler,
  ctx: ContexteDepense,
  autres: number,
  rythme: number,
): Parameters<typeof evaluerDepense>[0] {
  const restant = articlesRestants(c);
  return {
    estimeUsd: restant === null ? null : coutAfficheUsd(restant),
    maxUsd:
      restant === null ? null : restant * (ctx.coutMaxParContenuUsd ?? COUT_MAX_PAR_CONTENU_USD),
    resteJourUsd: resteJourUsd(ctx),
    resteMoisUsd: ctx.resteMoisUsd ?? null,
    alerteReservation: alerteBudget({ ...ctx, dejaUtiliseJour: autres }, rythme),
  };
}

/**
 * `ctx` compte déjà les campagnes running et scheduled. `reduire` : le rythme est abaissé à ce que
 * le plafond commun laisse ; sans lui, on refuse sans jamais réduire. Le budget ne refuse ni ne
 * réduit rien : il rend un avertissement à confirmer.
 */
export function controlerActivation(
  c: CampagneAControler,
  ctx: ContexteDepense,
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

  const avertissement = evaluerDepense(chiffresDepense(c, ctx, autres, rythme));
  return { ok: true, rythme, autres, avertissement };
}
