-- Annule la migration : supprime la seule table nouvelle (aucune autre table n'y renvoie).
BEGIN;
DROP TABLE IF EXISTS "rendez_vous_demandes";
COMMIT;
