-- Retour arrière PRUDENT : rien n'est supprimé. Corriger vers l'avant de préférence. Sur décision de Will, après sauvegarde.
BEGIN;
DROP INDEX IF EXISTS "team_member_demandes_une_option_par_siren";
DROP INDEX IF EXISTS "team_member_demandes_appel_etat_appel_jusqu_at_idx";
DROP INDEX IF EXISTS "apporteur_affectations_forcees_demande_id_idx";
CREATE SCHEMA IF NOT EXISTS "retrait";
ALTER TABLE IF EXISTS "team_member_demande_appels" SET SCHEMA "retrait";
COMMIT;
-- Les 8 colonnes de team_member_demandes RESTENT. Aucun DROP COLUMN, aucun DROP TABLE. Repli sans droit CREATE : RENAME en *_retiree (modèle demandes_garde). Ne pas relancer migrate deploy tant que le dossier reste dans le dépôt.
