-- P-mesure-7 : séries datées du pilotage SEO et cumul mensuel.
-- Création seule : aucune table existante n'est touchée. Rejouable.
CREATE TABLE IF NOT EXISTS "seo_series_jour" (
    "id" SERIAL NOT NULL,
    "cle" VARCHAR(60) NOT NULL,
    "jour" DATE NOT NULL,
    "valeur" JSONB NOT NULL,
    "cree_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "seo_series_jour_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "seo_series_jour_cle_jour_key" ON "seo_series_jour"("cle", "jour");

CREATE TABLE IF NOT EXISTS "seo_series_mois" (
    "id" SERIAL NOT NULL,
    "cle" VARCHAR(80) NOT NULL,
    "mois" DATE NOT NULL,
    "valeur" JSONB NOT NULL,
    "nb_lignes" INTEGER NOT NULL,
    "calcule_le" TIMESTAMPTZ(3) NOT NULL,
    "purge_le" TIMESTAMPTZ(3),

    CONSTRAINT "seo_series_mois_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "seo_series_mois_cle_mois_key" ON "seo_series_mois"("cle", "mois");
