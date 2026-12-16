-- Retour arrière PRUDENT : rien n'est supprimé, les tables sont mises de côté et les colonnes gardées.
-- Corriger vers l'avant de préférence. Les colonnes nullables ne gênent ni l'ancien ni le nouveau code.
BEGIN;
ALTER TABLE IF EXISTS "apporteur_page_provisoire_accords" RENAME TO "apporteur_page_provisoire_accords_retiree";
ALTER TABLE IF EXISTS "team_member_suivis" RENAME TO "team_member_suivis_retiree";
COMMIT;
