# Étude : contrôle central des doublons (FAQ et paragraphes)

Étude en lecture seule, 2026-12-03. Aucun code modifié.

## Réponse courte

**Non, il n'y a pas de système central.** Il existe plusieurs contrôles, chacun écrit pour un cas. Ils ne partagent ni code, ni base de questions, ni seuil. **Aucun ne compare les questions de FAQ entre pages**, et aucun ne compare les paragraphes de toutes les pages du site.

## Ce qui existe (fichiers)

| Contrôle | Où | Ce qu'il compare | Quand |
|---|---|---|---|
| Titres proches (Levenshtein 0,85), mot-clé + ville sur 90 j, empreinte du sujet | `src/server/content-gen/quality/dedup-guard.ts` (appelé `content-gen-worker.ts:459`) | titres et mots-clés des jobs | avant l'IA |
| Plan h2/h3 (SimHash) | `dedup/outline-simhash.ts`, appelé `content-gen-worker.ts:1358` | structure des titres | avant publication |
| Plagiat par 5 mots (Jaccard 0,30 ; RSS 0,10) | `quality/plagiarism.ts`, appelé `content-gen-worker.ts:1293` | texte de l'article vs 50 articles récents (`bodyText` seulement, `:230-241`) | avant publication |
| Sujet par embeddings (SimHash Voyage, cosine 0,85) | `dedup/topic-fingerprint.ts`, `embedding-similarity.ts`, `persist-article-embedding.ts` | sujet de l'article ; s'arrête sans clé Voyage | à la génération / publication |
| Hub ville vs 5 pages verticales (Jaccard 3 mots > 0,4) | `generators/anti-duplicate-check.ts`, appelé `ville-hub-copy.ts:771` | pitch et réponse directe | à la génération |
| Porte qualité des villes (Jaccard 5 mots ≤ 0,3 entre villes, nom de ville retiré) | `villes/porte-qualite-ville.ts` | texte visible de chaque ville (FAQ comprise) | **éteinte par défaut** (`VILLES_PORTE_QUALITE_ACTIVE`) |
| Mesure d'unicité des villes (phrases / shingles rares) | `scripts/villes/compute-ville-uniqueness.ts`, `scripts/t4-similarity-check.ts` | copies villes | **à la main**, pas en CI |
| Test des fiches locales | `src/content/villes/qualite-indexation.ts` + `__tests__` | fiches locales (40 villes) | tests |
| Surveillance quotidienne | `queue/workers/content-similarity-monitor-worker.ts`, forme dans `content-gen/paires-similaires.ts` | **titres seulement** (Jaccard), top 100 paires | cron 04:30 UTC, page « Détection de doublons » |
| FAQ dans un même article | `components/content-gen/faq-page-unique.ts` (test `tests/unit/blog/faq-page-unique.spec.tsx`) | FAQ du corps vs `faqJson` (un seul FAQPage) | rendu |
| Qualité d'un item FAQ | `shared/faq-items.ts` (`validateFaqItem`) | longueur, bouche-trous | publication |

## Couvert / pas couvert

**Couvert** : titres d'articles, sujets, plan, plagiat article contre article récent, hub ville contre ses verticales, villes entre elles (mais contrôle éteint).

**Pas couvert** :
1. **Questions de FAQ répétées** entre pages (articles, villes, services, galerie) : rien ne les compare. Les copies villes avaient « les mêmes 5 questions » (en-tête de `compute-ville-uniqueness.ts`).
2. **FAQ d'un article** : `faqJson` est un champ séparé ; le plagiat ne lit que `bodyText`, donc la FAQ n'est pas comparée.
3. **Galerie** : la FAQ est un gabarit fixe (`image-faq.service.ts`, utilisée par `galerie/[slug]/page.tsx:329`), sans contrôle de répétition. Même chose pour les textes de services (`src/content/implementation*.ts`) : seulement des tests de contenu, pas de comparaison.
4. **Paragraphes répétés** entre types de pages (service vs ville vs article) : seul le plagiat article/article existe.
5. **Pas de base commune** : trois fonctions Jaccard recopiées (`plagiarism.ts`, `anti-duplicate-check.ts`, le worker de surveillance), des seuils différents (0,30 / 0,4 / 0,3).
6. **Contrôles hors ligne** (scripts, test des fiches) : rien ne bloque une PR ou une publication.

## Plan le plus simple

Idée : **un seul module pur + un seul test CI**, sans nouvelle table ni service.

1. **Un module** `src/server/content-gen/dedup/registre-textes.ts` : prend des « blocs » `{ page, type: "faq-question" | "paragraphe", texte }`, les normalise (minuscules, sans accents, nom de ville/service remplacé par un jeton, jetons de prix résolus), et rend des empreintes. Il réutilise `shingles` / `jaccardEnsembles` existants (on supprime les copies, pas de 4e version).
2. **Questions de FAQ** : comparaison exacte après normalisation + Jaccard ≥ 0,8. Règle : une même question ne doit apparaître que sur N pages (par ex. 3) ; au-delà, signalée.
3. **Paragraphes** : empreinte par paragraphe de 25 mots ou plus ; un paragraphe présent sur plus de N pages est du « boilerplate » signalé.
4. **Une source de blocs par famille**, en lecture seule : fiches ville (`FICHES_LOCALES`, `copy/`), contenus services (`src/content`), FAQ galerie (gabarit), articles (`Article.faqJson` + `bodyText`). Chaque famille n'a qu'une fonction « donne-moi tes blocs ».
5. **Un test Vitest** `tests/unit/seo/aucun-doublon-central.spec.ts` qui charge toutes les familles et échoue au-dessus d'un **cliquet** (taux mesuré aujourd'hui + marge), comme le fait déjà `bundle:check`. Le seuil ne monte plus, il ne fait que baisser.
6. **Au publish d'un article** : le worker appelle le même module sur la FAQ et le corps du nouvel article contre les textes existants. Il bloque si une question est déjà utilisée sur plus de N pages.
7. **Rapport** : réutiliser la page « Détection de doublons » existante (`paires-similaires.ts`) en ajoutant le type de bloc, au lieu de créer une nouvelle page.
8. **Étape 0 avant tout code** : lancer une mesure à blanc (script lecture seule) pour chiffrer les doublons réels par famille, puis décider des seuils avec Will.

Ordre conseillé : 8, puis 1 + 5 (le plus utile pour peu de code), puis 6, puis 7. Allumer `VILLES_PORTE_QUALITE_ACTIVE` reste une décision de Will, indépendante.

## Limites de cette étude

Lecture du code seulement : aucune mesure sur les données de production, aucun script lancé. Les FAQ de services et de galerie n'ont été lues que par leur point d'entrée.
