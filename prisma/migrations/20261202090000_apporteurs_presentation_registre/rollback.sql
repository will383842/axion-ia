-- Rollback de 20261202090000_apporteurs_presentation_registre.
-- La table ne porte qu'une copie du registre public (état, ville, code postal) : elle se reconstruit au prochain contrôle.
-- Sauvegarde facultative avant : \copy "presentations_registre" TO 'presentations_registre.csv' WITH CSV HEADER   (à lancer depuis psql, le fichier est écrit côté client)
DROP TABLE IF EXISTS "presentations_registre";
