-- Annule C7a : supprime la seule table nouvelle (aucune autre table n'y renvoie).
BEGIN;
DROP TABLE IF EXISTS "rendez_vous_arrivees";
COMMIT;
