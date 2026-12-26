-- P-autonomie-8 : SeoModification devient le registre unique (recette, indicateur, pool, numéro de
-- PR, sha en ligne, témoin gelé, verdict). Sept colonnes facultatives sans valeur par défaut :
-- changement de catalogue seul, sans réécriture de la table. L'attente du verrou est bornée.
-- Rejouable : IF NOT EXISTS. Aucun remplissage : vide = inconnu.
SET lock_timeout = '5s';

ALTER TABLE "seo_modifications"
  ADD COLUMN IF NOT EXISTS "recette" VARCHAR(60),
  ADD COLUMN IF NOT EXISTS "indicateur" VARCHAR(20),
  ADD COLUMN IF NOT EXISTS "pool" VARCHAR(80),
  ADD COLUMN IF NOT EXISTS "pr_numero" INTEGER,
  ADD COLUMN IF NOT EXISTS "sha_deploye" VARCHAR(40),
  ADD COLUMN IF NOT EXISTS "temoin_gele" JSONB,
  ADD COLUMN IF NOT EXISTS "verdict" VARCHAR(30);

-- Le réglage ne déborde pas sur les migrations suivantes de la même connexion.
RESET lock_timeout;
