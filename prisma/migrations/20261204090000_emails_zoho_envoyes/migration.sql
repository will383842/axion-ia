-- E-mails écrits à la main dans Zoho Mail, relevés dans le dossier « Envoyés » (2026-12).
-- Migration ADDITIVE : une table neuve, aucune colonne existante touchée.
-- Compatible avec l'ANCIEN conteneur (web ou worker), qui ignore cette table.
CREATE TABLE "emails_zoho_envoyes" (
    "id"                  UUID         NOT NULL DEFAULT gen_random_uuid(),
    "zoho_message_id"     VARCHAR(64)  NOT NULL,
    "zoho_folder_id"      VARCHAR(64),
    "zoho_account_id"     VARCHAR(64),
    "destinataire_hash"   VARCHAR(64)  NOT NULL,
    "champ"               VARCHAR(4)   NOT NULL DEFAULT 'to',
    "expediteur"          VARCHAR(320) NOT NULL,
    "envoye_le"           TIMESTAMPTZ(3) NOT NULL,
    "objet"               VARCHAR(500) NOT NULL,
    "extrait_chiffre"     TEXT,
    "internet_message_id" VARCHAR(500),
    "efface_le"           TIMESTAMPTZ(3),
    "cree_le"             TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "emails_zoho_envoyes_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "emails_zoho_envoyes_champ_check" CHECK ("champ" IN ('to', 'cc')),
    CONSTRAINT "emails_zoho_envoyes_hash_check" CHECK ("destinataire_hash" ~ '^[0-9a-f]{64}$')
);

CREATE UNIQUE INDEX "emails_zoho_envoyes_message_destinataire_key"
    ON "emails_zoho_envoyes" ("zoho_message_id", "destinataire_hash");

CREATE INDEX "emails_zoho_envoyes_destinataire_idx"
    ON "emails_zoho_envoyes" ("destinataire_hash", "envoye_le" DESC);
