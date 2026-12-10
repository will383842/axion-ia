-- Retour arrière de 20261210150000_apporteur_demarrage : la table est MISE DE CÔTÉ, jamais supprimée
-- (aucune perte des cases cochées). Aucun DROP, aucun DELETE, aucun TRUNCATE.
-- L'index unique et la clé primaire sont renommés avec la table : sinon un rejeu de migration.sql
-- (CREATE ... IF NOT EXISTS) sauterait en silence la création de l'index unique de la table neuve.
-- Ne touche pas à `_prisma_migrations` : voir la description de la PR.
BEGIN;
ALTER INDEX IF EXISTS "apporteur_demarrage_etapes_apporteur_id_etape_key" RENAME TO "apporteur_demarrage_etapes_mise_de_cote_20261210_cle";
ALTER TABLE IF EXISTS "apporteur_demarrage_etapes" RENAME CONSTRAINT "apporteur_demarrage_etapes_pkey" TO "apporteur_demarrage_etapes_mise_de_cote_20261210_pkey";
ALTER TABLE IF EXISTS "apporteur_demarrage_etapes" RENAME TO "apporteur_demarrage_etapes_mise_de_cote_20261210";
COMMIT;
