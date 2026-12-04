-- Historique des connexions des apporteurs à leur espace (plan 2026-12-04, lot 7).
-- Purement additive : une table nouvelle et deux index. Sans clé étrangère (fenêtre app/worker),
-- sans énumération Postgres, aucune donnée existante touchée. IP jamais en clair (empreinte seulement).
CREATE TABLE IF NOT EXISTS "apporteur_connexions" (
    "id" UUID NOT NULL,
    "apporteur_id" UUID NOT NULL,
    "evenement" VARCHAR(30) NOT NULL,
    "debut_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fin_at" TIMESTAMPTZ(3),
    "nombre" INTEGER NOT NULL DEFAULT 1,
    "appareil" VARCHAR(20),
    "systeme" VARCHAR(30),
    "navigateur" VARCHAR(30),
    "automatique" BOOLEAN NOT NULL DEFAULT false,
    "pays" CHAR(2),
    "ville" VARCHAR(80),
    "ip_hash" VARCHAR(16),
    "version_lien" INTEGER,
    "allegee_at" TIMESTAMPTZ(3),

    CONSTRAINT "apporteur_connexions_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "apporteur_connexions_apporteur_id_debut_at_idx" ON "apporteur_connexions"("apporteur_id", "debut_at" DESC);

CREATE INDEX IF NOT EXISTS "apporteur_connexions_debut_at_idx" ON "apporteur_connexions"("debut_at");
