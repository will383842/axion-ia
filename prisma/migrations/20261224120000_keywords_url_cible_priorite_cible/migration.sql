-- SUJ-S1 : page cible, priorité et taille d'organisation visée des mots-clés.
-- Trois colonnes facultatives sans valeur par défaut : changement de catalogue seul, sans
-- réécriture de la table. L'attente du verrou est bornée. Rejouable : IF NOT EXISTS. Remplissage à part.
SET lock_timeout = '5s';

ALTER TABLE "keywords"
  ADD COLUMN IF NOT EXISTS "url_cible" VARCHAR(255),
  ADD COLUMN IF NOT EXISTS "priorite" SMALLINT,
  ADD COLUMN IF NOT EXISTS "cible" VARCHAR(60);

-- Le réglage ne déborde pas sur les migrations suivantes de la même connexion.
RESET lock_timeout;
