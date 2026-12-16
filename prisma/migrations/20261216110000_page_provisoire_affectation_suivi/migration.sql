-- Socle « page provisoire + affectation + suivi » : UNE migration, additive et nullable, aucune donnée touchée.
-- (a) page provisoire : deux colonnes sur team_members + la table des accords (sans clé étrangère).
-- (b) affectation d'une demande de page : trois colonnes sur team_member_demandes.
-- (c) suivi des demandes par la personne : une table (sans clé étrangère).
-- Fenêtre app/worker : tout est nullable ou porte un défaut ; le worker ne lit aucune de ces colonnes.
ALTER TABLE "team_members" ADD COLUMN IF NOT EXISTS "provisoire_en_ligne_at" TIMESTAMPTZ(3);
ALTER TABLE "team_members" ADD COLUMN IF NOT EXISTS "provisoire_gabarit" VARCHAR(40);

CREATE TABLE IF NOT EXISTS "apporteur_page_provisoire_accords" (
    "id" UUID NOT NULL,
    "apporteur_id" UUID NOT NULL,
    "accord_at" TIMESTAMPTZ(3) NOT NULL,
    "version" VARCHAR(64) NOT NULL,
    "preuve" JSONB,
    "departement_code" VARCHAR(3) NOT NULL,
    "commune_insee" VARCHAR(5),
    "afficher_ville" BOOLEAN NOT NULL DEFAULT false,
    "retire_at" TIMESTAMPTZ(3),
    "cree_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "maj_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "apporteur_page_provisoire_accords_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "apporteur_page_provisoire_accords_apporteur_id_key" ON "apporteur_page_provisoire_accords"("apporteur_id");

ALTER TABLE "team_member_demandes" ADD COLUMN IF NOT EXISTS "affectation" VARCHAR(16);
ALTER TABLE "team_member_demandes" ADD COLUMN IF NOT EXISTS "affectation_at" TIMESTAMPTZ(3);
ALTER TABLE "team_member_demandes" ADD COLUMN IF NOT EXISTS "affectation_empreinte_email" VARCHAR(64);
CREATE INDEX IF NOT EXISTS "team_member_demandes_affectation_affectation_at_idx" ON "team_member_demandes"("affectation", "affectation_at");
CREATE INDEX IF NOT EXISTS "team_member_demandes_affectation_empreinte_email_idx" ON "team_member_demandes"("affectation_empreinte_email");

CREATE TABLE IF NOT EXISTS "team_member_suivis" (
    "id" UUID NOT NULL,
    "demande_id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "apporteur_id" UUID,
    "geste" VARCHAR(12) NOT NULL,
    "geste_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "choix" VARCHAR(40),
    "note" VARCHAR(280),
    "rappel_prevu_at" TIMESTAMPTZ(3),
    "siret" CHAR(14),
    "cree_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "team_member_suivis_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "team_member_suivis_geste_check" CHECK ("geste" IN ('joint', 'pas_joint', 'prevu'))
);
CREATE INDEX IF NOT EXISTS "team_member_suivis_demande_id_geste_at_idx" ON "team_member_suivis"("demande_id", "geste_at");
CREATE INDEX IF NOT EXISTS "team_member_suivis_member_id_geste_at_idx" ON "team_member_suivis"("member_id", "geste_at");
CREATE INDEX IF NOT EXISTS "team_member_suivis_rappel_prevu_at_idx" ON "team_member_suivis"("rappel_prevu_at");
CREATE INDEX IF NOT EXISTS "team_member_suivis_siret_idx" ON "team_member_suivis"("siret");
