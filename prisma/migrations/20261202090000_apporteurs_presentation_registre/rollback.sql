-- Rollback de 20261202090000_apporteurs_presentation_registre.
-- La table ne porte qu'une copie du registre public (état, ville, code postal) : elle se reconstruit au prochain contrôle.
-- Sauvegarde facultative avant : COPY "presentations_registre" TO '/root/travaux-claude/presentations_registre.csv' WITH CSV HEADER;
DROP TABLE IF EXISTS "presentations_registre";
