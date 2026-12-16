-- Regroupement de 7 articles de blog en UN seul : « Bien choisir une formation IA ».
--
-- Slug conservé : certification-formation-ia-professionnelle-france-2026 (article national,
-- sans ville ; il est le parent des variantes locales). Les 6 autres sont ARCHIVÉS (jamais
-- supprimés) et leur ancien slug est inscrit dans `article_slug_history`, que la page
-- /fr/blog/[slug] consulte (findArticleSlugRedirect) pour rediriger en permanence vers le
-- slug conservé. Un article archivé sort du sitemap (filtre status = 'published').
--
-- Idempotente : rejouable sans effet (UPDATE ciblés par valeur, INSERT ... ON CONFLICT).
-- Aucun DROP, aucun DELETE. Retour arrière : rollback.sql (relit regroupement_formation_ia_sauvegarde). Sans l'article cible en base, la migration ne fait rien.
-- L'article cible est aussi remis en indexable (tier_1_indexable, published_at gardé s'il existe),
-- ses annexes qui pouvaient encore afficher l'ancien propos (sources, alt de l'image, tags,
-- catégorie, traduction EN) sont neutralisées SANS suppression (sources détachées de l'article,
-- tags et catégorie repointés vers des libellés neutres), et les redirections déjà posées par
-- les six archivés sont repointées vers la cible.
-- Les champs annexes (réponse directe, faq, point clé, citation) de l'article cible sont remplacés ou vidés :
-- ils portaient le propos de l'ancien article.

-- Sauvegarde AVANT toute modification : une ligne JSONB par ligne touchée (jamais écrasée au rejeu).
-- rollback.sql la relit. La table reste en place après un retour arrière.
CREATE TABLE IF NOT EXISTS "regroupement_formation_ia_sauvegarde" (
  "source" VARCHAR(64) NOT NULL,
  "ligne_id" VARCHAR(128) NOT NULL,
  "ligne" JSONB NOT NULL,
  "sauvegarde_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "regroupement_formation_ia_sauvegarde_pkey" PRIMARY KEY ("source", "ligne_id")
);

DO $$
DECLARE
  v_cible_slug CONSTANT text := 'certification-formation-ia-professionnelle-france-2026';
  v_cible_id uuid;
  v_ancien text;
  v_ligne record;
  v_neutre uuid;
  v_cat_neutre uuid;
  -- Mots qui ne doivent plus s'afficher pour l'article cible (insensible à la casse).
  v_mots CONSTANT text := 'certif|qualiopi|\mcpf\M|\mopco\M|financ';
  v_pool_tags CONSTANT text[] := ARRAY['formation-ia','ia-en-entreprise','montee-en-competence','formation-equipe','choisir-une-formation'];
  v_anciens CONSTANT text[] := ARRAY[
    'meilleures-certifications-ia-france-2026-comparatif',
    'comparatif-meilleures-certifications-ia-france-2026',
    'certification-formation-ia-france-2026',
    'certification-formation-ia-professionnelle-france-2026-caluire-et-cuire',
    'certification-formation-ia-professionnelle-france-2026-ajaccio',
    'certification-ia-managers-lhay-les-roses'
  ];
BEGIN
  SELECT t.article_id INTO v_cible_id
    FROM article_translations t
   WHERE t.locale = 'fr' AND t.slug = v_cible_slug;

  IF v_cible_id IS NULL THEN
    RAISE NOTICE 'regroupement formation IA : article cible absent, rien à faire';
    RETURN;
  END IF;

  -- 0. Sauvegarde des lignes qui vont changer (cible, six archivés, citations, tags, historique de slugs).
  INSERT INTO regroupement_formation_ia_sauvegarde (source, ligne_id, ligne)
  SELECT 'article_translations', t.id::text, to_jsonb(t) FROM article_translations t WHERE t.article_id = v_cible_id
  ON CONFLICT (source, ligne_id) DO NOTHING;
  INSERT INTO regroupement_formation_ia_sauvegarde (source, ligne_id, ligne)
  SELECT 'articles', a.id::text, to_jsonb(a) FROM articles a
   WHERE a.id = v_cible_id
      OR a.id IN (SELECT t.article_id FROM article_translations t WHERE t.locale = 'fr' AND t.slug = ANY (v_anciens))
  ON CONFLICT (source, ligne_id) DO NOTHING;
  INSERT INTO regroupement_formation_ia_sauvegarde (source, ligne_id, ligne)
  SELECT 'content_citations', c.id::text, to_jsonb(c) FROM content_citations c WHERE c."articleId" = v_cible_id
  ON CONFLICT (source, ligne_id) DO NOTHING;
  INSERT INTO regroupement_formation_ia_sauvegarde (source, ligne_id, ligne)
  SELECT 'article_tags_on_articles', j.article_id::text || ':' || j.tag_id::text, to_jsonb(j)
    FROM article_tags_on_articles j WHERE j.article_id = v_cible_id
  ON CONFLICT (source, ligne_id) DO NOTHING;
  INSERT INTO regroupement_formation_ia_sauvegarde (source, ligne_id, ligne)
  SELECT 'article_slug_history', h.id::text, to_jsonb(h)
    FROM article_slug_history h
   WHERE h.article_id = v_cible_id
      OR h.article_id IN (SELECT t.article_id FROM article_translations t WHERE t.locale = 'fr' AND t.slug = ANY (v_anciens))
      OR (h.old_locale = 'fr' AND h.old_slug = ANY (v_anciens))
  ON CONFLICT (source, ligne_id) DO NOTHING;

  -- 1. Le texte de l'article conservé.
  UPDATE article_translations
     SET title = 'Bien choisir une formation IA',
         excerpt = 'Cinq questions à se poser avant de choisir une formation à l''IA pour une équipe : objectifs, public, contenu, pratique et suivi.',
         meta_title = 'Bien choisir une formation IA | Axion IA',
         meta_description = 'Comment choisir une formation IA pour votre équipe : les questions à poser, les signaux de qualité et les pièges à éviter.',
         body = $corps$
<p>Choisir une formation à l'intelligence artificielle ne se résume pas à comparer des programmes. Ce qui compte, c'est que ce que vos équipes apprennent serve dès la semaine suivante dans leur travail. Voici cinq questions à poser avant de vous engager, quel que soit le prestataire.</p>

<h2>1. Quel résultat concret attendez-vous ?</h2>
<p>Commencez par écrire une phrase : « À la fin, mes collaborateurs sauront… ». Rédiger des comptes rendus plus vite, préparer des réponses clients, analyser des documents, automatiser une tâche répétitive : plus l'objectif est précis, plus il est facile de juger si une formation y répond. Un programme qui promet de « tout couvrir » ne répond en général à rien de précis.</p>

<h2>2. À qui s'adresse-t-elle vraiment ?</h2>
<p>Un dirigeant, un responsable d'équipe et un collaborateur de terrain n'ont pas les mêmes besoins. Les premiers cherchent à décider et à cadrer ; les seconds à mener leur équipe ; les derniers à gagner du temps au quotidien. Vérifiez que la formation distingue ces publics, ou propose des parcours adaptés plutôt qu'un contenu unique pour tous.</p>

<h2>3. Le contenu part-il de vos cas d'usage ?</h2>
<p>Une bonne formation s'appuie sur vos documents, vos outils et vos situations de travail. Demandez comment le contenu est adapté à votre activité, et si les exercices utilisent des exemples proches des vôtres. Les démonstrations génériques impressionnent le jour même, mais s'oublient vite.</p>

<h2>4. Quelle place pour la pratique ?</h2>
<p>On n'apprend pas à utiliser l'IA en regardant quelqu'un le faire. Cherchez une formation où chaque participant manipule les outils, rédige ses propres consignes et repart avec des modèles qu'il peut réutiliser. Posez la question simplement : quelle part de la journée est passée les mains sur le clavier ?</p>

<h2>5. Que se passe-t-il après la formation ?</h2>
<p>Les usages se consolident dans les semaines qui suivent. Renseignez-vous sur le suivi : possibilité de poser des questions après la session, ressources à réutiliser, point d'étape avec l'équipe. Une formation sans suite laisse souvent les bonnes intentions se perdre.</p>

<h2>Les signaux qui rassurent</h2>
<ul>
  <li>un programme clair, avec des objectifs mesurables ;</li>
  <li>des intervenants qui pratiquent eux-mêmes l'IA en entreprise ;</li>
  <li>des outils actuels, présentés avec leurs limites et leurs risques ;</li>
  <li>une attention portée à la confidentialité des données de votre entreprise ;</li>
  <li>la possibilité d'échanger avec l'équipe avant de décider.</li>
</ul>

<h2>Les pièges à éviter</h2>
<ul>
  <li>choisir uniquement sur le prix ou sur la durée ;</li>
  <li>confondre une présentation des tendances de l'IA avec une vraie montée en compétence ;</li>
  <li>former une seule personne en espérant que le savoir se diffuse tout seul ;</li>
  <li>négliger les règles d'usage internes (données sensibles, relecture, responsabilité).</li>
</ul>

<h2>Comment Axion IA aborde la question</h2>
<p>Axion IA est une start-up : ses collaborateurs utilisent l'IA dans leur propre travail, et c'est cette pratique qu'ils transmettent. Chaque formation part de vos cas d'usage, laisse une large place à la pratique et se termine par des consignes et des modèles prêts à réutiliser. Si vous hésitez sur le format ou le public à former, un premier échange permet de cadrer le besoin, sans engagement.</p>
$corps$,
         body_json = NULL,
         og_image_alt = CASE WHEN og_image_alt ~* v_mots THEN NULL ELSE og_image_alt END,
         updated_at = now()
   WHERE article_id = v_cible_id
     AND locale = 'fr'
     AND title IS DISTINCT FROM 'Bien choisir une formation IA';

  -- Traduction EN de la cible (si elle existe) : même propos neutre. Le slug EN n'est pas touché.
  UPDATE article_translations
     SET title = 'Choosing an AI training course',
         excerpt = 'Five questions to ask before choosing an AI training course for a team: goals, audience, content, practice and follow-up.',
         meta_title = 'Choosing an AI training course | Axion IA',
         meta_description = 'How to choose an AI training course for your team: the questions to ask, the quality signals and the pitfalls to avoid.',
         body = $corpsen$
<p>Choosing AI training is not just a matter of comparing programmes. What matters is that what your teams learn is useful in their work the very next week. Here are five questions to ask before committing, whichever provider you consider.</p>

<h2>1. What concrete result do you expect?</h2>
<p>Start by writing one sentence: "By the end, my colleagues will be able to…". Writing meeting notes faster, preparing client replies, analysing documents, automating a repetitive task: the more precise the goal, the easier it is to judge whether a course meets it.</p>

<h2>2. Who is it really for?</h2>
<p>A manager, a team lead and a frontline colleague do not have the same needs. Check that the course distinguishes these audiences, or offers adapted tracks rather than one content for everyone.</p>

<h2>3. Does the content start from your use cases?</h2>
<p>A good course relies on your documents, your tools and your working situations. Ask how the content is adapted to your activity, and whether the exercises use examples close to yours.</p>

<h2>4. How much room is there for practice?</h2>
<p>Nobody learns to use AI by watching someone else do it. Look for a course where each participant uses the tools, writes their own prompts and leaves with templates they can reuse.</p>

<h2>5. What happens after the course?</h2>
<p>Habits settle in the weeks that follow. Ask about follow-up: questions after the session, resources to reuse, a progress check with the team.</p>

<h2>How Axion IA approaches it</h2>
<p>Axion IA is a start-up: its collaborators use AI in their own work, and that is the practice they pass on. Each course starts from your use cases, leaves a large place for practice and ends with prompts and templates ready to reuse.</p>
$corpsen$,
         body_json = NULL,
         og_image_alt = CASE WHEN og_image_alt ~* v_mots THEN NULL ELSE og_image_alt END,
         updated_at = now()
   WHERE article_id = v_cible_id
     AND locale = 'en'
     AND title IS DISTINCT FROM 'Choosing an AI training course';

  -- Texte brut et temps de lecture recalculés depuis le corps (FR et EN), jamais laissés à NULL.
  UPDATE article_translations
     SET body_text = btrim(regexp_replace(regexp_replace(body, '<[^>]+>', ' ', 'g'), '\s+', ' ', 'g'))
   WHERE article_id = v_cible_id
     AND body_text IS DISTINCT FROM btrim(regexp_replace(regexp_replace(body, '<[^>]+>', ' ', 'g'), '\s+', ' ', 'g'));

  UPDATE articles
     SET direct_answer = 'Pour bien choisir une formation IA, partez du résultat attendu, vérifiez le public visé, exigez des cas d''usage proches des vôtres, une large part de pratique et un suivi après la session.',
         faq_json = NULL,
         key_takeaway = NULL,
         expert_quote_name = NULL,
         expert_quote_title = NULL,
         expert_quote_text = NULL,
         status = 'published',
         updated_at = now()
   WHERE id = v_cible_id
     AND direct_answer IS DISTINCT FROM 'Pour bien choisir une formation IA, partez du résultat attendu, vérifiez le public visé, exigez des cas d''usage proches des vôtres, une large part de pratique et un suivi après la session.';

  -- Indexation : la cible doit figurer au sitemap (status published + tier_1_indexable).
  -- published_at : la valeur existante est gardée, sinon now().
  UPDATE articles
     SET indexation_tier = 'tier_1_indexable',
         published_at = COALESCE(published_at, now()),
         reading_time = (
           SELECT GREATEST(1, round(
                    COALESCE(array_length(regexp_split_to_array(btrim(t.body_text), '\s+'), 1), 0) / 200.0
                  ))::int
             FROM article_translations t
            WHERE t.article_id = v_cible_id AND t.locale = 'fr'
         )
   WHERE id = v_cible_id
     AND (indexation_tier IS DISTINCT FROM 'tier_1_indexable'
          OR published_at IS NULL
          OR reading_time IS DISTINCT FROM (
               SELECT GREATEST(1, round(
                        COALESCE(array_length(regexp_split_to_array(btrim(t.body_text), '\s+'), 1), 0) / 200.0
                      ))::int
                 FROM article_translations t
                WHERE t.article_id = v_cible_id AND t.locale = 'fr'));

  -- Le sitemap exige aussi quality_score >= 70 (src/app/sitemap.ts) : la migration ne note pas
  -- un article à la place de la relecture.
  IF EXISTS (SELECT 1 FROM articles WHERE id = v_cible_id AND COALESCE(quality_score, 0) < 70) THEN
    RAISE NOTICE 'regroupement formation IA : quality_score < 70, la cible restera hors sitemap tant qu''il n''est pas relevé';
  END IF;

  -- 1 bis. Annexes qui pouvaient encore afficher l'ancien propos. Rien n'est supprimé.
  -- Texte alternatif de l'image (FR / EN) : repris au titre neutre.
  UPDATE articles
     SET featured_image_alt_fr = 'Bien choisir une formation IA',
         updated_at = now()
   WHERE id = v_cible_id AND featured_image_alt_fr ~* v_mots;
  UPDATE articles
     SET featured_image_alt_en = 'Choosing an AI training course',
         updated_at = now()
   WHERE id = v_cible_id AND featured_image_alt_en ~* v_mots;

  -- Sources rattachées : celles dont le titre, l'adresse, la description ou le contexte portent
  -- ces mots sont DÉTACHÉES de l'article ("articleId" = NULL) ; la ligne et la référence restent.
  UPDATE content_citations c
     SET "articleId" = NULL
    FROM external_references r
   WHERE r.id = c."externalReferenceId"
     AND c."articleId" = v_cible_id
     AND (r.title ~* v_mots OR r.url ~* v_mots OR COALESCE(r.description, '') ~* v_mots
          OR c."anchorText" ~* v_mots OR c."citationContext" ~* v_mots);

  -- Tags : chaque tag fautif de la cible est repointé vers un tag neutre (le tag d'origine reste
  -- en base, et reste porté par les autres articles).
  INSERT INTO article_tags (id, slug, name_fr, name_en, created_at) VALUES
    (gen_random_uuid(), 'formation-ia', 'formation IA', 'AI training', now()),
    (gen_random_uuid(), 'ia-en-entreprise', 'IA en entreprise', 'AI at work', now()),
    (gen_random_uuid(), 'montee-en-competence', 'montée en compétence', 'upskilling', now()),
    (gen_random_uuid(), 'formation-equipe', 'formation d''équipe', 'team training', now()),
    (gen_random_uuid(), 'choisir-une-formation', 'choisir une formation', 'choosing a course', now())
  ON CONFLICT (slug) DO NOTHING;

  FOR v_ligne IN
    SELECT tg.id AS tag_id
      FROM article_tags_on_articles j
      JOIN article_tags tg ON tg.id = j.tag_id
     WHERE j.article_id = v_cible_id
       AND (tg.name_fr ~* v_mots OR tg.name_en ~* v_mots OR tg.slug ~* v_mots)
  LOOP
    SELECT p.id INTO v_neutre
      FROM article_tags p
     WHERE p.slug = ANY (v_pool_tags)
       AND NOT EXISTS (SELECT 1 FROM article_tags_on_articles j2
                        WHERE j2.article_id = v_cible_id AND j2.tag_id = p.id)
     ORDER BY array_position(v_pool_tags, p.slug)
     LIMIT 1;
    IF v_neutre IS NULL THEN
      RAISE NOTICE 'regroupement formation IA : plus de tag neutre disponible, un tag fautif reste';
    ELSE
      UPDATE article_tags_on_articles
         SET tag_id = v_neutre
       WHERE article_id = v_cible_id AND tag_id = v_ligne.tag_id;
    END IF;
  END LOOP;

  -- Catégorie : si elle porte ces mots, la cible passe dans une catégorie neutre.
  IF EXISTS (SELECT 1 FROM articles a JOIN categories c ON c.id = a.category_id
              WHERE a.id = v_cible_id
                AND (c.slug ~* v_mots OR c.name_fr ~* v_mots OR c.name_en ~* v_mots)) THEN
    INSERT INTO categories (id, slug, name_fr, name_en, updated_at)
    VALUES (gen_random_uuid(), 'formation-ia', 'Formation IA', 'AI training', now())
    ON CONFLICT (slug) DO NOTHING;
    SELECT id INTO v_cat_neutre FROM categories WHERE slug = 'formation-ia';
    UPDATE articles SET category_id = v_cat_neutre, updated_at = now() WHERE id = v_cible_id;
  END IF;

  -- 2. Les six anciens : redirections déjà posées repointées vers la cible, puis historique de
  -- slug, puis archivage.
  UPDATE article_slug_history
     SET article_id = v_cible_id
   WHERE article_id <> v_cible_id
     AND article_id IN (SELECT t.article_id FROM article_translations t
                         WHERE t.locale = 'fr' AND t.slug = ANY (v_anciens));

  FOREACH v_ancien IN ARRAY v_anciens LOOP
    INSERT INTO article_slug_history (id, article_id, old_locale, old_slug, changed_at, reason)
    VALUES (gen_random_uuid(), v_cible_id, 'fr', v_ancien, now(),
            'Regroupement : Bien choisir une formation IA')
    ON CONFLICT (old_locale, old_slug)
    DO UPDATE SET article_id = EXCLUDED.article_id, reason = EXCLUDED.reason;

    UPDATE articles a
       SET status = 'archived', updated_at = now()
      FROM article_translations t
     WHERE t.article_id = a.id
       AND t.locale = 'fr'
       AND t.slug = v_ancien
       AND a.id <> v_cible_id
       AND a.status <> 'archived';
  END LOOP;
END
$$;
