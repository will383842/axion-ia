-- Journal des déclarations d'appel (lot 1) : UNE migration, additive. Aucune donnée touchée, aucun écrivain, aucun interrupteur.
-- Aucune clé étrangère, aucune énumération Postgres, aucun CHECK : valeurs fermées en texte, listes tenues par le code.
-- Onze colonnes ajoutées à team_member_demandes : nullables, sans défaut. Deux index uniques PARTIELS (Prisma ne sait pas les déclarer) et un index unique ordinaire (demande_id, cle_envoi) contre le double envoi : deux NULL ne se heurtent pas.
CREATE TABLE IF NOT EXISTS "team_member_demande_appels" (
  "id" UUID NOT NULL, "demande_id" UUID NOT NULL, "apporteur_id" UUID, "auteur" VARCHAR(10) NOT NULL,
  "saisi_par" VARCHAR(64), "nature" VARCHAR(12) NOT NULL, "fait_at" TIMESTAMPTZ(3) NOT NULL,
  "declare_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "moyen" VARCHAR(20) NOT NULL,
  "personne_jointe" TEXT, "suite" VARCHAR(20), "motif_sans_suite" VARCHAR(20), "suite_at" TIMESTAMPTZ(3),
  "note" TEXT, "certification_version" VARCHAR(20), "remplace_id" UUID, "cle_envoi" UUID, "controle" VARCHAR(16) NOT NULL,
  "controle_at" TIMESTAMPTZ(3), "controle_par" VARCHAR(64), "controle_motif" TEXT,
  CONSTRAINT "team_member_demande_appels_pkey" PRIMARY KEY ("id"));
CREATE INDEX IF NOT EXISTS "team_member_demande_appels_demande_id_declare_at_idx" ON "team_member_demande_appels"("demande_id","declare_at");
CREATE INDEX IF NOT EXISTS "team_member_demande_appels_controle_declare_at_idx" ON "team_member_demande_appels"("controle","declare_at");
CREATE UNIQUE INDEX IF NOT EXISTS "team_member_demande_appels_demande_id_cle_envoi_key" ON "team_member_demande_appels"("demande_id","cle_envoi");
CREATE UNIQUE INDEX IF NOT EXISTS "team_member_demande_appels_remplace_une_fois" ON "team_member_demande_appels"("remplace_id") WHERE "remplace_id" IS NOT NULL;
ALTER TABLE "team_member_demandes" ADD COLUMN IF NOT EXISTS "appel_jusqu_at" TIMESTAMPTZ(3);
ALTER TABLE "team_member_demandes" ADD COLUMN IF NOT EXISTS "appel_prolongations" SMALLINT;
ALTER TABLE "team_member_demandes" ADD COLUMN IF NOT EXISTS "appel_contact_id" UUID;
ALTER TABLE "team_member_demandes" ADD COLUMN IF NOT EXISTS "appel_etat" VARCHAR(16);
ALTER TABLE "team_member_demandes" ADD COLUMN IF NOT EXISTS "c2_envoye_at" TIMESTAMPTZ(3);
ALTER TABLE "team_member_demandes" ADD COLUMN IF NOT EXISTS "campagne_exclue_at" TIMESTAMPTZ(3);
ALTER TABLE "team_member_demandes" ADD COLUMN IF NOT EXISTS "campagne_exclue_motif" VARCHAR(20);
ALTER TABLE "team_member_demandes" ADD COLUMN IF NOT EXISTS "campagne_exclue_par" VARCHAR(64);
ALTER TABLE "team_member_demandes" ADD COLUMN IF NOT EXISTS "siret_origine" VARCHAR(12);
ALTER TABLE "team_member_demandes" ADD COLUMN IF NOT EXISTS "c2_demande_at" TIMESTAMPTZ(3);
ALTER TABLE "team_member_demandes" ADD COLUMN IF NOT EXISTS "appel_pris_at" TIMESTAMPTZ(3);
CREATE INDEX IF NOT EXISTS "team_member_demandes_appel_etat_appel_jusqu_at_idx" ON "team_member_demandes"("appel_etat","appel_jusqu_at");
-- Une option ou un essai par ÉTABLISSEMENT (siret). Les lignes sans siret ne sont pas couvertes par cet index : c'est voulu.
CREATE UNIQUE INDEX IF NOT EXISTS "team_member_demandes_une_option_par_siret" ON "team_member_demandes"("siret") WHERE "appel_etat" IN ('option','essai');
CREATE INDEX IF NOT EXISTS "apporteur_affectations_forcees_demande_id_idx" ON "apporteur_affectations_forcees"("demande_id");
