-- Factures reçues des apporteurs (lot 4-F1) : AJOUT SEUL, une table neuve et vide. Aucune table existante n'est
-- touchée, aucune énumération Postgres créée (`regime_tva_apporteur` existe déjà), aucune ligne écrite.
-- À mettre en ligne SEULE, après M-CH2 (20261226160000) vérifiée en production.
CREATE TABLE IF NOT EXISTS "apporteur_factures_recues" (
  "id"                 UUID         NOT NULL,
  "apporteur_id"       UUID         NOT NULL,
  "genre"              VARCHAR(10)  NOT NULL DEFAULT 'facture',
  "statut"             VARCHAR(20)  NOT NULL DEFAULT 'a_controler',
  "reference"          VARCHAR(40),
  "numero_fournisseur" VARCHAR(60)  NOT NULL,
  "numero_norme"       VARCHAR(60)  NOT NULL,
  "date_facture"       DATE         NOT NULL,
  "recue_le"           DATE         NOT NULL,
  "regime_tva"         "regime_tva_apporteur" NOT NULL,
  "numero_tva"         VARCHAR(20),
  "total_ht_cents"     INTEGER      NOT NULL,
  "total_tva_cents"    INTEGER      NOT NULL,
  "total_ttc_cents"    INTEGER      NOT NULL,
  "commission_ids"     UUID[]       NOT NULL,
  "facture_rectifiee_id" UUID,
  "echeance_le"        DATE,
  "cle_r2"             VARCHAR(300),
  "sha256"             CHAR(64)     NOT NULL,
  "taille"             INTEGER      NOT NULL,
  "mentions"           JSONB,
  "motif_code"         VARCHAR(40),
  "motif"              VARCHAR(300),
  "saisie_par"         VARCHAR(64)  NOT NULL,
  "saisie_at"          TIMESTAMPTZ(3) NOT NULL DEFAULT now(),
  "decidee_par"        VARCHAR(64),
  "decidee_at"         TIMESTAMPTZ(3),
  "retiree_par"        VARCHAR(64),
  "retiree_at"         TIMESTAMPTZ(3),
  "maj_at"             TIMESTAMPTZ(3) NOT NULL DEFAULT now(),
  CONSTRAINT "apporteur_factures_recues_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "apporteur_factures_recues_genre_chk" CHECK ("genre" IN ('facture','avoir')),
  CONSTRAINT "apporteur_factures_recues_statut_chk" CHECK ("statut" IN ('a_controler','conforme','refusee','retiree')),
  CONSTRAINT "apporteur_factures_recues_montants_chk" CHECK (
    "total_ht_cents" > 0 AND "total_tva_cents" >= 0
    AND "total_ttc_cents" = "total_ht_cents" + "total_tva_cents"
    AND ("regime_tva" = 'assujetti' OR "total_tva_cents" = 0)),
  CONSTRAINT "apporteur_factures_recues_lignes_chk" CHECK (
    cardinality("commission_ids") >= 1 AND array_position("commission_ids", NULL) IS NULL),
  CONSTRAINT "apporteur_factures_recues_avoir_chk" CHECK (("genre" = 'avoir') = ("facture_rectifiee_id" IS NOT NULL)),
  CONSTRAINT "apporteur_factures_recues_decision_chk" CHECK (
    ("statut" = 'a_controler' OR ("decidee_par" IS NOT NULL AND "decidee_at" IS NOT NULL))
    AND (("statut" IN ('conforme','retiree')) = ("reference" IS NOT NULL))
    AND (("statut" = 'retiree') = ("retiree_par" IS NOT NULL))
    AND (("retiree_par" IS NULL) = ("retiree_at" IS NULL))
    AND ("statut" NOT IN ('refusee','retiree') OR "motif_code" IS NOT NULL)
    AND ("statut" <> 'conforme' OR "genre" = 'avoir' OR "echeance_le" IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS "apporteur_factures_recues_reference_key"
  ON "apporteur_factures_recues" ("reference");
-- Un numéro de facture ne sert qu'une fois par personne ; un refus le libère (elle peut renvoyer la même, corrigée).
CREATE UNIQUE INDEX IF NOT EXISTS "apporteur_factures_recues_numero_uniq"
  ON "apporteur_factures_recues" ("apporteur_id", "numero_norme") WHERE "statut" <> 'refusee';
CREATE UNIQUE INDEX IF NOT EXISTS "apporteur_factures_recues_fichier_uniq"
  ON "apporteur_factures_recues" ("apporteur_id", "sha256") WHERE "statut" <> 'refusee';
CREATE INDEX IF NOT EXISTS "apporteur_factures_recues_statut_idx" ON "apporteur_factures_recues" ("statut");

-- Pièce comptable : jamais supprimée ; une fois décidée, seul conforme -> retiree reste possible.
CREATE OR REPLACE FUNCTION "apporteur_factures_recues_garde"() RETURNS trigger AS $$
BEGIN
  IF TG_OP IN ('DELETE', 'TRUNCATE') THEN
    RAISE EXCEPTION 'apporteur_factures_recues : suppression interdite';
  END IF;
  IF (NEW."id", NEW."apporteur_id", NEW."genre", NEW."numero_fournisseur", NEW."numero_norme",
      NEW."date_facture", NEW."recue_le", NEW."regime_tva", NEW."total_ht_cents", NEW."total_tva_cents",
      NEW."total_ttc_cents", NEW."commission_ids", NEW."sha256", NEW."facture_rectifiee_id",
      NEW."numero_tva", NEW."taille", NEW."saisie_par", NEW."saisie_at")
     IS DISTINCT FROM
     (OLD."id", OLD."apporteur_id", OLD."genre", OLD."numero_fournisseur", OLD."numero_norme",
      OLD."date_facture", OLD."recue_le", OLD."regime_tva", OLD."total_ht_cents", OLD."total_tva_cents",
      OLD."total_ttc_cents", OLD."commission_ids", OLD."sha256", OLD."facture_rectifiee_id",
      OLD."numero_tva", OLD."taille", OLD."saisie_par", OLD."saisie_at") THEN
    RAISE EXCEPTION 'apporteur_factures_recues : contenu figé, refusez puis enregistrez de nouveau';
  END IF;
  IF OLD."statut" <> 'a_controler' AND (
       (NEW."statut" <> OLD."statut" AND NOT (OLD."statut" = 'conforme' AND NEW."statut" = 'retiree'))
       OR NEW."reference" IS DISTINCT FROM OLD."reference"
       OR NEW."echeance_le" IS DISTINCT FROM OLD."echeance_le"
       OR NEW."decidee_par" IS DISTINCT FROM OLD."decidee_par"
       OR NEW."decidee_at" IS DISTINCT FROM OLD."decidee_at"
       OR NEW."mentions" IS DISTINCT FROM OLD."mentions"
       OR (OLD."statut" <> 'conforme' AND (
            NEW."motif_code" IS DISTINCT FROM OLD."motif_code"
            OR NEW."retiree_par" IS DISTINCT FROM OLD."retiree_par"
            OR NEW."retiree_at" IS DISTINCT FROM OLD."retiree_at"))) THEN
    RAISE EXCEPTION 'apporteur_factures_recues : décision déjà prise';
  END IF;
  -- On ne retire qu'une facture acceptée ; on n'accepte pas une facture dont le fichier a été effacé.
  IF OLD."statut" = 'a_controler' AND (
       NEW."statut" = 'retiree' OR (NEW."statut" = 'conforme' AND NEW."cle_r2" IS NULL)) THEN
    RAISE EXCEPTION 'apporteur_factures_recues : passage impossible';
  END IF;
  -- Le fichier ne se remplace jamais. Celui d'une facture acceptée se garde dix ans après la clôture de
  -- l'exercice (au plus un an après la décision) : onze ans.
  IF NEW."cle_r2" IS DISTINCT FROM OLD."cle_r2" AND (
       NEW."cle_r2" IS NOT NULL
       OR (OLD."statut" IN ('conforme', 'retiree') AND OLD."decidee_at" > now() - INTERVAL '11 years')) THEN
    RAISE EXCEPTION 'apporteur_factures_recues : fichier à conserver';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS "apporteur_factures_recues_garde_ligne" ON "apporteur_factures_recues";
CREATE TRIGGER "apporteur_factures_recues_garde_ligne" BEFORE UPDATE OR DELETE ON "apporteur_factures_recues"
  FOR EACH ROW EXECUTE FUNCTION "apporteur_factures_recues_garde"();
DROP TRIGGER IF EXISTS "apporteur_factures_recues_garde_table" ON "apporteur_factures_recues";
CREATE TRIGGER "apporteur_factures_recues_garde_table" BEFORE TRUNCATE ON "apporteur_factures_recues"
  FOR EACH STATEMENT EXECUTE FUNCTION "apporteur_factures_recues_garde"();
