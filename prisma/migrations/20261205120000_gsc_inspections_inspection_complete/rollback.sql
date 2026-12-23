-- Retour arrière de 20261205120000_gsc_inspections_inspection_complete.
-- D'abord retirer le code du lot 11 (worker ET app) : un worker du lot 11 sélectionne ces colonnes.
-- Perte : les états robots/fetch/indexation et les résumés enrichis déjà relevés (re-relevés à la rotation suivante).
ALTER TABLE "gsc_inspections" DROP COLUMN IF EXISTS "rich_results_result";
ALTER TABLE "gsc_inspections" DROP COLUMN IF EXISTS "indexing_state";
ALTER TABLE "gsc_inspections" DROP COLUMN IF EXISTS "page_fetch_state";
ALTER TABLE "gsc_inspections" DROP COLUMN IF EXISTS "robots_txt_state";
-- Puis : prisma migrate resolve --rolled-back 20261205120000_gsc_inspections_inspection_complete
