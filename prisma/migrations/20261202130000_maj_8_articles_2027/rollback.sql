-- Retour arrière de 20261202130000_maj_8_articles_2027 : restaure tout ce que la migration a changé (locale fr seulement) :
-- textes, body_json, body_text, faq_json, direct_answer, reading_time, et rattache de nouveau les citations détachées.
-- La table maj_8_articles_sauvegarde est conservée : la supprimer à la main une fois le retour arrière validé.
UPDATE "article_translations" t
SET "title" = s."ancien_title",
    "excerpt" = s."ancien_excerpt",
    "meta_title" = s."ancien_meta_title",
    "meta_description" = s."ancien_meta_description",
    "body" = s."ancien_body",
    "body_json" = s."ancien_body_json",
    "body_text" = COALESCE(s."ancien_body_text", btrim(regexp_replace(regexp_replace(s."ancien_body", '<[^>]+>', ' ', 'g'), '\s+', ' ', 'g'))),
    "updated_at" = CURRENT_TIMESTAMP
FROM "maj_8_articles_sauvegarde" s
WHERE t."slug" = s."slug" AND t."locale"::text = s."locale";

UPDATE "articles" a
SET "faq_json" = s."ancien_faq_json",
    "direct_answer" = s."ancien_direct_answer",
    "reading_time" = s."ancien_reading_time",
    "updated_at" = CURRENT_TIMESTAMP
FROM "maj_8_articles_sauvegarde" s
WHERE a."id" = s."article_id" AND s."locale" = 'fr';

UPDATE "content_citations" c
SET "articleId" = s."article_id"
FROM "maj_8_articles_sauvegarde" s
WHERE s."locale" = 'fr'
  AND c."articleId" IS NULL
  AND s."citations_detachees" ? c."id";
