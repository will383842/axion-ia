-- Seulement sur décision du fondateur, après sauvegarde, et APRÈS avoir retiré le code lecteur
-- (fenêtre app/worker). Rien n'est supprimé : l'index est mis hors d'usage, la colonne est mise de côté
-- sous un autre nom avec ses données.
BEGIN;
ALTER INDEX "presentations_entreprise_code_reservation_key" RENAME TO "presentations_entreprise_code_reservation_key_retire_20261210";
ALTER TABLE "presentations_entreprise" RENAME COLUMN "code_reservation" TO "code_reservation_retire_20261210";
COMMIT;
-- Aucun DROP. Ne pas relancer `migrate deploy` tant que le dossier de la migration reste dans le dépôt.
