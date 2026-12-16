-- Retour arrière PRUDENT : rien n'est supprimé. Les deux tables (avec leurs clés primaires et leurs index) sont mises
-- de côté dans le schéma « retrait » ; les colonnes ajoutées à team_members et team_member_demandes sont gardées
-- (nullables, elles ne gênent ni l'ancien ni le nouveau code ; leurs deux index restent aussi).
-- Corriger vers l'avant de préférence. Seulement sur décision du fondateur, après sauvegarde.
BEGIN;
CREATE SCHEMA IF NOT EXISTS "retrait";
ALTER TABLE IF EXISTS "apporteur_page_provisoire_accords" SET SCHEMA "retrait";
ALTER TABLE IF EXISTS "team_member_suivis" SET SCHEMA "retrait";
COMMIT;
-- Repli si le rôle n'a pas le droit CREATE sur la base : renommer chaque table, sa clé primaire ET chaque index
-- (sinon les noms d'index bloquent une recréation, et les CREATE INDEX IF NOT EXISTS sauteraient en silence, dont
-- l'index UNIQUE sur apporteur_id) :
--   ALTER TABLE "apporteur_page_provisoire_accords" RENAME TO "apporteur_page_provisoire_accords_retiree";
--   ALTER INDEX "apporteur_page_provisoire_accords_pkey" RENAME TO "apporteur_page_provisoire_accords_pkey_retiree";
--   ALTER INDEX "apporteur_page_provisoire_accords_apporteur_id_key" RENAME TO "apporteur_page_provisoire_accords_apporteur_id_key_retiree";
--   ALTER TABLE "team_member_suivis" RENAME TO "team_member_suivis_retiree";
--   ALTER INDEX "team_member_suivis_pkey" RENAME TO "team_member_suivis_pkey_retiree";
--   ALTER INDEX "team_member_suivis_demande_id_geste_at_idx" RENAME TO "team_member_suivis_demande_id_geste_at_idx_retiree";
--   ALTER INDEX "team_member_suivis_member_id_geste_at_idx" RENAME TO "team_member_suivis_member_id_geste_at_idx_retiree";
--   ALTER INDEX "team_member_suivis_rappel_prevu_at_idx" RENAME TO "team_member_suivis_rappel_prevu_at_idx_retiree";
--   ALTER INDEX "team_member_suivis_siret_idx" RENAME TO "team_member_suivis_siret_idx_retiree";
-- Aucun DROP. Ne pas relancer `migrate deploy` tant que le dossier de la migration reste dans le dépôt.
