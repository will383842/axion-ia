-- MIGRATION ADDITIVE (lot 11 SEO « inspection complète ») : quatre colonnes NULLABLES sur
-- `gsc_inspections`. Aucune contrainte, aucun DROP, aucune réécriture de données : les lignes
-- existantes gardent NULL. Un ancien worker (qui n'écrit pas ces colonnes) reste compatible.
-- IF NOT EXISTS : rejouable sans erreur.
ALTER TABLE "gsc_inspections" ADD COLUMN IF NOT EXISTS "robots_txt_state" VARCHAR(60);
ALTER TABLE "gsc_inspections" ADD COLUMN IF NOT EXISTS "page_fetch_state" VARCHAR(60);
ALTER TABLE "gsc_inspections" ADD COLUMN IF NOT EXISTS "indexing_state" VARCHAR(60);
ALTER TABLE "gsc_inspections" ADD COLUMN IF NOT EXISTS "rich_results_result" JSONB;
