-- Met la table de côté sans rien supprimer.
BEGIN;
ALTER TABLE IF EXISTS "team_member_types" RENAME TO "team_member_types_archive";
COMMIT;
