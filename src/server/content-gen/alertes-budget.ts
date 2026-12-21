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
 *  - le lien vers l'écran de réglage est construit à l'exécution (`adminPath`) : le préfixe
 *    secret de la console n'est écrit nulle part dans le code ;
 *  - aucune migration : Redis + `ContentGenConfig` (clé libre).
 */
import { redis } from "@/lib/redis";
import { prisma } from "@/lib/prisma";
import { sendTelegram } from "@/lib/telegram";
import { adminPath } from "@/lib/admin-path";
import { debutJourParis, jourParis } from "./plan-365/jour";

/** Les budgets qui peuvent bloquer des articles. */
export type BudgetBloquant =
  /** Plafond de dépense par jour du générateur (`generator_daily_budget_usd`). */
  | "jour_generateur"
  /** La chaîne éditoriale ne lance plus de sujet : le reste du budget du jour ne couvre plus un article. */
  | "chaine_jour"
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
  readonly envoyer: (texte: string) => Promise<void>;
  readonly ecrireBanniere: (cle: string, valeur: BanniereBudget) => Promise<void>;
  /** Adresse complète de l'écran de réglage (sans secret écrit en dur) ; `null` si inconnue. */
  readonly lien: (ecran: string) => string;
}

export const PREFIXE_CLE_BANNIERE = "budget_bloque_";

/** Écran où se règle chaque budget (chemin sous `content-gen/`). */
const ECRAN: Record<BudgetBloquant, string> = {
  jour_generateur: "settings/policies",
  chaine_jour: "settings/policies",
  boucle_qualite_mois: "settings/quality-loop",
  registre_depenses: "costs",
};

const NOM: Record<BudgetBloquant, string> = {
  jour_generateur: "Budget du jour",
  chaine_jour: "Budget du jour (chaîne éditoriale)",
  boucle_qualite_mois: "Budget du mois de la boucle qualité",
  registre_depenses: "Suivi des dépenses",
};

const MENSUEL: ReadonlySet<BudgetBloquant> = new Set(["boucle_qualite_mois"]);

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
  return {
    titre: `${NOM[s.budget]} atteint`,
    message: `${NOM[s.budget]} atteint : ${montants ?? "plafond atteint"}.${attente} Ça repart ${repart}.`,
  };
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
    } catch (err) {
      console.warn(
        "[alertes-budget] bannière non écrite :",
        err instanceof Error ? err.message : String(err),
      );
    }

    const cle = `alerte-budget:${jourParis(maintenant)}:${s.budget}:${s.niveau}`;
    let premiere: boolean;
    try {
      premiere = await deps.poserMarqueur(cle, 2 * 86_400);
    } catch (err) {
      // Sans marqueur on ne peut pas dédoublonner : mieux vaut se taire que répéter.
      console.warn(
        "[alertes-budget] marqueur illisible, pas d'envoi :",
        err instanceof Error ? err.message : String(err),
      );
      return "echec";
    }
    if (!premiere) return "deja_fait";

    const lien = deps.lien(ecran);
    await deps.envoyer(`*${titre}*\n${message}\n→ Régler le budget : ${lien}`);
    return "envoye";
  } catch (err) {
    console.warn(
      "[alertes-budget] envoi Telegram échoué :",
      err instanceof Error ? err.message : String(err),
    );
    return "echec";
  }
}

export function depsParDefaut(): DepsAlerteBudget {
  return {
    maintenant: () => new Date(),
    poserMarqueur: async (cle, ttlSec) => (await redis.set(cle, "1", "EX", ttlSec, "NX")) === "OK",
    compterEnAttente: async () => prisma.contentGenJob.count({ where: { status: "queued" } }),
    envoyer: async (texte) => {
      await sendTelegram({ tag: "MONITORING", body: texte, silent: false });
    },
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
    lien: (ecran) => {
      // Préfixe lu à l'exécution (adminPath) ; jamais recopié.
      const chemin = adminPath("fr", `content-gen/${ecran}`);
      const site = process.env.NEXT_PUBLIC_SITE_URL ?? "";
      return site ? `${site}${chemin}` : chemin;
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
  await signalerBudget(
    { budget: "jour_generateur", niveau: "bloque", depenseUsd: depense, plafondUsd },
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
