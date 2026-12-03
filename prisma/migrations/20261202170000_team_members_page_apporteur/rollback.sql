-- Rollback de 20261202170000_team_members_page_apporteur.
-- Seulement sur décision du fondateur : ces colonnes portent la preuve de l'accord (date, version) et
-- l'état de validation des photos. Sauvegarder d'abord (COPY ... TO). Rien n'est supprimé : on met de côté.
BEGIN;
ALTER TABLE "team_members" RENAME COLUMN "page_clause_accord_at" TO "page_clause_accord_at_retire_20261202";
ALTER TABLE "team_members" RENAME COLUMN "page_clause_accord_version" TO "page_clause_accord_version_retire_20261202";
ALTER TABLE "team_members" RENAME COLUMN "photo_etat" TO "photo_etat_retire_20261202";
ALTER TABLE "team_members" RENAME COLUMN "photo_validee_at" TO "photo_validee_at_retire_20261202";
ALTER TABLE "team_members" RENAME COLUMN "photo_validee_par_admin_id" TO "photo_validee_par_admin_id_retire_20261202";
ALTER TABLE "team_members" RENAME COLUMN "photo_refus_motif" TO "photo_refus_motif_retire_20261202";
ALTER TABLE "team_members" RENAME COLUMN "afficher_ville" TO "afficher_ville_retire_20261202";
ALTER TABLE "team_members" RENAME COLUMN "photo_effacee_at" TO "photo_effacee_at_retire_20261202";
ALTER TABLE "team_members" RENAME COLUMN "effacement_prevu_at" TO "effacement_prevu_at_retire_20261202";
COMMIT;
