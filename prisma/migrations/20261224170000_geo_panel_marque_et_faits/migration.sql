-- P-ia-5 : panel IA v2, marque nommée et faits exacts d'une réponse.
-- Deux colonnes facultatives sans valeur par défaut : changement de catalogue seul, sans
-- réécriture de la table. L'attente du verrou est bornée. Rejouable : IF NOT EXISTS.
-- NULL = non mesuré (lignes d'avant la v2, ou réponse sans texte).
SET lock_timeout = '5s';

ALTER TABLE "geo_panel_reponses"
  ADD COLUMN IF NOT EXISTS "marque_citee" BOOLEAN,
  ADD COLUMN IF NOT EXISTS "faits_exacts" VARCHAR(6);

-- Le réglage ne déborde pas sur les migrations suivantes de la même connexion.
RESET lock_timeout;
