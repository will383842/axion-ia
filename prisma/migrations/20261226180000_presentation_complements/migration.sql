-- « Compléter » une entreprise : compléments proposés sur une présentation. Une ligne par champ proposé.
-- AJOUT SEUL : une table neuve, aucune clé étrangère, aucune énumération Postgres. La migration n'écrit
-- aucune ligne et ne touche à aucun objet existant. Aucune autre migration n'est requise.
--
-- Fenêtre app/worker : aucun code ne lit ni n'écrit encore cette table ; l'ancien client Prisma l'ignore.
-- Le code qui viendra doit tolérer son absence (P2021).
--
-- `valeur` : chiffrée par le code (encryptPii) ; NULL = effacée.
-- Retour arrière : `rollback.sql`.

CREATE TABLE IF NOT EXISTS "presentation_complements" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "presentation_id" UUID NOT NULL,
    "apporteur_id" UUID NOT NULL,
    "type" VARCHAR(20) NOT NULL,
    "valeur" TEXT,
    "statut" VARCHAR(12) NOT NULL DEFAULT 'propose',
    "propose_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decide_le" TIMESTAMPTZ(3),
    "decide_par_id" TEXT,
    "emis_le" TIMESTAMPTZ(3),
    "acquitte_le" TIMESTAMPTZ(3),
    "refuse_le" TIMESTAMPTZ(3),
    "dernier_essai_le" TIMESTAMPTZ(3),
    "resultat" VARCHAR(64),
    "dernier_code" VARCHAR(32),
    "essais" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "presentation_complements_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "presentation_complements_type_check"
      CHECK ("type" IN ('telephone', 'adresse', 'code_postal', 'ville', 'page_linkedin')),
    CONSTRAINT "presentation_complements_statut_check" CHECK ("statut" IN ('propose', 'valide', 'refuse')),
    CONSTRAINT "presentation_complements_decision_check" CHECK (("statut" = 'propose') = ("decide_le" IS NULL)),
    CONSTRAINT "presentation_complements_essais_check" CHECK ("essais" >= 0),
    CONSTRAINT "presentation_complements_emission_check" CHECK ("emis_le" IS NULL OR "statut" = 'valide')
);
CREATE INDEX IF NOT EXISTS "presentation_complements_presentation_id_idx"
  ON "presentation_complements"("presentation_id");
CREATE INDEX IF NOT EXISTS "presentation_complements_statut_propose_le_idx"
  ON "presentation_complements"("statut", "propose_le");
-- Une seule proposition ouverte par présentation et par champ (SQL brut : Prisma ne l'exprime pas).
CREATE UNIQUE INDEX IF NOT EXISTS "presentation_complements_une_ouverte_uniq"
  ON "presentation_complements"("presentation_id", "type") WHERE "statut" = 'propose';
