// E-MAILS NON RANGÉS : libellés et motifs partagés par le relevé (worker) et l'écran (console).
// Utilisable dans le navigateur comme dans le worker. Les valeurs tenues par la base sont dans `valeurs.ts`.

import {
  CATEGORIES_NON_RANGES,
  type CategorieNonRange,
  type DossierNonRange,
  type SituationNonRange,
} from "./valeurs";

export type Categorie = CategorieNonRange;
export type Dossier = DossierNonRange;
export type Situation = SituationNonRange;

export const LIBELLES_CATEGORIES: Readonly<Record<Categorie, string>> = {
  "dpo-handicap": "Données personnelles et handicap",
  candidature: "Candidature",
  "partenaire-presse": "Partenaire ou presse",
  "client-prospect": "Client ou prospect",
  autre: "Autre",
};

export function estCategorie(v: unknown): v is Categorie {
  return (CATEGORIES_NON_RANGES as readonly unknown[]).includes(v);
}

/** Pourquoi une ligne a été retirée automatiquement (`rangeMotif`). */
export const MOTIFS_RANGEMENT = [
  "message-range",
  "fiche-creee",
  "rapport-automatique",
  "message-automatique",
  "lettre-information",
  "code-connexion",
] as const;
export type MotifRangement = (typeof MOTIFS_RANGEMENT)[number];
/** Posés par le retrait automatique sur une ligne déjà ouverte (`retrait.ts`). */
export type MotifRetrait = Extract<
  MotifRangement,
  "message-range" | "fiche-creee" | "rapport-automatique"
>;
/** Posés dès l'inscription (`classer.ts`). */
export type MotifAutomatique = Exclude<MotifRangement, "message-range" | "fiche-creee">;

export const LIBELLES_MOTIFS: Readonly<Record<MotifRangement, string>> = {
  "message-range": "Message rangé dans un dossier",
  "fiche-creee": "Une fiche existe désormais pour cet expéditeur",
  "rapport-automatique": "Rapport automatique de messagerie",
  "message-automatique": "Message automatique",
  "lettre-information": "Lettre d'information",
  "code-connexion": "Code ou lien de connexion",
};

/** Pourquoi un message n'est pas gardé : seul le nombre l'est, par jour. */
export const RAISONS_EXCLUSION = [
  "notre-domaine",
  "robot",
  "newsletter",
  "code-connexion",
  "mise-a-l-ecart",
  "expediteur-illisible",
  "spam-autre",
] as const;
export type RaisonExclusion = (typeof RAISONS_EXCLUSION)[number];

export const LIBELLES_EXCLUSIONS: Readonly<Record<RaisonExclusion, string>> = {
  "notre-domaine": "Envoyés par notre domaine",
  robot: "Messages automatiques",
  newsletter: "Lettres d'information",
  "code-connexion": "Codes et liens de connexion automatiques",
  "mise-a-l-ecart": "Adresses mises à l'écart",
  "expediteur-illisible": "Expéditeur illisible",
  "spam-autre": "Publicités du dossier Spam",
};

/**
 * `rangeMotif` d'une ligne ouverte qu'un humain a reprise : le relevé ne range que les lignes SANS motif,
 * donc plus jamais celle-ci, quel que soit le motif.
 */
export const MOTIF_REPRISE = "repris-a-la-main";

/** Ce qu'écrit « Remettre à traiter » (ligne rangée automatiquement). */
export const REMETTRE_A_TRAITER = {
  rangeLe: null,
  rangeMotif: MOTIF_REPRISE,
  situation: "connu",
} as const;

/** Ce qu'écrit « Rouvrir » (ligne marquée comme traitée). */
export const ROUVRIR = {
  traiteLe: null,
  traitePar: null,
  rangeLe: null,
  rangeMotif: MOTIF_REPRISE,
} as const;
