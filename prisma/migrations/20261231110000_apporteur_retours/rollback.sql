-- Retour arrière : la table est mise de côté (renommée, avec sa clé et ses index), rien n'est supprimé.
-- Seulement sur décision du fondateur, après sauvegarde. ORDRE : le code d'abord, la base ensuite.
-- Les noms d'index sont renommés pour qu'une nouvelle exécution de la migration les recrée.
-- ⚠️ Prisma garde la migration « appliquée » : remettre le code ensuite NE RECRÉE PAS la table.
--    AVANT de remettre le code, renommer la table, sa clé et ses index dans l'autre sens.
BEGIN;
ALTER TABLE IF EXISTS "apporteur_retours" RENAME TO "apporteur_retours_mise_de_cote_20261231";
ALTER INDEX IF EXISTS "apporteur_retours_pkey" RENAME TO "apporteur_retours_mdc_20261231_pkey";
ALTER INDEX IF EXISTS "apporteur_retours_message_recu_id_key" RENAME TO "apporteur_retours_mdc_20261231_message_key";
ALTER INDEX IF EXISTS "apporteur_retours_apporteur_id_cree_at_idx" RENAME TO "apporteur_retours_mdc_20261231_apporteur_idx";
ALTER INDEX IF EXISTS "apporteur_retours_statut_cree_at_idx" RENAME TO "apporteur_retours_mdc_20261231_statut_idx";
COMMIT;
