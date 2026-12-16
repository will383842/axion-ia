-- P-obs-3a : journal des déploiements. ADDITIF seulement (aucun DROP, aucun DELETE) ; idempotent.
-- Fenêtre app/worker : table nouvelle, lue et écrite par l'app seule, derrière deux interrupteurs éteints par défaut.
CREATE TABLE IF NOT EXISTS "seo_deploiements" (
    "id" TEXT NOT NULL,
    "cle" VARCHAR(64) NOT NULL,
    "sha" VARCHAR(64) NOT NULL,
    "succes" BOOLEAN NOT NULL,
    "cible" VARCHAR(40),
    "run_id" VARCHAR(40),
    "prs" JSONB,
    "branche" VARCHAR(200),
    "cree_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "seo_deploiements_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "seo_deploiements_cle_key" ON "seo_deploiements"("cle");
CREATE INDEX IF NOT EXISTS "seo_deploiements_cree_le_idx" ON "seo_deploiements"("cree_le");
CREATE INDEX IF NOT EXISTS "seo_deploiements_sha_idx" ON "seo_deploiements"("sha");
