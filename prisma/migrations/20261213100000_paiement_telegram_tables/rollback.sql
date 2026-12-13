-- Seulement sur décision du fondateur, après sauvegarde, et APRÈS avoir retiré le code lecteur
-- (fenêtre app/worker ; le code tolère déjà l'absence des tables). Rien n'est supprimé : les tables sont mises de côté.
BEGIN;
CREATE SCHEMA IF NOT EXISTS "retrait";
ALTER TABLE "apporteur_paiement_telegram" SET SCHEMA "retrait";
ALTER TABLE "apporteur_paiement_telegram_jeton" SET SCHEMA "retrait";
COMMIT;
-- Repli si le rôle n'a pas le droit CREATE sur la base : renommer chaque table, sa clé primaire ET ses index
-- secondaires (sinon les noms d'index bloquent une recréation) :
--   ALTER TABLE "apporteur_paiement_telegram" RENAME TO "apporteur_paiement_telegram_retire_20261213";
--   ALTER INDEX "apporteur_paiement_telegram_pkey" RENAME TO "apporteur_paiement_telegram_pkey_retire_20261213";
--   ALTER INDEX "apporteur_paiement_telegram_autofacture_numero_key" RENAME TO "apporteur_paiement_telegram_autofacture_numero_key_retire_20261213";
--   ALTER INDEX "apporteur_paiement_telegram_apporteur_idx" RENAME TO "apporteur_paiement_telegram_apporteur_idx_retire_20261213";
--   ALTER TABLE "apporteur_paiement_telegram_jeton" RENAME TO "apporteur_paiement_telegram_jeton_retire_20261213";
--   ALTER INDEX "apporteur_paiement_telegram_jeton_pkey" RENAME TO "apporteur_paiement_telegram_jeton_pkey_retire_20261213";
--   ALTER INDEX "apporteur_paiement_telegram_jeton_expire_idx" RENAME TO "apporteur_paiement_telegram_jeton_expire_idx_retire_20261213";
-- Aucun DROP. Ne pas relancer `migrate deploy` tant que le dossier de la migration reste dans le dépôt.
