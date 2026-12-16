-- Met la table de côté sans rien supprimer.
BEGIN;
ALTER TABLE IF EXISTS "team_page_posts" RENAME TO "team_page_posts_archive";
COMMIT;
