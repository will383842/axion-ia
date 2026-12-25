/**
 * C33 — Savoir tout de suite qu'un budget bloque les articles.
 *
 * Quand un budget de dépense du générateur arrête ou retient du travail, on prévient :
 *  - UN message Telegram par jour et par budget (marqueur Redis `jour + budget + niveau`,
 *    même mécanisme d'envoi que `cost-tracker` : `sendTelegram`, étiquette MONITORING) ;
 *  - une bannière en haut de la console contenus (ligne `ContentGenConfig` `budget_bloque_<budget>`,
 *    même stockage que la bannière `cost_cap_80_active` du mensuel par fournisseur).
 *
 * RÈGLES :
 *  - l'alerte ne change JAMAIS la décision de blocage : `signalerBudget` ne lève jamais ;
 *  - aucune valeur de budget ni de volume n'est modifiée ici ;
 *  - le message Telegram ne contient AUCUNE adresse (celle de la console est un secret) : il dit
 *    « ouvrir la console, page Réglages » ; seul le bandeau de la console porte le lien interne ;
 *  - au plafond du jour, `blog-claude-alertes-plafond` envoie déjà un message à 100 % : les deux
 *    partagent le même marqueur Redis, donc un seul message part ;
 *  - quand le blocage cesse, la bannière est effacée (`leverBudget`) ;
 *  - ne sont PAS des budgets (pas d'alerte ici) : la file de relecture pleine (`FILE_RELECTURE_MAX`)
 *    et le nombre maximal de relectures (`maxAttemptsAuto`) ;
 *  - aucune migration : Redis + `ContentGenConfig` (clé libre).
 */
import { redis } from "@/lib/redis";
import { prisma } from "@/lib/prisma";
import { sendTelegram } from "@/lib/telegram";
import { clePlafondAlerte } from "./providers/cle-alerte-plafond";
import { debutJourParis, jourParis } from "./plan-365/jour";

/** Les budgets qui peuvent bloquer des articles. */
export type BudgetBloquant =
  /** Plafond de dépense par jour du générateur (`generator_daily_budget_usd`). */
  | "jour_generateur"
  /** Plafond du mois « Contenu via Claude » du blog (voie API du plan). */
  | "blog_mois"
  /** Plafond mensuel de la boucle qualité (`monthlyBudgetCapUsd`). */
  | "boucle_qualite_mois"
  /** Le registre des dépenses n'est pas lisible : on ne peut pas savoir si le budget tient. */
  | "registre_depenses";

export type NiveauAlerte = "bloque" | "avertissement" | "illisible";

export interface SignalBudget {
  readonly budget: BudgetBloquant;
  readonly niveau: NiveauAlerte;
  readonly depenseUsd?: number | null;
  readonly plafondUsd?: number | null;
  /**
   * `reservation` : la dépense est SOUS le plafond, mais le reste (après les réservations des
   * autres jobs) ne couvre plus un article. Défaut : `plafond` (plafond réellement atteint).
   */
  readonly cause?: "plafond" | "reservation";
}

export interface BanniereBudget {
  readonly actif: true;
  readonly budget: BudgetBloquant;
  readonly niveau: NiveauAlerte;
  readonly titre: string;
  readonly message: string;
  readonly ecran: string;
  readonly valableJusquAu: string;
}

export interface DepsAlerteBudget {
  readonly maintenant: () => Date;
  /** `true` si le marqueur vient d'être posé (première alerte du jour pour ce budget). */
  readonly poserMarqueur: (cle: string, ttlSec: number) => Promise<boolean>;
  readonly compterEnAttente: () => Promise<number | null>;
  /** `true` si le message est parti ; `false` si le relais l'a refusé. */
  readonly envoyer: (texte: string) => Promise<boolean>;
  /** Libère un marqueur (envoi raté : un autre passage doit pouvoir réessayer). */
  readonly libererMarqueur: (cle: string) => Promise<void>;
  readonly ecrireBanniere: (
    cle: string,
    valeur: BanniereBudget | BanniereBudgetLevee,
  ) => Promise<void>;
  /** Niveau de la bannière actuellement affichée pour ce budget (marqueur Redis), sinon `null`. */
  readonly niveauActif: (budget: BudgetBloquant) => Promise<NiveauAlerte | null>;
  readonly marquerActif: (
    budget: BudgetBloquant,
    niveau: NiveauAlerte,
    ttlSec: number,
  ) => Promise<void>;
  readonly retirerActif: (budget: BudgetBloquant) => Promise<void>;
}

export interface BanniereBudgetLevee {
  readonly actif: false;
  readonly budget: BudgetBloquant;
}

/**
 * Réservation par article (même valeur que `PLAFOND_COUT_ARTICLE_USD` de `equipe/redacteur-en-chef`, non
 * importée ici : ce module tire le juge, trop lourd pour un module d'alerte ; un test garde l'égalité).
 */
export const RESERVATION_ARTICLE_USD = 3;

export const PREFIXE_CLE_BANNIERE = "budget_bloque_";

/** Écran où se règle chaque budget (chemin sous `content-gen/`). */
const ECRAN: Record<BudgetBloquant, string> = {
  jour_generateur: "settings/policies",
  blog_mois: "settings/providers",
  boucle_qualite_mois: "settings/quality-loop",
  registre_depenses: "costs",
};

const NOM: Record<BudgetBloquant, string> = {
  jour_generateur: "Budget du jour",
  blog_mois: "Budget du mois (contenu via Claude)",
  boucle_qualite_mois: "Budget du mois de la boucle qualité",
  registre_depenses: "Suivi des dépenses",
};

const MENSUEL: ReadonlySet<BudgetBloquant> = new Set(["boucle_qualite_mois", "blog_mois"]);

function usd(n: number): string {
  return `${Number.isInteger(n) ? n : n.toFixed(2).replace(".", ",")} $`;
}

/** Moment où ça repart, en heure de Paris : minuit prochain, ou le 1er du mois prochain. */
export function repartLe(
  budget: BudgetBloquant,
  maintenant: Date,
): { instant: Date; texte: string } {
  if (MENSUEL.has(budget)) {
    const [a, m] = jourParis(maintenant).split("-").map(Number) as [number, number];
    const suivant = new Date(Date.UTC(m === 12 ? a + 1 : a, m === 12 ? 0 : m, 1, 12));
    return { instant: debutJourParis(suivant), texte: "le 1er du mois prochain à 00 h" };
  }
  const demain = debutJourParis(new Date(debutJourParis(maintenant).getTime() + 36 * 3_600_000));
  return { instant: demain, texte: "demain à 00 h" };
}

function phrases(
  s: SignalBudget,
  enAttente: number | null,
  repart: string,
): { titre: string; message: string } {
  const attente =
    enAttente === null
      ? ""
      : enAttente === 0
        ? " Aucun article n'attend pour l'instant."
        : ` ${enAttente} article${enAttente > 1 ? "s" : ""} attendent.`;
  const montants =
    typeof s.depenseUsd === "number" && typeof s.plafondUsd === "number"
      ? `${usd(s.depenseUsd)} dépensés sur ${usd(s.plafondUsd)}`
      : null;
  if (s.niveau === "illisible") {
    return {
      titre: "Je ne peux pas lire les dépenses",
      message: `Je ne peux pas lire les dépenses du jour : par prudence, les articles sont retenus.${attente} Ils repartent ${repart} si la lecture revient d'ici là.`,
    };
  }
  if (s.niveau === "avertissement") {
    return {
      titre: `${NOM[s.budget]} presque atteint`,
      message: `${NOM[s.budget]} : ${montants ?? "80 % consommés"} (80 % ou plus). Quand il sera atteint, les articles attendront ${repart}.`,
    };
  }
  if (
    s.cause === "reservation" &&
    typeof s.depenseUsd === "number" &&
    typeof s.plafondUsd === "number"
  ) {
    const reste = Math.max(0, s.plafondUsd - s.depenseUsd);
    return {
      titre: `${NOM[s.budget]} : plus de place pour un article`,
      message: `Le reste du budget du jour (${usd(reste)}) ne couvre plus un article (${usd(RESERVATION_ARTICLE_USD)} réservés par article).${attente} Ça repart ${repart}.`,
    };
  }
  return {
    titre: `${NOM[s.budget]} atteint`,
    message: `${NOM[s.budget]} atteint : ${montants ?? "plafond atteint"}.${attente} Ça repart ${repart}.`,
  };
}

const TTL_ACTIF_SEC = 2 * 86_400;

/** Clé du marqueur : le message à 100 % du plafond du jour / du mois de Claude est déjà envoyé ailleurs. */
function cleMarqueur(s: SignalBudget, maintenant: Date): string {
  if (s.niveau === "bloque" && (s.cause ?? "plafond") === "plafond") {
    if (s.budget === "jour_generateur") return clePlafondAlerte("jour", 100, maintenant);
    if (s.budget === "blog_mois") return clePlafondAlerte("mois", 100, maintenant);
  }
  return `alerte-budget:${jourParis(maintenant)}:${s.budget}:${s.niveau}${s.cause === "reservation" ? ":reservation" : ""}`;
}

/**
 * Prévient (Telegram, une fois par jour et par budget) et affiche la bannière.
 * Ne lève jamais : un échec d'envoi est journalisé, le blocage se fait quand même.
 */
export async function signalerBudget(
  s: SignalBudget,
  deps: DepsAlerteBudget = depsParDefaut(),
): Promise<"envoye" | "deja_fait" | "echec"> {
  try {
    const maintenant = deps.maintenant();
    // Un avertissement (80 %) ne réécrit jamais un « bloqué » encore affiché.
    if (s.niveau === "avertissement") {
      const actuel = await deps.niveauActif(s.budget).catch(() => null);
      if (actuel === "bloque" || actuel === "illisible") return "deja_fait";
    }
    const { instant, texte } = repartLe(s.budget, maintenant);
    let enAttente: number | null = null;
    try {
      enAttente = await deps.compterEnAttente();
    } catch {
      enAttente = null;
    }
    const { titre, message } = phrases(s, enAttente, texte);
    const ecran = ECRAN[s.budget];

    // Bannière : réécrite à chaque passage (chiffres à jour), jamais bloquante.
    try {
      await deps.ecrireBanniere(`${PREFIXE_CLE_BANNIERE}${s.budget}`, {
        actif: true,
        budget: s.budget,
        niveau: s.niveau,
        titre,
        message,
        ecran,
        valableJusquAu: instant.toISOString(),
      });
      await deps.marquerActif(s.budget, s.niveau, TTL_ACTIF_SEC);
    } catch (err) {
      console.warn(
        "[alertes-budget] bannière non écrite :",
        err instanceof Error ? err.message : String(err),
      );
    }

    const cle = cleMarqueur(s, maintenant);
    let premiere: boolean;
    try {
      premiere = await deps.poserMarqueur(cle, TTL_ACTIF_SEC);
    } catch (err) {
      // Sans marqueur on ne peut pas dédoublonner : mieux vaut se taire que répéter.
      console.warn(
        "[alertes-budget] marqueur illisible, pas d'envoi :",
        err instanceof Error ? err.message : String(err),
      );
      return "echec";
    }
    if (!premiere) return "deja_fait";

    // Aucune adresse : celle de la console est un secret.
    let parti = false;
    try {
      parti = await deps.envoyer(
        `*${titre}*\n${message}\n→ Régler : ouvrir la console, page Réglages.`,
      );
    } catch (err) {
      console.warn(
        "[alertes-budget] envoi Telegram échoué :",
        err instanceof Error ? err.message : String(err),
      );
    }
    if (!parti) {
      // Envoi raté : on libère le marqueur, le prochain passage réessaiera.
      await deps.libererMarqueur(cle).catch(() => undefined);
      return "echec";
    }
    return "envoye";
  } catch (err) {
    console.warn(
      "[alertes-budget] alerte non envoyée :",
      err instanceof Error ? err.message : String(err),
    );
    return "echec";
  }
}

/**
 * Le blocage a cessé : la bannière est effacée (`actif: false`). Écriture en base SEULEMENT si une
 * bannière « bloqué / illisible » était affichée (marqueur Redis) : un job qui passe ne coûte
 * qu'une lecture Redis. Ne lève jamais.
 */
export async function leverBudget(
  budget: BudgetBloquant,
  deps: DepsAlerteBudget = depsParDefaut(),
): Promise<boolean> {
  try {
    const actuel = await deps.niveauActif(budget);
    if (actuel !== "bloque" && actuel !== "illisible") return false;
    await deps.ecrireBanniere(`${PREFIXE_CLE_BANNIERE}${budget}`, { actif: false, budget });
    await deps.retirerActif(budget);
    return true;
  } catch (err) {
    console.warn(
      "[alertes-budget] bannière non effacée :",
      err instanceof Error ? err.message : String(err),
    );
    return false;
  }
}

/** Le contrôle du budget du jour est passé : efface les bannières « jour » et « registre ». */
export async function leverBlocageJour(deps?: DepsAlerteBudget): Promise<void> {
  await leverBudget("jour_generateur", deps);
  await leverBudget("registre_depenses", deps);
}

export function depsParDefaut(): DepsAlerteBudget {
  const cleActif = (b: BudgetBloquant) => `alerte-budget:actif:${b}`;
  return {
    maintenant: () => new Date(),
    poserMarqueur: async (cle, ttlSec) => (await redis.set(cle, "1", "EX", ttlSec, "NX")) === "OK",
    libererMarqueur: async (cle) => {
      await redis.del(cle);
    },
    compterEnAttente: async () => prisma.contentGenJob.count({ where: { status: "queued" } }),
    envoyer: async (texte) => sendTelegram({ tag: "MONITORING", body: texte, silent: false }),
    ecrireBanniere: async (cle, valeur) => {
      await prisma.contentGenConfig.upsert({
        where: { key: cle },
        create: { key: cle, value: valeur as never, updatedBy: "system:alertes-budget" },
        update: {
          value: valeur as never,
          updatedBy: "system:alertes-budget",
          updatedAt: new Date(),
        },
      });
    },
    niveauActif: async (b) => {
      const v = await redis.get(cleActif(b));
      return v === "bloque" || v === "avertissement" || v === "illisible" ? v : null;
    },
    marquerActif: async (b, niveau, ttlSec) => {
      await redis.set(cleActif(b), niveau, "EX", ttlSec);
    },
    retirerActif: async (b) => {
      await redis.del(cleActif(b));
    },
  };
}

/** Raccourci pour les appelants : blocage ou illisibilité du plafond du jour du générateur. */
export async function signalerBlocageJour(
  motif: "plafond_atteint" | "registre_illisible",
  plafondUsd: number,
  depenseDuJour: () => Promise<number>,
  deps?: DepsAlerteBudget,
): Promise<void> {
  if (motif === "registre_illisible") {
    await signalerBudget({ budget: "registre_depenses", niveau: "illisible" }, deps);
    return;
  }
  let depense: number | null = null;
  try {
    const d = await depenseDuJour();
    depense = Number.isFinite(d) ? d : null;
  } catch {
    depense = null;
  }
  // Dépense sous le plafond mais refus : c'est la réservation (3 $ par article + autres jobs).
  const cause = depense !== null && depense < plafondUsd ? "reservation" : "plafond";
  await signalerBudget(
    { budget: "jour_generateur", niveau: "bloque", depenseUsd: depense, plafondUsd, cause },
    deps,
  );
}

/** Avertissement à 80 % du budget du jour. Silencieux en dessous du seuil. */
export async function signalerSeuilJour(
  plafondUsd: number,
  depenseDuJour: () => Promise<number>,
  deps?: DepsAlerteBudget,
): Promise<void> {
  try {
    const depense = await depenseDuJour();
    if (!Number.isFinite(depense) || depense < plafondUsd * 0.8 || depense >= plafondUsd) return;
    await signalerBudget(
      { budget: "jour_generateur", niveau: "avertissement", depenseUsd: depense, plafondUsd },
      deps,
    );
  } catch {
    // best-effort
  }
}
