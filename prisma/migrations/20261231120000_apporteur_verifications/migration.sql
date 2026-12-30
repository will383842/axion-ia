-- Vérifications d'entreprise faites par les apporteurs (contrat, article 3.5), éteint.
-- Additive : une table neuve, sans clé étrangère ni énumération. Aucune donnée existante touchée.
CREATE TABLE IF NOT EXISTS "apporteur_verifications" (
  "id" UUID NOT NULL,
  "apporteur_id" UUID NOT NULL,
  "origine" VARCHAR(10) NOT NULL,
  "siren" VARCHAR(9),
  "siret" VARCHAR(14),
  "reponse" VARCHAR(20) NOT NULL,
  "verifiee_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "effacee_at" TIMESTAMPTZ(3),
  CONSTRAINT "apporteur_verifications_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "apporteur_verifications_origine_check" CHECK ("origine" IN ('verifier', 'trouver')),
  CONSTRAINT "apporteur_verifications_reponse_check" CHECK ("reponse" IN ('disponible', 'non_disponible', 'deja_a_vous')),
  CONSTRAINT "apporteur_verifications_numeros_check" CHECK ("effacee_at" IS NOT NULL OR ("siren" IS NOT NULL AND "siret" IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS "apporteur_verifications_apporteur_id_verifiee_at_idx"
  ON "apporteur_verifications"("apporteur_id", "verifiee_at" DESC);
CREATE INDEX IF NOT EXISTS "apporteur_verifications_siren_verifiee_at_idx"
  ON "apporteur_verifications"("siren", "verifiee_at" DESC);
