-- Rollback de 20261229120000_apporteur_messages_mode_reponse.
-- Seulement sur décision du fondateur, après sauvegarde. ORDRE : le code d'abord, la base ensuite.
-- Rien n'est détruit : la colonne est mise de côté par un renommage.
-- ⚠️ Prisma garde la migration « appliquée » : remettre le code ensuite NE RECRÉE PAS la colonne.
--    AVANT de remettre le code, la renommer dans l'autre sens :
--      ALTER TABLE "apporteur_messages_recus" RENAME COLUMN "traite_mode_r1229" TO "traite_mode";
ALTER TABLE "apporteur_messages_recus" RENAME COLUMN "traite_mode" TO "traite_mode_r1229";
