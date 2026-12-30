/**
 * Valeurs permises de `emails_non_ranges` : seule source, côté code. Les CHECK de la migration
 * `20261228140000_emails_non_ranges` les répètent ; `tests/unit/ci/emails-non-ranges-migration-additive.spec.ts`
 * refuse tout écart. Ajouter une valeur demande donc une migration, mise en ligne avant le code qui l'écrit.
 */
export const DOSSIERS_NON_RANGES = ["reception", "spam"] as const;
export type DossierNonRange = (typeof DOSSIERS_NON_RANGES)[number];

export const CATEGORIES_NON_RANGES = [
  "dpo-handicap",
  "candidature",
  "partenaire-presse",
  "client-prospect",
  "autre",
] as const;
export type CategorieNonRange = (typeof CATEGORIES_NON_RANGES)[number];

/** Boîtes dpo et handicap : ni objet ni extrait gardés (possible donnée de santé). La base les refuse. */
export const CATEGORIE_SANS_TEXTE = "dpo-handicap" satisfies CategorieNonRange;

/**
 * Adresse posée à la place de celle d'une personne effacée, sur une demande réservée restée à traiter.
 * La colonne est obligatoire : elle ne peut pas être vide.
 */
export const ADRESSE_EFFACEE = "adresse-effacee@message.invalid";

/** L'expéditeur avait-il une fiche à l'enregistrement ? */
export const SITUATIONS_NON_RANGES = ["inconnu", "connu"] as const;
export type SituationNonRange = (typeof SITUATIONS_NON_RANGES)[number];
