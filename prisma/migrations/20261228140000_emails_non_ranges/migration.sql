-- E-mails reçus « non rangés » (lot du 28/12/2026, PR 1) : messages de la boîte Zoho absents des quatre
-- tables de réponses. Migration ADDITIVE : une table neuve, vide ; aucune table existante n'est touchée.
-- Compatible avec l'ANCIEN conteneur (site ou worker), qui ignore cette table. Rien n'y écrit encore.
--
-- Aucune clé étrangère : un message n'est rattaché à aucune fiche. Le corps n'est jamais gardé.
-- Les quatre colonnes de texte sont chiffrées par l'application ; la base refuse une valeur en clair.
-- Valeurs de `dossier`, `categorie` et `situation` : `src/features/emails-non-ranges/valeurs.ts` (comparées
-- par un test). `dpo-handicap` n'admet ni objet ni extrait, même chiffrés.
--
-- Échec (P3009) : `prisma migrate resolve --rolled-back 20261228140000_emails_non_ranges`, puis
-- `prisma migrate deploy`. Retour arrière : `rollback.sql` (refuse si la table contient une ligne).
CREATE TABLE "emails_non_ranges" (
    "id"                  UUID           NOT NULL DEFAULT gen_random_uuid(),
    "zoho_message_id"     VARCHAR(64)    NOT NULL,
    "zoho_folder_id"      VARCHAR(64),
    "internet_message_id" VARCHAR(500),
    "dossier"             VARCHAR(20)    NOT NULL,
    "recu_le"             TIMESTAMPTZ(3) NOT NULL,
    "from_email_hash"     VARCHAR(64)    NOT NULL,
    "adresse_chiffree"    TEXT           NOT NULL,
    "nom_chiffre"         TEXT,
    "objet_chiffre"       TEXT,
    "extrait_chiffre"     TEXT,
    "categorie"           VARCHAR(40)    NOT NULL,
    "destinataire"        VARCHAR(320)   NOT NULL,
    "situation"           VARCHAR(20)    NOT NULL,
    "a_piece_jointe"      BOOLEAN        NOT NULL DEFAULT false,
    "traite_le"           TIMESTAMPTZ(3),
    "traite_par"          UUID,
    "range_le"            TIMESTAMPTZ(3),
    "range_motif"         VARCHAR(40),
    "ecarte_le"           TIMESTAMPTZ(3),
    "created_at"          TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at"          TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "emails_non_ranges_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "emails_non_ranges_hash_check" CHECK ("from_email_hash" ~ '^[0-9a-f]{64}$'),
    CONSTRAINT "emails_non_ranges_adresse_check" CHECK ("adresse_chiffree" LIKE 'enc:v%'),
    CONSTRAINT "emails_non_ranges_nom_check" CHECK ("nom_chiffre" LIKE 'enc:v%'),
    CONSTRAINT "emails_non_ranges_objet_check" CHECK ("objet_chiffre" LIKE 'enc:v%'),
    CONSTRAINT "emails_non_ranges_extrait_check" CHECK ("extrait_chiffre" LIKE 'enc:v%'),
    CONSTRAINT "emails_non_ranges_dossier_check" CHECK ("dossier" IN ('reception', 'spam')),
    CONSTRAINT "emails_non_ranges_categorie_check" CHECK ("categorie" IN
        ('dpo-handicap', 'candidature', 'partenaire-presse', 'client-prospect', 'autre')),
    CONSTRAINT "emails_non_ranges_situation_check" CHECK ("situation" IN ('inconnu', 'connu')),
    CONSTRAINT "emails_non_ranges_sans_texte_check" CHECK ("categorie" <> 'dpo-handicap'
        OR ("objet_chiffre" IS NULL AND "extrait_chiffre" IS NULL))
);

CREATE UNIQUE INDEX "emails_non_ranges_zoho_message_id_key"
    ON "emails_non_ranges" ("zoho_message_id");

CREATE INDEX "emails_non_ranges_internet_message_id_idx"
    ON "emails_non_ranges" ("internet_message_id");

CREATE INDEX "emails_non_ranges_from_email_hash_idx"
    ON "emails_non_ranges" ("from_email_hash");

CREATE INDEX "emails_non_ranges_a_traiter_idx"
    ON "emails_non_ranges" ("traite_le", "range_le", "ecarte_le", "recu_le");
