-- Accord de l'apporteur : Axion-IA.com fait la facture de SA prime de challenge (preuve en ajout seul).
-- Migration ADDITIVE : une table neuve, rien d'existant n'est touché.
-- Retour arrière : rollback.sql (refusé dès qu'un accord est enregistré).
CREATE TABLE "challenges_mandats_facture" (
    "id" UUID NOT NULL,
    "apporteur_id" UUID NOT NULL,
    "challenge_id" UUID NOT NULL,
    "version_texte" SMALLINT NOT NULL,
    "texte" TEXT NOT NULL,
    "texte_sha256" CHAR(64) NOT NULL,
    "donne_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "canal" VARCHAR(20) NOT NULL,
    "saisi_par" VARCHAR(64),
    "ip_hash" VARCHAR(64),
    "ip_videe_le" TIMESTAMPTZ(3),
    "retire_le" TIMESTAMPTZ(3),
    "retire_motif" VARCHAR(30),
    "retire_par" VARCHAR(64),

    CONSTRAINT "challenges_mandats_facture_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "challenges_mandats_facture_version_check" CHECK ("version_texte" >= 1),
    CONSTRAINT "challenges_mandats_facture_texte_check" CHECK (btrim("texte") <> ''),
    CONSTRAINT "challenges_mandats_facture_canal_check" CHECK ("canal" IN ('espace_clic', 'courriel_archive')),
    CONSTRAINT "challenges_mandats_facture_courriel_check" CHECK ("canal" <> 'courriel_archive' OR "saisi_par" IS NOT NULL),
    CONSTRAINT "challenges_mandats_facture_ip_check" CHECK ("ip_videe_le" IS NULL OR "ip_hash" IS NULL),
    CONSTRAINT "challenges_mandats_facture_retrait_check" CHECK (
      ("retire_le" IS NULL AND "retire_motif" IS NULL AND "retire_par" IS NULL)
      OR ("retire_le" IS NOT NULL AND "retire_par" IS NOT NULL AND "retire_motif" IS NOT NULL
        AND "retire_motif" IN ('demande', 'activite_cessee', 'deces', 'procedure_collective')))
);
CREATE UNIQUE INDEX "challenges_mandats_facture_un_actif_uniq"
  ON "challenges_mandats_facture"("challenge_id", "apporteur_id") WHERE "retire_le" IS NULL;
CREATE INDEX "challenges_mandats_facture_apporteur_id_idx" ON "challenges_mandats_facture"("apporteur_id");

CREATE OR REPLACE FUNCTION "challenges_mandats_facture_garde"() RETURNS trigger AS $$
DECLARE retrait BOOLEAN; vidage BOOLEAN;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    retrait := OLD."retire_le" IS NULL AND NEW."retire_le" IS NOT NULL;
    vidage := OLD."ip_videe_le" IS NULL AND NEW."ip_videe_le" IS NOT NULL AND NEW."ip_hash" IS NULL;
    IF (retrait OR NEW."retire_le" IS NOT DISTINCT FROM OLD."retire_le"
          AND NEW."retire_motif" IS NOT DISTINCT FROM OLD."retire_motif"
          AND NEW."retire_par" IS NOT DISTINCT FROM OLD."retire_par")
      AND (vidage OR NEW."ip_videe_le" IS NOT DISTINCT FROM OLD."ip_videe_le"
          AND NEW."ip_hash" IS NOT DISTINCT FROM OLD."ip_hash")
      AND (to_jsonb(NEW) - 'retire_le' - 'retire_motif' - 'retire_par' - 'ip_hash' - 'ip_videe_le')
        = (to_jsonb(OLD) - 'retire_le' - 'retire_motif' - 'retire_par' - 'ip_hash' - 'ip_videe_le') THEN
      RETURN NEW;
    END IF;
  END IF;
  RAISE EXCEPTION 'challenges_mandats_facture : preuve en ajout seul';
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "challenges_mandats_facture_garde_ligne" BEFORE UPDATE OR DELETE ON "challenges_mandats_facture"
  FOR EACH ROW EXECUTE FUNCTION "challenges_mandats_facture_garde"();
CREATE TRIGGER "challenges_mandats_facture_garde_table" BEFORE TRUNCATE ON "challenges_mandats_facture"
  FOR EACH STATEMENT EXECUTE FUNCTION "challenges_mandats_facture_garde"();
