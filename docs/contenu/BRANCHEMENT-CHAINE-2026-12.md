# Brancher la chaîne éditoriale sur le plan 365 (conception, décembre 2026)

- **Statut** : conception seule, rédigée le 5 décembre 2026. Aucun code n'est écrit par ce document.
- **Référence de lecture** : `origin/main` au commit `99a8b2b0` (#3023). Le code de la chaîne (`src/server/content-gen/chaine/**`) est identique entre ce commit et la base locale de la branche ; seuls `prisma/schema.prisma`, `coolify-drapeau.yml` et `plan-365/donnees.ts` diffèrent, et ils ont été lus sur `origin/main`. Les PR ouvertes ont été lues sur leurs branches : #3024 (`claude/plan365-publication-auto`), #3025 (`claude/plan365-5-par-jour`), #3026 (`claude/depot-plan365-1c`).
- **Les numéros de ligne** sont ceux de `origin/main` à cette date. Ils dériveront avec le code.
- **Migration Prisma : aucune n'est nécessaire.** Toutes les tables dont la chaîne a besoin existent déjà (`ContenuBesoin`, `ContenuBrief`, `ContenuFait`, `ContenuRefus`, `ContenuResultat`, `ContenuProposition`, `CostLedger.role`, `ReviewQueue`, `ContentGenJob`), ainsi que le statut `running_qa`.

> **⛔ TROIS POINTS BLOQUANTS À TRANCHER AVANT DE CODER (STOP & ASK, voir § 7)**
>
> 1. **Sans note de terrain, la voie API ne produit aucun article.** Le stratège rend `pas_de_matiere` sans aucun appel si `noteTerrain` fait moins de 40 caractères (`chaine/roles/strateg-brief.ts:285`, `NOTE_TERRAIN_MIN_CARACTERES = 40` en `:49`). Le plan 365 ne contient aucune note de terrain : la colonne « angle unique » est une intention éditoriale, **pas** un constat réel, et l'y substituer serait fabriquer de la matière. Il faut une note par sujet, saisie par Will.
> 2. **La porte qualité, câblée comme aujourd'hui, ne peut jamais rendre « publiable ».** `contexteDepuisEnv` (`porte-qualite/observation.ts:97-111`) pose `etatLiens` et `pageProprietaire` à « indisponible », et ne fournit ni `voisinsSemantiques` ni `intention`. B13 (`criteres/maillage.ts:29,57`), B06 (`criteres/unicite.ts:17-25`) et B05 (`criteres/intention.ts:13-18`) rendent donc `non_evalue`, ce qui est un échec fermé. Le point final de publication emploie le même contexte (`porte-qualite/point-final.ts:172`). Conséquences : dans la chaîne, la porte mène à `en_attente` (`contrat-porte.ts:427-429`) et jamais à la relecture ; dans #3024, la condition « porte » n'est jamais remplie, donc la publication automatique ne se déclenche jamais. Il faut un lot qui branche les vraies sources (lot L3).
> 3. **Un article publié sans relecture humaine naît `noindex`.** `tierNaissancePublication` (`quality/relecture-obligatoire.ts:71-77`) rend `tier_2_noindex_follow` sans `reviewedBy`. Le sitemap du blog ne liste que `tier_1_indexable` (`app/sitemap-blog.xml/route.ts:8`), et le ping IndexNow n'est envoyé que pour `tier_1_indexable` (`content-publish-worker.ts:1475`). Un article publié par la voie automatique de #3024 serait donc **en ligne, mais ni indexable, ni dans le sitemap, ni signalé à IndexNow**. Changer cette règle affaiblit la garde C2 : c'est une décision de Will, pas un détail de branchement.

---

## 1. Ce qui existe dans le code

### 1.1 Ce qui est construit, et qui l'appelle

Méthode : chaque export a été cherché par `grep` hors de son dossier, tests exclus. La garde `chaine/roles/contrat-roles.spec.ts:27-46` échoue dès qu'un fichier situé hors de `content-gen/chaine` contient la chaîne de caractères `chaine/roles`. Cette garde est aujourd'hui verte : **aucun rôle n'a d'appelant.**

| Module                                                         | Rôle                                                                                                                                                                                     | Appelant réel en production                                                                                                                                                                              |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `chaine/orchestrateur.ts` (`lancerContenu`, l. 232)            | C10 : états `besoin → brief → faits → redige → critique → verifie → edite → porte → a_relire \| abandonne`, 2 réécritures au plus, 3 $ par contenu, porte en échec fermé                 | **aucun**                                                                                                                                                                                                |
| `chaine/journee.ts` (`lancerJournee`, l. 85)                   | Rythme du jour : 3 au plus (`SUJETS_PAR_JOUR_MAX`), file de relecture arrêtée à 10, 2 $ réservés au pilotage, chaque contenu réserve 3 $                                                  | **aucun**. Seule la constante `FILE_RELECTURE_MAX` est importée, par `plan-365/plan-365.ts:11`                                                                                                           |
| `chaine/roles/chercheur-besoins.ts` (R1)                       | Réserve de besoins                                                                                                                                                                       | indirect : `alimenterReserveBesoins` (`reserve-besoins-io.ts:219`) n'a **aucun** appelant                                                                                                               |
| `roles/strateg-brief.ts` (R2)                                  | Brief, angle, plan Hn, faits à collecter, liens internes                                                                                                                                 | **aucun**                                                                                                                                                                                                |
| `roles/collecteur-faits.ts` (R3)                               | Dossier de preuves avec web_search et web_fetch                                                                                                                                          | **aucun**                                                                                                                                                                                                |
| `roles/redacteur.ts` (R4)                                      | Rédaction et réécriture ciblée                                                                                                                                                           | **aucun**                                                                                                                                                                                                |
| `roles/expert-critique.ts` (R5)                                | Critique d'un dirigeant de PME                                                                                                                                                           | **aucun**                                                                                                                                                                                                |
| `roles/verificateur-faits.ts` (R6)                             | Vérification de chaque affirmation, test des liens                                                                                                                                       | **aucun**                                                                                                                                                                                                |
| `roles/editeur-forme.ts` (R7)                                  | Forme, sans toucher au fond ni aux chiffres                                                                                                                                              | **aucun**                                                                                                                                                                                                |
| `chaine/contrat-porte.ts`                                      | Contrat chaîne ↔ porte (`actionApresVerdict`, `publicationAutorisee`, `refusDepuisVerdict`)                                                                                              | appelé seulement par l'orchestrateur, donc **aucun** appel effectif                                                                                                                                      |
| `chaine/publication-auto.ts`                                   | C16 : publication automatique par type (50 relus, borne basse de Wilson ≥ 85 %, échantillon 10 %)                                                                                       | **aucun**. #3024 ne l'emploie pas : elle crée sa propre règle, `plan-365/publication-auto.ts`                                                                                                           |
| `chaine/reserve-besoins*.ts`                                   | Réserve et saisie manuelle                                                                                                                                                               | `enregistrerBesoins`, appelé par `actions/content-gen/besoins.ts:22` (saisie à la console) ; `alimenterReserveBesoins` : aucun appelant                                                                   |
| `chaine/vue-console*.ts`                                       | Entonnoir, refus, coût par rôle                                                                                                                                                          | `actions/content-gen/chaine-editoriale.ts:13,30`, et la page `content-gen/chaine-editoriale/page.tsx`                                                                                                    |
| `chaine/analyse-hebdo/**`                                      | C15 : analyste hebdomadaire (Opus)                                                                                                                                                       | **branché** : `queue/workers/content-chaine-analyse-worker.ts:19,47-48`, cron dans `queue/queues.ts:2074-2083`, derrière `CONTENT_CHAINE_EDITORIALE`                                                    |
| `chaine/citations-ia.ts`                                       | Citations IA (panel, Bing indisponible)                                                                                                                                                  | **branché** : `content-gen/suivi/tache.ts:26`, derrière `CONTENT_CHAINE_EDITORIALE` (`citations-ia.ts:24,40`)                                                                                            |
| `chaine/codes-refus.ts`                                        | Liste fermée des codes de refus                                                                                                                                                          | lu par la chaîne et par la console                                                                                                                                                                       |

**À savoir : allumer `CONTENT_CHAINE_EDITORIALE` a déjà des effets aujourd'hui.** L'analyse hebdomadaire se met à tourner (un appel Opus par semaine, `anthropicProvider` sans réservation, `analyse-hebdo/appel-anthropic.ts:12-29`), la lecture des citations IA commence dans le suivi, et la console accepte les décisions sur les propositions (`actions/content-gen/chaine-editoriale.ts:56`).

### 1.2 Ce qui manque pour qu'un article traverse vraiment la chaîne

| Manque                                                     | Constat dans le code                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| L'appel réel au modèle (`AppelModele`)                     | C'est un type injecté (`roles/commun.ts:143-146`), sans implémentation. Ce qui existe : la réservation `assertPlafondsClaude` (`providers/blog-claude.ts:182`), le solde `solderReservation` (`blog-claude-ledger.ts`), l'appel avec outils web `appelerMessagesApi` (`clients/claude-search.ts:117`). Le modèle est le gabarit à suivre (`fact-check/verificateur-deux-phases.ts:97-200`). **Mais** `MODELES` de `blog-claude.ts:35-39` n'admet Opus que sous le rôle `relecture`, qui est compté dans `jugeMaxJour` (`:225-226`), et un appel dont `model` diffère de `MODELES[role]` est refusé (`:205-207`). |
| Le rôle dans `CostLedger.role`                             | La colonne existe (`schema.prisma`, `CostLedger.role`), mais `reserverCout` (`blog-claude-ledger.ts:212`) ne l'écrit pas. La vue « coût par rôle » de la console (`vue-console-io.ts`, filtre `role: { not: null }`) restera vide tant que ce n'est pas fait.                                                                                                                                                                                                                                                                                       |
| L'adaptateur porte réelle → `SortiePorte`                  | La vraie porte rend un `VerdictPorte` (`porte-qualite/types.ts:157-166` : `statut`, `preuves[]`, `motifs`). La chaîne attend un `SortiePorte` (`chaine/contrat-porte.ts:129-136` : `etat`, `preuve`, `section`). **La vraie porte ne rend pas de `section`** : tout échec corrigeable mène donc à l'abandon pour cause non localisable (`contrat-porte.ts:472-478`).                                                                                                                                                                                  |
| Le contexte réel de la porte                               | Voir le point bloquant n° 2 en tête : B05, B06 et B13 rendent `non_evalue`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Les ports `urlCouvrante` et `pageProprietaire`             | `chargerCarteRequetes` existe (`strategie/carte-requetes-source.ts:41`, employé par l'équipe dans `content-gen-worker.ts:745`).                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Le port `testerLien`                                       | Aucun module réutilisable n'a été trouvé dans `content-gen/` (recherche de `testerLien`, `verifierLien`, `checkUrl`). Il est à écrire.                                                                                                                                                                                                                                                                                                                                                                                                                  |
| La reprise après panne                                     | L'orchestrateur garde son état en mémoire. Les jobs de génération ont `attempts: 5` (`queue/job-options.ts:27`) et `drainFailedJobs` relance les échecs (`recovery/backlog-recovery.ts:291`). Un job de la chaîne relancé repartirait du début et paierait une seconde fois.                                                                                                                                                                                                                                                                       |
| Les champs de publication                                  | La chaîne produit `titre` (= `structure.h1`), `metaDescription` (réponse directe coupée à 155 caractères, `orchestrateur.ts:203`), `directAnswer`, `bodyHtml` et `faq`. Le reste de `GeneratorOutput` (`generators/types.ts:83-113`) manque : `slug`, `metaTitle`, `bodyText`, `tags`, `keyTakeaway`, les scores. Le stratège calcule bien une URL cible (`strateg-brief.ts:485`, `slugify(motCle)`), mais ne la rend pas comme slug.                                                                                                                 |
| La note de terrain                                         | Voir le point bloquant n° 1 en tête.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |

### 1.3 SEO, GEO, données structurées, liens internes, images, indexation

| Sujet                         | Ce qui existe et où                                                                                                                                                                                                                                                                                                                                                                       | Ce que la chaîne doit apporter                                                                                                                                                                                                                |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Titres Hn                     | Plan Hn par gabarit : `roles/structure-hn.ts`. Le rédacteur refuse tout `<h1>` (`redacteur.ts:57-58`). La porte vérifie B11a, B11b et B11c.                                                                                                                                                                                                                                                    | Rien de neuf. Pour le plan 365, le H1 doit être la question du plan (règle de `blog_from_title` et de #3026) : il faut forcer `structure.h1 = sujet.question` ou refuser un brief qui s'en écarte (§ 3.2).                                    |
| Titre et méta-description     | Titre : `clampTitle` (`quality/article-quality.ts`) ; méta : `metaDescriptionDepuis` (`orchestrateur.ts:203`). B12 dans la porte.                                                                                                                                                                                                                                                          | Remplir `metaTitle` et `slug` dans l'adaptateur de sortie (§ 3.2).                                                                                                                                                                           |
| URL                           | `slug` du générateur, puis `buildArticlePath` (`indexing/url-builder.ts`) à la publication.                                                                                                                                                                                                                                                                                                 | Slug = `slugify(motCle du plan)`, tel que le calcule déjà le stratège.                                                                                                                                                                        |
| Données structurées           | Rendues **par la page**, à partir de l'article : `lib/seo-content-gen-factories.ts` (`buildBlogPostingJsonLd`, l. 286), `lib/seo/gabarits-articles-jsonld.ts` (« chaque champ reprend un contenu visible ; ni avis, ni note, ni prix », l. 5-8).                                                                                                                                       | **Aucune.** La chaîne ne produit pas de JSON-LD. Une donnée structurée doit refléter un contenu visible, et sa génération reste du ressort de la page.                                                                                        |
| Liens internes                | Le stratège propose `liensInternes` (`strateg-brief.ts:120,369-371`, `/fr/…` seulement, jamais `/appel`) ; le rédacteur et l'éditeur n'admettent que ceux-là (`redacteur.ts:299-313`, `editeur-forme.ts:104,175`). Après publication, `injectDeepArticleLinks` (`content-publish-worker.ts:1046-1052`). B13 dans la porte.                                                                 | Fournir au stratège la colonne « liens internes » du plan (§ 3.2), et un `etatLiens` réel à la porte (lot L3).                                                                                                                               |
| Images                        | Image principale tirée de la banque d'images, sans IA générative (`content-gen-worker.ts:997-1012`), puis `injectBodyImages` à la publication (`content-publish-worker.ts:1040-1045`). Le dépôt (#3026) pose `heroImage*: null` (`depot.ts:289-292`).                                                                                                                                     | Voie API : rien, l'étape du worker reste en aval. Voie dépôt : passer par la même sélection dans la tâche de relecture (lot L6). Le texte alternatif est une métadonnée que Google demande de relire (§ 2).                                   |
| Sitemap                       | `app/sitemap-blog.xml/route.ts` : seulement `tier_1_indexable`.                                                                                                                                                                                                                                                                                                                             | Rien. Voir le point bloquant n° 3.                                                                                                                                                                                                            |
| IndexNow (Bing, Yandex…)      | `enqueueIndexingForTier1` (`indexing/enqueue.ts`), si `INDEXNOW_KEY` est posée, seulement pour `tier_1_indexable` (`content-publish-worker.ts:1475-1490`).                                                                                                                                                                                                                              | Rien : un ping par publication, c'est déjà le cas.                                                                                                                                                                                            |
| Google                        | Sitemap, et `sitemaps.submit` derrière `GSC_SITEMAP_SUBMIT_ENABLED` (`indexing/sitemap-submit.ts`). L'API Indexing n'est jamais appelée pour un article : `estUrlEligibleIndexingApiGoogle` n'admet que `/carrieres/` (`indexing/enqueue.ts`, commentaire en `content-publish-worker.ts:1466-1468`).                                                                                    | **Ne rien ajouter.** L'API Indexing est réservée à `JobPosting` et `BroadcastEvent` (§ 2).                                                                                                                                                    |
| Bing                          | IndexNow ; un client Bing Webmaster existe (`seo/bing-wmt-client.ts`) ; le rapport « AI Performance » est déclaré indisponible (`citations-ia.ts:31`, `RAISON_BING_AI_INDISPONIBLE`).                                                                                                                                                                                                        | Rien de neuf.                                                                                                                                                                                                                                 |
| GEO et citations par les IA   | Format citable imposé au rédacteur (réponse directe, chiffre daté et sourcé, `redacteur.ts:70-80`) ; mesure : `citations-ia.ts` et `ContenuResultat`.                                                                                                                                                                                                                                       | Rien de spécifique « pour l'IA » (§ 2).                                                                                                                                                                                                       |

---

## 2. Ce que disent les documentations officielles (consultées le 5 décembre 2026)

**Limite de la vérification.** Dans cette session, l'outil de lecture n'a pu joindre ni `developers.google.com`, ni `www.bing.com`, ni `www.indexnow.org` (domaines hors du réseau autorisé, erreur `ENOTFOUND`). Les pages officielles ont donc été lues **par les extraits de recherche** de leurs propres URL, et non en texte intégral. Pour lever ce doute, il faut autoriser ces domaines puis relire les pages avant le lot L3. Seules les règles qui viennent d'une page officielle sont retenues comme règles ; ce qui ne vient que de la presse spécialisée est marqué « secondaire » et ne fonde aucune règle.

| N° | Règle officielle                                                                                                                                                                                                                                                                                                   | Source (consultée le 05/12/2026)                                                                                                                                                                            | Conséquence pour la chaîne                                                                                                                                                                                                                                                                                            |
| -- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| G1 | AI Overviews et AI Mode : une page est éligible comme lien si elle est **indexée et peut s'afficher avec un extrait**. Aucune exigence technique en plus, aucune optimisation spéciale requise ; les fondamentaux du SEO s'appliquent. Les contrôles d'extrait et `noindex` s'appliquent aussi aux fonctionnalités d'IA. | https://developers.google.com/search/docs/appearance/ai-features ; https://developers.google.com/search/docs/fundamentals/ai-optimization-guide                                                              | La chaîne **contrôle** : la page est indexable (point bloquant n° 3), aucun `nosnippet` ni `max-snippet` restrictif. Elle **ne fait pas** : pas de `llms.txt` « pour l'IA », pas de découpage en blocs, pas de balisage spécial.                                                                                     |
| G2 | Rapport « Search Generative AI performance » dans la Search Console (impressions dans AI Overviews et AI Mode).                                                                                                                                                                                                    | https://developers.google.com/search/blog/2026/06/gen-ai-performance-reports                                                                                                                                | Mesure des résultats (`ContenuResultat.affichagesIa`). L'existence d'une API pour ces données n'a **pas** été vérifiée : rien d'automatique ne doit en dépendre.                                                                                                                                                     |
| G3 | Contenu généré par IA : la précision, la qualité et la pertinence comptent, **métadonnées comprises** (`<title>`, méta-description, données structurées, texte alternatif des images). Les données structurées doivent suivre les règles générales et celles de chaque fonctionnalité, puis être validées. | https://developers.google.com/search/docs/fundamentals/using-gen-ai-content                                                                                                                                 | Le vérificateur (R6) et la relecture humaine portent sur titre, méta et texte alternatif, pas seulement sur le corps. La révision du 01/10/2026 (« vérifier les faits à la main avant de publier ») n'est confirmée que par la presse (secondaire) : elle appuie la relecture humaine, mais ne fonde pas de règle ici. |
| G4 | Spam, « scaled content abuse » : générer **beaucoup de pages sans valeur ajoutée**, par IA ou autrement, enfreint la politique. Depuis le 15/05/2026, tenter de **manipuler les réponses d'IA générative** de Search est aussi du spam.                                                                             | https://developers.google.com/search/docs/essentials/spam-policies ; https://developers.google.com/search/blog/2024/03/core-update-spam-policies                                                            | La chaîne **ne fait pas** : pas de volume pour le volume, pas de page par variante de requête (règle « une requête = une URL » du stratège, `strateg-brief.ts:291-298`), pas de texte caché ni d'instruction destinée aux modèles (B15). Le rythme reste borné (§ 5).                                                    |
| G5 | L'API Indexing de Google **ne sert qu'aux pages `JobPosting` et `BroadcastEvent`** (dans un `VideoObject`).                                                                                                                                                                                                       | https://developers.google.com/search/apis/indexing-api/v3/using-api                                                                                                                                         | **Interdit** d'envoyer un article à l'API Indexing. Le garde-fou existe déjà (`indexing/enqueue.ts`, `estUrlEligibleIndexingApiGoogle`) ; un test doit le verrouiller pour les articles de la chaîne.                                                                                                                   |
| G6 | Données structurées FAQ et HowTo : depuis 2023, les résultats enrichis FAQ sont réservés aux sites gouvernementaux et de santé, et les résultats HowTo ont disparu ; un balisage inutilisé « ne pose pas de problème » mais n'a aucun effet visible. La fin complète des résultats FAQ le 07/05/2026 n'est confirmée que par la presse (secondaire). | https://developers.google.com/search/blog/2023/08/howto-faq-changes                                                                                                                                          | La chaîne **ne crée pas** de nouveau type de schéma pour gagner un affichage, et n'ajoute pas de `HowTo`. La FAQ reste un contenu visible fondé sur de vraies questions (`faqPrevue`), pas un balisage pour un résultat enrichi.                                                                                       |
| G7 | Sitemaps : Google ignore `priority` et `changefreq` ; il n'emploie `lastmod` que s'il est exact. `lastmod` doit bouger pour un changement significatif (texte principal, données structurées, liens). Le point d'accès « ping » des sitemaps est retiré.                                                              | https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap ; https://developers.google.com/search/blog/2023/06/sitemaps-lastmod-ping                                                | Une réécriture de forme seule, sans changement du corps, ne change pas `dateModified` (règle déjà prévue au mode mise à jour, conception § 11). Pas de « ping » de sitemap.                                                                                                                                          |
| B1 | Bing : IndexNow aide les systèmes d'IA à citer la version la plus récente d'une page. Rapport « AI Performance » en aperçu public (citations dans Copilot et Bing, sans clics).                                                                                                                                    | https://blogs.bing.com/webmaster/February-2026/Introducing-AI-Performance-in-Bing-Webmaster-Tools-Public-Preview ; https://blogs.bing.com/webmaster/July-2025/Keeping-Content-Discoverable-with-Sitemaps-in-AI-Powered-Search | Un ping IndexNow à la publication et à chaque mise à jour **réelle**, jamais pour une URL inchangée. C'est déjà le comportement du code.                                                                                                                                                                             |
| B2 | Bing Webmaster Guidelines, réécrites en février 2026 : elles couvrent Copilot et les citations, nomment le GEO, ajoutent une section « Prompt Injection and AI Manipulation ». **Texte officiel non lu** (domaine bloqué) : contenu connu par la presse seulement.                                                 | https://www.bing.com/webmasters/help/webmasters-guidelines-30fba23a (non joignable) ; secondaire : searchenginejournal.com, seroundtable.com                                                                 | Retenu à titre de précaution, sans en faire une règle : aucune instruction cachée destinée aux modèles dans une page (déjà B15).                                                                                                                                                                                       |

**Folklore, à ne pas retenir** : `llms.txt` comme facteur de citation, un schéma « pour l'IA », le découpage en blocs, la densité de mots-clés, `speakable` sur un blog en français, les « ratios » de citations IA tirés d'études d'outils. Google dit explicitement que rien de spécial n'est requis (G1).

**Ce que la chaîne contrôle**, en résumé : faits datés et sourcés (R3, R6), réponse directe en tête, une requête = une URL, titre, méta et texte alternatif relus, liens internes existants et indexables, aucun lien `/appel`, page indexable avec extrait, IndexNow à la publication.

**Ce que la chaîne ne fait pas** : publier en masse, créer une page par variante, ajouter un schéma non éligible ou qui ne reflète pas la page, appeler l'API Indexing pour un article, signer « relu par » sans relecture réelle (B14), changer `lastmod` sans changement réel, glisser du texte destiné aux modèles.

---

## 3. Plan de branchement, derrière `CONTENT_CHAINE_EDITORIALE`

### 3.1 Interrupteurs existants (relevés dans le code)

| Variable                                | Lue par                                                                                                         | Effet                                                                                              |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `CONTENT_CHAINE_EDITORIALE`             | `roles/interrupteur.ts:11,29` ; analyse hebdomadaire (worker et console) ; citations IA (`citations-ia.ts:24`) | Interrupteur général. Seule la valeur `"true"` exacte allume.                                      |
| `CONTENT_CHAINE_ROLE_CHERCHEUR`         | `roleAllume("chercheur")` (`interrupteur.ts:37-42`) ; `reserve-besoins-io.ts:217`                               | R1                                                                                                 |
| `CONTENT_CHAINE_ROLE_STRATEG`           | idem, état `brief` (`orchestrateur.ts:175-182`)                                                                 | R2                                                                                                 |
| `CONTENT_CHAINE_ROLE_COLLECTEUR`        | idem, état `faits`                                                                                              | R3                                                                                                 |
| `CONTENT_CHAINE_ROLE_REDACTEUR`         | idem, état `redige`                                                                                             | R4                                                                                                 |
| `CONTENT_CHAINE_ROLE_EXPERT`            | idem, état `critique`                                                                                           | R5                                                                                                 |
| `CONTENT_CHAINE_ROLE_VERIFICATEUR`      | idem, état `verifie`                                                                                            | R6                                                                                                 |
| `CONTENT_CHAINE_ROLE_EDITEUR`           | idem, état `edite`                                                                                              | R7                                                                                                 |
| `CONTENT_CHAINE_THEMES_AGREGES`         | `interrupteur.ts:17,45-49` ; `reserve-besoins-io.ts:239`                                                        | Source « thèmes agrégés » de R1                                                                    |
| `CONTENT_CHAINE_SUIVI`                  | `calendly/page-origine.ts:30-33` (site), `content-suivi-worker.ts` (worker)                                     | Suivi des résultats (C12), distinct de la chaîne                                                   |
| Réglage console `chaine_editoriale`     | `journee.ts:16,33-37` (clé `ContentGenConfig`, `{ actif, sujetsParJour }`)                                      | Second verrou du rythme : `actif: false` par défaut                                                |
| Réglage console `publication_auto_par_type` | `publication-auto.ts:23`                                                                                    | C16, éteint (non branché)                                                                          |

Le nom des variables de rôle vient de `role.toUpperCase()` sur le type `RoleChaine` (`commun.ts:18-19`). Il n'existe donc pas de `CONTENT_CHAINE_ROLE_PORTE` : la porte n'est relue que par l'interrupteur général (`orchestrateur.ts:247`).

**Règle de branchement.** Un job passe par la chaîne seulement si la fonction pure `chaineDoitTraiter(inputPayload, env)` (nouvelle, lot L2) rend vrai : `CONTENT_CHAINE_EDITORIALE === "true"`, origine `plan365` présente (`relectureExigeeParOrigine`, `quality/relecture-obligatoire.ts`), et **tous** les rôles de la voie allumés (voie API : R2 à R7 ; voie dépôt : R5 à R7, plus R4 si la réécriture est permise, cf. § 7). Si un seul rôle de la voie est éteint, la chaîne ne démarre pas : on ne lance pas un contenu dont l'étape suivante est fermée d'avance, ce qui paierait le brief pour rien. **Éteint, le comportement est strictement celui d'aujourd'hui** : le code appelé est une fonction pure qui rend faux sans lire la base.

Le réglage console `chaine_editoriale` (`journee.ts`) borne le rythme de la voie API. La voie dépôt n'y est pas soumise : elle ne lance aucun brief, et un humain décide de chaque dépôt.

### 3.2 Voie (a) : génération par l'API

**Point d'insertion.** Dans le worker de génération (`queue/workers/content-gen-worker.ts`, `processJob`, l. 376), à l'endroit où l'article est produit : `let output: GeneratorOutput` (l. 949) puis `output = await genererArticle()` (l. 982). Pourquoi là :

- en amont, tout reste en place et s'applique : kill switch (l. 392), base de connaissances prête, anti-doublon avant l'IA, verrou du mot-clé ;
- en aval, tout reste en place aussi : image de la banque (l. 997), fact-check Claude (l. 1542-1570, qui pose le marqueur `factCheckClaudePasse`), doctrine, barrières, observation de la porte (l. 1997), choix de `nextStatus` (l. 1954, que modifie #3024) ;
- la garde « faits + porte » de #3024 se décide en aval et se rejoue au worker de publication. La chaîne n'y touche pas, donc rien n'est affaibli.

Pourquoi pas une file à part : le plan 365 enfile déjà ses sujets dans `content-gen` (`plan-365-io.ts`, port `enfiler`), et une file à part dupliquerait tout le pipeline aval, garde de publication comprise.

**Exclusivité avec l'équipe éditoriale.** Si la chaîne traite le job, `equipeOrchestree` (l. 733) doit valoir faux pour ce job. Sinon le job aurait deux briefs, deux dossiers et deux plafonds.

**Modification exacte (lot L4)** :

```ts
// content-gen-worker.ts, juste avant « let output: GeneratorOutput; » (l. 949)
const parChaine = chaineDoitTraiter(inputPayload, process.env); // pur, chaine/branchement/selection.ts
// … et `equipeOrchestree` (l. 733) devient `!parChaine && (…condition actuelle…)`.

if (parChaine) {
  const r = await produireParChaine({
    // chaine/branchement/execution-io.ts (hors de roles/)
    jobId: contentGenJobId,
    contentType,
    sujet: (inputPayload as { plan365: SujetPlan365Etendu }).plan365,
  });
  if (r.issue !== "a_relire") {
    await terminerJobChaine(contentGenJobId, r); // cancelled | needs_review | queued+report : § 3.4
    await libererVerrouMotCle();
    return;
  }
  output = r.sortie; // GeneratorOutput : la suite du worker est inchangée
} else if (suiviEquipe) {
  /* … code actuel … */
} else {
  output = await genererArticle();
}
```

**Signature de la façade** (nouveau fichier `src/server/content-gen/chaine/branchement/execution-io.ts`, placé dans `chaine/` pour respecter la garde `contrat-roles.spec.ts`, et dont le chemin ne contient pas `chaine/roles`) :

```ts
export type IssueChaineJob =
  | { readonly issue: "a_relire"; readonly sortie: GeneratorOutput; readonly coutUsd: number }
  | { readonly issue: "abandonne"; readonly code: CodeRefus; readonly raison: string; readonly coutUsd: number }
  | { readonly issue: "reporte" | "en_attente" | "a_trancher"; readonly detail: string; readonly coutUsd: number }
  | { readonly issue: "deja_traite"; readonly etat: string }; // idempotence, § 3.4

export async function produireParChaine(e: {
  readonly jobId: string;
  readonly contentType: string;
  readonly sujet: SujetPlan365Etendu;
}): Promise<IssueChaineJob>;
```

**Contrat de données.** `Besoin` (`orchestrateur.ts:67-73`) se construit ainsi, par une fonction pure `besoinDepuisSujetPlan365` (lot L2) :

| Champ de `Besoin`                    | Source                                                                                                                                                                      |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `contenuId`                          | `ContentGenJob.id`                                                                                                                                                          |
| `strateg.besoin`                     | `{ question: sujet.question, origine: "plan", reference: "plan365:v1:<id>" }`, au format `Question` d'`equipe/brief.ts`                                                    |
| `strateg.noteTerrain`                | **réglage `ContentGenConfig` `chaine_notes_terrain_plan365`** (`{ [id]: note }`), saisi par Will. Absent = `null` = `pas_de_matiere` **sans aucun appel**. Jamais rempli par l'angle du plan. |
| `strateg.questionsConnues`           | les mots-clés secondaires du plan, origine « plan » (pas des questions PAA inventées)                                                                                     |
| `strateg.donneePropreDisponible`     | `false` tant qu'aucune donnée propre réelle n'existe                                                                                                                        |
| `sujetSensible`                      | vrai si le plan signale le sujet « à vérifier » (AI Act, aides, CSE) ou si l'intention est réglementaire ; sinon faux                                                     |

Pour que l'angle, la longueur, les liens internes et les sources officielles du plan servent au brief (sans servir de matière), `SujetPlan365` doit être **étendu** de quatre champs facultatifs (`angle`, `longueurCible`, `liensInternes`, `sourcesOfficielles`). Cela passe par le script `scripts/contenu/plan-365-vers-ts.mjs` et la régénération de `plan-365/donnees.ts`. **`package.json` n'est pas touché** : le script `contenu:plan-365` existe déjà. Ces champs entrent dans le prompt du stratège comme **données** (`encadrerDonnees`, `commun.ts:260`), jamais comme consignes.

**Contraintes propres au plan 365** :

- **titre imposé** : si `brief.structure.h1` diffère de `sujet.question`, l'adaptateur garde la question et l'écrit au journal, comme le fait le dépôt (`depot.ts:158-162`) ;
- **slug** = `slugify(sujet.motCle)` ; une collision avec un slug publié est refusée en amont, par le pré-contrôle du plan ;
- **appel à l'action** : `structure.appelAction` doit valoir `sujet.cta`, sinon le brief est refusé (code `appel_incoherent`).

**Sortie** : `sortieDepuisContenu(contenu: ContenuARelire, sujet): GeneratorOutput` (pure, lot L2). Elle remplit `title`, `metaTitle` (`clampTitle(…, 49)`), `metaDescription`, `slug`, `directAnswer`, `bodyHtml` (passé par `sanitizeContentGenHtml`), `bodyText`, `faq`, `tags` (mot-clé et thème), et les scores avec les mêmes fonctions que le dépôt (`computeSeoScore`, `computeReadabilityFr`, `qualityFromScores`). Elle ajoute un objet `chaine` : `{ version, issue, coutUsd, parRole, reecritures, note, versionPorte, journal }`. **Elle ne pose jamais `factCheckClaudePasse`** : ce marqueur reste réservé au fact-check Claude en aval (§ 3.5).

**Ports réels** (`chaine/branchement/ports-io.ts`, lot L4) :

| Port                                    | Implémentation                                                                                                                                                                                                                                                                                       |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `appel`                                 | `creerAppelModeleChaine(jobId, contentType)` (lot L1). Elle réserve par `assertPlafondsClaude` (frais fixes : `maxRecherches × 0,01 $` + lectures), appelle `appelerMessagesApi` avec `web_search_20260318` et `web_fetch_20260318` si le rôle en demande, solde au coût réel avec le **rôle** dans `CostLedger.role`, et rend `{ texte, coutUsd, sources }`. Le jobId porte la réservation : le plafond jour et mois du blog Claude s'applique donc. |
| `maintenant`, `urlSite`                 | `new Date()`, `NEXT_PUBLIC_SITE_URL`                                                                                                                                                                                                                                                                 |
| `urlCouvrante`, `pageProprietaire`      | `chargerCarteRequetes()` (`strategie/carte-requetes-source.ts:41`), chargée une fois par job. Une erreur de lecture rend « couvert », donc un abandon fermé, jamais « libre ».                                                                                                                         |
| `testerLien`                            | à écrire : requête `HEAD` puis `GET` bornée (5 s, 3 redirections au plus, 200 attendu, même domaine de destination ou destination liée). Une erreur rend « mort ».                                                                                                                                     |
| `appelerPorte`                          | `evaluerPorte(contenuDepuisSortie(…), contextePorteReel(…))` puis `sortiePorteDepuisVerdict` (lot L3). Coût réel : 0 $ hors embeddings de B06 ; la réserve de 0,5 $ (`COUT_MAX_PORTE_DEFAUT_USD`, `orchestrateur.ts:51`) est gardée.                                                                     |
| `enregistrerRefus`                      | `prisma.contenuRefus.create` (`jobId`, `role`, `code`, `critere`, `sectionEnCause`, `preuve`, `coutDepenseUsd`, `versionPorte`, `tentative`)                                                                                                                                                         |
| `journaliser`                           | `logStep(jobId, "validation", "chaîne : <etat>", { cout, parRole })` et mise à jour de `ContenuBrief.statut` (une ligne par job, `jobId` renseigné)                                                                                                                                                  |
| `deposerEnRelecture`                    | **ne dépose pas** dans `ReviewQueue` : sur la voie API, le worker continue avec la sortie, et c'est lui qui pose `needs_review` et la fiche `ReviewQueue` comme aujourd'hui (l. 2070-2135). Le port écrit seulement le brief validé et les faits (`ContenuBrief.brief`, `ContenuFait`), en `upsert` par `jobId`. Il est idempotent. |

**Ordre des rôles** : celui de l'orchestrateur, inchangé. R2 (brief), R3 (faits), R4 (rédaction), puis la boucle R5 (critique), R6 (vérification), R7 (édition), porte ; réécriture ciblée par R4, deux au plus. R1 reste hors du chemin d'un contenu : il est hebdomadaire et alimente `ContenuBesoin`. Après la chaîne, l'aval du worker : image, fact-check Claude, doctrine, barrières, observation de la porte, statut.

### 3.3 Voie (b) : dépôt d'un article rédigé hors application (#3026)

**État de #3026.** Le script `depot/deposer.ts` crée en une transaction un `ContentGenJob` `needs_review` et une fiche `ReviewQueue` `pending` (`depot-io.ts:72-110`). Il fait tous les contrôles gratuits et consigne le verdict de la porte en mode ombre (`depot.ts:303-316`). Son contrat écrit : **« aucun appel payant »**.

**Point d'insertion.** Pas dans le script : il tourne par `docker exec` et doit rester gratuit et rapide. À la place, une étape qui n'existe que si la chaîne est allumée :

1. `depot-io.ts`, port `creer` : si `chaineDoitTraiterDepot(env)` rend vrai, le job est créé en **`running_qa`** (statut existant de l'énumération, aucune migration), **sans** fiche `ReviewQueue`. Il n'est donc ni approuvable ni publiable pendant la relecture. Puis une tâche est enfilée : `queue.add("chaine-relecture", { contentGenJobId }, { jobId: "chaine-relecture-<id>" })` dans la file `content-gen`.
2. Chaîne éteinte : comportement exact de #3026 (`needs_review` + fiche `pending`).
3. Le worker `content-gen` reçoit la tâche nommée `chaine-relecture`. **Un worker plus ancien ne connaît pas ce nom** : voir le risque D8b au § 7. La parade : n'émettre la tâche que dans une PR qui suit celle où le worker la sait traiter.

**Nouvelle entrée pure de l'orchestrateur** (lot L5), sans toucher à `lancerContenu` :

```ts
// chaine/orchestrateur.ts
export interface ArticleDepose {
  readonly contenuId: string;
  readonly titre: string;               // question du plan (imposée)
  readonly article: ArticleRedige;      // directAnswer, bodyHtml, faq depuis la sortie du dépôt
  readonly sourcesDeclarees: ReadonlyArray<{ url: string; titre: string }>;
  readonly structure: StructureBrief;   // reconstituée : planHn depuis les H2, liensInternes depuis les liens /fr/ présents
  readonly sujetSensible: boolean;
  readonly reecritureAutorisee: boolean; // décision de Will, § 7, Q5
}
export async function lancerRelecture(d: ArticleDepose, ports: PortsChaine): Promise<IssueContenu>;
```

**Ordre des rôles sur la voie dépôt** : R3, en mode « dossier depuis les sources déclarées » (`questionsFactuelles` = les affirmations chiffrées du texte, mêmes plafonds de recherche), puis R5, R6, R7, porte. Sans dossier complet, la vérification n'aurait rien sur quoi s'appuyer, d'où R3 en tête. R2 n'est pas lancé : l'auteur humain est la matière, et `pas_de_matiere` ne s'applique pas. Les corrections vont à R4 (`reecrireSections`) seulement si `reecritureAutorisee` ; sinon le contenu sort en `a_relire` avec la liste des corrections, visible dans la console.

**Issue** : `a_relire`. Le port `deposerEnRelecture` réécrit `outputJsonRaw` avec la sortie éditée et l'objet `chaine`, recalcule les scores, sélectionne l'image principale (même fonction que le worker, l. 997), passe le statut de `running_qa` à `needs_review` et crée la fiche `ReviewQueue` par `upsert` sur `jobId` (`@unique`), ce qui le rend idempotent. Toutes les autres issues mènent à `needs_review` : l'article humain n'est **jamais** annulé par la chaîne. Le motif est mis dans `errorMessage` (`chaine_<issue>_<code>`) et les refus vont dans `ContenuRefus`. Un humain tranche.

**Garde des faits sur le dépôt.** La règle #3024 exige le marqueur du fact-check Claude (`verifierConditionsAvantPorte`, `plan-365/publication-auto.ts`). Le dépôt n'en a pas, donc il n'est jamais publié automatiquement aujourd'hui. Pour ne rien affaiblir, la tâche `chaine-relecture` appelle **aussi** `decisionFactCheckClaude` (comme le worker, l. 1547-1564) quand `factCheckClaudeActif` vaut vrai, et pose le marqueur par le même code. R6 ne le pose jamais lui-même.

### 3.4 Points communs aux deux voies

**Éteint = inchangé.** `chaineDoitTraiter` et `chaineDoitTraiterDepot` sont pures et rendent faux avant toute lecture. Un test espion le vérifie : aucun port n'est appelé, et la sortie est identique octet pour octet au chemin actuel.

**Garde « faits + porte » avant toute publication** : ni l'une ni l'autre ne change.

- La chaîne ne publie jamais. Sa seule issue favorable est « à relire » (`orchestrateur.ts:4-6`).
- La décision de publier reste celle de #3024 : réglage `CONTENT_PLAN_365_PUBLICATION_AUTO`, marqueur `factCheckClaudePasse` posé par le fact-check Claude, porte en mode réel sans aucun critère toléré, rejouée au worker de publication (`content-publish-worker.ts`, après `appliquerPointFinalPorte`, l. 615).
- Aucun plafond n'est relevé : 3 $ par contenu (`PLAFOND_COUT_CONTENU_USD`, `commun.ts:41` ; `PLAFOND_COUT_USD`, `contrat-porte.ts:30`), plafonds par rôle (`commun.ts:49-57`), plafond jour et mois du blog Claude (en base), 3 contenus par jour au plus (`journee.ts:17`), `ARTICLES_MAX_JOUR_DEFAUT` = 3 (`scheduler/anti-burst.ts`), file de relecture à 10.
- **Plafond de 3 $ du job entier.** Le compteur de la chaîne ne voit pas le fact-check Claude en aval. La façade inscrit donc `inscrirePlafondJob(jobId, …)` (`providers/plafond-job.ts:15`) avec `coutCumuleJobUsd(jobId) ≥ 3 $ ⇒ lever` (`blog-claude-ledger.ts:411`) : le fact-check aval est refusé si le job a déjà tout dépensé. Ce refus pose une barrière de relecture, jamais une publication (l. 1490).

**Idempotence et reprise** (le point faible actuel : les jobs ont 5 tentatives, `job-options.ts:27`) :

1. Au début de `produireParChaine`, on lit `ContenuBrief` par `jobId` et `outputJsonRaw.chaine.issue`. Une issue terminale déjà écrite rend `deja_traite` : aucune dépense, le worker reprend en aval avec la sortie persistée.
2. Des points de reprise sont écrits au fil de l'eau : brief validé (`ContenuBrief.brief`, statut `valide`) et faits (`ContenuFait`, `briefId`). Une relance après panne **relit le brief et les faits** au lieu de les repayer. Cela demande deux ports facultatifs dans `PortsChaine`, `relireBrief(contenuId)` et `relireFaits(contenuId)` (lot L5, l'orchestrateur reste pur). Un brief ou des faits relus ne sont jamais rejoués à moitié.
3. `PanneEcriture` (`orchestrateur.ts:165`) remonte : BullMQ retente, et le point 1 évite de payer deux fois ce qui est écrit.
4. `drainFailedJobs` (`backlog-recovery.ts:291`) **ne doit pas** relancer un job portant `outputJsonRaw.chaine` avec une issue terminale. Ajouter ce filtre et son test.
5. Issue `reporte` (plafond du jour, coupe-circuit, interrupteur éteint en cours de route) : le job repasse `queued` avec un délai au lendemain matin (heure de Paris), le verrou du mot-clé est relâché et la relance reprend aux points de reprise. Issues `en_attente` et `a_trancher` : `needs_review` avec le motif ; rien n'est publié et rien n'est détruit. Issue `abandonne` : `cancelled`, `errorMessage = "chaine_abandon_<code>"`, aucune relance automatique. Le sujet n'est pas remis en jeu : la clé `plan365:v1:<id>` est prise, comme pour tout écart du plan.

**Observabilité dans la console.** La vue existante (`vue-console-io.ts`) lit déjà `ContenuBrief`, `ContenuFait`, `ContenuRefus`, `CostLedger.role` et le statut des jobs liés. Il suffit donc d'écrire ces lignes. On ajoute (lot L7) :

- dans la page du job (`content-gen/jobs/[id]`), un panneau « Chaîne », à côté de `PanneauEquipe`, qui lit `outputJsonRaw.chaine` : état atteint, coût par rôle, réécritures, refus avec leur preuve, note et version de la porte ;
- dans l'onglet « Chaîne éditoriale » : contenus en cours (`running_qa` et jobs sans issue), et une alarme « taux de refus à la porte élevé » (conception § 3 R8) ;
- dans les journaux, des nombres et des codes seulement, jamais de texte de contenu (même règle que `content-chaine-analyse-worker.ts:9-11`).

### 3.5 Pourquoi le fact-check Claude reste en aval

Dans #3024, le seul « faits » qui compte est le marqueur posé par `decisionFactCheckClaude`. Si R6 posait ce marqueur, une vérification **différente** (autre prompt, autres plafonds) ouvrirait la publication : ce serait changer la garde. Le fact-check en aval est donc gardé tel quel. Il coûte environ 0,1 à 0,25 $ (Sonnet, 6 recherches au plus, 3 lectures de 15 000 jetons, `verificateur-deux-phases.ts:33-39`), et ce coût est inclus dans le budget du § 5. Remplacer l'un par l'autre est une décision de Will (Q4).

### 3.6 Lots, dans l'ordre

Règles communes : PR en brouillon pendant le travail ; aucune migration ; aucun changement de `Dockerfile`, `package.json`, du lockfile ni de `.env` ; tout éteint par défaut ; respect du contrat `stub.invalid` (une façade d'E/S sort en « éteint » sous l'URL factice, comme `porte-qualite-io.ts:36`).

| Lot    | Contenu                                                                                                                                                                                                                                                                                       | Fichiers touchés                                                                                                                                                                                                                       | Dépend de                       | Recoupe                                                                                                    |
| ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| **L0** | Drapeaux dans `coolify-drapeau.yml` (§ 4) et leur test                                                                                                                                                                                                                                         | `.github/workflows/coolify-drapeau.yml`, `tests/unit/ci/coolify-drapeaux-chaine-editoriale.spec.ts` (nouveau)                                                                                                                          | —                               | **#3024 et #3025** modifient la même liste et le même bloc de contrôle : faire L0 **après leur fusion**   |
| **L1** | Appel réel au modèle : rôles Opus et Sonnet de la chaîne dans `MODELES` (nouvelles clés, sans toucher `ecriture`, `relecture` ni `court`, donc sans compter dans `jugeMaxJour`) ; `role` facultatif dans `reserverCout` puis `CostLedger.role` ; `creerAppelModeleChaine`                  | `providers/blog-claude.ts`, `providers/blog-claude-ledger.ts`, `chaine/branchement/appel-modele-io.ts` (nouveau), tests                                                                                                               | —                               | non                                                                                                        |
| **L2** | Modules purs : `chaineDoitTraiter`, `besoinDepuisSujetPlan365`, `sortieDepuisContenu`, lecture des notes de terrain ; extension facultative de `SujetPlan365` (4 champs) et régénération                                                                                                       | `chaine/branchement/selection.ts`, `chaine/branchement/adaptateurs.ts` (nouveaux), `plan-365/types.ts`, `plan-365/donnees.ts` (généré), `scripts/contenu/plan-365-vers-ts.mjs`, `plan-365/__tests__/donnees.spec.ts`                   | —                               | `plan-365/*` : **#3025** touche `plan-365.ts` et `plan-365-io.ts` ; L2 ne touche que `types.ts`, `donnees.ts` et le script, mais doit être rebasé **après #3025** |
| **L3** | Contexte réel de la porte (`etatLiens`, `pageProprietaire`, `voisinsSemantiques`, `intention`) partagé par la chaîne et le point final ; adaptateur `sortiePorteDepuisVerdict` ; sections rendues par B08, B11 et B13                                                                         | `porte-qualite/observation.ts` (ou un nouveau `porte-qualite/contexte-reel-io.ts`), `porte-qualite-point-final-io.ts`, `chaine/branchement/porte-io.ts` (nouveau), critères concernés, tests                                         | —                               | **#3024** lit le verdict du point final : L3 change ce qu'elle voit. À faire **après #3024**, avec un test croisé |
| **L4** | Branchement voie API dans le worker de génération : exclusivité avec l'équipe, façade, ports, fin de job, plafond du job, filtre `drainFailedJobs`                                                                                                                                             | `queue/workers/content-gen-worker.ts`, `chaine/branchement/execution-io.ts`, `chaine/branchement/ports-io.ts` (nouveaux), `recovery/backlog-recovery.ts`, tests                                                                      | L1, L2, L3                      | **#3024** touche `content-gen-worker.ts` (l. 1951-2075) : faire L4 **après #3024**                         |
| **L5** | Orchestrateur : `lancerRelecture` (voie dépôt) et ports facultatifs de reprise (`relireBrief`, `relireFaits`)                                                                                                                                                                                  | `chaine/orchestrateur.ts`, `chaine/orchestrateur.test.ts`, `chaine/purete.spec.ts` (inchangé, doit rester vert)                                                                                                                       | —                               | non                                                                                                        |
| **L6** | Voie dépôt : statut `running_qa` si la chaîne est allumée ; tâche `chaine-relecture` (worker d'abord, émission ensuite : **deux PR**, D8b) ; fact-check et image en aval                                                                                                                        | L6a : `queue/workers/content-gen-worker.ts` (traiter le nom `chaine-relecture`) ; L6b : `content-gen/depot/depot-io.ts`, `depot/depot.ts`, `depot/README.md`                                                                          | L4, L5, **fusion de #3026**     | **#3026** (le dossier `depot/` n'existe pas sur `main`) : **après sa fusion**                              |
| **L7** | Console : panneau « Chaîne » du job, contenus en cours, alarme sur la porte ; saisie des notes de terrain par sujet du plan (`ContentGenConfig`)                                                                                                                                              | `app/[locale]/(admin)/[adminPrefix]/content-gen/chaine-editoriale/page.tsx`, page du job, `actions/content-gen/chaine-editoriale.ts`, `chaine/vue-console*.ts`                                                                         | L4                              | non                                                                                                        |

L1, L2, L3 et L5 peuvent avancer en parallèle. L0, L2 (rebase), L3, L4 et L6 attendent la fusion de #3024, #3025 et #3026, dans l'ordre indiqué.

---

## 4. Drapeaux à ajouter à `.github/workflows/coolify-drapeau.yml`

Modèle suivi : #3022 (commit `6699d610`). Une entrée commentée dans la liste fermée `cle.options` (vers la l. 165-169 de `origin/main`), un contrôle de cible dans l'étape de validation (vers la l. 295-301), des valeurs `true|false` seulement (motif commun déjà présent), et un test sous `tests/unit/ci/` sur le modèle de `coolify-drapeaux-equipe-editoriale-et-plan-365.spec.ts`.

| Clé                                  | Cible        | Pourquoi cette cible                                                                                                                         |
| ------------------------------------ | ------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `CONTENT_CHAINE_EDITORIALE`          | `les-deux`   | Lue par le worker (chaîne, analyse, citations) **et** par le site (`actions/content-gen/chaine-editoriale.ts:56`, décisions de la console). |
| `CONTENT_CHAINE_ROLE_STRATEG`        | `worker`     | Lue seulement dans l'orchestrateur, côté worker                                                                                              |
| `CONTENT_CHAINE_ROLE_COLLECTEUR`     | `worker`     | idem                                                                                                                                         |
| `CONTENT_CHAINE_ROLE_REDACTEUR`      | `worker`     | idem                                                                                                                                         |
| `CONTENT_CHAINE_ROLE_EXPERT`         | `worker`     | idem                                                                                                                                         |
| `CONTENT_CHAINE_ROLE_VERIFICATEUR`   | `worker`     | idem                                                                                                                                         |
| `CONTENT_CHAINE_ROLE_EDITEUR`        | `worker`     | idem                                                                                                                                         |
| `CONTENT_CHAINE_ROLE_CHERCHEUR`      | `worker`     | R1, hors du chemin d'un contenu. À ajouter seulement quand `alimenterReserveBesoins` aura un appelant.                                       |

Texte proposé (bloc de la liste) :

```yaml
          # Chaîne éditoriale (docs/contenu/BRANCHEMENT-CHAINE-2026-12.md) : interrupteur général, lu par le
          # WORKER (chaîne, analyse hebdomadaire, citations IA) ET par le SITE (console) : cible « les-deux ».
          # Valeurs : true | false. ÉTEINT par défaut. Ne publie rien : la publication reste à la règle du plan 365.
          - "CONTENT_CHAINE_EDITORIALE"
          # Rôles de la chaîne : lus par l'orchestrateur du WORKER seulement : cible « worker ». true | false.
          # Un rôle éteint = la chaîne ne démarre pas pour la voie qui en a besoin.
          - "CONTENT_CHAINE_ROLE_STRATEG"
          - "CONTENT_CHAINE_ROLE_COLLECTEUR"
          - "CONTENT_CHAINE_ROLE_REDACTEUR"
          - "CONTENT_CHAINE_ROLE_EXPERT"
          - "CONTENT_CHAINE_ROLE_VERIFICATEUR"
          - "CONTENT_CHAINE_ROLE_EDITEUR"
```

Contrôle proposé (étape de validation) :

```bash
          if [ "$CLE" = "CONTENT_CHAINE_EDITORIALE" ] && [ "$CIBLE" != "les-deux" ]; then
            echo "::error::$CLE se pose sur « les-deux »"; exit 1
          fi
          if [[ "$CLE" =~ ^CONTENT_CHAINE_ROLE_(STRATEG|COLLECTEUR|REDACTEUR|EXPERT|VERIFICATEUR|EDITEUR)$ ]] && [ "$CIBLE" != "worker" ]; then
            echo "::error::$CLE se pose sur « worker » seulement"; exit 1
          fi
```

**Non proposé ici**, à signaler à Will :

- `CONTENT_PORTE_QUALITE` (point final de la porte, que #3024 exige) n'est pas dans la liste de `origin/main` ;
- `CONTENT_GEN_BLOG_CLAUDE` et `CONTENT_GEN_CLAUDE_TYPES` (prérequis de toute réservation, `blog-claude.ts:196,211`) ne se posent pas par ce workflow, par choix (rappelé dans #3025) ;
- `CONTENT_CHAINE_THEMES_AGREGES` attend la décision de Will sur les données de demandes (conception § 14, Q3) ;
- `CONTENT_CHAINE_SUIVI` est un autre chantier (C12).

Rappel opératoire : le workflow redéploie par défaut (`redeploy: true`), car un simple redémarrage ne recharge pas les variables.

---

## 5. Coût

### 5.1 Ce que le code fixe

- **Modèles** (`roles/commun.ts:21-33`) : Opus 5.5 (`claude-opus-5-5`) pour le stratège, le rédacteur et l'expert ; Sonnet 5.5 (`claude-sonnet-5-5`) pour le chercheur, le collecteur, le vérificateur et l'éditeur. Jamais Haiku, jamais Fable (`modeleAutorise`, l. 36).
- **Tarifs dans le code**, $ par million de jetons : Opus 4 en entrée, 20 en sortie ; Sonnet 2 et 10 (`commun.ts:149-152`, et `providers/anthropic.ts:57-68` avec le cache : Opus 0,20 en lecture et 5 en écriture, Sonnet 0,10 et 2,5). Recherche web : 0,01 $ (`commun.ts:153`). La conception dit les avoir lus sur https://platform.claude.com/docs/en/about-claude/pricing le 27/11/2026. **Ils n'ont pas été relus ici** (domaine non vérifié dans cette session).
- **Plafonds** : 3 $ par contenu (`commun.ts:41`) ; par rôle : chercheur 0,15, stratège 0,60, collecteur 1,00, rédacteur 0,90, expert 0,60, vérificateur 0,80, éditeur 0,40 (`commun.ts:49-57`) ; réserve de la porte 0,5 $ (`orchestrateur.ts:51`) ; 3 contenus par jour, 2 $ réservés au pilotage (`journee.ts:17,21`).
- **Plafonds jour et mois de 10 $ et 200 $** : **non trouvés dans le code**. Ils sont posés en base par `scripts/content-gen/poser-plafonds-blog-claude.ts` (valeurs passées en argument). Le dépôt ne porte que les bornes de garde, 20 $ par jour et 300 $ par mois (`blog-claude-plafonds.ts:10-11`). Les valeurs de 10 $ et 200 $ viennent de la conception (§ 1.3, § 6.2).

### 5.2 Coût maximal réservé par appel (calculé avec `estimerCoutMax`, `commun.ts:162-174`)

Hypothèse (non mesurée) : prompt hors pages lues de 3 000 à 12 000 jetons selon le rôle ; chaque page lue réservée à 8 000 jetons.

| Rôle (modèle)                           | Paramètres du code                                                 | Entrée réservée (jetons) | Sortie réservée | Réservation max par appel |
| --------------------------------------- | ------------------------------------------------------------------ | ------------------------- | --------------- | ------------------------- |
| R2 stratège (Opus)                      | `maxTokens` 6 000, 5 recherches, 5 lectures (`strateg-brief.ts:305-308`) | ≈ 44 000                  | 6 000           | ≈ 0,34 $                  |
| R3 collecteur (Sonnet)                  | 6 000, 8 recherches, 10 lectures (`collecteur-faits.ts:40-41,157-160`) | ≈ 83 000                  | 6 000           | ≈ 0,31 $                  |
| R4 rédaction (Opus)                     | 9 000 (`redacteur.ts:411`)                                         | ≈ 10 000                  | 9 000           | ≈ 0,22 $                  |
| R4 réécriture (Opus)                    | 6 000 (`redacteur.ts:475`)                                         | ≈ 10 000                  | 6 000           | ≈ 0,16 $                  |
| R5 expert (Opus)                        | 3 000 (`expert-critique.ts:150`)                                   | ≈ 6 000                   | 3 000           | ≈ 0,085 $                 |
| R6 vérificateur (Sonnet)                | 6 000, 6 recherches, 6 lectures (`verificateur-faits.ts:34-35,200-203`) | ≈ 56 000                  | 6 000           | ≈ 0,23 $                  |
| R7 éditeur (Sonnet)                     | 9 000 (`editeur-forme.ts:143`)                                     | ≈ 8 000                   | 9 000           | ≈ 0,11 $                  |
| Porte                                   | réserve fixe                                                       | —                         | —               | 0,50 $ (coût réel ≈ 0 hors embeddings) |
| Fact-check Claude en aval (Sonnet)      | 6 recherches, 3 lectures de 15 000 jetons                          | —                         | —               | ≈ 0,1 à 0,25 $ (estimation) |

- **Un passage complet** (R2 → porte) réserve au plus ≈ 1,30 $ d'appels, plus 0,50 $ de réserve de porte, soit 1,80 $.
- **Chaque boucle de réécriture** (R4 réécriture, R5, R6, R7) réserve ≈ 0,59 $.
- **Pire cas avec 2 réécritures** : 1,30 + 2 × 0,59 = 2,47 $ d'appels. Avec la réserve de porte (+0,50), on arrive à **2,97 $**, au ras du plafond : le contrôle avant la porte (`orchestrateur.ts:466`) abandonne dès que `total + 0,5 > 3`. Le dernier passage n'atteint donc la porte que si les coûts **réels** sont sous les réservations, ce qui est le cas attendu.
- **Plafonds par rôle** au pire cas : vérificateur 3 × 0,23 = 0,70 (plafond 0,80) ; éditeur 3 × 0,11 = 0,33 (plafond 0,40) ; rédacteur 0,22 + 2 × 0,16 = 0,54 (plafond 0,90). Tout tient. Mais **un rôle à outils dont le coût réel dépasse sa réservation** (les outils serveur relisent le contexte à chaque tour) est arrêté après coup par `CompteurCout.ajouter` (`commun.ts:97-115`), avec un abandon `plafond_atteint` : la dépense est faite, mais elle reste bornée.

**Coût réel attendu** (conception § 6.2, hypothèses non mesurées) : 1,1 à 1,7 $ par passage complet, environ **1,4 $ par contenu lancé** en moyenne, **jusqu'à 2 $** avec beaucoup d'abandons tardifs. Pour un contenu publié, entre 3,5 et 6 $. Il faut y ajouter le fact-check en aval (≈ 0,2 $).

**Voie dépôt** : R3 (≈ 0,31) + R5 (0,085) + R6 (0,23) + R7 (0,11) ≈ 0,74 $ par passage au maximum ; ≈ 1,9 $ au pire avec 2 réécritures ; probablement **0,4 à 0,8 $** en réel. C'est deux à trois fois moins cher que la voie API.

### 5.3 Le budget tient-il ?

| Scénario                                                              | Calcul                                             | Mois     | Tient sous 200 $/mois ?                  | Tient sous 10 $/jour ?                                                                                                      |
| --------------------------------------------------------------------- | -------------------------------------------------- | -------- | ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| 5 articles par jour par l'API (#3025), coût moyen 1,4 + 0,2 $         | 5 × 30 × 1,6                                       | 240 $    | **non**                                  | en moyenne oui (8 $), mais **impossible par construction** : `sujetsAutorises` réserve 3 $ par contenu après 2 $ de pilotage, soit ⌊(10 − 2) / 3⌋ = **2 contenus par jour au plus** (`journee.ts:56-67`) |
| 5 par jour, pire cas (3 $ chacun)                                     | 5 × 30 × 3                                         | 450 $    | **non**                                  | non (15 $)                                                                                                                  |
| 2 par jour par l'API (limite de `journee.ts` à 10 $/jour)             | 2 × 30 × 1,6                                       | 96 $     | oui, marge ≈ 104 $                       | oui (3,2 $ en moyenne, 6 $ réservés)                                                                                        |
| 2 par jour au pire cas                                                | 2 × 30 × 3                                         | 180 $    | oui, marge ≈ 20 $ (avant analyse hebdomadaire et autres usages du blog Claude) | oui                                                                                                                         |
| 2 par l'API + 3 par dépôt, chaque jour                                | 30 × (2 × 1,6 + 3 × 0,8)                           | 168 $    | oui, de justesse (marge ≈ 32 $)          | oui (≈ 5,6 $)                                                                                                               |

**Conclusion : à 5 articles par jour par l'API, le budget ne tient pas** : ni en moyenne au mois (≈ 240 $), ni par construction au jour (deux contenus au plus sous 10 $). **Il tient à 2 par jour par l'API**, et à 5 par jour seulement si au moins 3 viennent du dépôt. Les 200 $ sont **partagés** avec tout ce qui réserve sur la ligne du blog Claude (rédaction Claude hors chaîne, fact-check, phase A).

**Baisse proposée, sans relever aucun plafond** :

1. la voie API est limitée à **2 contenus par jour**, ce que `journee.ts` impose déjà avec 10 $ par jour ; les autres sujets dus du plan 365 attendent (le rattrapage décale, il ne rattrape pas en rafale) ou passent par le dépôt ;
2. le **cache de prompt** sur les parties stables (règles de marque, consignes de rôle) : la lecture coûte 0,05 × le prix d'entrée (`anthropic.ts:57-68`) ;
3. le vérificateur ne relit pas une source déjà présente dans le dossier avec son extrait (règle à imposer dans son prompt et ses ports) ;
4. les lectures du stratège passent de 5 à 3. **Effet sur la qualité : à mesurer** avant de l'adopter ;
5. pas d'API Batch sur le chemin d'un contenu (délai incompatible) ; seulement pour R1 et l'analyste.

### 5.4 Ce qui arrête la dépense

| Déclencheur                                                                  | Effet                                                                                                                      | Où                                                          |
| ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Contenu à 3 $, ou dépassement possible avant un appel                        | abandon `plafond_atteint`, aucun appel de plus                                                                             | `commun.ts:186-195`, `orchestrateur.ts:466-480`             |
| Plafond d'un rôle                                                            | abandon                                                                                                                    | `commun.ts:109-114`                                         |
| Plafond jour ou mois du blog Claude                                          | `BlogClaudeRefusError`, le contenu est **reporté** (jamais fini au rabais)                                                 | `blog-claude.ts:182-263`                                    |
| Alerte à 80 % du jour ou du mois                                             | message (existant)                                                                                                         | `blog-claude.ts:249-255`                                    |
| 3 refus de crédit en 24 h                                                    | suspension du générateur, levée par Will seulement                                                                         | `blog-claude.ts:49`                                         |
| Kill switch                                                                  | aucun job ne démarre                                                                                                       | `content-gen-worker.ts:392-396`                             |
| Interrupteur général ou d'un rôle éteint en cours de route                   | `reporte`, aucune dépense de plus                                                                                          | `orchestrateur.ts:241-250,581-585`                          |
| File de relecture à 10                                                       | aucun nouveau contenu                                                                                                      | `journee.ts:19,60`                                          |
| **À ajouter (L4)** : taux de réussite sous 25 % sur 20 contenus lancés        | la chaîne ralentit à 1 contenu par jour et le rapport le dit (conception § 11)                                              | façade, avec un test                                        |
| **À ajouter (L4)** : coût moyen par contenu publié au-delà de 200 $ ÷ publiés attendus du mois | alerte dans la console, sans arrêt automatique (une décision de Will)                                                      | console                                                     |

---

## 6. Tests à écrire

**Éteint = inchangé**

1. `chaineDoitTraiter` : seul `"true"` exact allume ; `" true"`, `"TRUE"`, `"1"` et l'absence éteignent ; un rôle de la voie éteint rend faux ; une origine qui n'est pas `plan365` rend faux.
2. Worker de génération, chaîne éteinte : `produireParChaine` n'est jamais appelée, `genererArticle` l'est, et la sortie persistée est identique à celle d'aujourd'hui (modèle des tests de l'équipe).
3. Dépôt, chaîne éteinte : le job naît `needs_review` avec une fiche `pending`, et aucune file n'est appelée (les tests de #3026 restent verts sans modification).
4. Les gardes existantes restent vertes : `chaine/purete.spec.ts`, et `roles/contrat-roles.spec.ts` (aucun fichier hors de `chaine/` ne contient `chaine/roles`).

**Garde « faits + porte »**

5. Une sortie de la chaîne ne porte jamais `factCheckClaudePasse` (test pur sur `sortieDepuisContenu`).
6. Job du plan 365 passé par la chaîne, fact-check éteint : `verifierConditionsAvantPorte` rend `fact_check_eteint`, et le statut est `needs_review`.
7. Job passé par la chaîne, porte du point final en `retenir` ou non « publiable » : `needs_review` (test croisé avec #3024).
8. Aucune constante de plafond ne change : figer `PLAFOND_COUT_CONTENU_USD = 3`, `PLAFOND_ROLE_USD`, `SUJETS_PAR_JOUR_MAX = 3`, `FILE_RELECTURE_MAX = 10`, `ARTICLES_MAX_JOUR_DEFAUT = 3`.
9. Article publié par la chaîne : `enqueueIndexingForTier1` n'enfile jamais l'API Indexing de Google pour un chemin `/fr/blog/…` (`estUrlEligibleIndexingApiGoogle` rend faux).

**Appel réel au modèle (L1)**

10. `creerAppelModeleChaine` réserve avant l'appel (avec les frais fixes des outils), solde au coût réel, écrit `CostLedger.role`. Une réservation refusée lève sans appeler l'API. Opus n'incrémente pas `jugeMaxJour`.
11. Un modèle différent de `MODELES_ROLES[role]` est refusé ; Haiku est refusé.
12. Sous `DATABASE_URL` contenant `stub.invalid`, la façade rend « éteint » sans requête.

**Adaptateurs (L2, L3)**

13. `besoinDepuisSujetPlan365` : sans note de terrain, `noteTerrain` vaut `null`, et le stratège rend `pas_de_matiere` sans appel (port d'appel espion jamais appelé).
14. `sortieDepuisContenu` : `title === sujet.question` même si `h1` diffère (avertissement journalisé) ; `slug = slugify(motCle)` ; `metaTitle` fait 49 caractères au plus ; HTML assaini ; aucun lien `/appel` (`hrefInterdit`).
15. `sortiePorteDepuisVerdict` : `statut` correspond à `etat`, les sous-critères B11a, B11b et B11c passent comme ils sont, un critère absent vaut `non_evalue`, et une section rendue est transmise.
16. Contexte réel de la porte : avec toutes les sources renseignées, un contenu conforme obtient « publiable » ; une source en panne donne `non_evalue` (échec fermé, jamais « ok »).

**Idempotence et reprise (L4, L5)**

17. Deuxième exécution d'un job dont `outputJsonRaw.chaine.issue` est terminale : `deja_traite`, zéro appel.
18. Panne d'écriture après le brief : la relance relit le brief et les faits et **ne rappelle pas** R2 ni R3 (compteur d'appels par rôle).
19. `drainFailedJobs` ignore un job de la chaîne qui a une issue terminale.
20. `reporte` : le job repasse `queued` avec un délai, et le verrou du mot-clé est relâché.
21. `abandonne` : `cancelled`, `errorMessage = chaine_abandon_<code>`, une ligne `ContenuRefus`, aucune relance.
22. Exclusivité : quand la chaîne traite le job, `produireBrief` et `deciderGardien` de l'équipe ne sont jamais appelés.
23. Plafond du job : chaîne à 2,9 $, le fact-check aval est refusé par `inscrirePlafondJob`, et le job finit en `needs_review` avec une barrière.

**Voie dépôt (L5, L6)**

24. `lancerRelecture` : ordre R3 → R5 → R6 → R7 → porte ; R2 n'est jamais appelé ; si `reecritureAutorisee` vaut faux, R4 n'est jamais appelé et les corrections sortent en `a_relire`.
25. Dépôt avec chaîne allumée : job en `running_qa`, **aucune** fiche `ReviewQueue` avant la fin, tâche `chaine-relecture-<id>` enfilée une seule fois.
26. Fin de relecture : `needs_review`, fiche `ReviewQueue` créée par `upsert` (deux exécutions donnent une seule fiche) ; toute issue non favorable mène aussi à `needs_review`, jamais à `cancelled`.
27. Un worker sans le traitement de `chaine-relecture` journalise et ignore la tâche (test du nom inconnu, D8b).

**Drapeaux (L0)**

28. Chaque clé apparaît une seule fois dans la liste fermée ; `CONTENT_CHAINE_EDITORIALE` n'accepte que `les-deux` ; les six rôles n'acceptent que `worker` ; seules les valeurs `true|false` passent.

**Console (L7)**

29. Le panneau « Chaîne » affiche « indisponible » (jamais 0) si `outputJsonRaw.chaine` est absent ou si une table manque (P2021).

---

## 7. Risques et questions ouvertes

### 7.1 Décisions demandées à Will

| N°  | Question                                                                                                                                                         | Recommandation par défaut                                                                                                                                                                                                                                      |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Q1  | **Notes de terrain** : qui les écrit, pour quels sujets ? Sans elles, la voie API ne produit rien.                                                                | Les saisir dans la console pour les sujets des deux semaines à venir. Les sujets sans note partent par le dépôt ou attendent. Ne jamais remplir la note avec l'angle du plan.                                                                                  |
| Q2  | **Naissance `noindex` d'un article publié sans relecture** (point bloquant n° 3) : faut-il qu'un article du plan publié automatiquement par #3024 naisse indexable ? | Ne pas changer `tierNaissancePublication` dans les PR de branchement. Si Will le décide, une PR dédiée, limitée à l'origine `plan365` sous double condition, avec son test. Tant que rien n'est décidé, la publication automatique de #3024 produit des pages qui ne servent pas le SEO. |
| Q3  | Cadence : 5 par jour (#3025) contre 2 par jour par la chaîne API (budget et `journee.ts`).                                                                        | 2 par jour par l'API, le reste par le dépôt ou en attente. Aucun plafond relevé.                                                                                                                                                                              |
| Q4  | R6 peut-il remplacer le fact-check Claude dans la condition « faits » de #3024 ?                                                                                  | Non dans un premier temps (§ 3.5). À réexaminer après 50 contenus, en comparant les deux verdicts.                                                                                                                                                             |
| Q5  | Sur la voie dépôt, R4 (Opus) peut-il réécrire des sections d'un texte humain ?                                                                                    | Oui, deux fois au plus, avec l'écart avant/après visible dans la console ; ou bien non, et les corrections sont renvoyées à l'auteur. Le dépôt ne peut pas être refait (clé prise) : sans réécriture, la correction passe par l'édition dans la console. |
| Q6  | Le contrat « aucun appel payant » de #3026 change quand la chaîne est allumée (tâche payante en aval).                                                            | L'écrire dans `depot/README.md` (lot L6b) ; le script lui-même reste gratuit.                                                                                                                                                                                  |
| Q7  | Autoriser `developers.google.com`, `www.bing.com` et `www.indexnow.org` dans le réseau de la session, pour relire les pages officielles en texte intégral (§ 2).   | Oui, avant le lot L3.                                                                                                                                                                                                                                          |

### 7.2 Risques

| Risque                                                                                                     | Parade                                                                                                                                                                                                                                          |
| ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Porte sans sources : toute la chaîne finit `en_attente`                                                    | Lot L3 avant L4. Test 16.                                                                                                                                                                                                                       |
| La vraie porte ne localise pas les sections : un `a_corriger` mène à l'abandon                            | L3 fait rendre une section à B08, B11 et B13 ; sinon le taux d'abandon à la porte est affiché comme une alarme (conception § 3 R8).                                                                                                              |
| Double paiement sur relance (5 tentatives, reprise du retard)                                              | Points de reprise et filtre de `drainFailedJobs` (tests 17 à 19).                                                                                                                                                                               |
| Fenêtre app/worker (D8b) : un nouveau nom de tâche lu par un worker ancien                                  | Deux PR (L6a puis L6b) ; aucune nouvelle valeur d'énumération ; aucune colonne. La chaîne tourne entièrement dans le worker.                                                                                                                       |
| Coût réel des rôles à outils au-dessus de la réservation                                                   | Plafonds par rôle et par contenu (arrêt après coup) ; mesure réelle dans `CostLedger.role` dès la première semaine, avant toute montée en charge.                                                                                                 |
| Partage des 200 $ avec les autres usages du blog Claude                                                    | Afficher le total multi-usage dans la console ; aucun plafond propre à la chaîne n'est ajouté (« aucun second réglage », conception § 10).                                                                                                        |
| Opus juge Opus (R4 contre R5)                                                                              | Matière de terrain obligatoire, relecture humaine, comparaison avec les verdicts humains (conception § 13).                                                                                                                                       |
| Pages lues par les rôles : injection d'instructions                                                        | `encadrerDonnees` et `CONSIGNE_DONNEES` (`commun.ts:254-269`), sorties validées par zod.                                                                                                                                                         |
| Durée d'un job de la chaîne (plusieurs appels avec outils web) face au verrou du mot-clé de 30 min        | Prolonger le verrou à chaque étape, ou le relâcher et le reprendre : à mesurer en L4.                                                                                                                                                           |
| Signature et B14                                                                                           | Aucun « relu par » sans relecture réelle ; publication automatique = « rédigé avec l'aide de l'IA par Axion-IA » (conception § 14, Q1).                                                                                                          |
