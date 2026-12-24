-- K10 : redirections 301 validées à l'écran, lues par le proxy (SEO_REDIRECTIONS_ENABLED, éteint).
-- Création seule : aucune table existante n'est touchée. Jamais de suppression : `etat` passe à « annulee ».
CREATE TABLE IF NOT EXISTS "seo_redirections" (
    "id" TEXT NOT NULL,
    "source" VARCHAR(500) NOT NULL,
    "cible" VARCHAR(500) NOT NULL,
    "etat" VARCHAR(20) NOT NULL DEFAULT 'active',
    "motif" VARCHAR(300) NOT NULL,
    "auteur" VARCHAR(80) NOT NULL,
    "cree_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "annulee_le" TIMESTAMPTZ(3),
    "annulee_par" VARCHAR(80),

    CONSTRAINT "seo_redirections_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "seo_redirections_etat_check" CHECK ("etat" IN ('active', 'annulee')),
    CONSTRAINT "seo_redirections_interne_check" CHECK ("source" LIKE '/fr/%' AND "cible" LIKE '/fr/%' AND "source" <> "cible")
);

CREATE UNIQUE INDEX IF NOT EXISTS "seo_redirections_source_key" ON "seo_redirections"("source");

CREATE INDEX IF NOT EXISTS "seo_redirections_etat_cree_le_idx" ON "seo_redirections"("etat", "cree_le");

CREATE INDEX IF NOT EXISTS "seo_redirections_cible_idx" ON "seo_redirections"("cible");
