-- Regroupement de 7 articles de blog en UN seul : « Bien choisir une formation IA ».
--
-- Slug conservé : certification-formation-ia-professionnelle-france-2026 (article national,
-- sans ville ; il est le parent des variantes locales). Les 6 autres sont ARCHIVÉS (jamais
-- supprimés) et leur ancien slug est inscrit dans `article_slug_history`, que la page
-- /fr/blog/[slug] consulte (findArticleSlugRedirect) pour rediriger en permanence vers le
-- slug conservé. Un article archivé sort du sitemap (filtre status = 'published').
--
-- Idempotente : rejouable sans effet (UPDATE ciblés par valeur, INSERT ... ON CONFLICT).
-- Aucun DROP, aucun DELETE. Sans l'article cible en base, la migration ne fait rien.
-- Les champs annexes (réponse directe, faq, point clé, citation) de l'article cible sont remplacés ou vidés :
-- ils portaient le propos de l'ancien article.

DO $$
DECLARE
  v_cible_slug CONSTANT text := 'certification-formation-ia-professionnelle-france-2026';
  v_cible_id uuid;
  v_ancien text;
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
         body_text = NULL,
         updated_at = now()
   WHERE article_id = v_cible_id
     AND locale = 'fr'
     AND title IS DISTINCT FROM 'Bien choisir une formation IA';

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

  -- 2. Les six anciens : redirection (historique de slug) puis archivage.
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
