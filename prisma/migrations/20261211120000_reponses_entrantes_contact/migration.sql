-- Lot L5a : colonnes pour les réponses reçues des contacts. Ajout seul, rétrocompatible :
-- aucun DROP, aucun renommage, aucune énumération, aucune donnée écrite, aucune clé étrangère.
-- Toutes les colonnes sont nullables, sans défaut : aucun code ne les lit ni ne les écrit avant le lot L5b.
ALTER TABLE "submission_inbound_replies"
  ADD COLUMN IF NOT EXISTS "corps_chiffre" TEXT,
  ADD COLUMN IF NOT EXISTS "origine" VARCHAR(12),
  ADD COLUMN IF NOT EXISTS "rattachement" VARCHAR(12),
  ADD COLUMN IF NOT EXISTS "reponse_a_id" TEXT,
  ADD COLUMN IF NOT EXISTS "in_reply_to" VARCHAR(500),
  ADD COLUMN IF NOT EXISTS "pieces_jointes" INTEGER,
  ADD COLUMN IF NOT EXISTS "notifie_le" TIMESTAMPTZ(3);
