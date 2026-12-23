-- Met de côté sans rien supprimer. La contrainte et l'index sont renommés aussi : sans cela,
-- une ré-application échouerait (`relation "apporteur_carte_codes_pkey" already exists`).
BEGIN;
ALTER TABLE IF EXISTS "apporteur_carte_codes" RENAME CONSTRAINT "apporteur_carte_codes_pkey" TO "apporteur_carte_codes_mdc_20261208_pkey";
ALTER INDEX IF EXISTS "apporteur_carte_codes_apporteur_id_key" RENAME TO "apporteur_carte_codes_mdc_20261208_apporteur_id_key";
ALTER TABLE IF EXISTS "apporteur_carte_codes" RENAME TO "apporteur_carte_codes_mise_de_cote_20261208";
COMMIT;
