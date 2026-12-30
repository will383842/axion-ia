-- Rollback de 20261228200000_apporteur_messages_traites.
-- Seulement sur décision du fondateur, après sauvegarde. ORDRE : le code d'abord, la base ensuite.
-- Rien n'est détruit : les colonnes sont mises de côté par un renommage.
-- ⚠️ Prisma garde la migration « appliquée » : remettre le code ensuite NE RECRÉE PAS les colonnes.
--    AVANT de remettre le code, les renommer dans l'autre sens :
--      ALTER TABLE "apporteur_messages_recus" RENAME COLUMN "traite_at_r1228" TO "traite_at";
--      ALTER TABLE "apporteur_messages_recus" RENAME COLUMN "traite_par_r1228" TO "traite_par";
--    Un second retour arrière échoue si "traite_at" a été recréée alors que "traite_at_r1228" existe
--    encore : dans ce cas, renommer vers un autre suffixe.
ALTER TABLE "apporteur_messages_recus" RENAME COLUMN "traite_at" TO "traite_at_r1228";
ALTER TABLE "apporteur_messages_recus" RENAME COLUMN "traite_par" TO "traite_par_r1228";
