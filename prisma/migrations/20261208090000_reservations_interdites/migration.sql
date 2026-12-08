-- Adresses interdites de réservation. Additive : une table, deux index, deux clés étrangères.
CREATE TABLE IF NOT EXISTS "reservations_interdites" (
    "id" UUID NOT NULL,
    "email_hash" VARCHAR(64) NOT NULL,
    "email_chiffre" TEXT,
    "motif" VARCHAR(500) NOT NULL,
    "cree_par" UUID,
    "cree_le" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "leve_le" TIMESTAMP(3),
    "leve_par" UUID,
    "motif_levee" VARCHAR(500),
    CONSTRAINT "reservations_interdites_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "reservations_interdites_cree_par_fkey" FOREIGN KEY ("cree_par") REFERENCES "admin_users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "reservations_interdites_leve_par_fkey" FOREIGN KEY ("leve_par") REFERENCES "admin_users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "reservations_interdites_email_hash_idx" ON "reservations_interdites"("email_hash");
-- Index unique PARTIEL (hors schema.prisma, comme ailleurs) : une seule interdiction active par adresse.
CREATE UNIQUE INDEX IF NOT EXISTS "reservations_interdites_une_active_par_adresse" ON "reservations_interdites"("email_hash") WHERE "leve_le" IS NULL;
