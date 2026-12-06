-- Examen des pages des collaborateurs (M-RED4, fiche RED-4b) : deux tables neuves. Purement additive, aucune donnée.
-- Deux clés étrangères, écrites dans le CREATE TABLE : team_page_examens -> team_members, team_page_avis -> team_page_examens.

CREATE TABLE IF NOT EXISTS "team_page_examens" (
    "id" UUID NOT NULL,
    "member_id" UUID NOT NULL REFERENCES "team_members"("id") ON DELETE CASCADE,
    "declencheur" VARCHAR(24) NOT NULL,
    "demande_par" VARCHAR(64) NOT NULL,
    "etat" VARCHAR(20) NOT NULL,
    "verdict" VARCHAR(16),
    "cause" VARCHAR(16),
    "motif" VARCHAR(40),
    "tours" SMALLINT NOT NULL DEFAULT 0,
    "reprises" SMALLINT NOT NULL DEFAULT 0,
    "codes_gardes" JSONB,
    "raisons" JSONB,
    "precision_arbitre" VARCHAR(300),
    "empreinte_dossier" VARCHAR(64),
    "propositions" JSONB,
    "versions_consignes" VARCHAR(120),
    "cout_usd" DECIMAL(10,4) NOT NULL DEFAULT 0,
    "erreur" VARCHAR(200),
    "force_le" TIMESTAMPTZ(3),
    "force_par" VARCHAR(64),
    "force_motif" TEXT,
    "cree_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "commence_le" TIMESTAMPTZ(3),
    "termine_le" TIMESTAMPTZ(3),

    CONSTRAINT "team_page_examens_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "team_page_examens_etat_check" CHECK ("etat" IN ('en_attente', 'en_cours', 'termine', 'eteint')),
    CONSTRAINT "team_page_examens_verdict_check" CHECK ("verdict" IS NULL OR "verdict" IN ('prete', 'a_refaire', 'bloquee', 'non_rendu'))
);

CREATE INDEX IF NOT EXISTS "team_page_examens_member_id_cree_le_idx" ON "team_page_examens"("member_id", "cree_le");

CREATE INDEX IF NOT EXISTS "team_page_examens_etat_idx" ON "team_page_examens"("etat");

CREATE TABLE IF NOT EXISTS "team_page_avis" (
    "id" UUID NOT NULL,
    "examen_id" UUID NOT NULL REFERENCES "team_page_examens"("id") ON DELETE CASCADE,
    "agent" VARCHAR(16) NOT NULL,
    "tour" SMALLINT NOT NULL,
    "rendu" BOOLEAN NOT NULL,
    "motif" VARCHAR(40),
    "codes" JSONB,
    "notes" JSONB,
    "codes_inconnus" SMALLINT NOT NULL DEFAULT 0,
    "modele" VARCHAR(40),
    "jetons_entree" INTEGER NOT NULL DEFAULT 0,
    "jetons_sortie" INTEGER NOT NULL DEFAULT 0,
    "cout_usd" DECIMAL(10,4) NOT NULL DEFAULT 0,
    "cree_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "team_page_avis_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "team_page_avis_examen_id_tour_idx" ON "team_page_avis"("examen_id", "tour");
