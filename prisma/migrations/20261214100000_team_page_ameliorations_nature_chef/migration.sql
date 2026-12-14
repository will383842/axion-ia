-- Correctif : `demanderPreparation` (src/server/equipe/chef/demander.ts) insère nature = 'chef' et l'analyste local
-- (analyse-locale/analyser.ts) nature = 'analyse_locale' ; la contrainte posée par 20261207090000_equipe_pages_v1a
-- n'autorisait que ('amelioration','similarite') : erreur PostgreSQL 23514, motif « indisponible ».
-- Élargissement seul : aucune donnée touchée, aucune colonne modifiée (VARCHAR(16) suffit), schema.prisma inchangé.
-- Idempotent : peut être rejoué. Fenêtre app/worker : élargir une contrainte ne casse ni l'ancien ni le nouveau code.
ALTER TABLE "team_page_ameliorations" DROP CONSTRAINT IF EXISTS "team_page_ameliorations_nature_check";
ALTER TABLE "team_page_ameliorations" ADD CONSTRAINT "team_page_ameliorations_nature_check" CHECK ("nature" IN ('amelioration', 'similarite', 'analyse_locale', 'chef'));
