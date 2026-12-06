-- Les index et contraintes gardent leur nom : avant de rejouer migration.sql, supprimer les tables `_archive` à la main.
BEGIN;
ALTER TABLE IF EXISTS "team_page_examens" RENAME TO "team_page_examens_archive";
ALTER TABLE IF EXISTS "team_page_avis" RENAME TO "team_page_avis_archive";
COMMIT;
