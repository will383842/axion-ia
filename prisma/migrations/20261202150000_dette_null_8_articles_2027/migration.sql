-- Complément de 20261202130000_maj_8_articles_2027 (#2680) : remet à NULL key_takeaway et expert_quote_* des 8 articles réécrits.
-- Migration de DONNÉES, sans changement de schéma. Ces 4 colonnes (table "articles") affichaient encore d'anciennes valeurs
-- qui ne correspondent plus aux nouveaux textes ; faq_json et direct_answer avaient déjà été remis à NULL par #2680.
-- Portée : les 8 slugs (article_translations, locale fr) ; les colonnes sont portées par l'article, donc communes aux autres langues du même article.
-- IDEMPOTENTE : la sauvegarde ne s'écrit qu'une fois (ON CONFLICT DO NOTHING), les UPDATE posent NULL.
-- Aucune suppression de données ni de table. Retour arrière : rollback.sql (relit dette_null_8_articles_sauvegarde).

-- 1) Sauvegarde AVANT toute modification (une seule fois : un rejeu ne l'écrase pas).
CREATE TABLE IF NOT EXISTS "dette_null_8_articles_sauvegarde" (
  "slug" VARCHAR(255) NOT NULL,
  "article_id" UUID NOT NULL,
  "ancien_key_takeaway" TEXT,
  "ancien_expert_quote_name" TEXT,
  "ancien_expert_quote_title" TEXT,
  "ancien_expert_quote_text" TEXT,
  "sauvegarde_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "dette_null_8_articles_sauvegarde_pkey" PRIMARY KEY ("slug")
);

INSERT INTO "dette_null_8_articles_sauvegarde" ("slug", "article_id", "ancien_key_takeaway", "ancien_expert_quote_name", "ancien_expert_quote_title", "ancien_expert_quote_text")
SELECT t."slug", a."id", a."key_takeaway", a."expert_quote_name", a."expert_quote_title", a."expert_quote_text"
FROM "article_translations" t
JOIN "articles" a ON a."id" = t."article_id"
WHERE t."locale" = 'fr'
  AND t."slug" IN (
  'ai-act-impact-eti-france-2026',
  '3-quick-wins-ia-operationnels-2026',
  'audit-conformite-ai-act-france-2026',
  'formation-ia-tourcoing-top-10',
  'formation-ia-saint-etienne-guide-pratique',
  'formation-ia-houilles-pme',
  'formation-ia-angers',
  'audit-conformite-ia-rgpd-gonesse'
  )
ON CONFLICT ("slug") DO NOTHING;

-- 2) Remise à NULL (rendu seulement s'ils contiennent du vrai contenu : NULL = encadrés masqués).
UPDATE "articles" a
SET "key_takeaway" = NULL,
    "expert_quote_name" = NULL,
    "expert_quote_title" = NULL,
    "expert_quote_text" = NULL,
    "updated_at" = CURRENT_TIMESTAMP
WHERE a."id" IN (
  SELECT t."article_id"
  FROM "article_translations" t
  WHERE t."locale" = 'fr'
    AND t."slug" IN (
  'ai-act-impact-eti-france-2026',
  '3-quick-wins-ia-operationnels-2026',
  'audit-conformite-ai-act-france-2026',
  'formation-ia-tourcoing-top-10',
  'formation-ia-saint-etienne-guide-pratique',
  'formation-ia-houilles-pme',
  'formation-ia-angers',
  'audit-conformite-ia-rgpd-gonesse'
    )
);
