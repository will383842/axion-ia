-- Suivi CRM des prospects et rendez-vous (ADR 0051 § m), éteint par défaut.
-- Additive : une table neuve, sans clé étrangère. Aucune donnée existante touchée.
CREATE TABLE "crm_reseau_candidat_synchro" (
  "id" UUID NOT NULL,
  "cle_personne" VARCHAR(64),
  "submission_id" UUID,
  "empreinte" VARCHAR(64),
  "emis_le" TIMESTAMPTZ(3),
  "acquitte_le" TIMESTAMPTZ(3),
  "empreinte_refusee" VARCHAR(64),
  "refuse_le" TIMESTAMPTZ(3),
  "dernier_code" VARCHAR(32),
  "dernier_essai_le" TIMESTAMPTZ(3),
  "remplacement_tente_le" TIMESTAMPTZ(3),
  "remplace_le" TIMESTAMPTZ(3),
  "remplace_par" UUID,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "crm_reseau_candidat_synchro_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "crm_reseau_candidat_synchro_cle_personne_key"
  ON "crm_reseau_candidat_synchro"("cle_personne");
CREATE INDEX "crm_reseau_candidat_synchro_submission_id_idx"
  ON "crm_reseau_candidat_synchro"("submission_id");
