-- P-mesure-2 : archive jour × type des apparences dans les résultats Google. Additive.
CREATE TABLE "gsc_apparence_jours" (
    "id" SERIAL NOT NULL,
    "jour" DATE NOT NULL,
    "type" VARCHAR(80) NOT NULL,
    "clics" INTEGER NOT NULL DEFAULT 0,
    "impressions" INTEGER NOT NULL DEFAULT 0,
    "ctr" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "position" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "provisoire" BOOLEAN NOT NULL DEFAULT false,
    "cree_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gsc_apparence_jours_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "gsc_apparence_jours_jour_type_key" ON "gsc_apparence_jours"("jour", "type");

CREATE INDEX "gsc_apparence_jours_type_jour_idx" ON "gsc_apparence_jours"("type", "jour");
