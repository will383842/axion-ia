-- Rollback de 20270101220000_challenges_reserve_apres.
-- Seulement sur décision du fondateur, et APRÈS retour à un code dont le schéma Prisma ignore la colonne :
-- sinon les lectures de "challenges_apporteur" sans `select` échouent (P2022).
-- Rien n'est supprimé : la colonne est mise de côté, ses valeurs restent lisibles.
-- La ligne de `_prisma_migrations` reste : pour reposer la colonne, rejouer `migration.sql` à la main.
ALTER TABLE "challenges_apporteur" RENAME COLUMN "reserve_apres_id" TO "reserve_apres_id_retire_20270101";
