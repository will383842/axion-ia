ALTER TABLE "devis"
  DROP CONSTRAINT IF EXISTS "devis_acompte_delai_jours_check",
  DROP CONSTRAINT IF EXISTS "devis_acompte_pct_check",
  DROP COLUMN IF EXISTS "acompte_delai_jours",
  DROP COLUMN IF EXISTS "acompte_pct",
  DROP COLUMN IF EXISTS "option_prix";
