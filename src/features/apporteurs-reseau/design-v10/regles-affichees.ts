/**
 * Réseau d'apporteurs — espace V10 : SOURCE UNIQUE des règles AFFICHÉES (lot IMP-02, argent).
 *
 * Les écrans V10 lisent ici les taux, les seuils de vigilance, le libellé de TVA, le délai de
 * versement et le préfixe d'autofacture, au lieu de les écrire en dur. Chaque valeur vient de sa
 * source (`regles.ts`, `vigilance.ts`) ; le préfixe d'autofacture et le délai de 30 jours sont
 * recopiés de `commissions.ts` / `autofacture-donnees.ts` (qui tirent Prisma ou le serveur) et
 * un test les compare à leur source : une source qui change fait rougir le test.
 *
 * ⚠️ Module PUR : aucun Prisma, aucune E/S, aucune date fixe. Il ne modifie ni `regles.ts`, ni
 * `commissions.ts`, ni `vigilance.ts`, ni `contrat-v2.ts`.
 *
 * Décisions de Will du 16/12/2026 : la commission est due quand l'entreprise a payé la facture à
 * 100 % ; elle est versée par virement groupé, au rythme réglable dans la console (jamais « le 5
 * du mois ») ; aucune date affichée ne dépasse l'encaissement + 30 jours (le contrat dit 30 jours
 * au plus).
 */

import { ajouterJours, TAUX_BPS, PALIERS_FORMATION } from "../regles";
import { APPROCHE_VIGILANCE_CENTS, SEUIL_VIGILANCE_CENTS } from "@/lib/vigilance";

// ── Grille et taux ─────────────────────────────────────────────────────────

/** « 30 % » depuis des points de base (jamais recopié). */
export function libelleTauxBps(bps: number): string {
  return `${(bps / 100).toLocaleString("fr-FR")} %`;
}

export type LigneGrilleAffichee =
  | {
      activite: "audit" | "implementation" | "site_web";
      libelle: string;
      tauxBps: number;
      texte: string;
    }
  | { activite: "formation"; libelle: string; paliers: typeof PALIERS_FORMATION; texte: string }
  | { activite: "conference" | "coaching"; libelle: string; tauxBps: 0; texte: string };

/**
 * La grille affichée. Audit : `TAUX_BPS.audit` ; implémentation et web : `TAUX_BPS` ; formation :
 * forfaits par palier (`PALIERS_FORMATION`, pas un taux) ; conférence et coaching : « sans
 * commission » (PLAN-IMPLEMENTATION, IMP-02). Voir l'écart signalé dans la PR : `TAUX_BPS.un_a_un`
 * vaut encore 30 % dans `regles.ts` (affiché, non payé).
 */
export const GRILLE_AFFICHEE: readonly LigneGrilleAffichee[] = [
  {
    activite: "audit",
    libelle: "Audit",
    tauxBps: TAUX_BPS.audit,
    texte: libelleTauxBps(TAUX_BPS.audit),
  },
  {
    activite: "formation",
    libelle: "Formation",
    paliers: PALIERS_FORMATION,
    texte: "forfait selon la formation",
  },
  {
    activite: "implementation",
    libelle: "Implémentation",
    tauxBps: TAUX_BPS.implementation,
    texte: libelleTauxBps(TAUX_BPS.implementation),
  },
  {
    activite: "site_web",
    libelle: "Développement web",
    tauxBps: TAUX_BPS.site_web,
    texte: libelleTauxBps(TAUX_BPS.site_web),
  },
  { activite: "conference", libelle: "Conférence", tauxBps: 0, texte: "sans commission" },
  { activite: "coaching", libelle: "Coaching", tauxBps: 0, texte: "sans commission" },
];

// ── Vigilance ──────────────────────────────────────────────────────────────

function eurosRonds(cents: number): string {
  return `${(cents / 100).toLocaleString("fr-FR")} €`;
}

/** Pièces demandées à partir de ce cumul, en centimes (`vigilance.ts`). */
export const PIECES_DEMANDEES_CENTS = APPROCHE_VIGILANCE_CENTS;
/** Versement bloqué à partir de ce cumul tant que les pièces manquent, en centimes. */
export const VERSEMENT_BLOQUE_CENTS = SEUIL_VIGILANCE_CENTS;
export const PIECES_DEMANDEES_LIBELLE = eurosRonds(PIECES_DEMANDEES_CENTS);
export const VERSEMENT_BLOQUE_LIBELLE = eurosRonds(VERSEMENT_BLOQUE_CENTS);

// ── TVA ────────────────────────────────────────────────────────────────────

export type RegimeTvaAffiche = "assujetti" | "franchise_293b";

/** Libellé du régime de TVA d'un apporteur. Jamais « non assujetti ». */
export function libelleRegimeTva(regime: RegimeTvaAffiche | null | undefined): string {
  if (regime === "franchise_293b") return "franchise en base, art. 293 B du CGI";
  if (regime === "assujetti") return "assujetti à la TVA";
  return "régime de TVA à confirmer";
}

// ── Versement ──────────────────────────────────────────────────────────────

/** Délai maximal de versement, en jours calendaires après l'encaissement (contrat : 30 jours au plus). */
export const DELAI_VERSEMENT_JOURS = 30;

/** Quand la commission est due. */
export const LIBELLE_COMMISSION_DUE =
  "La commission est due quand l'entreprise a payé la facture à 100 %.";

/** Libellé neutre du versement : aucun jour du mois, aucune date fixe. */
export const LIBELLE_VERSEMENT = `par virement groupé, au plus tard ${DELAI_VERSEMENT_JOURS} jours après l'encaissement`;

/** Dernier jour de versement : l'encaissement plus 30 jours (`Invalid Date` si la date est illisible). */
export function dateLimiteVersement(encaissement: Date): Date {
  return ajouterJours(encaissement, DELAI_VERSEMENT_JOURS);
}

// ── Autofacture ────────────────────────────────────────────────────────────

/** Préfixe de la série d'autofactures (`commissions.ts`, `PREFIXE_AUTOFACTURE`). */
export const PREFIXE_AUTOFACTURE_AFFICHE = "AXI-APP";
/** La date portée par l'autofacture est celle de l'encaissement (`dateEncaissementRetenue`). */
export const LIBELLE_DATE_AUTOFACTURE = "date d'encaissement";
