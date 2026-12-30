-- Retour arrière : la table est mise de côté (renommée, avec sa clé et ses index), rien n'est supprimé.
-- Seulement sur décision du fondateur, après sauvegarde. ORDRE : le code d'abord, la base ensuite.
-- Les noms d'index sont renommés pour qu'une nouvelle exécution de la migration les recrée.
-- Rejouable : sans la table, rien ne se passe. Une table déjà mise de côté : erreur franche, rien n'est changé.
-- ⚠️ Prisma garde la migration « appliquée » : remettre le code ensuite NE RECRÉE PAS la table.
--    AVANT de remettre le code, renommer la table, sa clé et ses index dans l'autre sens.
BEGIN;
ALTER TABLE IF EXISTS "apporteur_verifications" RENAME TO "apporteur_verifications_mise_de_cote_20261231";
ALTER INDEX IF EXISTS "apporteur_verifications_pkey" RENAME TO "apporteur_verifications_mdc_20261231_pkey";
ALTER INDEX IF EXISTS "apporteur_verifications_apporteur_id_verifiee_at_idx" RENAME TO "apporteur_verifications_mdc_20261231_apporteur_idx";
ALTER INDEX IF EXISTS "apporteur_verifications_siren_verifiee_at_idx" RENAME TO "apporteur_verifications_mdc_20261231_siren_idx";
COMMIT;
