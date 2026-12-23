-- Cartes de visite des apporteurs : code court et aléatoire du QR (`/c/<code>`).
-- ADDITIVE : une table nouvelle et un index unique, sans clé étrangère, sans énumération, sans donnée.
CREATE TABLE IF NOT EXISTS "apporteur_carte_codes" (
  "code" VARCHAR(16) NOT NULL,
  "apporteur_id" UUID NOT NULL,
  "cree_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "apporteur_carte_codes_pkey" PRIMARY KEY ("code")
);
CREATE UNIQUE INDEX IF NOT EXISTS "apporteur_carte_codes_apporteur_id_key" ON "apporteur_carte_codes"("apporteur_id");
