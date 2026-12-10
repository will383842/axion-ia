-- Cases de « Bien démarrer » d'un apporteur (DS-15, 2026-12-10).
-- Migration ADDITIVE : une table neuve, sans clé étrangère, aucune table ni colonne existante touchée
-- (pas de `demarrage_range_le` sur `apporteur_reseau` : la table est lue sans `select` par l'app et le worker,
-- règle D8b ; le rangement du parcours est la ligne `parcours_range` de cette table).
-- L'identifiant est posé par le client Prisma (@default(uuid())) : aucun DEFAULT en base, pour que
-- `prisma migrate diff` reste vide.
-- Compatible avec l'ANCIEN conteneur (web ou worker), qui ignore cette table.
CREATE TABLE IF NOT EXISTS "apporteur_demarrage_etapes" (
    "id"           UUID           NOT NULL,
    "apporteur_id" UUID           NOT NULL,
    "etape"        VARCHAR(30)    NOT NULL,
    "etat"         VARCHAR(20)    NOT NULL,
    "maj_le"       TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "apporteur_demarrage_etapes_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "apporteur_demarrage_etapes_etape_check" CHECK ("etape" IN ('photo', 'page', 'carte', 'fiches', 'linkedin', 'facebook', 'google_business', 'instagram', 'tiktok', 'parcours_range')),
    CONSTRAINT "apporteur_demarrage_etapes_etat_check" CHECK ("etat" IN ('fait', 'deja', 'pas_pour_moi')),
    CONSTRAINT "apporteur_demarrage_etapes_range_check" CHECK ("etape" <> 'parcours_range' OR "etat" = 'fait')
);

CREATE UNIQUE INDEX IF NOT EXISTS "apporteur_demarrage_etapes_apporteur_id_etape_key"
    ON "apporteur_demarrage_etapes" ("apporteur_id", "etape");
