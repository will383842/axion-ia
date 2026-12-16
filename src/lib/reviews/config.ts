// Seuils centralisés du système d'avis clients (SSOT).
// Fichier PUR — importable client ET serveur.

/**
 * Nombre minimum d'avis PUBLIÉS requis pour émettre un `AggregateRating` JSON-LD.
 * Règle E-E-A-T / Google : ne jamais baliser une note agrégée sur un échantillon
 * trop faible (risque « données factices »). Aligné sur la décision figée à la
 * home (audit perfection mai 2026 : « réactiver quand ≥ 5 vrais avis datés »).
 */
export const AGGREGATE_MIN_COUNT = 5;

/**
 * Note globale (étoiles, moyenne, AggregateRating) affichable ? Seulement à partir
 * de AGGREGATE_MIN_COUNT avis publiés dans la portée ; en dessous → `null`, et les
 * avis s'affichent sans note. Règle unique pour toutes les pages (2026-10-09).
 */
export function noteGlobaleAffichable<T extends { reviewCount: number }>(
  agg: T | null | undefined,
): T | null {
  return agg && agg.reviewCount >= AGGREGATE_MIN_COUNT ? agg : null;
}

/**
 * Nombre minimum d'avis publiés pour qu'une page facette (ville / secteur /
 * service / département) soit rendue + indexée. En-dessous → `notFound()` :
 * évite les pages thin / doorway (crawl budget préservé).
 */
export const FACET_MIN_COUNT = 3;

/** Taille de page par défaut pour la grille d'avis du hub. */
export const REVIEWS_PAGE_SIZE = 12;

/** Note maximale (échelle sur 5). */
export const RATING_BEST = 5;

// ---------------------------------------------------------------------------
// Chantier « Avis » (lot L0) — socle partagé par les lots suivants.
// ---------------------------------------------------------------------------

/**
 * Nombre minimum d'avis publiés pour qu'un BLOC d'avis apparaisse sur une page
 * (en dessous : bloc invisible). Utilisé à partir du lot L1/L3 ; sans effet tant
 * qu'aucun lot ne le lit.
 */
export const BLOC_MIN_COUNT = 3;

/** Clé `SiteSetting` (catégorie `general`) du bouton général d'affichage des avis (lot L1). */
export const AVIS_AFFICHAGE_SETTING_KEY = "avis.affichage";

/**
 * Clé `SiteSetting` (catégorie `general`) du lien d'avis de la fiche Google (C5).
 * Valeur vide ou absente = le bouton « Publier aussi sur Google » n'apparaît pas.
 */
export const AVIS_GOOGLE_SETTING_KEY = "avis.lien_google";

/** Une seule relance, 60 jours après la demande (C6), seulement si aucun avis n'a été donné. */
export const RELANCE_COLLABORATEUR_JOURS = 60;

/**
 * Durée de validité INITIALE d'un lien d'invitation, par public (M09). Elle sert seulement
 * à poser `expire_at` à la création de la ligne : `jeton-invitation.ts` ne fige aucune durée
 * et lit toujours l'échéance de la ligne. Collaborateur 90 jours : la relance à J+60 (C6)
 * doit encore pouvoir pointer vers un lien valable.
 */
export const VALIDITE_INVITATION_CLIENT_JOURS = 60;
export const VALIDITE_INVITATION_COLLABORATEUR_JOURS = 90;

/** La relance peut repousser `expire_at` de ce nombre de jours (nouveau jeton à chaque relance). */
export const PROLONGATION_RELANCE_JOURS = 30;

/** Motifs de révocation d'une invitation (`review_invitations.revocation_motif`, M07). */
export const MOTIFS_REVOCATION_INVITATION = [
  "remise_temoignage",
  "client_refuse",
  "litige",
  "autre",
] as const;
export type MotifRevocationInvitation = (typeof MOTIFS_REVOCATION_INVITATION)[number];

/** Tailles d'entreprise proposées (contexte facultatif affiché avec l'accord de l'auteur, C7). */
export const TAILLES_ENTREPRISE = ["1_9", "10_49", "50_249", "250_plus"] as const;
export type TailleEntreprise = (typeof TAILLES_ENTREPRISE)[number];

const LIBELLES_TAILLE: Readonly<Record<TailleEntreprise, string>> = {
  "1_9": "1 à 9 personnes",
  "10_49": "10 à 49 personnes",
  "50_249": "50 à 249 personnes",
  "250_plus": "250 personnes et plus",
};

export function estTailleEntreprise(v: unknown): v is TailleEntreprise {
  return typeof v === "string" && (TAILLES_ENTREPRISE as readonly string[]).includes(v);
}

export function libelleTailleEntreprise(v: TailleEntreprise): string {
  return LIBELLES_TAILLE[v];
}

/** M17 — débit du dépôt d'avis : 5 / heure par jeton d'invitation, 10 / heure par adresse IP. */
export const LIMITE_DEPOT_PAR_JETON = { limit: 5, windowSec: 3600 } as const;
export const LIMITE_DEPOT_PAR_IP = { limit: 10, windowSec: 3600 } as const;
