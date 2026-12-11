-- Appels de relance d'un candidat apporteur au dossier non signé (« À appeler », 2026-12-09).
-- Migration ADDITIVE : une table neuve, sans clé étrangère, aucune colonne existante touchée.
-- L'identifiant est posé par le client Prisma (@default(uuid())) : aucun DEFAULT en base, pour que
-- `prisma migrate diff` reste vide.
-- Compatible avec l'ANCIEN conteneur (web ou worker), qui ignore cette table.
CREATE TABLE IF NOT EXISTS "apporteur_appels" (
    "id"           UUID           NOT NULL,
    "apporteur_id" UUID           NOT NULL,
    "appele_at"    TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "joint"        BOOLEAN        NOT NULL,
    "notes"        TEXT,
    "decision"     VARCHAR(16)    NOT NULL,
    "revoir_le"    DATE,
    "lien_renvoye" BOOLEAN        NOT NULL DEFAULT false,
    "par_admin_id" VARCHAR(64),
    "par_nom"      VARCHAR(255),
    CONSTRAINT "apporteur_appels_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "apporteur_appels_decision_check" CHECK ("decision" IN ('va_signer', 'rappeler', 'clore')),
    CONSTRAINT "apporteur_appels_revoir_check" CHECK (("decision" = 'clore') = ("revoir_le" IS NULL))
);

CREATE INDEX IF NOT EXISTS "apporteur_appels_apporteur_id_appele_at_idx"
    ON "apporteur_appels" ("apporteur_id", "appele_at" DESC);
