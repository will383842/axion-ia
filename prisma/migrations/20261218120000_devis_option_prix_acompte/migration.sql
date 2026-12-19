-- Devis : option de prix partenaire et acompte à la signature (B1).
-- Colonnes toutes nullables : aucun devis existant n'est touché, l'ancien code les ignore.
ALTER TABLE "devis"
  ADD COLUMN "option_prix" JSONB NULL,
  ADD COLUMN "acompte_pct" SMALLINT NULL,
  ADD COLUMN "acompte_delai_jours" SMALLINT NULL;

ALTER TABLE "devis"
  ADD CONSTRAINT "devis_acompte_pct_check" CHECK ("acompte_pct" IS NULL OR "acompte_pct" BETWEEN 1 AND 90),
  ADD CONSTRAINT "devis_acompte_delai_jours_check" CHECK ("acompte_delai_jours" IS NULL OR "acompte_delai_jours" BETWEEN 1 AND 60);
