-- Retour arrière PRUDENT : rien n'est supprimé. Les deux tables (avec leurs clés primaires et leurs index) sont mises
-- de côté dans le schéma « retrait » ; les colonnes ajoutées à team_member_demandes sont gardées (nullables, elles ne
-- gênent ni l'ancien ni le nouveau code ; son index reste aussi).
-- Corriger vers l'avant de préférence. Seulement sur décision du fondateur, après sauvegarde.
BEGIN;
CREATE SCHEMA IF NOT EXISTS "retrait";
ALTER TABLE IF EXISTS "apporteur_blocages_declaration" SET SCHEMA "retrait";
ALTER TABLE IF EXISTS "apporteur_indisponibilites" SET SCHEMA "retrait";
COMMIT;
-- Repli si le rôle n'a pas le droit CREATE sur la base : renommer chaque table, sa clé primaire ET chaque index :
--   ALTER TABLE "apporteur_blocages_declaration" RENAME TO "apporteur_blocages_declaration_retiree";
--   ALTER INDEX "apporteur_blocages_declaration_pkey" RENAME TO "apporteur_blocages_declaration_pkey_retiree";
--   ALTER INDEX "apporteur_blocages_declaration_demande_id_key" RENAME TO "apporteur_blocages_declaration_demande_id_key_retiree";
--   ALTER INDEX "apporteur_blocages_declaration_apporteur_id_siren_idx" RENAME TO "apporteur_blocages_declaration_apporteur_id_siren_idx_retiree";
--   ALTER INDEX "apporteur_blocages_declaration_apporteur_id_empreinte_email_idx" RENAME TO "apporteur_blocages_declaration_apporteur_id_empreinte_email_idx_retiree";
--   ALTER INDEX "apporteur_blocages_declaration_fin_at_idx" RENAME TO "apporteur_blocages_declaration_fin_at_idx_retiree";
--   ALTER TABLE "apporteur_indisponibilites" RENAME TO "apporteur_indisponibilites_retiree";
--   ALTER INDEX "apporteur_indisponibilites_pkey" RENAME TO "apporteur_indisponibilites_pkey_retiree";
--   ALTER INDEX "apporteur_indisponibilites_apporteur_id_fin_jour_idx" RENAME TO "apporteur_indisponibilites_apporteur_id_fin_jour_idx_retiree";
-- Aucun DROP. Ne pas relancer `migrate deploy` tant que le dossier de la migration reste dans le dépôt.
