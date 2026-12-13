-- Circuit « photo de l'apporteur » (A0-01, PR 1) : historique des photos.
-- Ajout seul : aucun DROP, aucune table existante modifiée, fenêtre app/worker respectée.
-- Table NEUVE, sans clé étrangère déclarée, aucune colonne sur `team_members` (lue sans `select`).
-- Aucune donnée insérée. Pas d'index unique partiel « une seule publiée par fiche » (dérive Prisma) :
-- l'unicité est tenue par verrou côté application.
CREATE TABLE "team_member_photos" (
    "id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "apporteur_id" UUID,
    "etat" VARCHAR(20) NOT NULL DEFAULT 'en_examen',
    "origine" VARCHAR(12) NOT NULL DEFAULT 'espace',
    "jeton" VARCHAR(32),
    "original_path" VARCHAR(512),
    "format" VARCHAR(8),
    "largeur" INTEGER,
    "hauteur" INTEGER,
    "octets" INTEGER,
    "nettete" REAL,
    "empreinte" VARCHAR(64),
    "examen_verdict" VARCHAR(16),
    "examen_codes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "refus_motif" VARCHAR(40),
    "raison_non_publication" VARCHAR(20),
    "examen_modele" VARCHAR(64),
    "examen_version" VARCHAR(40),
    "examen_duree_ms" INTEGER,
    "examen_at" TIMESTAMPTZ(3),
    "publiee_at" TIMESTAMPTZ(3),
    "remplacee_at" TIMESTAMPTZ(3),
    "retiree_at" TIMESTAMPTZ(3),
    "retrait_origine" VARCHAR(12),
    "retiree_par" VARCHAR(64),
    "retrait_motif" VARCHAR(40),
    "cree_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "maj_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "team_member_photos_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "team_member_photos_etat_check" CHECK ("etat" IN ('en_examen','refusee','non_publiee','publiee','precedente','retiree')),
    CONSTRAINT "team_member_photos_origine_check" CHECK ("origine" IN ('espace','ma_page','reprise'))
);

CREATE UNIQUE INDEX "team_member_photos_jeton_key" ON "team_member_photos"("jeton");
CREATE INDEX "team_member_photos_member_id_cree_at_idx" ON "team_member_photos"("member_id", "cree_at");
CREATE INDEX "team_member_photos_apporteur_id_cree_at_idx" ON "team_member_photos"("apporteur_id", "cree_at");
CREATE INDEX "team_member_photos_etat_cree_at_idx" ON "team_member_photos"("etat", "cree_at");
