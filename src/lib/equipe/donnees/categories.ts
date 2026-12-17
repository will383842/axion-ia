/**
 * Catégories et statuts des fiches collaborateurs (`TeamMember`).
 *
 * Ce sont des chaînes validées ici, pas des énumérations Postgres : ajouter une catégorie est une PR de
 * code sans migration, et aucune valeur d'énumération neuve n'a à traverser les deux conteneurs.
 */

export const TEAM_CATEGORIES = [
  { slug: "direction", singulier: "Direction", pluriel: "Direction", ordre: 10 },
  {
    slug: "apporteur",
    singulier: "Collaborateur",
    pluriel: "Collaborateurs",
    ordre: 20,
  },
  { slug: "developpeur", singulier: "Développeur", pluriel: "Développeurs", ordre: 30 },
  { slug: "specialiste_ia", singulier: "Spécialiste IA", pluriel: "Spécialistes IA", ordre: 40 },
  { slug: "partenaire", singulier: "Partenaire", pluriel: "Partenaires", ordre: 50 },
  { slug: "autres", singulier: "Autre", pluriel: "Autres", ordre: 60 },
] as const;

export type TeamCategory = (typeof TEAM_CATEGORIES)[number]["slug"];

export const TEAM_CATEGORY_SLUGS: readonly TeamCategory[] = TEAM_CATEGORIES.map((c) => c.slug);

export function estCategorieEquipe(valeur: unknown): valeur is TeamCategory {
  return typeof valeur === "string" && (TEAM_CATEGORY_SLUGS as readonly string[]).includes(valeur);
}

/**
 * brouillon (créé à la main) | a_valider (créé par questionnaire) | en_apercu (la personne relit l'aperçu de sa page ;
 * jamais publiée seule) | publie | retire. `provisoire` : fiche créée à la contresignature (avatar, aucun questionnaire
 * envoyé) ; la visibilité publique se lit dans `provisoireEnLigneAt` (`etatPublic`), jamais dans ce statut seul.
 */
export const TEAM_STATUSES = [
  "provisoire",
  "brouillon",
  "a_valider",
  "en_apercu",
  "en_preparation",
  "publie",
  "retire",
] as const;
export type TeamStatus = (typeof TEAM_STATUSES)[number];

export function estStatutEquipe(valeur: unknown): valeur is TeamStatus {
  return typeof valeur === "string" && (TEAM_STATUSES as readonly string[]).includes(valeur);
}

/** `photoKind` : « reelle » exige en plus le consentement photo ; sinon avatar. */
export const TEAM_PHOTO_KINDS = ["reelle", "avatar"] as const;
export type TeamPhotoKind = (typeof TEAM_PHOTO_KINDS)[number];

/** Statuts d'une réponse de questionnaire (`TeamQuestionnaireSubmission.status`). */
export const TEAM_SUBMISSION_STATUSES = ["recue", "appliquee", "refusee"] as const;
export type TeamSubmissionStatus = (typeof TEAM_SUBMISSION_STATUSES)[number];

/**
 * Slugs que `TeamMember.slug` ne peut jamais prendre (routes et pages existantes). S'y ajoutent, côté
 * application et en transaction : les slugs de catégorie, ceux d'AuthorProfile et `previousSlugs`.
 */
export const TEAM_SLUGS_RESERVES: readonly string[] = [
  "williams",
  "questionnaire",
  "retrait",
  "carte",
];

/**
 * F2 : adresses des hubs par type posées par l'amorçage de `team_member_types` (L1). Une fiche ne peut
 * jamais les prendre ; les adresses des types créés ensuite en console sont refusées en base
 * (`slugEstUnHub`, à la création d'une fiche).
 */
export const HUB_SLUGS_AMORCES: readonly string[] = [
  "direction",
  "mise-en-relation",
  "developpement",
  "specialistes-ia",
  "partenaires",
  "autres",
];

export function estSlugReserve(slug: string): boolean {
  const s = slug.trim().toLowerCase();
  return (
    TEAM_SLUGS_RESERVES.includes(s) ||
    (TEAM_CATEGORY_SLUGS as readonly string[]).includes(s) ||
    HUB_SLUGS_AMORCES.includes(s)
  );
}
