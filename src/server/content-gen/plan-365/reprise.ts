/**
 * Plan 365 — reprise des sujets interrompus et état « jamais silencieux » (module PUR).
 *
 * Règle du propriétaire : AUCUN sujet du plan ne passe à la trappe. Un sujet dont le job a été
 * interrompu (plafond de coût, panne fournisseur, kill switch, verrou de mot-clé…) est REPRIS
 * automatiquement, en priorité sur les sujets neufs, avec un nombre d'essais borné. Ce qui ne
 * peut pas être repris reste VISIBLE (console « Plan 365 »), avec sa raison et une remise en jeu.
 *
 * Aucun import Prisma, BullMQ, Next. Sans migration : tout se lit dans `ContentGenJob`
 * (clé `plan365:v1:<id>`, statut, `errorMessage`, `retryCount`) et `ContentGenConfig`.
 */

import { classifyFailure } from "../recovery/failure-classifier";
import { RESERVATION_PAR_CONTENU_USD } from "../chaine/journee";
import type { SujetPlan365 } from "./types";

/**
 * Copie EXACTE de `STUCK_CLOSURE_PREFIX` (recovery/backlog-recovery.ts, qui importe Prisma : ce
 * module doit rester pur). Un test verrouille l'égalité des deux chaînes.
 */
export const PREFIXE_CLOTURE_BALAYAGE = "Job figé clos automatiquement : ";
/** Reprises automatiques d'un même sujet (compteur `retryCount` du job). Au-delà : visible. */
export const ESSAIS_REPRISE_PLAN_MAX = 6;
/** Échec de cause inconnue : deux reprises seulement (on ne brûle pas de crédit à l'aveugle). */
export const ESSAIS_REPRISE_INCONNU_MAX = 2;
/** Marqueur écrit par la console quand une personne remet un sujet en jeu. */
export const PREFIXE_REMISE_EN_JEU = "[remis en jeu] ";
/** Marqueur écrit par le balayage des jobs figés sur un job du plan : repris par la reprise du plan. */
export const PREFIXE_INTERROMPU_FIGE = "Interrompu (job figé) : ";
/** Clé `ContentGenConfig` : identifiants de sujets au titre daté périmé, remis en jeu à la main. */
export const CLE_REMISES_PLAN_365 = "plan365_remises_en_jeu";
/** Clé `ContentGenConfig` : dernière alerte « sujets reportés » (une par état et par jour). */
export const CLE_ALERTE_PLAN_365 = "plan365_derniere_alerte";
/** Préfixe de `errorMessage` des abandons de la chaîne (`terminerJobChaine`) : `chaine_abandon_<code>`. */
export const PREFIXE_ABANDON_CHAINE = "chaine_abandon_";
/** Préfixe écrit par la suspension du plan (retour arrière) sur les jobs retirés de la file. */
export const PREFIXE_SUSPENSION_PLAN = "plan365_suspendu";
/**
 * Coût estimé d'un article, en dollars : la MÊME constante que la réservation par contenu de la
 * chaîne (`RESERVATION_PAR_CONTENU_USD`, 3 $). Un sujet n'est enfilé que si le plafond du jour ET
 * celui du mois laissent au moins cette somme : le plan ne crée plus un job que la réservation
 * refuserait au premier appel.
 */
export const COUT_ARTICLE_ESTIME_USD = RESERVATION_PAR_CONTENU_USD;

export type CategorieJobPlan =
  | "plafond"
  | "panne_fournisseur"
  | "kill_switch"
  | "verrou_mot_cle"
  | "remis_en_jeu"
  | "interrompu_fige"
  | "inconnu_reprenable"
  | "essais_epuises"
  | "echec_definitif"
  | "ecarte_precontrole"
  | "doublon_avant_ia"
  | "doublon_page_retiree"
  | "perime_clos"
  | "annule_a_la_main"
  | "abandon_chaine"
  | "suspendu";

export interface JobPlanVue {
  readonly id: string;
  /** Identifiant du sujet (`E01`, `C035`…), dérivé de la clé d'idempotence. */
  readonly idSujet: string;
  readonly status: string;
  readonly errorMessage: string | null;
  readonly retryCount: number;
  /**
   * Page citée par un doublon publié : `false` si elle n'est plus publiée (ni redirigée), `true`
   * si elle l'est encore, absent si inconnu ou sans repère (jamais repris : échec fermé).
   */
  readonly pageCiteePubliee?: boolean;
  /** Ancien article jamais publié, retiré « pour de bon » : jamais repris. */
  readonly retire?: boolean;
}

export interface DiagnosticJobPlan {
  readonly reprenable: boolean;
  readonly categorie: CategorieJobPlan;
  /** Phrase pour la console : pourquoi ce job est dans cet état. */
  readonly raison: string;
}

const MOTIFS_PLAFOND = [
  /plafond/i,
  /r[ée]serve qualiopi/i,
  /limite de relectures/i,
  /quota/i,
  /cap atteint/i,
  /cost cap/i,
  /credit[_\s-]?balance/i,
  /cr[ée]dit/i,
  /Équipe éditoriale \(plafond\)/i,
];

function coupe(texte: string, n = 240): string {
  return texte.length > n ? `${texte.slice(0, n)}…` : texte;
}

/**
 * Diagnostique un job du plan en `failed` ou `cancelled`. Les autres statuts ne passent pas ici
 * (en vol, en relecture ou publiés : rien à reprendre). Conservateur : l'inconnu n'est repris
 * que `ESSAIS_REPRISE_INCONNU_MAX` fois.
 */
export function diagnostiquerJobPlan(job: JobPlanVue): DiagnosticJobPlan {
  const msg = (job.errorMessage ?? "").trim();
  const epuise = job.retryCount >= ESSAIS_REPRISE_PLAN_MAX;
  const reprendre = (categorie: CategorieJobPlan, raison: string): DiagnosticJobPlan =>
    epuise
      ? {
          reprenable: false,
          categorie: "essais_epuises",
          raison: `${job.retryCount} reprise(s) sans succès (plafond ${ESSAIS_REPRISE_PLAN_MAX}). Dernière cause : ${raison}`,
        }
      : { reprenable: true, categorie, raison };

  if (job.retire) {
    return {
      reprenable: false,
      categorie: "annule_a_la_main",
      raison: "ancien article jamais publié, retiré pour de bon : il n'est pas réécrit",
    };
  }

  if (job.status === "cancelled") {
    if (msg.startsWith("plan365_doublon_publie") && job.pageCiteePubliee === false) {
      return reprendre(
        "doublon_page_retiree",
        `la page citée n'est plus publiée : ${coupe(msg.replace(/^plan365_/, ""))}`,
      );
    }
    if (msg.startsWith(PREFIXE_SUSPENSION_PLAN)) {
      return {
        reprenable: false,
        categorie: "suspendu",
        raison: "suspendu à la main (retour arrière du plan) : « Remettre en jeu » le reprend",
      };
    }
    // Abandon de la chaîne : décision terminale (porte, plafond de coût…), pas une annulation
    // humaine. Le préfixe de remise en jeu éventuel est ignoré (un ancien clic ne le masque pas).
    const sansRemise = msg.startsWith(PREFIXE_REMISE_EN_JEU)
      ? msg.slice(PREFIXE_REMISE_EN_JEU.length)
      : msg;
    if (sansRemise.startsWith(PREFIXE_ABANDON_CHAINE)) {
      return {
        reprenable: false,
        categorie: "abandon_chaine",
        raison: `abandonné par la chaîne (${coupe(sansRemise.slice(PREFIXE_ABANDON_CHAINE.length))}) : à retitrer ou écarter, pas à remettre en jeu`,
      };
    }
    if (msg.startsWith("plan365_")) {
      return {
        reprenable: false,
        categorie: "ecarte_precontrole",
        raison: `écarté avant écriture : ${coupe(msg.replace(/^plan365_/, ""))}`,
      };
    }
    if (msg.startsWith(PREFIXE_CLOTURE_BALAYAGE)) {
      return {
        reprenable: false,
        categorie: "perime_clos",
        raison: coupe(msg.slice(PREFIXE_CLOTURE_BALAYAGE.length)),
      };
    }
    if (/Équipe éditoriale \(plafond\)/i.test(msg)) {
      return reprendre("plafond", coupe(msg));
    }
    if (/Keyword lock held/i.test(msg)) {
      return reprendre("verrou_mot_cle", "mot-clé tenu par un autre travail au même moment");
    }
    if (/Dedup pre-IA/i.test(msg)) {
      return {
        reprenable: false,
        categorie: "doublon_avant_ia",
        raison: `refusé comme doublon avant écriture : ${coupe(msg)}`,
      };
    }
    return {
      reprenable: false,
      categorie: "annule_a_la_main",
      raison: msg ? `annulé : ${coupe(msg)}` : "annulé sans motif écrit",
    };
  }

  // failed
  const sansRemiseEchec = msg.startsWith(PREFIXE_REMISE_EN_JEU)
    ? msg.slice(PREFIXE_REMISE_EN_JEU.length)
    : msg;
  if (sansRemiseEchec.startsWith(PREFIXE_ABANDON_CHAINE)) {
    return {
      reprenable: false,
      categorie: "abandon_chaine",
      raison: `abandonné par la chaîne (${coupe(sansRemiseEchec.slice(PREFIXE_ABANDON_CHAINE.length))}) : à retitrer ou écarter, pas à remettre en jeu`,
    };
  }
  if (msg.startsWith(PREFIXE_INTERROMPU_FIGE)) {
    return reprendre(
      "interrompu_fige",
      "interrompu en route (worker arrêté, kill switch, panne de file)",
    );
  }
  if (msg.startsWith(PREFIXE_REMISE_EN_JEU)) {
    return reprendre("remis_en_jeu", "remis en jeu à la main");
  }
  if (msg.startsWith(PREFIXE_CLOTURE_BALAYAGE)) {
    return {
      reprenable: false,
      categorie: "essais_epuises",
      raison: coupe(msg.slice(PREFIXE_CLOTURE_BALAYAGE.length)),
    };
  }
  // Avant `MOTIFS_PLAFOND` : un appel trop cher le reste au passage suivant (jour et mois, eux,
  // se libèrent avec le temps et restent repris).
  if (/plafond_appel/.test(msg)) {
    return {
      reprenable: false,
      categorie: "echec_definitif",
      raison: `échec qui se reproduirait à l'identique : ${coupe(msg)}`,
    };
  }
  if (/kill switch/i.test(msg)) {
    return reprendre("kill_switch", "interrompu par le kill switch");
  }
  if (MOTIFS_PLAFOND.some((re) => re.test(msg))) {
    return reprendre("plafond", coupe(msg));
  }
  const classe = classifyFailure(msg);
  if (classe === "transient") return reprendre("panne_fournisseur", coupe(msg));
  if (classe === "unknown" && job.retryCount < ESSAIS_REPRISE_INCONNU_MAX) {
    return reprendre("inconnu_reprenable", coupe(msg || "échec sans message"));
  }
  return {
    reprenable: false,
    categorie: "echec_definitif",
    raison: `échec qui se reproduirait à l'identique : ${coupe(msg || "sans message")}`,
  };
}

/** Jobs à reprendre, dans l'ordre du plan (le plus ancien d'abord). Pur et stable. */
export function jobsAReprendre(
  jobs: ReadonlyArray<JobPlanVue>,
  plan: ReadonlyArray<SujetPlan365>,
): ReadonlyArray<JobPlanVue> {
  const rang = new Map(plan.map((s) => [s.id, s.n] as const));
  return jobs
    .filter((j) => diagnostiquerJobPlan(j).reprenable)
    .slice()
    .sort((a, b) => (rang.get(a.idSujet) ?? 1e9) - (rang.get(b.idSujet) ?? 1e9));
}

/** Ce qu'il reste à dépenser, en dollars : le plus strict des plafonds applicables. */
export interface BudgetCout {
  readonly resteJourUsd: number;
  readonly resteMoisUsd: number;
}

/**
 * Le budget restant permet-il un article de plus ? Faux sur toute valeur non finie : le doute
 * REPORTE le sujet (il reste dû, il part au tick suivant), il ne dépense jamais à l'aveugle.
 */
export function budgetPermetUnArticle(
  b: BudgetCout | "non_applicable" | null,
  cout: number = COUT_ARTICLE_ESTIME_USD,
):
  | { readonly ok: true }
  | {
      readonly ok: false;
      readonly raison: string;
      readonly illisible?: true;
      /** Quel plafond bloque (alerte C33) : le jour, le mois du blog, ou illisible. */
      readonly cause: "jour" | "mois" | "illisible";
    } {
  if (b === "non_applicable") return { ok: true };
  if (b === null || !Number.isFinite(b.resteJourUsd) || !Number.isFinite(b.resteMoisUsd)) {
    return {
      ok: false,
      illisible: true,
      cause: "illisible",
      raison:
        "budget illisible : plafonds du jour, du mois ou de la réserve absents, base illisible ou fournisseur désactivé",
    };
  }
  if (b.resteJourUsd < cout) {
    return {
      ok: false,
      cause: "jour",
      raison: `plafond du jour : ${Math.max(0, b.resteJourUsd).toFixed(2)} $ restants pour ${cout.toFixed(2)} $ estimés`,
    };
  }
  if (b.resteMoisUsd < cout) {
    return {
      ok: false,
      cause: "mois",
      raison: `plafond du mois : ${Math.max(0, b.resteMoisUsd).toFixed(2)} $ restants pour ${cout.toFixed(2)} $ estimés`,
    };
  }
  return { ok: true };
}

export interface ResumeEtatPlan {
  /** Sujets dus (jour cible passé) et pas encore enfilés : reportés. */
  readonly reportes: number;
  /** Sujets au titre daté périmé, en attente d'une remise en jeu. */
  readonly perimes: number;
  /** Jobs que la reprise automatique ne reprendra plus (visibles en console). */
  readonly bloques: number;
  /** Jobs en attente de reprise automatique. */
  readonly enReprise: number;
  /** Présent seulement si la file de relecture globale a atteint le plafond (alerte, sans arrêt). */
  readonly fileRelectureTotale?: number;
}

export function resumeVide(r: ResumeEtatPlan): boolean {
  return (
    r.reportes === 0 &&
    r.perimes === 0 &&
    r.bloques === 0 &&
    r.enReprise === 0 &&
    r.fileRelectureTotale === undefined
  );
}

/**
 * Signature d'un état pour ne pas répéter l'alerte : une par jour de Paris, et une de plus
 * seulement quand le nombre de sujets bloqués ou périmés change (ce qui demande une personne).
 * Reportés et en reprise bougent à chaque tick : ils ne relancent jamais l'alerte.
 */
export function signatureEtat(jour: string, r: ResumeEtatPlan): string {
  return `${jour}|${r.perimes}|${r.bloques}|${r.fileRelectureTotale === undefined ? "" : "file"}`;
}
