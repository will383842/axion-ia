-- Fenêtre de rappel des demandes reçues par une page (fiche DEM-1b) : cinq colonnes nullables, deux index.
-- Purement additive : aucune donnée de contact, aucune clé étrangère, aucune reprise des lignes existantes.
ALTER TABLE "team_member_demandes" ADD COLUMN IF NOT EXISTS "fenetre_rappel_fin_at" TIMESTAMPTZ(3);
ALTER TABLE "team_member_demandes" ADD COLUMN IF NOT EXISTS "rappel_personne_at" TIMESTAMPTZ(3);
ALTER TABLE "team_member_demandes" ADD COLUMN IF NOT EXISTS "reprise_at" TIMESTAMPTZ(3);
ALTER TABLE "team_member_demandes" ADD COLUMN IF NOT EXISTS "reprise_motif" VARCHAR(20);
ALTER TABLE "team_member_demandes" ADD COLUMN IF NOT EXISTS "reprise_par" VARCHAR(64);
CREATE INDEX IF NOT EXISTS "team_member_demandes_fenetre_rappel_fin_at_idx" ON "team_member_demandes"("fenetre_rappel_fin_at");
CREATE INDEX IF NOT EXISTS "team_member_demandes_reprise_at_idx" ON "team_member_demandes"("reprise_at");
