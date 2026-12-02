-- Plan T2, PR1 : ce que le registre public dit de l'entreprise PRÉSENTÉE (état, ville, code postal), au dernier contrôle.
-- ADDITIF SEUL, compatible avec les DEUX conteneurs (app et worker) : une table neuve, aucune clé étrangère,
-- aucune colonne ajoutée à une table existante, aucune énumération Postgres, aucun DROP.
-- Tout lecteur et tout écrivain tolère la table absente (P2021).

CREATE TABLE "presentations_registre" (
  "presentation_id" UUID NOT NULL,
  "siret" CHAR(14),
  "ville" VARCHAR(120),
  "code_postal" VARCHAR(10),
  "etat" VARCHAR(16) NOT NULL,
  "controle_at" TIMESTAMPTZ(3) NOT NULL,
  "cree_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "presentations_registre_pkey" PRIMARY KEY ("presentation_id")
);

CREATE INDEX "presentations_registre_etat_idx" ON "presentations_registre" ("etat");
