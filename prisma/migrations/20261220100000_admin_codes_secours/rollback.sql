-- Rollback de 20261220100000_admin_codes_secours. Seulement sur décision du fondateur.
-- Ne touche que cette table, que personne ne lit encore.
BEGIN;
DROP TABLE IF EXISTS "admin_codes_secours";
COMMIT;
