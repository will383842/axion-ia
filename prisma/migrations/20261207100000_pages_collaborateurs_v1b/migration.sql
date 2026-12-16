-- Pages des collaborateurs, palier V1b (M1b) : cinq tables neuves et une colonne nullable.
-- Purement additive, aucune donnée, aucune clé étrangère (fenêtre app/worker).

CREATE TABLE IF NOT EXISTS "team_page_invitations" (
    "id" UUID NOT NULL,
    "apporteur_id" UUID NOT NULL,
    "rang" SMALLINT NOT NULL,
    "variante" VARCHAR(12) NOT NULL,
    "source" VARCHAR(10) NOT NULL,
    "job_id" VARCHAR(120) NOT NULL,
    "resultat" VARCHAR(20) NOT NULL,
    "enfilee_at" TIMESTAMPTZ(3) NOT NULL,
    "par_id" VARCHAR(64) NOT NULL,

    CONSTRAINT "team_page_invitations_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "team_page_invitations_job_id_key" ON "team_page_invitations"("job_id");
CREATE INDEX IF NOT EXISTS "team_page_invitations_apporteur_id_rang_idx" ON "team_page_invitations"("apporteur_id", "rang");

CREATE TABLE IF NOT EXISTS "team_member_demandes" (
    "id" UUID NOT NULL,
    "submission_id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "apporteur_id" UUID,
    "siret" CHAR(14),
    "siren" CHAR(9),
    "rappel_souhaite" BOOLEAN NOT NULL DEFAULT false,
    "informe" VARCHAR(40) NOT NULL,
    "transmise_at" TIMESTAMPTZ(3),
    "avenant_page_id" UUID,
    "fenetre_fin_at" TIMESTAMPTZ(3),
    "fenetre_retiree_at" TIMESTAMPTZ(3),
    "fenetre_retiree_motif" TEXT,
    "rappel_axion_at" TIMESTAMPTZ(3),
    "rappel_axion_par" VARCHAR(64),
    "rappel_axion_issue" VARCHAR(20),
    "relance1_at" TIMESTAMPTZ(3),
    "relance2_at" TIMESTAMPTZ(3),
    "relances_arretees_at" TIMESTAMPTZ(3),
    "relances_motif" VARCHAR(30),
    "calendly_event_id" TEXT,
    "presentation_id" UUID,
    "declaree_at" TIMESTAMPTZ(3),
    "issue" VARCHAR(20) NOT NULL DEFAULT 'en_cours',
    "issue_at" TIMESTAMPTZ(3),
    "cree_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "maj_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "team_member_demandes_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "team_member_demandes_submission_id_key" ON "team_member_demandes"("submission_id");
CREATE INDEX IF NOT EXISTS "team_member_demandes_member_id_cree_at_idx" ON "team_member_demandes"("member_id", "cree_at");
CREATE INDEX IF NOT EXISTS "team_member_demandes_siren_idx" ON "team_member_demandes"("siren");
CREATE INDEX IF NOT EXISTS "team_member_demandes_apporteur_id_idx" ON "team_member_demandes"("apporteur_id");
CREATE INDEX IF NOT EXISTS "team_member_demandes_rappel_axion_at_idx" ON "team_member_demandes"("rappel_axion_at");
CREATE INDEX IF NOT EXISTS "team_member_demandes_presentation_id_idx" ON "team_member_demandes"("presentation_id");
CREATE INDEX IF NOT EXISTS "team_member_demandes_calendly_event_id_idx" ON "team_member_demandes"("calendly_event_id");

CREATE TABLE IF NOT EXISTS "team_member_reglages" (
    "member_id" UUID NOT NULL,
    "information" VARCHAR(10) NOT NULL DEFAULT 'active',
    "motif" VARCHAR(30),
    "depuis_at" TIMESTAMPTZ(3) NOT NULL,
    "par_id" VARCHAR(64) NOT NULL,
    "maj_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "team_member_reglages_pkey" PRIMARY KEY ("member_id")
);

CREATE TABLE IF NOT EXISTS "apporteur_affectations_forcees" (
    "id" UUID NOT NULL,
    "apporteur_id" UUID NOT NULL,
    "siren" CHAR(9) NOT NULL,
    "siret" CHAR(14),
    "presentation_id" UUID NOT NULL,
    "demande_id" UUID,
    "motif" TEXT NOT NULL,
    "par_id" VARCHAR(64) NOT NULL,
    "autre_occupant" BOOLEAN NOT NULL DEFAULT false,
    "autre_occupant_confirme_at" TIMESTAMPTZ(3),
    "cree_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "apporteur_affectations_forcees_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "apporteur_affectations_forcees_presentation_id_key" ON "apporteur_affectations_forcees"("presentation_id");
CREATE INDEX IF NOT EXISTS "apporteur_affectations_forcees_apporteur_id_idx" ON "apporteur_affectations_forcees"("apporteur_id");
CREATE INDEX IF NOT EXISTS "apporteur_affectations_forcees_siren_idx" ON "apporteur_affectations_forcees"("siren");

CREATE TABLE IF NOT EXISTS "team_page_avenants" (
    "id" UUID NOT NULL,
    "apporteur_id" UUID NOT NULL,
    "version" VARCHAR(40) NOT NULL,
    "texte" TEXT NOT NULL,
    "texte_sha256" CHAR(64) NOT NULL,
    "statut" VARCHAR(16) NOT NULL DEFAULT 'propose',
    "propose_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "accepte_at" TIMESTAMPTZ(3),
    "decline_at" TIMESTAMPTZ(3),
    "retire_at" TIMESTAMPTZ(3),
    "preuve" JSONB,
    "pdf_cle" TEXT,
    "cree_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "maj_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "team_page_avenants_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "team_page_avenants_statut_check" CHECK ("statut" IN ('propose', 'accepte', 'decline', 'retire'))
);

CREATE INDEX IF NOT EXISTS "team_page_avenants_apporteur_id_idx" ON "team_page_avenants"("apporteur_id");

-- Une seule ligne active par apporteur.
CREATE UNIQUE INDEX IF NOT EXISTS "team_page_avenants_un_actif_uniq" ON "team_page_avenants"("apporteur_id") WHERE "statut" IN ('propose', 'accepte');

-- Seule colonne de V1b sur une table existante : nullable, sans défaut.
ALTER TABLE "calendly_events" ADD COLUMN IF NOT EXISTS "utm_term" VARCHAR(100);
