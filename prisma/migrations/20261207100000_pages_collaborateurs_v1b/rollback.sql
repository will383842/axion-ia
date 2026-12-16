-- Les index et contraintes gardent leur nom : avant de rejouer migration.sql, supprimer les tables `_archive` à la main.
-- La colonne calendly_events.utm_term reste en place : une colonne nullable inutilisée ne gêne pas.
BEGIN;
ALTER TABLE IF EXISTS "team_page_invitations" RENAME TO "team_page_invitations_archive";
ALTER TABLE IF EXISTS "team_member_demandes" RENAME TO "team_member_demandes_archive";
ALTER TABLE IF EXISTS "team_member_reglages" RENAME TO "team_member_reglages_archive";
ALTER TABLE IF EXISTS "apporteur_affectations_forcees" RENAME TO "apporteur_affectations_forcees_archive";
ALTER TABLE IF EXISTS "team_page_avenants" RENAME TO "team_page_avenants_archive";
COMMIT;
