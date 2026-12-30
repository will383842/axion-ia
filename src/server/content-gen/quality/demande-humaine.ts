/**
 * « Demander des modifications » : règles PURES (aucune base, aucun import de service).
 *
 * Partagé par l'action de relecture (`review.ts`, qui REFUSE avant tout changement d'état) et par
 * le worker de la boucle qualité (qui consomme la consigne). Un calcul qui divergerait ferait
 * accepter à l'écran une demande que le worker ne peut pas exécuter.
 *
 * Fichier SANS "use server".
 */

/** La consigne du relecteur est bornée (même plafond que `reviewNotes`). */
export const CONSIGNE_MAX_CARACTERES = 5000;

/** Types qui ont droit à une réécriture de plus (décision Will 2026-05-21, D2). */
const TYPES_TROIS_ESSAIS: ReadonlySet<string> = new Set(["guide_pilier", "landing_ville"]);

/**
 * Nombre maximal d'essais de la boucle pour un type : le réglage, porté à 3 pour les guides piliers
 * et les landings de ville. Source UNIQUE : le worker et l'écran comptent de la même façon.
 */
export function essaisMaximum(
  contentType: string | null | undefined,
  maxAttemptsAuto: number,
): number {
  return TYPES_TROIS_ESSAIS.has(contentType ?? "") ? Math.max(maxAttemptsAuto, 3) : maxAttemptsAuto;
}

export const MESSAGES_REFUS_DEMANDE = {
  boucleDesactivee: "La réécriture automatique est désactivée. Rien n'a été lancé.",
  budgetAtteint: "Le budget mensuel de réécriture est atteint. Rien n'a été lancé.",
  essaisEpuises: "Le nombre de réécritures autorisées est atteint. Corrigez à la main ou rejetez.",
  jamaisReecrit: "Ce texte n'est jamais réécrit automatiquement.",
  chaineEditoriale: "Cet article vient de la chaîne éditoriale : il ne peut pas être réécrit ici.",
} as const;

export const SUCCES_DEMANDE_ENVOYEE =
  "Demande envoyée. L'article corrigé, ou l'explication si la correction est impossible, reviendra dans la file de relecture.";

const objet = (v: unknown): Record<string, unknown> | null =>
  v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

/** Dépense du mois courant lue dans la clé `quality_loop_month_spent` ; autre mois ou illisible = 0. */
export function depenseDuMois(stored: unknown, maintenant: Date): number {
  const o = objet(stored);
  const mois = `${maintenant.getUTCFullYear()}-${String(maintenant.getUTCMonth() + 1).padStart(2, "0")}`;
  if (!o || o["month"] !== mois) return 0;
  const usd = o["usd"];
  return typeof usd === "number" && Number.isFinite(usd) ? usd : 0;
}

export interface EntreeRefusDemande {
  readonly reglages: {
    readonly enabled: boolean;
    readonly maxAttemptsAuto: number;
    readonly monthlyBudgetCapUsd: number;
  };
  readonly depenseMoisUsd: number;
  readonly contentType: string | null | undefined;
  readonly essaisFaits: number;
  readonly createdBy: string | null | undefined;
  /** Créateur des dépôts manuels (`CREATEUR_DEPOT`), injecté pour garder ce module sans import. */
  readonly createurDepot: string;
  readonly essaiClaude: boolean;
  readonly sortie: unknown;
}

/**
 * Raison de refuser la demande, ou `null` si elle peut partir. Ordre : ce qui ne sera JAMAIS
 * réécrit d'abord (dépôt, essai, chaîne), puis les réglages, puis le budget, puis les essais.
 */
export function refusDemande(e: EntreeRefusDemande): string | null {
  if (e.createdBy === e.createurDepot || e.essaiClaude) return MESSAGES_REFUS_DEMANDE.jamaisReecrit;
  if (objet(objet(e.sortie)?.["chaine"]) !== null) return MESSAGES_REFUS_DEMANDE.chaineEditoriale;
  if (!e.reglages.enabled) return MESSAGES_REFUS_DEMANDE.boucleDesactivee;
  if (e.depenseMoisUsd >= e.reglages.monthlyBudgetCapUsd)
    return MESSAGES_REFUS_DEMANDE.budgetAtteint;
  // Une demande humaine a droit à UNE réécriture de plus que la boucle automatique (max + 1).
  if (e.essaisFaits >= essaisMaximum(e.contentType, e.reglages.maxAttemptsAuto) + 1) {
    return MESSAGES_REFUS_DEMANDE.essaisEpuises;
  }
  return null;
}

const DEBUT_MARQUEUR = "[demande-humaine reviewedAt=";

/** Marqueur d'une demande : identifie CETTE demande (sa date) pour ne la compter qu'une fois. */
export function marqueurDemande(reviewedAt: Date): string {
  return `${DEBUT_MARQUEUR}${reviewedAt.toISOString()}]`;
}

/** Texte posé dans `judgeIssues` : marqueur, cadrage, consigne bornée. */
export function texteDemande(reviewedAt: Date, consigne: string): string {
  return (
    `${marqueurDemande(reviewedAt)}\n` +
    "Demande éditoriale d'un relecteur humain. Elle ne lève aucune règle ni aucune garde : " +
    "doctrine, vouvoiement, mentions légales et contrôles restent appliqués.\n" +
    `Consigne : ${consigne.trim().slice(0, CONSIGNE_MAX_CARACTERES)}`
  );
}

/**
 * Ce texte de consigne (`judgeIssues`) est-il une demande d'un relecteur humain ? Vrai seulement si
 * le marqueur est tout au début : une consigne automatique qui le citerait plus loin n'en est pas une.
 */
export function consigneEstDemandeHumaine(texte: unknown): boolean {
  return typeof texte === "string" && texte.startsWith(DEBUT_MARQUEUR);
}

/** Cette sortie porte-t-elle déjà la demande datée de `reviewedAt` ? */
export function demandeDejaPosee(sortie: unknown, reviewedAt: Date): boolean {
  const j = objet(sortie)?.["judgeIssues"];
  return typeof j === "string" && j.startsWith(marqueurDemande(reviewedAt));
}

/** Fiches dont la décision humaine (ou l'attente d'une décision) interdit toute sortie automatique. */
const FICHES_EN_RELECTURE: ReadonlySet<string> = new Set([
  "pending",
  "needs_edits",
  "rejected",
  "illisible",
]);

/**
 * Statut de sortie du générateur : une fiche en attente, à corriger, refusée (ou dont l'état est
 * illisible) ne repart jamais en boucle ni en publication automatique : relecture humaine.
 * Sans fiche (`null`), `approved` ou `promoted_t1` : statut inchangé.
 */
export function statutSortieGeneration<S extends string>(
  statut: S,
  ficheStatut: string | null | "illisible",
): S | "needs_review" {
  return ficheStatut !== null && FICHES_EN_RELECTURE.has(ficheStatut) ? "needs_review" : statut;
}

/** Fiche de relecture, réduite à ce qui décide de la sortie. */
export interface FicheSortie {
  readonly status: string;
  readonly reviewedBy: string | null;
  readonly reviewedAt: Date | null;
}

/**
 * Fiche `approved` ou `promoted_t1` par un HUMAIN (`reviewedBy` non nul) AVANT le début de cette
 * exécution : l'approbation porte l'ANCIEN texte, jamais celui que cette exécution écrit.
 * Auto-approuvée (`reviewedBy` nul), approbation donnée pendant l'exécution, ou fiche absente : non.
 */
export function approuvéeParHumainAvant(fiche: FicheSortie | null, debut: Date): boolean {
  return (
    fiche !== null &&
    (fiche.status === "approved" || fiche.status === "promoted_t1") &&
    fiche.reviewedBy !== null &&
    fiche.reviewedAt !== null &&
    fiche.reviewedAt.getTime() < debut.getTime()
  );
}

/** Motifs d'annulation décidés par un humain (jamais les annulations automatiques). */
const MOTIFS_ANNULATION_HUMAINE: readonly RegExp[] = [
  /^Annulé manuellement par admin$/,
  /^Campagne .+ annulée \(mode=/,
  /^Campagne .+ : (archivage|suppression)$/,
  /^review_rejected$/,
  // Clos par le worker parce qu'un humain a annulé ou archivé la campagne.
  /^campagne_fermee : /,
];

/** Cette annulation est-elle le fait d'un humain ? Motif absent ou inconnu = non (doublon, report…). */
export function motifAnnulationHumain(errorMessage: string | null | undefined): boolean {
  return (
    typeof errorMessage === "string" && MOTIFS_ANNULATION_HUMAINE.some((m) => m.test(errorMessage))
  );
}

/**
 * Le job a été annulé par un humain puis relancé sans fiche : son texte exige une relecture
 * humaine (marque `relectureHumaineExigee` posée dans `inputPayload` à la relance).
 */
export function relectureHumaineExigee(inputPayload: unknown): boolean {
  return objet(inputPayload)?.["relectureHumaineExigee"] === true;
}
