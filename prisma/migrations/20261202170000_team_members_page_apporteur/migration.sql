-- Lot 39 PR 2 : page « Équipe » d'un apporteur. ADDITIVE : ADD COLUMN IF NOT EXISTS, nullable ou avec
-- défaut constant. Aucun DROP, RENAME, UPDATE ni DELETE ; aucune énumération. Rejouable.
ALTER TABLE "team_members" ADD COLUMN IF NOT EXISTS "page_clause_accord_at" TIMESTAMPTZ(3);
ALTER TABLE "team_members" ADD COLUMN IF NOT EXISTS "page_clause_accord_version" VARCHAR(64);
ALTER TABLE "team_members" ADD COLUMN IF NOT EXISTS "photo_etat" VARCHAR(20) NOT NULL DEFAULT 'aucune';
ALTER TABLE "team_members" ADD COLUMN IF NOT EXISTS "photo_validee_at" TIMESTAMPTZ(3);
ALTER TABLE "team_members" ADD COLUMN IF NOT EXISTS "photo_validee_par_admin_id" VARCHAR(64);
ALTER TABLE "team_members" ADD COLUMN IF NOT EXISTS "photo_refus_motif" VARCHAR(40);
ALTER TABLE "team_members" ADD COLUMN IF NOT EXISTS "afficher_ville" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "team_members" ADD COLUMN IF NOT EXISTS "photo_effacee_at" TIMESTAMPTZ(3);
ALTER TABLE "team_members" ADD COLUMN IF NOT EXISTS "effacement_prevu_at" TIMESTAMPTZ(3);
