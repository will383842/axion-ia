/**
 * Alertes « un budget bloque les articles » (lot C33).
 *
 * Avant ce lot, un budget du jour atteint reportait les articles au lendemain sans rien dire :
 * seuls le plafond mensuel par fournisseur (`cost-tracker`) et le plafond Claude
 * (`providers/blog-claude-alertes-plafond`) prévenaient. Ce module prévient pour les AUTRES budgets :
 *
 *  - `jour`               : budget de dépense du jour du générateur (réglé dans « Volume et budget ») ;
 *  - `jour_illisible`     : le registre des dépenses n'a pas pu être lu, donc on ne sait pas ;
 *  - `chaine_jour`        : la chaîne éditoriale n'a plus de budget du jour pour lancer un sujet ;
 *  - `boucle_qualite_mois`: budget mensuel de la boucle qualité (réécritures).
 *
 * Règles :
 *  - UN message Telegram par jour de Paris, par budget et par niveau (blocage ou 80 %) : la clé de
 *    dédoublonnage est posée dans Redis (`SET NX EX`), avec la mémoire du processus en secours.
 *    Jamais un message par article ;
 *  - un bandeau en haut de la console contenus : une ligne `ContentGenConfig` par budget (aucune
 *    migration), qui s'éteint seule à la fin de sa période (`jusqua`) ;
 *  - l'envoi réutilise `sendTelegram` et le lien admin de `content-gen-alerts` (préfixe lu à
 *    l'exécution, jamais recopié) ;
 *  - FAIL-SOFT : rien ici ne lève, et rien ici ne change la décision de blocage. Les montants et
 *    les plafonds sont lus, jamais modifiés.
 */

import { prisma } from "@/lib/prisma";
import { redis } from "@/lib/redis";
import { sendTelegram } from "@/lib/telegram";
import { adminUrl } from "./shared/content-gen-alerts";
import { debutJourParis, jourParis } from "./plan-365/jour";

export type BudgetSurveille = "jour" | "jour_illisible" | "chaine_jour" | "boucle_qualite_mois";
export type NiveauBudget = "blocage" | "avertissement";

/** Clé `ContentGenConfig` du bandeau d'un budget. */
export const PREFIXE_CLE_BANDEAU_BUDGET = "budget_bloque:";
export const clesBandeauBudget: ReadonlyArray<string> = (
  ["jour", "jour_illisible", "chaine_jour", "boucle_qualite_mois"] as const
).map((b) => `${PREFIXE_CLE_BANDEAU_BUDGET}${b}`);

/** Ce que l'écran sait dire d'un budget : nom, écran de réglage, moment de reprise. */
const FICHES: Record<
  BudgetSurveille,
  { nom: string; ecran: string; mensuel: boolean; libelleEcran: string }
> = {
  jour: {
    nom: "Budget du jour",
    ecran: "/settings/policies",
    mensuel: false,
    libelleEcran: "Régler le budget",
  },
  jour_illisible: {
    nom: "Dépenses du jour",
    ecran: "/costs",
    mensuel: false,
    libelleEcran: "Voir les coûts",
  },
  chaine_jour: {
    nom: "Budget du jour (chaîne éditoriale)",
    ecran: "/settings/policies",
    mensuel: false,
    libelleEcran: "Régler le budget",
  },
  boucle_qualite_mois: {
    nom: "Budget du mois pour les réécritures",
    ecran: "/settings/quality-loop",
    mensuel: true,
    libelleEcran: "Régler le budget",
  },
};

const TTL_JOUR_SEC = 36 * 60 * 60;
const SEUIL_AVERTISSEMENT = 0.8;
const memoire = new Map<string, boolean>();

/** Test uniquement. */
export function __resetAlertesBudgetMemoire(): void {
  memoire.clear();
}

export interface AlerteBudget {
  readonly budget: BudgetSurveille;
  readonly niveau: NiveauBudget;
  readonly depenseUsd?: number;
  readonly plafondUsd?: number;
  /** Articles qui attendent ; absent = on ne sait pas, rien n'est affirmé. */
  readonly enAttente?: number;
  readonly maintenant?: Date;
}

/** Ports : tout ce qui touche au monde extérieur, remplaçable dans les tests. */
export interface PortsAlerteBudget {
  /** `true` si CETTE alerte est la première de la période (la clé vient d'être posée). */
  readonly reclamer: (cle: string, ttlSec: number) => Promise<boolean>;
  readonly liberer: (cle: string) => Promise<void>;
  readonly envoyer: (texte: string) => Promise<boolean>;
  readonly poserBandeau: (cle: string, valeur: BandeauBudget) => Promise<void>;
  readonly lireBandeau: (cle: string) => Promise<BandeauBudget | null>;
  readonly compterEnAttente: () => Promise<number | undefined>;
}

/** Valeur stockée pour le bandeau de la console. */
export interface BandeauBudget {
  readonly actif: boolean;
  readonly budget: BudgetSurveille;
  readonly niveau: NiveauBudget;
  /** Texte entier, prêt à afficher (français). */
  readonly message: string;
  readonly ecran: string;
  readonly libelleEcran: string;
  /** Instant ISO jusqu'auquel le bandeau reste valable (fin de la période). */
  readonly jusqua: string;
  readonly declencheLe: string;
}

function usd(v: number): string {
  return `${v.toFixed(2).replace(".", ",")} $`;
}

/** Début du mois suivant (heure de Paris), en instant UTC. */
function debutMoisSuivantParis(maintenant: Date): Date {
  const [a, m] = jourParis(maintenant).split("-").map(Number) as [number, number];
  const suivant = m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, "0")}`;
  return debutJourParis(new Date(`${suivant}-01T12:00:00.000Z`));
}

/** Fin de la période : le blocage du jour tombe à minuit, celui du mois au 1er. */
function finDePeriode(budget: BudgetSurveille, maintenant: Date): Date {
  if (FICHES[budget].mensuel) return debutMoisSuivantParis(maintenant);
  return debutJourParis(new Date(debutJourParis(maintenant).getTime() + 36 * 3_600_000));
}

/** « demain à 7 h » pour un budget du jour (heure de reprise des reportés), « le 1er du mois prochain » sinon. */
function phraseReprise(budget: BudgetSurveille): string {
  return FICHES[budget].mensuel
    ? "Ça repart le 1er du mois prochain, ou dès que vous relevez le budget."
    : "Ça repart demain à 7 h (heure de Paris), ou dès que vous relevez le budget.";
}

function phraseAttente(n: number | undefined): string {
  if (n === undefined) return "";
  if (n === 0) return " Aucun article n'attend pour l'instant.";
  return ` ${n} article${n > 1 ? "s attendent" : " attend"}.`;
}

/** Message affiché (bandeau) et envoyé (Telegram) : mots simples, aucun lien. */
export function texteAlerteBudget(a: AlerteBudget, enAttente: number | undefined): string {
  const fiche = FICHES[a.budget];
  // Un blocage peut venir de montants déjà RÉSERVÉS par des articles en cours : dépense < plafond.
  const reserve = a.niveau === "blocage" && (a.depenseUsd ?? 0) < (a.plafondUsd ?? 0);
  const chiffres =
    a.depenseUsd !== undefined && a.plafondUsd !== undefined
      ? `${usd(a.depenseUsd)} ${reserve ? "dépensés ou réservés" : "dépensés"} sur ${usd(a.plafondUsd)}`
      : "";
  if (a.budget === "jour_illisible") {
    return (
      "Je ne peux pas lire les dépenses du jour : par prudence, les articles sont mis en attente." +
      phraseAttente(enAttente) +
      " Ça repart demain à 7 h (heure de Paris), ou dès que la lecture fonctionne à nouveau."
    );
  }
  if (a.niveau === "avertissement") {
    return `${fiche.nom} bientôt atteint : ${chiffres} (80 %).${phraseAttente(enAttente)} Rien n'est bloqué pour le moment.`;
  }
  if (a.budget === "chaine_jour") {
    return `${fiche.nom} atteint : ${chiffres}. Plus aucun nouveau sujet n'est lancé aujourd'hui.${phraseAttente(enAttente)} ${phraseReprise(a.budget)}`;
  }
  return `${fiche.nom} atteint : ${chiffres}.${phraseAttente(enAttente)} ${phraseReprise(a.budget)}`;
}

function clePeriode(a: AlerteBudget, maintenant: Date): string {
  return `alerte-budget:${a.niveau}:${a.budget}:${jourParis(maintenant)}`;
}

/** Ports réels : Redis (SET NX), Telegram, `ContentGenConfig`. Chaque port peut lever : l'appelant attrape. */
export const portsAlerteBudgetReels: PortsAlerteBudget = {
  async reclamer(cle, ttlSec) {
    if (memoire.get(cle) === true) return false;
    try {
      const ok = await redis.set(cle, "1", "EX", ttlSec, "NX");
      if (ok !== "OK") {
        memoire.set(cle, true);
        return false;
      }
    } catch {
      console.warn("[alertes-budget] Redis indisponible, mémoire du processus seule");
    }
    memoire.set(cle, true);
    return true;
  },
  async liberer(cle) {
    memoire.set(cle, false);
    await redis.del(cle).catch(() => undefined);
  },
  async envoyer(texte) {
    return sendTelegram({ tag: "MONITORING", body: texte });
  },
  async poserBandeau(cle, valeur) {
    await prisma.contentGenConfig.upsert({
      where: { key: cle },
      create: { key: cle, value: valeur as never, updatedBy: "system:alertes-budget" },
      update: { value: valeur as never, updatedBy: "system:alertes-budget", updatedAt: new Date() },
    });
  },
  async lireBandeau(cle) {
    const ligne = await prisma.contentGenConfig.findUnique({
      where: { key: cle },
      select: { value: true },
    });
    return (ligne?.value as BandeauBudget | null) ?? null;
  },
  async compterEnAttente() {
    return prisma.contentGenJob.count({ where: { status: "queued" } });
  },
};

/**
 * Signale un budget (blocage ou 80 %). Ne lève JAMAIS et ne rend aucune décision : à appeler APRÈS
 * avoir tranché, sans attendre de résultat dont dépendrait le blocage.
 * @returns `true` si un message Telegram vient de partir.
 */
export async function signalerBudget(
  a: AlerteBudget,
  ports: PortsAlerteBudget = portsAlerteBudgetReels,
): Promise<boolean> {
  try {
    const maintenant = a.maintenant ?? new Date();
    let enAttente: number | undefined;
    try {
      enAttente = await ports.compterEnAttente();
    } catch {
      enAttente = undefined;
    }
    const message = texteAlerteBudget(a, enAttente);
    const fiche = FICHES[a.budget];

    // Bandeau : un avertissement ne remplace jamais un blocage encore valable.
    try {
      const cleBandeau = `${PREFIXE_CLE_BANDEAU_BUDGET}${a.budget}`;
      const actuel = a.niveau === "avertissement" ? await ports.lireBandeau(cleBandeau) : null;
      const blocageEnCours =
        actuel?.actif === true &&
        actuel.niveau === "blocage" &&
        Date.parse(actuel.jusqua) > maintenant.getTime();
      if (!blocageEnCours) {
        await ports.poserBandeau(cleBandeau, {
          actif: true,
          budget: a.budget,
          niveau: a.niveau,
          message,
          ecran: fiche.ecran,
          libelleEcran: fiche.libelleEcran,
          jusqua: finDePeriode(a.budget, maintenant).toISOString(),
          declencheLe: maintenant.toISOString(),
        });
      }
    } catch (err) {
      console.warn(
        "[alertes-budget] bandeau non posé :",
        err instanceof Error ? err.message : "erreur",
      );
    }

    // Telegram : une seule fois par jour, par budget et par niveau.
    const cle = clePeriode(a, maintenant);
    if (!(await ports.reclamer(cle, TTL_JOUR_SEC))) return false;
    let envoye = false;
    try {
      const entete = a.niveau === "blocage" ? "🔴 Articles bloqués" : "⚠️ Budget bientôt atteint";
      envoye = await ports.envoyer(
        `${entete}\n${message}\n${fiche.libelleEcran} : ${adminUrl(fiche.ecran)}`,
      );
    } catch {
      envoye = false;
    }
    if (!envoye) {
      // Échec d'envoi : la clé est rendue, le prochain blocage pourra réessayer.
      await ports.liberer(cle).catch(() => undefined);
      console.warn("[alertes-budget] envoi Telegram impossible");
    }
    return envoye;
  } catch {
    console.warn("[alertes-budget] erreur ignorée");
    return false;
  }
}

/** Avertit à 80 % (sans bloquer) : à appeler quand le budget n'est PAS atteint. */
export async function signalerSiProche(
  budget: BudgetSurveille,
  depenseUsd: number,
  plafondUsd: number,
  ports: PortsAlerteBudget = portsAlerteBudgetReels,
  maintenant?: Date,
): Promise<boolean> {
  if (!(Number.isFinite(depenseUsd) && Number.isFinite(plafondUsd) && plafondUsd > 0)) return false;
  if (depenseUsd >= plafondUsd || depenseUsd < SEUIL_AVERTISSEMENT * plafondUsd) return false;
  return signalerBudget(
    {
      budget,
      niveau: "avertissement",
      depenseUsd,
      plafondUsd,
      ...(maintenant ? { maintenant } : {}),
    },
    ports,
  );
}

/** Le bandeau est-il encore valable ? (lecture de la console) */
export function bandeauBudgetValable(
  v: unknown,
  maintenant: Date = new Date(),
): v is BandeauBudget {
  if (typeof v !== "object" || v === null) return false;
  const o = v as Partial<BandeauBudget>;
  return (
    o.actif === true &&
    typeof o.message === "string" &&
    typeof o.ecran === "string" &&
    typeof o.jusqua === "string" &&
    Date.parse(o.jusqua) > maintenant.getTime()
  );
}
