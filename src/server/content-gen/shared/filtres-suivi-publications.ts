/**
 * Filtres de la page « Suivi des publications » (2026-12-16).
 *
 * Les compteurs divergeaient des autres pages de la console :
 *  - « En relecture » comptait les générations au statut `needs_review` (70), alors que
 *    /review-queue compte les fiches de relecture `pending` (9) : une génération peut
 *    rester `needs_review` après que sa fiche a été traitée, ou sans fiche ;
 *  - « Approuvé (à publier) » comptait toute fiche approuvée dont la génération n'était
 *    pas `published`, donc aussi les générations ÉCHOUÉES après approbation (ex. slug
 *    déjà pris) : 146 au lieu des seules fiches vraiment en attente de mise en ligne ;
 *  - « Publié » (605) compte des générations, pas des articles : une régénération ou un
 *    échec de liaison en ajoute, alors que /publications compte les articles (412).
 *
 * On aligne donc les deux premières sur la même définition que /review-queue, et on
 * affiche les articles en ligne à côté du nombre de générations publiées.
 */

/** Même définition que /review-queue (statut par défaut : en attente). */
export const WHERE_EN_RELECTURE = { status: "pending" } as const;

/** Approuvé et réellement en route vers la mise en ligne (pas échoué, pas déjà publié). */
export const WHERE_APPROUVE_A_PUBLIER: {
  status: "approved";
  promotedToTier1At: null;
  job: { status: { in: ("approved" | "publishing" | "needs_review")[] } };
} = {
  status: "approved",
  promotedToTier1At: null,
  // Une approbation à la main laisse la génération en `needs_review` jusqu'à la publication.
  job: { status: { in: ["approved", "publishing", "needs_review"] } },
};

/** Même définition que /publications : articles au statut publié. */
export const WHERE_ARTICLES_EN_LIGNE = { status: "published" } as const;
