-- Seulement sur décision du fondateur, après sauvegarde, et APRÈS avoir retiré le code lecteur
-- (fenêtre app/worker ; le code tolère déjà l'absence des tables). Rien n'est supprimé : les tables sont mises de côté.
BEGIN;
CREATE SCHEMA IF NOT EXISTS "retrait";
ALTER TABLE "apporteur_paiement_telegram" SET SCHEMA "retrait";
ALTER TABLE "apporteur_paiement_telegram_jeton" SET SCHEMA "retrait";
COMMIT;
-- Repli si le rôle n'a pas le droit CREATE sur la base : renommer chaque table ET sa clé primaire :
--   ALTER TABLE "apporteur_paiement_telegram" RENAME TO "apporteur_paiement_telegram_retire_20261210";
--   ALTER INDEX "apporteur_paiement_telegram_pkey" RENAME TO "apporteur_paiement_telegram_pkey_retire_20261210";
--   ALTER TABLE "apporteur_paiement_telegram_jeton" RENAME TO "apporteur_paiement_telegram_jeton_retire_20261210";
--   ALTER INDEX "apporteur_paiement_telegram_jeton_pkey" RENAME TO "apporteur_paiement_telegram_jeton_pkey_retire_20261210";
-- Aucun DROP. Ne pas relancer `migrate deploy` tant que le dossier de la migration reste dans le dépôt.
