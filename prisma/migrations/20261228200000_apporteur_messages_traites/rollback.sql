-- Rollback de 20261228200000_apporteur_messages_traites.
-- Seulement sur décision du fondateur, après sauvegarde. ORDRE : le code d'abord, la base ensuite.
-- Rien n'est détruit : les colonnes sont mises de côté par un renommage.
ALTER TABLE "apporteur_messages_recus" RENAME COLUMN "traite_at" TO "traite_at_r1228";
ALTER TABLE "apporteur_messages_recus" RENAME COLUMN "traite_par" TO "traite_par_r1228";
