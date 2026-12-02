-- Mise à jour pour 2027 de 8 articles de blog publiés (locale fr seulement). Migration de DONNÉES, sans changement de schéma.
-- Le circuit BullMQ « maj-articles » ne les a pas écrits : les corps sont posés ici, à la main, d'après le texte publié le 2026-12-02.
-- Règles de rédaction : celles de systemeMajArticle (réponse directe de 40 à 60 mots, intertitres en questions, 3 sources réelles).
-- IDEMPOTENTE : rejouable sans effet de bord (la sauvegarde ne s'écrit qu'une fois, les UPDATE posent des valeurs fixes).
-- Ne touche ni à la locale en, ni aux slugs. body_json, faq_json et direct_answer sont remis à NULL (la page lit le HTML de body ; l'ancienne FAQ et l'ancien « En bref » ne contredisent plus le texte) ; les anciennes citations sont détachées (le bloc Sources de la page n'efface plus la section Sources du nouveau corps).
-- Retour arrière : rollback.sql (relit maj_8_articles_sauvegarde).

-- 1) Sauvegarde AVANT toute modification (une seule fois : un rejeu ne l'écrase pas).
-- Elle garde tout ce que la migration change : textes, body_json, body_text, faq_json, direct_answer, reading_time et les ids des citations détachées.
CREATE TABLE IF NOT EXISTS "maj_8_articles_sauvegarde" (
  "slug" VARCHAR(255) NOT NULL,
  "locale" VARCHAR(8) NOT NULL,
  "article_id" UUID,
  "ancien_title" VARCHAR(255) NOT NULL,
  "ancien_body" TEXT NOT NULL,
  "ancien_excerpt" TEXT,
  "ancien_meta_title" VARCHAR(70),
  "ancien_meta_description" VARCHAR(160),
  "ancien_body_json" JSONB,
  "ancien_body_text" TEXT,
  "ancien_faq_json" JSONB,
  "ancien_direct_answer" TEXT,
  "ancien_reading_time" INTEGER,
  "citations_detachees" JSONB,
  "sauvegarde_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "maj_8_articles_sauvegarde_pkey" PRIMARY KEY ("slug", "locale")
);

INSERT INTO "maj_8_articles_sauvegarde" ("slug", "locale", "article_id", "ancien_title", "ancien_body", "ancien_excerpt", "ancien_meta_title", "ancien_meta_description", "ancien_body_json", "ancien_body_text", "ancien_faq_json", "ancien_direct_answer", "ancien_reading_time", "citations_detachees")
SELECT t."slug", t."locale"::text, t."article_id", t."title", t."body", t."excerpt", t."meta_title", t."meta_description", t."body_json", t."body_text", a."faq_json", a."direct_answer", a."reading_time",
       (SELECT COALESCE(jsonb_agg(c."id"), '[]'::jsonb) FROM "content_citations" c WHERE c."articleId" = a."id")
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
ON CONFLICT ("slug", "locale") DO NOTHING;

-- 2) Les 8 corps.

UPDATE "article_translations"
SET "title" = 'AI Act : quel impact pour les ETI françaises en 2027 ?',
    "excerpt" = 'Inventaire des usages, niveaux de risque, transparence : ce que l''AI Act demande concrètement à une ETI française en 2027.',
    "meta_title" = 'AI Act : quel impact pour les ETI françaises en 2027 ?',
    "meta_description" = 'Ce que l''AI Act change pour une ETI en 2027 : inventaire des usages, niveaux de risque, transparence et calendrier à vérifier. Mise à jour décembre 2026.',
    "body" = $axion_corps$<p>Pour une ETI, l'AI Act demande trois choses en 2027. Recensez les systèmes d'IA que vous utilisez. Classez-les par niveau de risque. Informez les personnes concernées. Le règlement est en vigueur depuis août 2024. Certaines échéances pourraient bouger : vérifiez le calendrier officiel avant chaque décision.</p>
<h2>Que prévoit l'AI Act, et où en est son calendrier ?</h2>
<p>L'AI Act est le règlement européen 2024/1689 sur l'intelligence artificielle. Il est entré en vigueur en août 2024. Ses règles s'appliquent par étapes. Les pratiques interdites et la maîtrise de l'IA datent de 2025. Les obligations pour les modèles à usage général ont suivi en août 2025. Août 2026 était la date prévue pour la majorité des autres obligations.</p>
<p>La Commission européenne a proposé en novembre 2025 de repousser certaines obligations des systèmes à haut risque. Ce report a été discuté au niveau européen après cette date. Les dates applicables à votre cas se vérifient donc dans le texte en vigueur : relisez la page officielle de la Commission et EUR-Lex avant de planifier un chantier.</p>
<h2>Votre ETI est-elle concernée par l'AI Act ?</h2>
<p>Oui dès que vous utilisez un système d'IA dans l'Union européenne. Le règlement distingue le fournisseur, qui développe ou commercialise un système, et le déployeur, qui l'utilise dans son activité. Une ETI est le plus souvent déployeur. Elle peut aussi devenir fournisseur si elle développe un outil en interne.</p>
<p>Ce rôle détermine vos obligations. Un déployeur doit surtout utiliser l'outil selon sa notice, superviser son usage et informer les personnes concernées. Un fournisseur porte une charge de documentation bien plus lourde.</p>
<h2>Comment classer vos systèmes d'IA par niveau de risque ?</h2>
<p>Le règlement range les systèmes en quatre niveaux : risque inacceptable, haut risque, risque limité et risque minimal. Le niveau décide des obligations. Un assistant de rédaction relève du risque limité ou minimal. Un outil de tri de candidatures relève en général du haut risque.</p>
<ul><li>Dressez la liste de tous les outils d'IA utilisés, y compris ceux adoptés sans validation de la direction.</li><li>Notez pour chacun sa finalité, les données traitées et l'équipe utilisatrice.</li><li>Rattachez chaque outil à un niveau de risque et gardez la justification écrite.</li></ul>
<h2>Quelles obligations de transparence et de formation s'appliquent ?</h2>
<p>L'article 50 impose d'informer une personne qu'elle échange avec un système d'IA, sauf si cela est évident. Il encadre aussi le marquage des contenus générés. Pour un chatbot client, une mention claire en début de conversation est la mesure la plus simple.</p>
<p>L'article 4 demande aussi de former les personnes qui utilisent l'IA. Cette exigence de maîtrise de l'IA est en vigueur depuis février 2025. Elle concerne toute ETI dont les équipes utilisent des outils d'IA.</p>
<h2>Comment démarrer sans bloquer vos équipes ?</h2>
<p>Commencez par l'inventaire, car il conditionne tout le reste. Désignez ensuite un responsable, souvent la direction juridique ou le DSI, pour suivre le calendrier. Traitez enfin les usages à plus fort enjeu en premier : recrutement, scoring, décisions automatisées sur des personnes.</p>
<p>Ce travail est surtout organisationnel. Il demande peu de technique et beaucoup de coordination entre juridique, informatique et métiers. Une ETI qui le prépare en 2027 évite de le subir dans l'urgence plus tard.</p>
<h2>Que peut apporter Axion-IA à une ETI ?</h2>
<p>Axion-IA est une start-up avec des collaborateurs. Elle accompagne les entreprises partout en France.</p>
<p>L'équipe peut vous aider à poser l'inventaire, à classer vos usages et à former vos collaborateurs. Elle ne remplace pas un avis juridique pour les cas à haut risque.</p>
<p>Pour échanger sur votre situation, <a href="/fr/contact">contactez l'équipe Axion-IA</a> ou consultez les <a href="/fr/tarifs">tarifs</a>. Retrouvez aussi les autres analyses du <a href="/fr/blog">blog</a>.</p>
<h2>Questions fréquentes</h2>
<h3>Une ETI doit-elle nommer un responsable de l'IA ?</h3><p>Le règlement ne l'impose pas sous ce titre. En pratique, désigner un responsable du suivi facilite l'inventaire, la documentation et la veille sur le calendrier.</p>
<h3>L'AI Act s'applique-t-il aux outils grand public utilisés par les salariés ?</h3><p>Oui, si l'entreprise les utilise dans son activité. L'inventaire doit donc inclure les outils adoptés spontanément par les équipes.</p>
<h2>Sources</h2><ol><li><a href="https://eur-lex.europa.eu/eli/reg/2024/1689/oj" rel="noopener">Règlement (UE) 2024/1689 sur l'intelligence artificielle, texte officiel (EUR-Lex)</a></li><li><a href="https://digital-strategy.ec.europa.eu/fr/policies/regulatory-framework-ai" rel="noopener">Commission européenne, cadre réglementaire de l'IA</a></li><li><a href="https://www.cnil.fr/fr/intelligence-artificielle" rel="noopener">CNIL, dossier intelligence artificielle</a></li></ol>$axion_corps$,
    "body_json" = NULL,
    "updated_at" = CURRENT_TIMESTAMP
WHERE "locale" = 'fr' AND "slug" = 'ai-act-impact-eti-france-2026';

UPDATE "article_translations"
SET "title" = '3 quick-wins IA opérationnels en 2027',
    "excerpt" = 'Trois usages d''IA simples à tester en PME en 2027, avec une méthode pour décider vite et sans lourd projet.',
    "meta_title" = '3 quick-wins IA opérationnels en 2027',
    "meta_description" = 'Trois usages d''IA simples à lancer en PME en 2027 : tâches répétitives, assistant de service client, tableau de bord. Méthode et précautions.',
    "body" = $axion_corps$<p>Un quick-win IA est un usage simple, testé sur une tâche réelle en quelques semaines. En 2027, trois candidats reviennent souvent en PME : automatiser les tâches répétitives, préparer les réponses du service client et construire un tableau de bord. Choisissez-en un, mesurez le temps gagné, puis décidez de la suite.</p>
<h2>Qu'est-ce qu'un quick-win IA, et comment le choisir ?</h2>
<p>Un quick-win se reconnaît à quatre traits. La tâche est fréquente, le résultat est vérifiable par un humain, les données sont accessibles et l'erreur coûte peu. Si l'un de ces traits manque, le projet n'est pas un quick-win. Il demande alors plus de préparation.</p>
<p>Fixez avant de commencer une mesure simple, comme le temps passé par semaine sur la tâche. Sans point de départ, vous ne saurez pas dire si l'essai a servi.</p>
<h2>Comment l'IA peut-elle automatiser vos tâches répétitives ?</h2>
<p>Les tâches répétitives sont le terrain le plus facile. L'IA peut résumer des comptes rendus ou trier des courriels. Elle peut aussi extraire les champs d'une facture ou rédiger un premier jet. Un collaborateur relit toujours le résultat avant envoi.</p>
<ul><li>Choisissez une tâche qui revient chaque semaine.</li><li>Rédigez une consigne claire et testez-la sur dix cas réels.</li><li>Faites relire chaque résultat par la personne responsable.</li></ul>
<h2>Un assistant peut-il aider votre service client ?</h2>
<p>Un assistant peut proposer des réponses aux questions fréquentes. Le plus prudent est de le faire d'abord en interne : il suggère une réponse, l'agent la valide. Vous évitez ainsi qu'une erreur parte chez un client.</p>
<p>Si l'assistant dialogue directement avec vos clients, l'AI Act demande de les informer qu'ils échangent avec une IA. Prévoyez cette mention dès la conception et un moyen simple de joindre un humain.</p>
<h2>À quoi sert un tableau de bord assisté par l'IA ?</h2>
<p>Un tableau de bord rassemble vos chiffres clés au même endroit. L'IA peut y ajouter une synthèse en langage courant : ce qui a changé depuis la semaine dernière et pourquoi cela mérite attention. Elle ne remplace pas la vérification des chiffres sources.</p>
<p>Commencez par deux ou trois indicateurs dont vous maîtrisez la source. Un tableau trop ambitieux se paie en temps de maintenance et finit par ne plus être lu.</p>
<h2>Quelles précautions prendre avant de lancer un essai ?</h2>
<p>Ne saisissez jamais de données personnelles ou confidentielles dans un outil que vous n'avez pas validé. La CNIL publie des recommandations sur l'IA et la protection des données. Informez aussi vos équipes de ce qu'elles peuvent ou non confier à un outil.</p>
<p>Prévoyez enfin une date de bilan. Après quatre semaines, vous gardez l'usage, vous l'ajustez ou vous l'arrêtez. Cette décision claire protège votre budget et votre temps.</p>
<h2>Comment Axion-IA peut-elle vous aider ?</h2>
<p>Axion-IA est une start-up avec des collaborateurs. Elle accompagne les entreprises partout en France.</p>
<p>L'équipe peut vous aider à choisir le premier usage, à former les personnes concernées et à mesurer le résultat.</p>
<p>Pour échanger sur votre situation, <a href="/fr/contact">contactez l'équipe Axion-IA</a> ou consultez les <a href="/fr/tarifs">tarifs</a>. Retrouvez aussi les autres analyses du <a href="/fr/blog">blog</a>.</p>
<h2>Questions fréquentes</h2>
<h3>Combien de temps faut-il pour tester un quick-win ?</h3><p>Quelques semaines suffisent en général pour un premier essai sur une tâche précise. Le bilan se fait sur le temps gagné et la qualité du résultat relu.</p>
<h3>Faut-il informer les clients quand un assistant leur répond ?</h3><p>Oui. L'article 50 de l'AI Act demande d'informer la personne qu'elle échange avec un système d'IA, sauf si cela est évident.</p>
<h2>Sources</h2><ol><li><a href="https://www.cnil.fr/fr/intelligence-artificielle" rel="noopener">CNIL, dossier intelligence artificielle</a></li><li><a href="https://eur-lex.europa.eu/eli/reg/2024/1689/oj" rel="noopener">Règlement (UE) 2024/1689 sur l'intelligence artificielle (EUR-Lex)</a></li><li><a href="https://digital-strategy.ec.europa.eu/fr/policies/regulatory-framework-ai" rel="noopener">Commission européenne, cadre réglementaire de l'IA</a></li></ol>$axion_corps$,
    "body_json" = NULL,
    "updated_at" = CURRENT_TIMESTAMP
WHERE "locale" = 'fr' AND "slug" = '3-quick-wins-ia-operationnels-2026';

UPDATE "article_translations"
SET "title" = 'Audit conformité AI Act France 2027 pour PME',
    "excerpt" = 'Les étapes d''un audit de conformité à l''AI Act pour une PME française en 2027, et ce qu''il faut préparer avant.',
    "meta_title" = 'Audit conformité AI Act France 2027 pour PME',
    "meta_description" = 'Comment se déroule un audit de conformité à l''AI Act en 2027 pour une PME : inventaire, classement des risques, documentation, plan d''action.',
    "body" = $axion_corps$<p>Un audit de conformité à l'AI Act vérifie, système par système, ce que votre PME utilise. Il compare cet usage à ce que le règlement demande. Il suit quatre étapes : inventaire, classement des risques, contrôle de la documentation et plan d'action. Il aboutit à un rapport priorisé, pas à un simple constat.</p>
<h2>Pourquoi une PME doit-elle s'intéresser à l'AI Act en 2027 ?</h2>
<p>L'AI Act est le règlement européen 2024/1689. Il s'applique aux PME comme aux grands groupes. Les règles arrivent par étapes depuis 2025 ; août 2026 était la date prévue pour la majorité des obligations. La Commission a proposé en novembre 2025 de décaler certaines échéances pour le haut risque : vérifiez le calendrier en vigueur avant de fixer vos priorités.</p>
<p>Ce calendrier peut évoluer. La bonne attitude consiste à se préparer sans attendre : l'inventaire de vos outils est utile quelle que soit la date retenue au final.</p>
<h2>Quelles sont les étapes d'un audit de conformité ?</h2>
<ul><li>Inventaire : tous les systèmes d'IA utilisés, achetés ou développés, avec leur finalité.</li><li>Classement : rattachement de chaque système à un niveau de risque.</li><li>Documentation : notices, consignes de supervision humaine, information des personnes.</li><li>Plan d'action : écarts relevés, priorités et responsables.</li></ul>
<p>Un audit sérieux croise des entretiens avec les métiers et un examen des outils. Les déclarations seules ne suffisent pas, car des outils d'IA entrent souvent dans l'entreprise sans validation.</p>
<h2>Quels écarts relève-t-on le plus souvent ?</h2>
<p>Les écarts les plus fréquents sont simples. Il n'existe pas de liste des outils d'IA utilisés. Aucune règle d'usage n'a été écrite pour les équipes. Les chatbots n'indiquent pas qu'ils sont des IA. La supervision humaine des décisions automatisées n'est pas décrite.</p>
<p>Ces points se corrigent sans projet lourd. Une liste, une charte d'usage d'une page et une mention de transparence couvrent déjà une bonne part du sujet.</p>
<h2>Que dit l'article 50 sur les chatbots ?</h2>
<p>L'article 50 demande d'informer les personnes qu'elles échangent avec un système d'IA, sauf si c'est évident. Pour un chatbot sur votre site, affichez une mention claire avant le premier message. Conservez une trace de ce choix dans votre documentation.</p>
<p>La Commission prépare des lignes directrices et des codes de bonne pratique sur la transparence. Consultez-les sur sa page officielle avant de figer votre formulation.</p>
<h2>Que contient le rapport remis à la fin ?</h2>
<p>Le rapport liste vos systèmes, leur niveau de risque et les écarts constatés. Il propose un ordre de traitement et nomme un responsable par action. Il vous sert ensuite de base de suivi interne et de preuve de votre démarche.</p>
<p>Un audit n'est pas un avis juridique. Pour un système à haut risque ou un doute sur la qualification, faites relire le point par un juriste.</p>
<h2>Comment Axion-IA accompagne-t-elle les PME ?</h2>
<p>Axion-IA est une start-up avec des collaborateurs. Elle accompagne les entreprises partout en France.</p>
<p>L'équipe peut conduire l'inventaire, aider au classement et former vos collaborateurs. Les cas qui demandent une analyse juridique sont orientés vers un conseil adapté.</p>
<p>Pour échanger sur votre situation, <a href="/fr/contact">contactez l'équipe Axion-IA</a> ou consultez les <a href="/fr/tarifs">tarifs</a>. Retrouvez aussi les autres analyses du <a href="/fr/blog">blog</a>.</p>
<h2>Questions fréquentes</h2>
<h3>Un audit est-il obligatoire pour une PME ?</h3><p>L'AI Act n'impose pas d'audit sous ce nom. Il impose des obligations selon votre rôle et le niveau de risque. L'audit sert à les identifier et à les traiter.</p>
<h2>Sources</h2><ol><li><a href="https://eur-lex.europa.eu/eli/reg/2024/1689/oj" rel="noopener">Règlement (UE) 2024/1689 sur l'intelligence artificielle, texte officiel (EUR-Lex)</a></li><li><a href="https://digital-strategy.ec.europa.eu/fr/policies/regulatory-framework-ai" rel="noopener">Commission européenne, cadre réglementaire de l'IA</a></li><li><a href="https://www.cnil.fr/fr/intelligence-artificielle" rel="noopener">CNIL, dossier intelligence artificielle</a></li></ol>$axion_corps$,
    "body_json" = NULL,
    "updated_at" = CURRENT_TIMESTAMP
WHERE "locale" = 'fr' AND "slug" = 'audit-conformite-ai-act-france-2026';

UPDATE "article_translations"
SET "title" = 'Formation IA Tourcoing : 10 points pour choisir en 2027',
    "excerpt" = 'Dix questions à poser avant de choisir une formation IA à Tourcoing, pour une TPE ou une PME des Hauts-de-France.',
    "meta_title" = 'Formation IA Tourcoing : 10 points pour choisir en 2027',
    "meta_description" = 'Dix questions à poser avant de choisir une formation IA à Tourcoing en 2027 : public, contenu, pratique, suivi, sécurité des données.',
    "body" = $axion_corps$<p>Pour choisir une formation IA à Tourcoing, comparez les offres sur dix points plutôt que sur un classement. Les plus utiles sont le public visé et la part de pratique. Comptez aussi les cas d'usage de votre métier et le suivi après la session. Testez toujours l'offre sur une tâche réelle de votre équipe.</p>
<h2>Pourquoi comparer les formations IA par critères plutôt que par classement ?</h2>
<p>Un classement suppose que toutes les équipes ont les mêmes besoins. Ce n'est pas le cas à Tourcoing ni ailleurs. Une équipe RH, un atelier et un commerce de détail n'attendent pas la même chose d'une formation à l'IA.</p>
<p>Les dix points ci-dessous vous permettent de comparer des offres de natures différentes : cours en ligne, atelier en entreprise, accompagnement sur mesure. Notez chaque offre sur chaque point avant de décider.</p>
<h2>Quels sont les dix points à vérifier avant de choisir ?</h2>
<ul><li>Le public visé : dirigeants, managers, équipes métier ou profils techniques.</li><li>Le niveau de départ demandé : aucun prérequis ou bases déjà acquises.</li><li>La part de pratique : exercices sur vos propres tâches ou exemples génériques.</li><li>Les cas d'usage de votre métier : RH, marketing, logistique, commerce, administratif.</li><li>Le format : en entreprise, à distance ou mixte, et la durée réelle.</li><li>Le suivi après la session : questions, relecture, point de bilan.</li><li>La place donnée à la sécurité des données et au RGPD.</li><li>La place donnée à l'AI Act et à la transparence.</li><li>La clarté du programme : objectifs, durée, supports remis.</li><li>La possibilité d'un essai ou d'un échange préalable avec l'intervenant.</li></ul>
<h2>Quel format convient à une équipe de TPE ou de PME ?</h2>
<p>Un format en entreprise convient bien quand l'équipe travaille ensemble sur les mêmes outils. Les exercices partent alors de vos documents et de vos habitudes. Un cours à distance convient à une personne autonome qui veut progresser à son rythme.</p>
<p>Pour installer de nouvelles pratiques, la répétition compte plus que la durée. Deux demi-journées espacées de quelques semaines donnent souvent plus que une journée isolée.</p>
<h2>Comment juger une formation après la session ?</h2>
<p>Mesurez ce qui change dans le travail, pas seulement la satisfaction. Notez après quatre à douze semaines trois repères. Comptez les outils utilisés chaque semaine. Estimez le temps gagné. Relevez les usages devenus habituels. Cela suffit pour un premier bilan.</p>
<p>Désigner un référent IA dans l'équipe aide à tenir ce suivi. Cette personne recueille les questions, partage les bonnes consignes et signale les usages à encadrer.</p>
<h2>Que faut-il savoir sur les données et la réglementation ?</h2>
<p>Avant toute session, décidez quelles données les participants ont le droit de saisir dans un outil d'IA. Évitez les données personnelles et les informations confidentielles. La CNIL publie des conseils pratiques sur l'IA et le RGPD.</p>
<p>L'AI Act demande aussi de former les personnes qui utilisent l'IA et d'informer celles qui échangent avec elle. Une bonne formation en parle clairement.</p>
<h2>Où trouver de l'information locale à Tourcoing ?</h2>
<p>La ville de Tourcoing et la CCI Hauts-de-France publient des informations sur les actions de soutien aux entreprises du territoire. Consultez leurs sites pour connaître les rencontres et ateliers proposés près de chez vous.</p>
<p>Axion-IA est une start-up avec des collaborateurs. Elle accompagne les entreprises partout en France.</p>
<p>Pour échanger sur votre situation, <a href="/fr/contact">contactez l'équipe Axion-IA</a> ou consultez les <a href="/fr/tarifs">tarifs</a>. Retrouvez aussi les autres analyses du <a href="/fr/blog">blog</a>.</p>
<h2>Questions fréquentes</h2>
<h3>Une formation en ligne suffit-elle pour une équipe ?</h3><p>Elle peut suffire pour une première découverte individuelle. Pour changer les pratiques d'une équipe, des exercices sur vos propres tâches et un suivi sont plus efficaces.</p>
<h3>Faut-il être technicien pour suivre une formation IA ?</h3><p>Non. Beaucoup de formations visent des profils métier sans prérequis technique. Vérifiez le niveau demandé dans le programme.</p>
<h2>Sources</h2><ol><li><a href="https://www.cnil.fr/fr/intelligence-artificielle" rel="noopener">CNIL, dossier intelligence artificielle</a></li><li><a href="https://hautsdefrance.cci.fr/" rel="noopener">CCI Hauts-de-France</a></li><li><a href="https://www.tourcoing.fr/" rel="noopener">Ville de Tourcoing</a></li></ol>$axion_corps$,
    "body_json" = NULL,
    "updated_at" = CURRENT_TIMESTAMP
WHERE "locale" = 'fr' AND "slug" = 'formation-ia-tourcoing-top-10';

UPDATE "article_translations"
SET "title" = 'Formation IA Saint-Étienne : le guide pas-à-pas 2027',
    "excerpt" = 'Sept étapes concrètes pour organiser une formation IA dans votre entreprise à Saint-Étienne en 2027.',
    "meta_title" = 'Formation IA Saint-Étienne : le guide pas-à-pas 2027',
    "meta_description" = 'Sept étapes pour organiser une formation IA à Saint-Étienne en 2027 : diagnostic, objectifs, format, contenu, référent, suivi.',
    "body" = $axion_corps$<p>Pour organiser une formation IA à Saint-Étienne, suivez sept étapes. Observez d'abord les tâches de votre équipe. Fixez ensuite des objectifs précis, choisissez un format, bâtissez un contenu pratique, désignez un référent interne et mesurez les résultats. Chaque étape reste courte et peut démarrer cette semaine.</p>
<h2>Comment diagnostiquer les besoins réels de votre équipe ?</h2>
<p>Listez les tâches qui reviennent chaque semaine : comptes rendus, devis, courriels types, recherches, rapports. Pour chacune, notez le temps passé et la personne concernée. Les tâches longues, répétitives et faciles à vérifier sont les plus adaptées.</p>
<p>Demandez aussi qui utilise déjà un outil d'IA, et lequel. Vous découvrirez des usages spontanés qu'il faudra encadrer. Ce diagnostic prend souvent une heure avec chaque équipe.</p>
<h2>Quels objectifs fixer pour la formation ?</h2>
<p>Un bon objectif décrit un changement observable. Par exemple : rédiger un premier jet de compte rendu avec un outil d'IA, puis le relire. Évitez les objectifs vagues comme « comprendre l'IA ».</p>
<p>Reliez chaque objectif à un métier de votre territoire. Un atelier industriel, un commerce ou un cabinet de services n'ont pas les mêmes usages prioritaires. Deux ou trois objectifs suffisent pour une première session.</p>
<h2>Quel format choisir : en entreprise, à distance ou mixte ?</h2>
<p>Le format en entreprise convient aux équipes opérationnelles, car les exercices utilisent vos propres documents. Un accompagnement individuel convient à un dirigeant ou à un manager qui veut avancer sur ses dossiers. Le format à distance convient aux personnes autonomes.</p>
<p>Quel que soit le format, prévoyez au moins deux temps espacés de quelques semaines. Le second permet de corriger les consignes à partir de ce qui a réellement été essayé.</p>
<h2>Comment structurer le contenu pédagogique ?</h2>
<p>Une journée type alterne apports courts et exercices. On commence par les bases et les limites des outils. On travaille ensuite des consignes sur des cas réels. On termine par la sécurité des données et la transparence.</p>
<ul><li>Bases : ce que l'IA fait bien, ce qu'elle invente, pourquoi tout se relit.</li><li>Pratique : consignes, essais et corrections sur vos propres tâches.</li><li>Cadre : données à ne pas saisir, mention d'information, règles d'usage.</li></ul>
<p>Pour les cas plus avancés, on peut relier un outil à vos documents internes afin qu'il réponde à partir d'eux. Ce sujet demande de maîtriser les droits d'accès.</p>
<h2>Pourquoi désigner un référent IA interne ?</h2>
<p>Un référent IA est un collaborateur qui entretient la dynamique après la formation. Il recueille les questions, partage les bonnes consignes et signale les usages à encadrer. Il n'a pas besoin d'être technicien. Il doit surtout être curieux et reconnu par ses collègues.</p>
<p>Sans relais interne, les bonnes pratiques s'effacent en quelques semaines. Un point mensuel d'une demi-heure suffit souvent à les entretenir.</p>
<h2>Comment mesurer les résultats et durer ?</h2>
<p>Fixez trois points de contrôle à 30, 60 et 90 jours. Comptez les usages devenus habituels, le temps gagné estimé et les difficultés rencontrées. Ajustez ensuite le programme avec les équipes concernées.</p>
<p>À partir de ces mesures, bâtissez une feuille de route sur douze mois : nouveaux usages, nouvelles personnes formées, règles à mettre à jour. Ne la figez pas, car les outils changent vite.</p>
<h2>Où trouver de l'aide locale et comment contacter Axion-IA ?</h2>
<p>La ville de Saint-Étienne et l'INSEE publient des données sur le tissu économique local. Elles vous aident à situer votre secteur. Pour une aide pratique, interrogez aussi votre chambre de commerce.</p>
<p>Axion-IA est une start-up avec des collaborateurs. Elle accompagne les entreprises partout en France.</p>
<p>Pour échanger sur votre situation, <a href="/fr/contact">contactez l'équipe Axion-IA</a> ou consultez les <a href="/fr/tarifs">tarifs</a>. Retrouvez aussi les autres analyses du <a href="/fr/blog">blog</a>.</p>
<h2>Questions fréquentes</h2>
<h3>Combien de personnes former en premier ?</h3><p>Commencez par un petit groupe volontaire d'une équipe. Il testera les consignes et servira de relais auprès des autres.</p>
<h3>Faut-il former aussi les dirigeants ?</h3><p>Oui. Les dirigeants fixent les règles d'usage et arbitrent les priorités. Un échange individuel peut leur convenir mieux qu'une session collective.</p>
<h2>Sources</h2><ol><li><a href="https://www.insee.fr/" rel="noopener">INSEE, statistiques officielles</a></li><li><a href="https://www.saint-etienne.fr/" rel="noopener">Ville de Saint-Étienne</a></li><li><a href="https://www.cnil.fr/fr/intelligence-artificielle" rel="noopener">CNIL, dossier intelligence artificielle</a></li></ol>$axion_corps$,
    "body_json" = NULL,
    "updated_at" = CURRENT_TIMESTAMP
WHERE "locale" = 'fr' AND "slug" = 'formation-ia-saint-etienne-guide-pratique';

UPDATE "article_translations"
SET "title" = 'Formation IA Houilles : former vos équipes en PME en 2027',
    "excerpt" = 'Ce qu''une PME de Houilles peut attendre d''une formation à l''IA en 2027, et comment la mettre en place.',
    "meta_title" = 'Formation IA Houilles : former vos équipes en PME en 2027',
    "meta_description" = 'Former vos équipes à l''IA en PME à Houilles en 2027 : bénéfices attendus, méthode, référent IA, données personnelles et AI Act.',
    "body" = $axion_corps$<p>Une formation IA aide une PME de Houilles à utiliser des outils d'IA au quotidien : rédaction, tri de documents, préparation de réponses. Elle fonctionne si elle part de vos propres tâches. Un référent interne doit l'entretenir. Les données sensibles doivent rester protégées.</p>
<h2>Que peut apporter l'IA à une PME de Houilles ?</h2>
<p>L'IA générative aide surtout sur les tâches de texte : premiers jets, résumés, reformulations, classement de documents. Elle fait gagner du temps quand un humain relit le résultat. Elle ne remplace pas votre expertise et peut se tromper avec aplomb.</p>
<p>Les gains varient selon les métiers et les outils. Mesurez-les chez vous, sur une tâche précise, avant de généraliser. Aucun chiffre venu d'ailleurs ne vaut une mesure faite dans votre équipe.</p>
<h2>Comment se déroule une formation adaptée à une PME ?</h2>
<p>Elle commence par un échange sur vos tâches et vos outils. La session alterne ensuite explications courtes et exercices sur vos documents. Elle se termine par des consignes écrites que vos équipes réutilisent, et par une date de bilan.</p>
<ul><li>Avant : repérer deux ou trois tâches à fort potentiel.</li><li>Pendant : s'exercer sur vos propres cas, avec relecture.</li><li>Après : suivre le temps gagné et les difficultés rencontrées.</li></ul>
<h2>À quoi sert un référent IA dans votre équipe ?</h2>
<p>Le référent IA est un collaborateur qui entretient les bonnes pratiques après la formation. Il aide ses collègues, rassemble les consignes qui marchent et signale les usages à encadrer. Cette personne n'a pas besoin d'un profil technique. Elle doit surtout être curieuse et reconnue par ses collègues.</p>
<p>Dans une petite structure, ce rôle peut représenter une heure par semaine. Il évite que la formation reste sans suite et que chacun invente ses propres règles.</p>
<h2>Quels secteurs et quels usages privilégier ?</h2>
<p>Chaque métier a ses usages. L'immobilier peut rédiger des annonces. Le juridique peut préparer des synthèses de contrats. Les ressources humaines rédigent des offres d'emploi. Le commerce prépare des réponses clients. Partez d'un usage de votre métier plutôt que d'un exemple générique.</p>
<p>Pour sensibiliser la direction sans lancer de programme, une intervention courte, comme une conférence ou une table ronde, peut suffire. Elle permet de décider ensuite en connaissance de cause.</p>
<h2>Comment protéger les données personnelles ?</h2>
<p>Avant d'utiliser un outil d'IA avec des données de clients ou de salariés, faites trois vérifications. Contrôlez la base légale. Vérifiez le lieu de traitement. Relisez les conditions du fournisseur. La CNIL recommande de documenter ces traitements dans votre registre.</p>
<p>Posez une règle simple : pas de données personnelles ni d'informations confidentielles dans un outil non validé. Rappelez-la à chaque nouvelle personne qui rejoint l'équipe.</p>
<h2>Que change l'AI Act pour votre PME ?</h2>
<p>L'AI Act demande d'informer les personnes qui échangent avec un système d'IA et de former celles qui l'utilisent. Il classe aussi les systèmes par niveau de risque. La plupart des usages de bureautique relèvent du risque limité ou minimal.</p>
<p>Le calendrier de certaines obligations a fait l'objet d'une proposition de report. Consultez la page officielle de la Commission européenne pour connaître la date applicable.</p>
<p>Axion-IA est une start-up avec des collaborateurs. Elle accompagne les entreprises partout en France.</p>
<p>Pour échanger sur votre situation, <a href="/fr/contact">contactez l'équipe Axion-IA</a> ou consultez les <a href="/fr/tarifs">tarifs</a>. Retrouvez aussi les autres analyses du <a href="/fr/blog">blog</a>.</p>
<h2>Questions fréquentes</h2>
<h3>Une PME de quelques personnes peut-elle se former à l'IA ?</h3><p>Oui. Une petite équipe progresse vite si elle part de ses propres tâches. Un référent interne assure ensuite le suivi.</p>
<h3>Peut-on saisir des données clients dans un outil d'IA ?</h3><p>Seulement si l'outil est validé et si la base légale du traitement est claire. Dans le doute, n'y saisissez aucune donnée personnelle.</p>
<h2>Sources</h2><ol><li><a href="https://www.cnil.fr/fr/intelligence-artificielle" rel="noopener">CNIL, dossier intelligence artificielle</a></li><li><a href="https://digital-strategy.ec.europa.eu/fr/policies/regulatory-framework-ai" rel="noopener">Commission européenne, cadre réglementaire de l'IA</a></li><li><a href="https://eur-lex.europa.eu/eli/reg/2024/1689/oj" rel="noopener">Règlement (UE) 2024/1689 sur l'intelligence artificielle (EUR-Lex)</a></li></ol>$axion_corps$,
    "body_json" = NULL,
    "updated_at" = CURRENT_TIMESTAMP
WHERE "locale" = 'fr' AND "slug" = 'formation-ia-houilles-pme';

UPDATE "article_translations"
SET "title" = 'Formation IA Angers : quelle formule pour votre profil ?',
    "excerpt" = 'Cinq profils d''entreprises angevines et la formule de formation IA qui correspond à chacun en 2027.',
    "meta_title" = 'Formation IA Angers : quelle formule pour votre profil ?',
    "meta_description" = 'Dirigeant, équipe RH, manager ou ETI à Angers : quelle formation IA choisir en 2027 ? Profils, critères et suivi après la session.',
    "body" = $axion_corps$<p>À Angers, la bonne formation IA dépend de votre profil. Un dirigeant cherche à décider sans se perdre dans la technique. Une équipe RH veut gagner du temps sur le recrutement. Un manager veut alléger les tâches répétitives. Choisissez une formule qui travaille sur vos propres tâches et prévoit un suivi.</p>
<h2>Pourquoi la formation IA devient-elle prioritaire à Angers ?</h2>
<p>Les outils d'IA entrent dans les entreprises par les usages personnels des salariés. Sans cadre, chacun utilise ses propres outils et ses propres règles. Former les équipes permet de choisir les usages utiles et d'écarter ceux qui exposent vos données.</p>
<p>L'AI Act demande aussi de former les personnes qui utilisent l'IA. Cette exigence de maîtrise de l'IA est en vigueur depuis février 2025. Elle concerne les entreprises angevines comme toutes les autres.</p>
<h2>Quelle formule pour un dirigeant ?</h2>
<p>Un dirigeant a besoin de repères pour décider : ce que l'IA fait bien, ses limites, les risques, les questions à poser. Un accompagnement individuel sur ses propres dossiers convient mieux qu'un cours collectif. Il peut aussi apprendre à présenter la démarche à ses équipes.</p>
<h2>Quelle formule pour une équipe RH ?</h2>
<p>Une équipe RH peut utiliser l'IA pour rédiger des offres d'emploi, préparer des entretiens ou synthétiser des retours. Le tri automatique de candidatures est un sujet à haut risque dans l'AI Act. Il demande de la prudence, une supervision humaine et un avis juridique.</p>
<h2>Quelle formule pour un manager opérationnel ?</h2>
<p>Un manager gagne du temps sur les comptes rendus, les plannings, les courriels types et les synthèses. Une session pratique sur ses propres documents suffit pour démarrer. Un point de bilan quelques semaines plus tard permet de corriger les consignes.</p>
<h2>Quelle formule pour une PME qui explore, ou une ETI qui structure ?</h2>
<p>Une PME qui explore commence par un échange de diagnostic. Il repère une première tâche à confier à l'IA et évite de disperser l'effort. Une ETI qui veut structurer un programme interne forme d'abord un groupe de référents, puis diffuse par équipe.</p>
<p>Dans les deux cas, l'inventaire des usages et une charte d'usage d'une page sont les premiers livrables utiles. Ils servent aussi de base pour l'AI Act.</p>
<h2>Quels secteurs angevins en tirent parti en priorité ?</h2>
<p>Le commerce, la logistique, l'immobilier et les services administratifs reviennent souvent. Leurs tâches sont riches en documents, en courriels et en données de suivi. Ce sont des terrains favorables aux premiers essais.</p>
<p>Pour connaître l'actualité économique locale, consultez le site de la ville d'Angers et celui de la CCI de Maine-et-Loire.</p>
<h2>Comment juger une offre de formation et son suivi ?</h2>
<p>Vérifiez quatre choses. Regardez la part d'exercices sur vos tâches et la clarté du programme. Vérifiez la place donnée aux données et à la réglementation. Demandez quel suivi suit la session. Demandez comment l'effet sera mesuré dans vos équipes.</p>
<p>Mesurez après quelques semaines les outils utilisés, le temps gagné estimé et les usages devenus habituels. Un référent interne peut tenir ce suivi.</p>
<p>Axion-IA est une start-up avec des collaborateurs. Elle accompagne les entreprises partout en France.</p>
<p>Pour échanger sur votre situation, <a href="/fr/contact">contactez l'équipe Axion-IA</a> ou consultez les <a href="/fr/tarifs">tarifs</a>. Retrouvez aussi les autres analyses du <a href="/fr/blog">blog</a>.</p>
<h2>Questions fréquentes</h2>
<h3>Quel profil devrait se former en premier ?</h3><p>Un petit groupe volontaire, souvent managers et dirigeants, car ils fixent les règles d'usage et servent de relais aux équipes.</p>
<h3>Le tri de CV par IA est-il permis ?</h3><p>Il relève du haut risque dans l'AI Act. Il exige une supervision humaine et des précautions. Faites valider votre projet avant de le lancer.</p>
<h2>Sources</h2><ol><li><a href="https://www.angers.fr/" rel="noopener">Ville d'Angers</a></li><li><a href="https://www.maine-et-loire.cci.fr/" rel="noopener">CCI de Maine-et-Loire</a></li><li><a href="https://eur-lex.europa.eu/eli/reg/2024/1689/oj" rel="noopener">Règlement (UE) 2024/1689 sur l'intelligence artificielle (EUR-Lex)</a></li></ol>$axion_corps$,
    "body_json" = NULL,
    "updated_at" = CURRENT_TIMESTAMP
WHERE "locale" = 'fr' AND "slug" = 'formation-ia-angers';

UPDATE "article_translations"
SET "title" = 'Audit conformité IA RGPD à Gonesse : le point en 2027',
    "excerpt" = 'Ce que vérifie un audit de conformité IA et RGPD pour une entreprise de Gonesse, et comment s''y préparer en 2027.',
    "meta_title" = 'Audit conformité IA RGPD à Gonesse : le point en 2027',
    "meta_description" = 'Audit de conformité IA et RGPD pour les entreprises de Gonesse en 2027 : étapes, rôle de la CNIL, lien avec l''AI Act, préparation.',
    "body" = $axion_corps$<p>Un audit de conformité IA et RGPD vérifie que vos outils d'IA respectent la protection des données et l'AI Act. Il recense les outils, les données traitées et les risques. Il propose ensuite un plan d'action. Une entreprise de Gonesse le prépare en rassemblant ses outils, ses contrats et son registre.</p>
<h2>Pourquoi auditer vos outils d'IA au regard du RGPD ?</h2>
<p>Un outil d'IA traite souvent des données personnelles : noms, courriels, échanges avec des clients, données de salariés. Le RGPD s'applique alors comme pour tout autre traitement. La CNIL publie des recommandations sur l'IA que vous pouvez suivre.</p>
<p>L'audit vérifie la base légale, l'information des personnes, la durée de conservation, les sous-traitants et la sécurité. Il révèle aussi les outils adoptés sans validation, souvent la première source de risque. Vous obtenez une vue claire de ce qui circule vraiment dans l'entreprise.</p>
<h2>Quelles sont les étapes d'un audit ?</h2>
<ul><li>Inventaire des outils d'IA et des traitements de données associés.</li><li>Examen des contrats, des conditions des fournisseurs et du lieu de traitement.</li><li>Contrôle du registre des traitements et de l'information des personnes.</li><li>Examen des mesures de sécurité, avec les recommandations de l'ANSSI comme repère.</li><li>Plan d'action priorisé avec un responsable par action.</li></ul>
<h2>Quel est le rôle de la CNIL ?</h2>
<p>La CNIL est l'autorité française de protection des données. Elle publie des guides et des recommandations sur l'IA et le RGPD, et peut contrôler les organismes. Ses publications sont le premier repère pour documenter vos choix.</p>
<p>Elle recommande de documenter les traitements liés à l'IA. Consultez son site pour les fiches à jour, car ses recommandations évoluent.</p>
<h2>Que change l'AI Act pour une entreprise de Gonesse ?</h2>
<p>L'AI Act s'ajoute au RGPD sans le remplacer. Il classe les systèmes d'IA par niveau de risque. Il demande d'informer les personnes qui échangent avec une IA. Il demande aussi de former les utilisateurs. Une même situation peut relever des deux textes, et vous devez alors traiter les deux.</p>
<p>La Commission a proposé de repousser certaines échéances pour le haut risque. Vérifiez le calendrier sur sa page officielle avant de planifier vos travaux.</p>
<h2>Comment préparer votre entreprise à un audit ?</h2>
<p>Rassemblez la liste des outils d'IA utilisés, même ceux testés par une seule personne. Retrouvez les contrats et les conditions des fournisseurs. Sortez votre registre des traitements. Identifiez qui, dans l'entreprise, connaît chaque usage.</p>
<p>Préparez ensuite deux ou trois questions précises pour l'auditeur. Un audit sert davantage quand il part d'un besoin réel. Citons un projet de chatbot ou de tri de documents.</p>
<h2>Quelle fréquence pour renouveler l'audit ?</h2>
<p>Il n'existe pas de rythme imposé par un texte. Un contrôle annuel convient à beaucoup d'entreprises. Refaites-en un dès qu'un nouvel outil d'IA arrive, qu'un usage change ou que la réglementation évolue.</p>
<p>Axion-IA est une start-up avec des collaborateurs. Elle accompagne les entreprises partout en France.</p>
<p>Pour échanger sur votre situation, <a href="/fr/contact">contactez l'équipe Axion-IA</a> ou consultez les <a href="/fr/tarifs">tarifs</a>. Retrouvez aussi les autres analyses du <a href="/fr/blog">blog</a>.</p>
<h2>Questions fréquentes</h2>
<h3>Un audit IA remplace-t-il l'avis d'un juriste ?</h3><p>Non. Il identifie les écarts et prépare le travail. Pour une qualification délicate, un avis juridique reste nécessaire.</p>
<h3>Faut-il tenir un registre pour les outils d'IA ?</h3><p>Si l'outil traite des données personnelles, le traitement doit figurer à votre registre, comme tout traitement soumis au RGPD.</p>
<h2>Sources</h2><ol><li><a href="https://www.cnil.fr/fr/intelligence-artificielle" rel="noopener">CNIL, dossier intelligence artificielle</a></li><li><a href="https://cyber.gouv.fr/" rel="noopener">ANSSI (cyber.gouv.fr), recommandations de sécurité</a></li><li><a href="https://eur-lex.europa.eu/eli/reg/2024/1689/oj" rel="noopener">Règlement (UE) 2024/1689 sur l'intelligence artificielle (EUR-Lex)</a></li></ol>$axion_corps$,
    "body_json" = NULL,
    "updated_at" = CURRENT_TIMESTAMP
WHERE "locale" = 'fr' AND "slug" = 'audit-conformite-ia-rgpd-gonesse';

-- 3) Texte brut recalculé depuis le nouveau corps (balises retirées, espaces réduits).
UPDATE "article_translations"
SET "body_text" = btrim(regexp_replace(regexp_replace("body", '<[^>]+>', ' ', 'g'), '\s+', ' ', 'g'))
WHERE "locale" = 'fr'
  AND "slug" IN (
  'ai-act-impact-eti-france-2026',
  '3-quick-wins-ia-operationnels-2026',
  'audit-conformite-ai-act-france-2026',
  'formation-ia-tourcoing-top-10',
  'formation-ia-saint-etienne-guide-pratique',
  'formation-ia-houilles-pme',
  'formation-ia-angers',
  'audit-conformite-ia-rgpd-gonesse'
  );

-- 4) Date de modification des 8 articles (articles.updated_at).
UPDATE "articles" a
SET "updated_at" = CURRENT_TIMESTAMP
FROM "article_translations" t
WHERE t."article_id" = a."id"
  AND t."locale" = 'fr'
  AND t."slug" IN (
  'ai-act-impact-eti-france-2026',
  '3-quick-wins-ia-operationnels-2026',
  'audit-conformite-ai-act-france-2026',
  'formation-ia-tourcoing-top-10',
  'formation-ia-saint-etienne-guide-pratique',
  'formation-ia-houilles-pme',
  'formation-ia-angers',
  'audit-conformite-ia-rgpd-gonesse'
  );

-- 5) Champs de l'article qui décrivaient l'ancien texte : FAQ, réponse directe, temps de lecture ; citations détachées (jamais supprimées).
UPDATE "articles" a
SET "faq_json" = NULL,
    "direct_answer" = NULL,
    "reading_time" = (
      SELECT GREATEST(1, round(
               COALESCE(array_length(regexp_split_to_array(btrim(t."body_text"), '\s+'), 1), 0) / 200.0
             ))::int
        FROM "article_translations" t
       WHERE t."article_id" = a."id" AND t."locale" = 'fr')
WHERE a."id" IN (SELECT "article_id" FROM "maj_8_articles_sauvegarde" WHERE "locale" = 'fr');

UPDATE "content_citations"
SET "articleId" = NULL
WHERE "articleId" IN (SELECT "article_id" FROM "maj_8_articles_sauvegarde" WHERE "locale" = 'fr');
