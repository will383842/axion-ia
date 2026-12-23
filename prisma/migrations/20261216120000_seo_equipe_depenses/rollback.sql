-- Retour arrière PRUDENT : rien n'est supprimé. La table des dépenses de l'équipe SEO (avec sa clé primaire et ses
-- index) est mise de côté dans le schéma « retrait ». Sans la table, les routes de dépense répondent « table absente »
-- (503) et aucune dépense n'est engagée. Corriger vers l'avant de préférence. Sur décision de Will, après sauvegarde.
-- GARDE : la transaction s'arrête (RAISE EXCEPTION) si une réservation n'est pas soldée (un passage est peut-être en
-- cours : sa dépense ne pourrait plus être enregistrée).
BEGIN;
DO $$
DECLARE n bigint := 0;
BEGIN
  IF to_regclass('public.seo_equipe_depenses') IS NOT NULL THEN
    EXECUTE 'SELECT count(*) FROM "seo_equipe_depenses" WHERE "etat" = ''reservee''' INTO n;
    IF n > 0 THEN
      RAISE EXCEPTION 'retour arriere refuse : % reservation(s) non soldee(s)', n;
    END IF;
  END IF;
END
$$;
CREATE SCHEMA IF NOT EXISTS "retrait";
ALTER TABLE IF EXISTS "seo_equipe_depenses" SET SCHEMA "retrait";
COMMIT;
-- Repli si le rôle n'a pas le droit CREATE sur la base : renommer la table, sa clé primaire ET chaque index (après la
-- même vérification, à faire à la main avant) :
--   ALTER TABLE "seo_equipe_depenses" RENAME TO "seo_equipe_depenses_retiree";
--   ALTER INDEX "seo_equipe_depenses_pkey" RENAME TO "seo_equipe_depenses_pkey_retiree";
--   ALTER INDEX "seo_equipe_depenses_cle_idem_key" RENAME TO "seo_equipe_depenses_cle_idem_key_retiree";
--   ALTER INDEX "seo_equipe_depenses_reserve_le_idx" RENAME TO "seo_equipe_depenses_reserve_le_idx_retiree";
--   ALTER INDEX "seo_equipe_depenses_semaine_compte_idx" RENAME TO "seo_equipe_depenses_semaine_compte_idx_retiree";
-- Aucun DROP. Ne pas relancer `migrate deploy` tant que le dossier de la migration reste dans le dépôt.
