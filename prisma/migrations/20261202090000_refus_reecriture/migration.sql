-- Liste « Refusés à valider » (réécritures d'articles). ADDITIF ET IDEMPOTENT : une table neuve,
-- aucune clé étrangère, aucune colonne ajoutée ailleurs, aucun DROP. Tout lecteur tolère la table
-- absente (P2021) : un worker ou une app d'avant la migration continue de fonctionner.

CREATE TABLE IF NOT EXISTS "refus_reecriture" (
  "id" UUID NOT NULL,
  "source" VARCHAR(20) NOT NULL,
  "article_id" UUID NOT NULL,
  "slug" VARCHAR(255) NOT NULL,
  "titre" VARCHAR(255) NOT NULL,
  "texte_avant" TEXT NOT NULL,
  "texte_apres" TEXT NOT NULL,
  "raison" TEXT NOT NULL,
  "statut" VARCHAR(16) NOT NULL DEFAULT 'a_valider',
  "decide_par" VARCHAR(64),
  "decide_at" TIMESTAMPTZ(3),
  "cree_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "refus_reecriture_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "refus_reecriture_statut_cree_at_idx" ON "refus_reecriture" ("statut", "cree_at");
CREATE INDEX IF NOT EXISTS "refus_reecriture_source_article_id_idx" ON "refus_reecriture" ("source", "article_id");
