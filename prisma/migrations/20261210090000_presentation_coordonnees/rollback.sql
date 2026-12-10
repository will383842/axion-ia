-- Seulement sur décision du fondateur, après sauvegarde, et APRÈS avoir retiré le code lecteur
-- (fenêtre app/worker). Rien n'est supprimé : la table est mise de côté avec ses données.
BEGIN;
CREATE SCHEMA IF NOT EXISTS "retrait";
ALTER TABLE "presentation_coordonnees" SET SCHEMA "retrait";
COMMIT;
-- Repli si le rôle n'a pas le droit CREATE sur la base : renommer la table ET son index primaire :
--   ALTER TABLE "presentation_coordonnees" RENAME TO "presentation_coordonnees_retire_20261210";
--   ALTER INDEX "presentation_coordonnees_pkey" RENAME TO "presentation_coordonnees_pkey_retire_20261210";
-- Aucun DROP. Ne pas relancer `migrate deploy` tant que le dossier de la migration reste dans le dépôt.
