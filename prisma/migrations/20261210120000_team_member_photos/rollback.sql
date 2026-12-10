-- Seulement sur décision du fondateur, après sauvegarde, et APRÈS avoir retiré le code lecteur
-- (fenêtre app/worker). Rien n'est supprimé : la table est mise de côté avec ses données.
BEGIN;
CREATE SCHEMA IF NOT EXISTS "retrait";
ALTER TABLE "team_member_photos" SET SCHEMA "retrait";
COMMIT;
-- Repli si le rôle n'a pas le droit CREATE sur la base : renommer la table ET ses index :
--   ALTER TABLE "team_member_photos" RENAME TO "team_member_photos_retire_20261210";
--   ALTER INDEX "team_member_photos_pkey" RENAME TO "team_member_photos_pkey_retire_20261210";
--   ALTER INDEX "team_member_photos_jeton_key" RENAME TO "team_member_photos_jeton_key_retire_20261210";
--   ALTER INDEX "team_member_photos_member_id_cree_at_idx" RENAME TO "team_member_photos_member_id_cree_at_idx_retire_20261210";
--   ALTER INDEX "team_member_photos_apporteur_id_cree_at_idx" RENAME TO "team_member_photos_apporteur_id_cree_at_idx_retire_20261210";
--   ALTER INDEX "team_member_photos_etat_cree_at_idx" RENAME TO "team_member_photos_etat_cree_at_idx_retire_20261210";
-- Aucun DROP. Ne pas relancer `migrate deploy` tant que le dossier de la migration reste dans le dépôt.
