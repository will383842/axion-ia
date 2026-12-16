-- Retour arrière de 20261202100000_regroupement_articles_choisir_formation_ia : remet les lignes d'AVANT depuis la sauvegarde.
-- Ne supprime rien : les tags et la catégorie neutres ajoutés restent (inoffensifs). La table de sauvegarde est conservée.
UPDATE article_translations t
SET title = r.title, excerpt = r.excerpt, meta_title = r.meta_title, meta_description = r.meta_description,
    body = r.body, body_json = r.body_json, body_text = r.body_text, og_image_alt = r.og_image_alt, updated_at = now()
FROM regroupement_formation_ia_sauvegarde s,
     LATERAL jsonb_populate_record(NULL::article_translations, s.ligne) r
WHERE s.source = 'article_translations' AND t.id = r.id;

UPDATE articles a
SET direct_answer = r.direct_answer, faq_json = r.faq_json, key_takeaway = r.key_takeaway,
    expert_quote_name = r.expert_quote_name, expert_quote_title = r.expert_quote_title, expert_quote_text = r.expert_quote_text,
    status = r.status, indexation_tier = r.indexation_tier, published_at = r.published_at, reading_time = r.reading_time,
    featured_image_alt_fr = r.featured_image_alt_fr, featured_image_alt_en = r.featured_image_alt_en,
    category_id = r.category_id, updated_at = now()
FROM regroupement_formation_ia_sauvegarde s,
     LATERAL jsonb_populate_record(NULL::articles, s.ligne) r
WHERE s.source = 'articles' AND a.id = r.id;

UPDATE content_citations c
SET "articleId" = r."articleId"
FROM regroupement_formation_ia_sauvegarde s,
     LATERAL jsonb_populate_record(NULL::content_citations, s.ligne) r
WHERE s.source = 'content_citations' AND c.id = r.id;

INSERT INTO article_tags_on_articles
SELECT r.*
FROM regroupement_formation_ia_sauvegarde s,
     LATERAL jsonb_populate_record(NULL::article_tags_on_articles, s.ligne) r
WHERE s.source = 'article_tags_on_articles'
ON CONFLICT DO NOTHING;

UPDATE article_slug_history h
SET article_id = r.article_id
FROM regroupement_formation_ia_sauvegarde s,
     LATERAL jsonb_populate_record(NULL::article_slug_history, s.ligne) r
WHERE s.source = 'article_slug_history' AND h.id = r.id;
