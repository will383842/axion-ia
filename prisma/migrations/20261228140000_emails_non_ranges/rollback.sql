-- Rollback de 20261228140000_emails_non_ranges.
-- Seulement sur décision du fondateur, après sauvegarde. ORDRE : le code d'abord, la base ensuite.
-- REFUSE de s'exécuter si la table contient une ligne : aucune donnée de personne n'est supprimée. Le verrou
-- empêche une écriture entre le contrôle et le retrait. Pour remettre la table ensuite : rejouer migration.sql.
-- Lancer avec `psql -v ON_ERROR_STOP=1 -f`.
BEGIN;
SET LOCAL lock_timeout = '5s';
LOCK TABLE "emails_non_ranges" IN ACCESS EXCLUSIVE MODE;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "emails_non_ranges") THEN
    RAISE EXCEPTION 'emails_non_ranges contient des lignes : retour arrière refusé';
  END IF;
END
$$;
DROP TABLE "emails_non_ranges";
COMMIT;
