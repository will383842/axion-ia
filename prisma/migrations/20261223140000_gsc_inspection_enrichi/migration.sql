-- P-mesure-3 : résultats enrichis de l'inspection d'URL, chemin × jour × type.
-- Création seule : aucune table existante n'est touchée.
CREATE TABLE IF NOT EXISTS "gsc_inspection_enrichi" (
    "id" SERIAL NOT NULL,
    "chemin" VARCHAR(1000) NOT NULL,
    "jour" DATE NOT NULL,
    "type" VARCHAR(80) NOT NULL,
    "elements" INTEGER NOT NULL DEFAULT 0,
    "valides" INTEGER NOT NULL DEFAULT 0,
    "erreurs" INTEGER NOT NULL DEFAULT 0,
    "avertissements" INTEGER NOT NULL DEFAULT 0,
    "verdict" VARCHAR(40),
    "problemes" JSONB,
    "dernier_passage_robot" TIMESTAMPTZ(3),
    "cree_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gsc_inspection_enrichi_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "gsc_inspection_enrichi_chemin_jour_type_key" ON "gsc_inspection_enrichi"("chemin", "jour", "type");

CREATE INDEX IF NOT EXISTS "gsc_inspection_enrichi_type_jour_idx" ON "gsc_inspection_enrichi"("type", "jour");

CREATE INDEX IF NOT EXISTS "gsc_inspection_enrichi_jour_idx" ON "gsc_inspection_enrichi"("jour");
