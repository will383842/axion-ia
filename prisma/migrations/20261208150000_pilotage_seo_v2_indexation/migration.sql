-- Pilotage SEO V2 (plan K, M1) : inventaire des adresses connues de Google, motifs d'exclusion par jour,
-- journal des imports de fichiers, empreintes de pages. QUATRE tables NOUVELLES, sans clé étrangère,
-- sans énumération Postgres. Ajout seul et rejouable (IF NOT EXISTS) : aucun UPDATE, DELETE, DROP,
-- INSERT ni ALTER. Adresses publiques du site uniquement ; aucune donnée sur une personne.

CREATE TABLE IF NOT EXISTS "seo_urls_connues" (
    "id" TEXT NOT NULL,
    "adresse" VARCHAR(1000) NOT NULL,
    "chemin" VARCHAR(1000) NOT NULL,
    "famille" VARCHAR(40) NOT NULL DEFAULT 'a_classer',
    "etat_attendu" VARCHAR(30) NOT NULL DEFAULT 'a_classer',
    "site_route_id" TEXT,
    "vu_site_route_le" DATE,
    "vu_plan_le" DATE,
    "vu_gsc_perf_le" DATE,
    "vu_csv_le" DATE,
    "vu_googlebot_le" DATE,
    "dernier_motif" VARCHAR(200),
    "dernier_code" VARCHAR(60),
    "dernier_verdict" VARCHAR(40),
    "inspecte_le" TIMESTAMPTZ(3),
    "code_precedent" VARCHAR(60),
    "code_change_le" TIMESTAMPTZ(3),
    "motif_csv" VARCHAR(200),
    "csv_le" DATE,
    "statut_http" INTEGER,
    "statut_vu_le" TIMESTAMPTZ(3),
    "cree_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "mis_a_jour_le" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "seo_urls_connues_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "seo_motifs_jour" (
    "id" SERIAL NOT NULL,
    "date" DATE NOT NULL,
    "source" VARCHAR(20) NOT NULL,
    "motif" VARCHAR(120) NOT NULL,
    "famille" VARCHAR(40) NOT NULL DEFAULT '',
    "nombre" INTEGER NOT NULL DEFAULT 0,
    "cree_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "seo_motifs_jour_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "seo_imports_gsc" (
    "id" TEXT NOT NULL,
    "type" VARCHAR(40) NOT NULL,
    "motif" VARCHAR(200),
    "empreinte" VARCHAR(64) NOT NULL,
    "nb_lignes" INTEGER NOT NULL DEFAULT 0,
    "nb_refusees" INTEGER NOT NULL DEFAULT 0,
    "statut" VARCHAR(20) NOT NULL,
    "detail" JSONB,
    "importe_par" VARCHAR(80),
    "importe_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "seo_imports_gsc_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "seo_pages_empreintes" (
    "id" TEXT NOT NULL,
    "chemin" VARCHAR(1000) NOT NULL,
    "sous_plan" VARCHAR(200),
    "empreinte" VARCHAR(64) NOT NULL,
    "empreinte_candidate" VARCHAR(64),
    "candidate_le" TIMESTAMPTZ(3),
    "modifiee_le" TIMESTAMPTZ(3) NOT NULL,
    "origine_date" VARCHAR(20) NOT NULL DEFAULT 'amorcage',
    "verifiee_le" DATE NOT NULL,
    "bing_empreinte_soumise" VARCHAR(64),
    "bing_soumis_le" TIMESTAMPTZ(3),
    "cree_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "seo_pages_empreintes_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "seo_urls_connues_adresse_key" ON "seo_urls_connues"("adresse");
CREATE INDEX IF NOT EXISTS "seo_urls_connues_chemin_idx" ON "seo_urls_connues"("chemin");
CREATE INDEX IF NOT EXISTS "seo_urls_connues_etat_code_idx" ON "seo_urls_connues"("etat_attendu", "dernier_code");
CREATE INDEX IF NOT EXISTS "seo_urls_connues_famille_idx" ON "seo_urls_connues"("famille");
CREATE INDEX IF NOT EXISTS "seo_urls_connues_inspecte_le_idx" ON "seo_urls_connues"("inspecte_le");

CREATE UNIQUE INDEX IF NOT EXISTS "seo_motifs_jour_cle_key" ON "seo_motifs_jour"("date", "source", "motif", "famille");
CREATE INDEX IF NOT EXISTS "seo_motifs_jour_motif_date_idx" ON "seo_motifs_jour"("motif", "date");

CREATE UNIQUE INDEX IF NOT EXISTS "seo_imports_gsc_empreinte_key" ON "seo_imports_gsc"("empreinte");
CREATE INDEX IF NOT EXISTS "seo_imports_gsc_type_importe_le_idx" ON "seo_imports_gsc"("type", "importe_le");

CREATE UNIQUE INDEX IF NOT EXISTS "seo_pages_empreintes_chemin_key" ON "seo_pages_empreintes"("chemin");
CREATE INDEX IF NOT EXISTS "seo_pages_empreintes_modifiee_le_idx" ON "seo_pages_empreintes"("modifiee_le");
