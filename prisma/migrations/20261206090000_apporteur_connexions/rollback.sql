-- Rollback de 20261206090000_apporteur_connexions.
-- Seulement sur décision du fondateur. Sauvegarder d'abord :
--   COPY "apporteur_connexions" TO '/chemin/sauvegarde-apporteur_connexions.csv' CSV HEADER;
-- Met la table de côté sans rien supprimer.
BEGIN;
ALTER TABLE IF EXISTS "apporteur_connexions" RENAME TO "apporteur_connexions_mise_de_cote_20261206";
COMMIT;
