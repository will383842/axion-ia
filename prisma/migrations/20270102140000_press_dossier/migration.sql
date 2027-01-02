-- REFONTE-584 : type « Dossier de presse ». Purement additif : une valeur d'énumération et trois colonnes
-- facultatives. Aucune ligne modifiée ; l'ancienne version du code ignore les colonnes.
-- La valeur ajoutée n'est pas utilisée dans cette migration (sinon PostgreSQL refuserait la transaction).
ALTER TYPE "PressMediaKind" ADD VALUE IF NOT EXISTS 'press_dossier';

ALTER TABLE "press_media_assets"
  ADD COLUMN IF NOT EXISTS "page_count" INTEGER,
  ADD COLUMN IF NOT EXISTS "cover_storage_path" VARCHAR(500),
  ADD COLUMN IF NOT EXISTS "cover_format" VARCHAR(20);
