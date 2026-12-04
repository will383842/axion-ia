-- Plan 39 : neutraliser au lieu de supprimer. ADDITIVE : 4 colonnes nullables, aucune ligne touchée.
-- Aucun code ne les lit ni ne les écrit avant 39-2/39-3/39-4. schema.prisma volontairement inchangé ici.
ALTER TABLE "email_outbox"              ADD COLUMN IF NOT EXISTS "efface_le" TIMESTAMPTZ(3);
ALTER TABLE "client_contact_adresses"   ADD COLUMN IF NOT EXISTS "efface_le" TIMESTAMPTZ(3);
ALTER TABLE "apporteurs_reseau"         ADD COLUMN IF NOT EXISTS "efface_le" TIMESTAMPTZ(3);
ALTER TABLE "apporteur_reseau_retrait"  ADD COLUMN IF NOT EXISTS "remis_le"  TIMESTAMPTZ(3);
ALTER TABLE "apporteur_reseau_retrait"  ADD COLUMN IF NOT EXISTS "remis_par" VARCHAR(64);
