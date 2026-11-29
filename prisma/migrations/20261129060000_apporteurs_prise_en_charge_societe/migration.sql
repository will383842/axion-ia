-- Contrat 2.8, art. 3.5 : une entreprise prise en charge par la Société ou ses préposés est occupée
-- comme par un apporteur (60 jours, puis protection après le premier rendez-vous), la Société comptant
-- pour un seul occupant.
-- ADDITIF SEUL, compatible avec les DEUX conteneurs (app et worker) : une table neuve, aucune clé étrangère,
-- aucune colonne ajoutée à une table existante, aucune énumération Postgres, aucun DROP.
-- Tout lecteur tolère la table absente (P2021).

CREATE TABLE "prises_en_charge_societe" (
  "id" UUID NOT NULL,
  "siren" CHAR(9) NOT NULL,
  "siret" CHAR(14),
  "enregistree_at" TIMESTAMPTZ(3) NOT NULL,
  "reservee_jusqu_at" TIMESTAMPTZ(3) NOT NULL,
  "rendez_vous_at" TIMESTAMPTZ(3),
  "commande_at" TIMESTAMPTZ(3),
  "protegee_jusqu_at" TIMESTAMPTZ(3),
  "prolongee_at" TIMESTAMPTZ(3),
  "echue_at" TIMESTAMPTZ(3),
  "terminee_at" TIMESTAMPTZ(3),
  "rendez_vous_pris_at" TIMESTAMPTZ(3),
  "par_id" VARCHAR(64) NOT NULL,
  "motif" TEXT,
  "cree_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "prises_en_charge_societe_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "prises_en_charge_societe_siren_idx"
  ON "prises_en_charge_societe" ("siren");
CREATE INDEX "prises_en_charge_societe_reservee_jusqu_at_idx"
  ON "prises_en_charge_societe" ("reservee_jusqu_at");

ALTER TABLE "prises_en_charge_societe" ADD CONSTRAINT "prises_en_charge_societe_bornes" CHECK (
  "reservee_jusqu_at" > "enregistree_at"
);
