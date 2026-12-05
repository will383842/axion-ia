-- Rollback de 20261206110000_documents_envoyes_versions_loi_ia.
-- Seulement sur décision du fondateur. Sauvegarder d'abord :
--   COPY "documents_envoyes_versions" TO '/chemin/sauvegarde-documents_envoyes_versions.csv' CSV HEADER;
--   COPY "documents_envoyes_remis"    TO '/chemin/sauvegarde-documents_envoyes_remis.csv' CSV HEADER;
-- Met les deux tables de côté sans rien supprimer (ce sont des preuves : ni DROP, ni DELETE).
-- L'ancien code ignore ces tables (la fiche Loi IA retombe sur sa clé fixe).
-- Les fonctions de garde restent en place : les déclencheurs des tables mises de côté les utilisent encore.
-- ATTENTION : après ce rollback la migration ne se rejoue PAS telle quelle (« relation
-- documents_envoyes_versions_pkey already exists » : noms de contraintes et d'index restés pris,
-- fonctions conservées). Ne documente pas non plus de DELETE FROM "_prisma_migrations".
BEGIN;
ALTER TABLE IF EXISTS "documents_envoyes_versions" RENAME TO "documents_envoyes_versions_mise_de_cote_20261206";
ALTER TABLE IF EXISTS "documents_envoyes_remis" RENAME TO "documents_envoyes_remis_mise_de_cote_20261206";
COMMIT;
