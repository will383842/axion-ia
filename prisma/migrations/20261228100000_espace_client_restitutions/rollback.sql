-- Rollback de 20261228100000_espace_client_restitutions.
-- Seulement sur décision du fondateur, après sauvegarde. ORDRE : le code d'abord, la base ensuite.
-- Rien n'est détruit : la table, ses index et sa fonction sont mis de côté par un renommage (`_r1228`), avec
-- leurs lignes. Les déclencheurs suivent la table : elle reste en ajout seul.
-- La migration reste inscrite comme appliquée : pour la remettre, rejouer migration.sql à la main, puis
-- recopier les lignes mises de côté AVANT de renseigner `RESTITUTION_DEPUIS` (voir l'en-tête de migration.sql).
-- Ne se joue qu'UNE fois.
BEGIN;
SET LOCAL lock_timeout = '5s';
ALTER TABLE "espace_client_restitutions" RENAME TO "espace_client_restitutions_r1228";
ALTER INDEX "espace_client_restitutions_pkey" RENAME TO "espace_client_restitutions_r1228_pkey";
ALTER INDEX "espace_client_restitutions_session_id_client_id_key" RENAME TO "espace_client_restitutions_r1228_key";
ALTER INDEX "espace_client_restitutions_client_id_idx" RENAME TO "espace_client_restitutions_r1228_client_idx";
ALTER FUNCTION "espace_client_restitutions_garde"() RENAME TO "espace_client_restitutions_r1228_garde";
COMMIT;
