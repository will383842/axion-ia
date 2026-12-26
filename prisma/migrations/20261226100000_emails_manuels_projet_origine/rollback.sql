-- Seulement sur décision du fondateur, après sauvegarde, et APRÈS avoir éteint EMAIL_MANUEL_ACTIF
-- puis retiré le code qui lit ces colonnes (purge du pilote comprise). Rien n'est détruit : les colonnes
-- sont mises de côté par un renommage, avec leurs données.
BEGIN;
ALTER TABLE "emails_manuels" DROP CONSTRAINT IF EXISTS "emails_manuels_projet_meme_client";
ALTER TABLE "emails_manuels" DROP CONSTRAINT IF EXISTS "emails_manuels_projet_a_un_client";
DROP INDEX IF EXISTS "emails_manuels_projet_idx";
ALTER TABLE "emails_manuels" RENAME COLUMN "projet_id" TO "projet_id_retire_20261226";
ALTER TABLE "emails_manuels" RENAME COLUMN "origine_adresse" TO "origine_adresse_retire_20261226";
COMMIT;
-- La migration reste inscrite comme appliquée (`migrate resolve --rolled-back` ne vaut que pour une
-- migration en échec) : un redéploiement ne la rejoue PAS. Pour la remettre, dans une transaction :
-- renommer les deux colonnes à leur nom d'origine, puis rejouer les trois dernières instructions de
-- migration.sql (les deux contraintes et l'index). La purge du pilote lit `projet_id` : la retirer
-- ou remettre la colonne avant de la relancer.
