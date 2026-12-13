-- Retour arrière de 20261202150000_dette_null_8_articles_2027 : restaure key_takeaway et expert_quote_* depuis la sauvegarde.
-- Attention : écrase toute valeur saisie depuis la migration sur ces 8 articles.
-- La table dette_null_8_articles_sauvegarde est conservée : la supprimer à la main une fois le retour arrière validé.
UPDATE "articles" a
SET "key_takeaway" = s."ancien_key_takeaway",
    "expert_quote_name" = s."ancien_expert_quote_name",
    "expert_quote_title" = s."ancien_expert_quote_title",
    "expert_quote_text" = s."ancien_expert_quote_text",
    "updated_at" = CURRENT_TIMESTAMP
FROM "dette_null_8_articles_sauvegarde" s
WHERE a."id" = s."article_id";
