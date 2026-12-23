-- Les index et contraintes gardent leur nom : avant de rejouer migration.sql, supprimer les tables `_archive` à la main.
BEGIN;
ALTER TABLE IF EXISTS "team_page_brouillons" RENAME TO "team_page_brouillons_archive";
ALTER TABLE IF EXISTS "team_page_refus" RENAME TO "team_page_refus_archive";
ALTER TABLE IF EXISTS "team_member_redirections" RENAME TO "team_member_redirections_archive";
ALTER TABLE IF EXISTS "team_member_textes" RENAME TO "team_member_textes_archive";
ALTER TABLE IF EXISTS "team_page_ameliorations" RENAME TO "team_page_ameliorations_archive";
ALTER TABLE IF EXISTS "team_page_controles" RENAME TO "team_page_controles_archive";
COMMIT;
