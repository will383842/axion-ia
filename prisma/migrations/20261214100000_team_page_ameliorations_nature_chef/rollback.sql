-- Choix PRUDENT : aucune ligne n'est supprimée ni modifiée. Si des lignes 'chef' ou 'analyse_locale' existent,
-- le rollback ÉCHOUE proprement (exception) et la contrainte reste à quatre valeurs ; un humain tranche
-- (archiver puis supprimer à la main, sur décision du fondateur). Corriger vers l'avant de préférence.
BEGIN;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "team_page_ameliorations" WHERE "nature" IN ('chef', 'analyse_locale')) THEN
    RAISE EXCEPTION 'rollback refusé : des lignes nature chef/analyse_locale existent dans team_page_ameliorations';
  END IF;
END $$;
ALTER TABLE "team_page_ameliorations" DROP CONSTRAINT IF EXISTS "team_page_ameliorations_nature_check";
ALTER TABLE "team_page_ameliorations" ADD CONSTRAINT "team_page_ameliorations_nature_check" CHECK ("nature" IN ('amelioration', 'similarite'));
COMMIT;
