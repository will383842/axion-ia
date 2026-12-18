-- Retour arrière PRUDENT : rien n'est supprimé. Corriger vers l'avant de préférence. Sur décision de Will, après sauvegarde.
-- INTERDIT dès la première ligne du journal OU la première ligne au régime appel_v4 : la mise de côté couperait des déclarations vivantes.
-- Avant de l'exécuter, lancer ces deux requêtes ; si l'une rend plus de 0, NE PAS l'exécuter :
--   SELECT count(*) FROM "team_member_demande_appels";
--   SELECT count(*) FROM "team_member_demandes" WHERE "appel_etat" IS NOT NULL;
BEGIN;
DROP INDEX IF EXISTS "team_member_demandes_une_option_par_siret";
DROP INDEX IF EXISTS "team_member_demandes_appel_etat_appel_jusqu_at_idx";
DROP INDEX IF EXISTS "apporteur_affectations_forcees_demande_id_idx";
CREATE SCHEMA IF NOT EXISTS "retrait";
ALTER TABLE IF EXISTS "team_member_demande_appels" SET SCHEMA "retrait";
COMMIT;
-- Les 11 colonnes de team_member_demandes RESTENT. Aucun DROP COLUMN, aucun DROP TABLE. Repli sans droit CREATE : RENAME en *_retiree (modèle demandes_garde). Ne pas relancer migrate deploy tant que le dossier reste dans le dépôt.
