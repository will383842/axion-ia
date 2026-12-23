-- SUJ-S1 : page cible, priorité et taille d'organisation visée des mots-clés.
-- Trois colonnes facultatives sans valeur par défaut : changement de catalogue seul, sans
-- réécriture de la table. L'attente du verrou est bornée. Remplissage à part (tâche rejouable).
SET lock_timeout = '5s';

ALTER TABLE "keywords"
  ADD COLUMN "url_cible" VARCHAR(255),
  ADD COLUMN "priorite" SMALLINT,
  ADD COLUMN "cible" VARCHAR(60);

-- Le réglage ne déborde pas sur les migrations suivantes de la même connexion.
RESET lock_timeout;
