-- Retour arrière PRUDENT : rien n'est supprimé. Corriger vers l'avant de préférence. Sur décision de Will, après sauvegarde.
-- GARDE : la transaction s'arrête (RAISE EXCEPTION) si le journal a une ligne, ou si une ligne de team_member_demandes
-- a un appel_etat non NULL ou un regime = 'appel_v4' : la mise de côté couperait des déclarations vivantes.
BEGIN;
DO $$
DECLARE n bigint := 0;
BEGIN
  IF to_regclass('public.team_member_demande_appels') IS NOT NULL THEN
    EXECUTE 'SELECT count(*) FROM "team_member_demande_appels"' INTO n;
    IF n > 0 THEN
      RAISE EXCEPTION 'retour arriere refuse : le journal des declarations d''appel contient % ligne(s)', n;
    END IF;
  END IF;
  IF EXISTS (SELECT 1 FROM "team_member_demandes" WHERE "appel_etat" IS NOT NULL OR "regime" = 'appel_v4') THEN
    RAISE EXCEPTION 'retour arriere refuse : des demandes portent un etat d''appel ou le regime appel_v4';
  END IF;
END
$$;
DROP INDEX IF EXISTS "team_member_demandes_une_option_par_siret";
DROP INDEX IF EXISTS "team_member_demandes_appel_etat_appel_jusqu_at_idx";
DROP INDEX IF EXISTS "apporteur_affectations_forcees_demande_id_idx";
CREATE SCHEMA IF NOT EXISTS "retrait";
ALTER TABLE IF EXISTS "team_member_demande_appels" SET SCHEMA "retrait";
COMMIT;
-- Les 11 colonnes de team_member_demandes RESTENT. Aucun DROP COLUMN, aucun DROP TABLE. Ne pas relancer migrate deploy tant que le dossier reste dans le dépôt.
-- Repli sans droit CREATE sur la base : renommer la table, sa clé primaire ET chaque index (après la même garde, à lancer à la main avant) :
--   ALTER TABLE "team_member_demande_appels" RENAME TO "team_member_demande_appels_retiree";
--   ALTER INDEX "team_member_demande_appels_pkey" RENAME TO "team_member_demande_appels_pkey_retiree";
--   ALTER INDEX "team_member_demande_appels_demande_id_declare_at_idx" RENAME TO "team_member_demande_appels_demande_id_declare_at_idx_retiree";
--   ALTER INDEX "team_member_demande_appels_controle_declare_at_idx" RENAME TO "team_member_demande_appels_controle_declare_at_idx_retiree";
--   ALTER INDEX "team_member_demande_appels_demande_id_cle_envoi_key" RENAME TO "team_member_demande_appels_demande_id_cle_envoi_key_retiree";
--   ALTER INDEX "team_member_demande_appels_remplace_une_fois" RENAME TO "team_member_demande_appels_remplace_une_fois_retiree";
-- Rejouer ce retour arrière une seconde fois, après un SET SCHEMA ou un RENAME déjà fait, se heurte à ce qui est déjà dans « retrait » (ou aux noms *_retiree) : à renommer à la main. La table `_prisma_migrations` n'est pas touchée.
