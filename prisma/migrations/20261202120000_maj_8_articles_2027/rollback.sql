-- Retour arrière de 20261202120000_maj_8_articles_2027 : restaure titre, extrait, métadonnées et corps d'AVANT, locale fr seulement.
-- body_json n'est pas restauré (il valait déjà NULL ou n'était pas sauvegardé) : la page relit le HTML de body.
-- La table maj_8_articles_sauvegarde est conservée : la supprimer à la main une fois le retour arrière validé.
UPDATE "article_translations" t
SET "title" = s."ancien_title",
    "excerpt" = s."ancien_excerpt",
    "meta_title" = s."ancien_meta_title",
    "meta_description" = s."ancien_meta_description",
    "body" = s."ancien_body",
    "body_json" = NULL,
    "body_text" = btrim(regexp_replace(regexp_replace(s."ancien_body", '<[^>]+>', ' ', 'g'), '\s+', ' ', 'g')),
    "updated_at" = CURRENT_TIMESTAMP
FROM "maj_8_articles_sauvegarde" s
WHERE t."slug" = s."slug" AND t."locale"::text = s."locale";

UPDATE "articles" a
SET "updated_at" = CURRENT_TIMESTAMP
FROM "article_translations" t
WHERE t."article_id" = a."id"
  AND t."locale" = 'fr'
  AND t."slug" IN (SELECT "slug" FROM "maj_8_articles_sauvegarde" WHERE "locale" = 'fr');
