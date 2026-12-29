-- Rollback de 20261231100000_apporteur_messages_mode_reponse.
-- Seulement sur décision du fondateur, après sauvegarde. ORDRE : le code d'abord, la base ensuite.
-- Rien n'est détruit : la colonne est mise de côté par un renommage.
-- ⚠️ Prisma garde la migration « appliquée » : remettre le code ensuite NE RECRÉE PAS la colonne.
--    AVANT de remettre le code, la renommer dans l'autre sens :
--      ALTER TABLE "apporteur_messages_recus" RENAME COLUMN "traite_mode_r1231" TO "traite_mode";
-- Rejouable : ne fait rien si la colonne est déjà mise de côté.
DO $$ BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = 'apporteur_messages_recus' AND column_name = 'traite_mode'
  ) THEN
    ALTER TABLE "apporteur_messages_recus" RENAME COLUMN "traite_mode" TO "traite_mode_r1231";
  END IF;
END $$;
