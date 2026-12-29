-- Retours des apporteurs (suggestion, difficulté, retour client), éteint.
-- Additive : une table neuve, sans clé étrangère ni énumération. Aucune donnée existante touchée.
CREATE TABLE IF NOT EXISTS "apporteur_retours" (
  "id" UUID NOT NULL,
  "apporteur_id" UUID NOT NULL,
  "type" VARCHAR(20) NOT NULL,
  "origine" VARCHAR(10) NOT NULL,
  "message_recu_id" UUID,
  "sujet" VARCHAR(120) NOT NULL,
  "texte_chiffre" TEXT NOT NULL,
  "statut" VARCHAR(20) NOT NULL DEFAULT 'nouveau',
  "priorite" VARCHAR(10) NOT NULL DEFAULT 'normale',
  "assigne_a" UUID,
  "visible_apporteur" BOOLEAN NOT NULL DEFAULT false,
  "resume_apporteur" VARCHAR(500),
  "accuse_envoye_at" TIMESTAMPTZ(3),
  "cree_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "maj_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "clos_at" TIMESTAMPTZ(3),
  CONSTRAINT "apporteur_retours_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "apporteur_retours_type_check" CHECK ("type" IN ('suggestion', 'difficulte', 'retour_client')),
  CONSTRAINT "apporteur_retours_origine_check" CHECK ("origine" IN ('espace', 'console', 'email')),
  CONSTRAINT "apporteur_retours_statut_check" CHECK ("statut" IN ('nouveau', 'en_cours', 'attente_apporteur', 'resolu', 'clos')),
  CONSTRAINT "apporteur_retours_priorite_check" CHECK ("priorite" IN ('normale', 'haute'))
);
CREATE UNIQUE INDEX IF NOT EXISTS "apporteur_retours_message_recu_id_key"
  ON "apporteur_retours"("message_recu_id");
CREATE INDEX IF NOT EXISTS "apporteur_retours_apporteur_id_cree_at_idx"
  ON "apporteur_retours"("apporteur_id", "cree_at" DESC);
CREATE INDEX IF NOT EXISTS "apporteur_retours_statut_cree_at_idx"
  ON "apporteur_retours"("statut", "cree_at");
