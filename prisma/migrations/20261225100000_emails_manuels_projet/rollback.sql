-- Seulement sur décision du fondateur, après sauvegarde, et APRÈS avoir éteint EMAIL_MANUEL_ACTIF
-- puis retiré le code qui lit `projet_id`. Les lignes gardent leurs données : la colonne est mise de côté
-- par un renommage, jamais supprimée (aucun DROP COLUMN, aucune donnée client détruite).
BEGIN;
ALTER TABLE "emails_manuels" DROP CONSTRAINT IF EXISTS "emails_manuels_projet_meme_client";
ALTER TABLE "emails_manuels" DROP CONSTRAINT IF EXISTS "emails_manuels_projet_a_un_client";
DROP INDEX IF EXISTS "emails_manuels_projet_idx";
ALTER TABLE "emails_manuels" RENAME COLUMN "projet_id" TO "projet_id_retire_20261225";
COMMIT;
-- Puis : prisma migrate resolve --rolled-back 20261225100000_emails_manuels_projet
