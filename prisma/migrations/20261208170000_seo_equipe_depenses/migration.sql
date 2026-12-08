-- Pilotage SEO V2 (plan L, PR L6, V4-1) : réservation des dépenses de l'équipe d'agents SEO.
-- UNE table NOUVELLE, sans clé étrangère, sans énumération Postgres (codes en texte : mode
-- routine|secours|essai ; compte A|B|C|forfait ; etat reservee|soldee). Ajout seul et rejouable
-- (IF NOT EXISTS) : aucun UPDATE, DELETE, DROP, INSERT ni ALTER. Montants, jetons et identifiants
-- de run GitHub uniquement ; aucune donnée sur une personne. Colonnes à défaut ou nullables : l'app
-- et le worker peuvent tourner deux versions différentes pendant la mise en ligne.

CREATE TABLE IF NOT EXISTS "seo_equipe_depenses" (
    "id" TEXT NOT NULL,
    "cle_idem" VARCHAR(120) NOT NULL,
    "semaine" VARCHAR(8) NOT NULL,
    "mode" VARCHAR(20) NOT NULL,
    "compte" VARCHAR(10) NOT NULL,
    "etat" VARCHAR(20) NOT NULL DEFAULT 'reservee',
    "reserve_usd" DECIMAL(10,4) NOT NULL,
    "cout_usd" DECIMAL(10,4),
    "cout_declare_usd" DECIMAL(10,4),
    "cout_recalcule_usd" DECIMAL(10,4),
    "jetons_entree" BIGINT NOT NULL DEFAULT 0,
    "jetons_sortie" BIGINT NOT NULL DEFAULT 0,
    "jetons_cache_ecriture" BIGINT NOT NULL DEFAULT 0,
    "jetons_cache_lecture" BIGINT NOT NULL DEFAULT 0,
    "par_modele" JSONB,
    "depassement" BOOLEAN NOT NULL DEFAULT false,
    "alerte" VARCHAR(40),
    "run_id" VARCHAR(40),
    "reserve_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "solde_le" TIMESTAMPTZ(3),

    CONSTRAINT "seo_equipe_depenses_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "seo_equipe_depenses_cle_idem_key" ON "seo_equipe_depenses"("cle_idem");

CREATE INDEX IF NOT EXISTS "seo_equipe_depenses_reserve_le_idx" ON "seo_equipe_depenses"("reserve_le");

CREATE INDEX IF NOT EXISTS "seo_equipe_depenses_semaine_compte_idx" ON "seo_equipe_depenses"("semaine", "compte");
