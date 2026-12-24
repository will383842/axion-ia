-- P-gsc-12 B3, étape 1 sur 3 : une colonne de propriété sur les 8 tables Search Console.
-- '' = la propriété du site (`GSC_PROPERTY_URL`) ; toutes les lignes existantes la prennent.
-- Défaut constant : aucune réécriture (PostgreSQL 11+). CHECK NOT VALID : aucun balayage. Les deux
-- ne demandent qu'un verrou bref. Aucune clé, aucun index, aucune donnée touchés.
-- Le CHECK refuse toute ligne d'une autre propriété tant que les clés uniques ne la portent pas ;
-- l'étape qui les ajoute le retirera. Rejouable. L'ancien code reste valable (colonne à défaut).

ALTER TABLE "gsc_import_runs"
  ADD COLUMN IF NOT EXISTS "propriete" VARCHAR(200) NOT NULL DEFAULT '';
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'gsc_import_runs_propriete_site_check') THEN
    ALTER TABLE "gsc_import_runs"
      ADD CONSTRAINT "gsc_import_runs_propriete_site_check" CHECK ("propriete" = '') NOT VALID;
  END IF;
END $$;

ALTER TABLE "gsc_page_jours"
  ADD COLUMN IF NOT EXISTS "propriete" VARCHAR(200) NOT NULL DEFAULT '';
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'gsc_page_jours_propriete_site_check') THEN
    ALTER TABLE "gsc_page_jours"
      ADD CONSTRAINT "gsc_page_jours_propriete_site_check" CHECK ("propriete" = '') NOT VALID;
  END IF;
END $$;

ALTER TABLE "gsc_apparence_jours"
  ADD COLUMN IF NOT EXISTS "propriete" VARCHAR(200) NOT NULL DEFAULT '';
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'gsc_apparence_jours_propriete_site_check') THEN
    ALTER TABLE "gsc_apparence_jours"
      ADD CONSTRAINT "gsc_apparence_jours_propriete_site_check" CHECK ("propriete" = '') NOT VALID;
  END IF;
END $$;

ALTER TABLE "gsc_inspection_enrichi"
  ADD COLUMN IF NOT EXISTS "propriete" VARCHAR(200) NOT NULL DEFAULT '';
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'gsc_inspection_enrichi_propriete_site_check') THEN
    ALTER TABLE "gsc_inspection_enrichi"
      ADD CONSTRAINT "gsc_inspection_enrichi_propriete_site_check" CHECK ("propriete" = '') NOT VALID;
  END IF;
END $$;

ALTER TABLE "gsc_requetes"
  ADD COLUMN IF NOT EXISTS "propriete" VARCHAR(200) NOT NULL DEFAULT '';
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'gsc_requetes_propriete_site_check') THEN
    ALTER TABLE "gsc_requetes"
      ADD CONSTRAINT "gsc_requetes_propriete_site_check" CHECK ("propriete" = '') NOT VALID;
  END IF;
END $$;

ALTER TABLE "gsc_page_requete_jours"
  ADD COLUMN IF NOT EXISTS "propriete" VARCHAR(200) NOT NULL DEFAULT '';
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'gsc_page_requete_jours_propriete_site_check') THEN
    ALTER TABLE "gsc_page_requete_jours"
      ADD CONSTRAINT "gsc_page_requete_jours_propriete_site_check" CHECK ("propriete" = '') NOT VALID;
  END IF;
END $$;

ALTER TABLE "gsc_page_requete_semaines"
  ADD COLUMN IF NOT EXISTS "propriete" VARCHAR(200) NOT NULL DEFAULT '';
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'gsc_page_requete_semaines_propriete_site_check') THEN
    ALTER TABLE "gsc_page_requete_semaines"
      ADD CONSTRAINT "gsc_page_requete_semaines_propriete_site_check" CHECK ("propriete" = '') NOT VALID;
  END IF;
END $$;

ALTER TABLE "gsc_inspections"
  ADD COLUMN IF NOT EXISTS "propriete" VARCHAR(200) NOT NULL DEFAULT '';
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'gsc_inspections_propriete_site_check') THEN
    ALTER TABLE "gsc_inspections"
      ADD CONSTRAINT "gsc_inspections_propriete_site_check" CHECK ("propriete" = '') NOT VALID;
  END IF;
END $$;
