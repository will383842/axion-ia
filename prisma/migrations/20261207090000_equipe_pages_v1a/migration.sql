-- Pages des collaborateurs, palier V1a (M1a) : six tables neuves. Purement additive, aucune donnée.
-- Deux clés étrangères seulement (textes, améliorations) vers team_members, dans le CREATE TABLE.

CREATE TABLE IF NOT EXISTS "team_page_brouillons" (
    "id" UUID NOT NULL,
    "apporteur_id" UUID NOT NULL,
    "questionnaire_version" VARCHAR(8) NOT NULL,
    "reponses" JSONB NOT NULL,
    "afficher_ville" BOOLEAN NOT NULL DEFAULT false,
    "photo_chemin" VARCHAR(120),
    "photo_avertissement" VARCHAR(20),
    "cree_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "maj_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "team_page_brouillons_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "team_page_brouillons_apporteur_id_key" ON "team_page_brouillons"("apporteur_id");

CREATE TABLE IF NOT EXISTS "team_page_refus" (
    "apporteur_id" UUID NOT NULL,
    "refuse_at" TIMESTAMPTZ(3) NOT NULL,
    "annule_at" TIMESTAMPTZ(3),
    "source" VARCHAR(12) NOT NULL,
    "maj_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "team_page_refus_pkey" PRIMARY KEY ("apporteur_id")
);

CREATE TABLE IF NOT EXISTS "team_member_redirections" (
    "id" UUID NOT NULL,
    "empreinte" VARCHAR(64) NOT NULL,
    "motif" VARCHAR(20) NOT NULL,
    "cree_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "team_member_redirections_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "team_member_redirections_empreinte_key" ON "team_member_redirections"("empreinte");

CREATE TABLE IF NOT EXISTS "team_member_textes" (
    "id" UUID NOT NULL,
    "member_id" UUID NOT NULL REFERENCES "team_members"("id") ON DELETE CASCADE,
    "section" VARCHAR(40) NOT NULL,
    "version" VARCHAR(12) NOT NULL,
    "statut" VARCHAR(12) NOT NULL,
    "texte" TEXT NOT NULL,
    "auteur" VARCHAR(64) NOT NULL,
    "amelioration_id" UUID,
    "empreinte" VARCHAR(64) NOT NULL,
    "change_le_fond" BOOLEAN NOT NULL DEFAULT false,
    "cree_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "team_member_textes_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "team_member_textes_version_check" CHECK ("version" IN ('origine', 'personne', 'amelioree', 'will')),
    CONSTRAINT "team_member_textes_statut_check" CHECK ("statut" IN ('en_vigueur', 'proposition', 'ecartee'))
);

CREATE INDEX IF NOT EXISTS "team_member_textes_member_id_section_cree_le_idx" ON "team_member_textes"("member_id", "section", "cree_le");

CREATE INDEX IF NOT EXISTS "team_member_textes_member_id_statut_idx" ON "team_member_textes"("member_id", "statut");

CREATE TABLE IF NOT EXISTS "team_page_ameliorations" (
    "id" UUID NOT NULL,
    "member_id" UUID NOT NULL REFERENCES "team_members"("id") ON DELETE CASCADE,
    "nature" VARCHAR(16) NOT NULL,
    "etat" VARCHAR(20) NOT NULL,
    "origine_demande" VARCHAR(32) NOT NULL,
    "demandee_par" VARCHAR(64) NOT NULL,
    "modele_redaction" VARCHAR(40),
    "modele_controle" VARCHAR(40),
    "version_consigne" VARCHAR(40),
    "jetons_entree" INTEGER NOT NULL DEFAULT 0,
    "jetons_sortie" INTEGER NOT NULL DEFAULT 0,
    "cout_usd" DECIMAL(10,4) NOT NULL DEFAULT 0,
    "constats" JSONB,
    "similarite_max" DECIMAL(4,3),
    "similarite_voisin_id" UUID,
    "motif" VARCHAR(40),
    "erreur" VARCHAR(200),
    "cree_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "commence_le" TIMESTAMPTZ(3),
    "termine_le" TIMESTAMPTZ(3),

    CONSTRAINT "team_page_ameliorations_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "team_page_ameliorations_nature_check" CHECK ("nature" IN ('amelioration', 'similarite')),
    CONSTRAINT "team_page_ameliorations_etat_check" CHECK ("etat" IN ('en_attente', 'en_cours', 'terminee', 'terminee_partielle', 'repli', 'eteinte'))
);

CREATE INDEX IF NOT EXISTS "team_page_ameliorations_member_id_cree_le_idx" ON "team_page_ameliorations"("member_id", "cree_le");

CREATE INDEX IF NOT EXISTS "team_page_ameliorations_etat_idx" ON "team_page_ameliorations"("etat");

CREATE INDEX IF NOT EXISTS "team_page_ameliorations_nature_member_id_cree_le_idx" ON "team_page_ameliorations"("nature", "member_id", "cree_le");

CREATE TABLE IF NOT EXISTS "team_page_controles" (
    "id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "publie_le" TIMESTAMPTZ(3) NOT NULL,
    "essai" INTEGER NOT NULL,
    "controle_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "statut_http" INTEGER,
    "robots_lu" VARCHAR(60),
    "robots_ok" BOOLEAN NOT NULL,
    "canonique_ok" BOOLEAN NOT NULL,
    "plan_du_site_ok" BOOLEAN NOT NULL,
    "attendu_indexable" BOOLEAN NOT NULL,
    "resultat" VARCHAR(20) NOT NULL,
    "alerte_envoyee_le" TIMESTAMPTZ(3),

    CONSTRAINT "team_page_controles_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "team_page_controles_resultat_check" CHECK ("resultat" IN ('ok', 'echec', 'indisponible'))
);

CREATE INDEX IF NOT EXISTS "team_page_controles_member_id_publie_le_idx" ON "team_page_controles"("member_id", "publie_le");
