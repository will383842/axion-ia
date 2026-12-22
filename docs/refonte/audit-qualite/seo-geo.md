# Audit SEO et GEO des pages 2027 d'Axion-IA.com

Date : 22/12/2026. Code lu : `main`, commit `a977055f`. Aucun fichier du site n'a été modifié.

Norme appliquée : `axion-plans-prive`, branche `refonte-2027`, `refonte-2027/12-seo-geo/NORME-SEO-GEO-PAGE.md` (points N1 à N36), `ALIGNEMENT-SEO-OUTIL-16-12.md`, et `refonte-2027/BRIEF-QUALITE-FABLE.md` (`main`).

## 0. À lire d'abord : ce que cet audit couvre, et ce qu'il ne couvre pas

Cet audit est **partiel**. Il faut le savoir avant de s'en servir.

**Ce qui a été fait.**

- La norme et les décisions de Will ont été lues en entier.
- Le site a été lancé en local (`next dev`, base factice `stub.invalid`). **64 adresses** ont été servies et leur **HTML réel** a été mesuré avec l'outil de la norme (annexe A, `controle_page.py`) : title, description, canonical, robots, hreflang, Open Graph, h1, plan des titres, JSON-LD, FAQ, liens, images, mots.
- Pour les pages dont la clé vaut « nouvelle » dans `src/lib/refonte/pages.ts`, c'est donc **la version 2027** qui a été mesurée.
- Sept soupçons de régression ont été vérifiés dans le code, ancienne version contre 2027 (§ 2).

**Ce qui n'a pas été fait.**

- **Les versions 2027 des clés encore « ancienne » n'ont pas été rendues.** Leur aperçu exige une session d'administrateur (`src/lib/refonte/apercu.ts`). Pour ces pages, la mesure porte sur l'ancienne version, celle que le public voit. Leur version 2027 est marquée « NON AUDITÉE » (§ 5).
- **La comparaison ligne à ligne ancienne contre 2027 n'a été faite que sur sept pages** (§ 2). Dix lots de lecture du code avaient été lancés en parallèle pour couvrir toutes les familles ; ils ont été coupés par la limite d'usage du compte avant d'avoir rendu quoi que ce soit. Rien de leur travail n'est repris ici.
- **Le site en ligne n'était pas joignable** depuis cette session (refus du proxy). Aucun contrôle en ligne, aucune mesure de vitesse.
- **Aucune mesure de Core Web Vitals.** LCP, CLS et INP ne sont pas chiffrés. Un serveur de développement ne dit rien de la vitesse réelle.
- Les pages qui lisent la base (blog, glossaire, avis, guides, actualités) ont été rendues **vides ou réduites** : la base est factice. Leurs comptes de mots et de liens ne valent pas pour la production.
- Le poids du `<head>` (règle des 300 Ko) n'est pas jugé : en développement il n'est pas représentatif.
- Les statuts HTTP des liens internes n'ont pas été testés un par un.

**Conséquence.** Les notes du § 4 valent pour ce qui a été mesuré. Une page sans régression relevée ici n'est pas une page prouvée sans régression. La suite à donner est au § 8.

## 1. Résumé

1. **Deux régressions de données structurées sont prouvées** sur des pages déjà allumées : `/fr/faq` a perdu `FAQPage` et `ItemList` ; `/fr/formations` a perdu ses `Course`, son `HowTo` et ses `ImageObject`. Les deux touchent la garde « ne rien réduire » (alignement, ligne O3).
2. **Les liens vers `/fr/appel` portent `?depuis=` sur 35 des pages mesurées.** La décision du 16/12 demande un lien nu.
3. **Le titre de la page 404 est doublé** (« … · Axion-IA.com · Axion-IA.com ») quand une page appelle `notFound()`.
4. **`/fr/galerie` redéclare `Organization` et `WebSite`**, avec le domaine écrit en dur.
5. Le socle des pages 2027 est **bon** sur ce qui a été mesuré : un seul h1 partout, aucun saut de titre, canonical et hreflang justes, fil d'Ariane présent, FAQ visibles identiques au JSON-LD, aucune image sans `alt`, bloc « en bref » présent sur presque toutes les pages.
6. Rien n'a été trouvé contre les décisions de Will (nom du site, robots des IA, « gratuit », « partenaires », aucun nouveau `HowTo`).

## 2. Régressions vérifiées dans le code (ancienne contre 2027)

### 2.1 `/fr/faq` : `FAQPage` et `ItemList` perdus (BLOQUANT)

- Ancienne version : `src/app/[locale]/faq/page.tsx:458-461` émet `FAQPage` avec `speakable` (`buildFaqSpeakableJsonLd`, l. 162), `CollectionPage` (l. 174), `ItemList` des thématiques (l. 191) et le graphe d'images (l. 170).
- Version 2027 : `src/app/[locale]/faq/page.tsx:89-92` rend `CorpsHub2027` et sort. HTML mesuré : `BreadcrumbList` et `CollectionPage` seulement. Ni `FAQPage`, ni `ItemList`, ni `ImageObject`.
- La norme (N15, ligne « FAQ ») attend `CollectionPage`, `ItemList` et `FAQPage` avec `speakable`.
- Contenu : l'ancienne page lisait les questions en base (`listFaqs()`, l. 106). La 2027 dit « corpus 2027, aucune lecture en base » (l. 88). **Le volume de questions perdu n'a pas pu être compté** (base factice). À compter avant tout autre allumage de la famille FAQ.
- Mesure 2027 : 1 046 mots, 105 liens internes distincts, 4 H2.

Correction :

1. `src/app/[locale]/faq/_v2027/CorpsHub.tsx` : émettre `buildItemListJsonLd` avec les thématiques affichées, comme l'ancienne page (modèle `faq/page.tsx:191`).
2. Même fichier : si des questions et réponses sont visibles sur le hub, émettre `buildFaqSpeakableJsonLd` avec **exactement** ces textes. S'il n'y a que des liens vers les fiches, ne pas émettre `FAQPage` (N13) et l'écrire comme retrait voulu, avec l'accord de PC 3.
3. Compter les questions servies par l'ancienne page en production, et lister celles que le corpus 2027 ne reprend pas. Chaque retrait reçoit une raison écrite (N4).

### 2.2 `/fr/formations` : `Course`, `HowTo` et `ImageObject` perdus (BLOQUANT)

- Ancienne version : `src/app/[locale]/formations/page.tsx:289` (`buildCourseJsonLd`), l. 308 (`buildHowToJsonLd`), l. 1597-1601 (`Service`, `CollectionPage`, `ItemList`, `ImageObject`, `HowTo`). L'alignement du 16/12 relevait en ligne « Course 4, CourseInstance 8, HowTo 1 ».
- Version 2027 (l. 135) : HTML mesuré : `Service`, `CollectionPage`, `ItemList`, `FAQPage`, `BreadcrumbList`. Aucun `Course`, aucun `HowTo`, aucun `ImageObject`.
- Le retrait du `HowTo` n'est pas une faute en soi, mais la décision du 16/12 dit qu'il passe par l'essai D21, « jamais à l'aveugle dans une PR de refonte ». Le retrait des `Course` n'est couvert par aucune décision lue.

Correction :

1. `src/app/[locale]/formations/page.tsx`, branche 2027 (après l. 135) : remettre les nœuds `Course` de l'ancienne page (même appel `buildCourseJsonLd`, mêmes données), tant que les formations sont visibles sur la page.
2. `HowTo` : soit le remettre à l'identique en attendant D21, soit faire inscrire le retrait à l'essai D21 par PC 3. Ne pas trancher dans une PR de page.
3. Le h1 porte `id="fm-h1"`. La norme (N8) demande `id="hero-heading"`, cible du `speakable`. Vérifier que le `speakable` de la page vise un sélecteur qui existe.

### 2.3 Page 404 : titre doublé (BLOQUANT, règle § 0 ter 7)

- `src/app/[locale]/not-found.tsx:26` : `title: "Page introuvable · Page not found · Axion-IA.com"`. Le gabarit du layout ajoute « · Axion-IA.com ».
- Mesuré sur `/fr/ce-que-l-ia-fait` et `/fr/ils-parlent-de-nous` (clés éteintes, `notFound()`) : « Page introuvable · Page not found · Axion-IA.com · Axion-IA.com », 63 caractères.
- Une adresse inconnue (`/fr/page-qui-n-existe-pas`) rend le bon titre : « Page introuvable · Axion-IA.com ».

Correction : `src/app/[locale]/not-found.tsx:26` → `title: { absolute: "Page introuvable · Axion-IA.com" },`

### 2.4 `/fr/galerie` : `Organization` et `WebSite` redéclarés (BLOQUANT, N16)

- HTML mesuré : deux `Organization` complètes et deux `WebSite`. Le premier bloc de la page porte `https://axion-ia.com/#organization`, `#website` et `CollectionPage + ImageGallery`. Le layout émet déjà les siens.
- Canonical et `og:image` sont écrits avec le domaine en dur (`https://axion-ia.com/fr/galerie`), pas par l'aide commune. `<meta name="googlebot">` est absent ; `robots` n'a pas `max-video-preview`.
- `FAQPage` sans `@id`. Aucune date de mise à jour visible.
- L'ancienne version n'a pas été rendue : il n'est pas établi que le défaut vienne de la refonte.

Correction : dans `src/app/[locale]/galerie/page.tsx` (branche 2027, après l. 261), remplacer les nœuds `Organization` et `WebSite` du graphe par des références `{ "@id": "https://axion-ia.com/#organization" }` et `{ "@id": "https://axion-ia.com/#website" }` ; donner à la FAQ l'`@id` `<URL>#faq` via `buildFaqJsonLd`.

### 2.5 `/fr/a-propos` : pas de régression, décision D-LB toujours ouverte

`ProfessionalService` et `Person` sont émis par l'ancienne version (`a-propos/page.tsx:102`, `:117`) et se retrouvent dans le HTML 2027. La norme (N15, N17) les interdit sur cette page, sous réserve de la décision D-LB. Rien à corriger sans cette décision.

### 2.6 Pages légales : pas de régression, défaut ancien conservé

`mentions-legales/page.tsx:52` : « mêmes métadonnées ». Les titres se terminent par « · Axion-IA » (sans « .com ») : mesuré sur `/fr/mentions-legales` et `/fr/politique-confidentialite`. Défaut d'avant la refonte, à corriger une fois dans la source des titres légaux (`metaSeo.title`).

### 2.7 Deux fausses alertes écartées

L'outil signalait des réponses de FAQ différentes du JSON-LD sur `/fr/faq/ai-act-2026` et `/fr/sous-processeurs`. Vérifié sur le texte visible : les questions et les réponses sont présentes et identiques. Pas de défaut.

## 3. Défauts communs relevés sur le rendu

### 3.1 Liens `/fr/appel?depuis=…` (BLOQUANT, règle § 0 ter 1)

35 des 64 pages mesurées ont au moins un lien `/fr/appel?depuis=…` dans leur HTML. Exemple, `/fr/tarifs` : `?depuis=tarifs-hero` et `?depuis=tarifs-fin`. 53 fichiers sous des dossiers `_v2027` contiennent `appel?` ou `depuis:`.

Pages touchées : accueil exclu ; `a-propos`, `audit`, `blog`, `cartographie`, `charte-editoriale`, `faq`, `faq/ai-act-2026`, `faq/par-thematique`, `formations`, `galerie`, `glossaire`, `guide-ia`, `guides`, `implementation` (et ses deux index), `journee-ia`, `methodologie`, les sept `pour/*`, `prix-audit-ia`, `ressources`, `secteurs`, `sites-web-augmentes` (et `shopify`), `stack-ia`, `tarifs`, `transparence`, `un-a-un`, et `implantations` (ancienne version).

Correction, une seule fois : dans le composant de bouton d'appel des pages 2027, lien nu `/fr/appel` avec `prefetch={false}` ; l'origine du clic part en événement Plausible, pas en paramètre (alignement, ligne « `/appel` et `?_rsc` », H10). Puis une garde de test qui refuse `appel?` dans tout dossier `_v2027`.

### 3.2 Gabarit des métadonnées pas partout le même (important, N7)

- Titres posés en `absolute`, sans suffixe de marque : `/fr/presse` (63 caractères, au-dessus de 60) et `/fr/presse/kit-media` (`presse/_v2027/meta-2027.ts:29`, `:42`).
- Marque au milieu du titre : `/fr/avis` (« Avis clients Axion-IA.com · Retours d'expérience »).
- `<meta name="robots">` complet (avec `max-snippet`) sur `/fr/secteurs` et `/fr/avis/charte`, simple « index, follow » ailleurs. Le `googlebot` porte bien les directives partout, sauf sur `/fr/galerie`. Signe de trois chemins de fabrication différents.
- Descriptions au-dessus de 155 caractères : `/fr/implementation/par-techno` (156), `/fr/avis/charte` (156).
- Image de partage : 1200 × 675 presque partout, 1200 × 630 sur `secteurs`, `galerie` et les `pour/*`. Décision de Will : ce n'est pas une faute, l'alignement se fait ailleurs.

### 3.3 Date de mise à jour (important, N36)

Aucune balise `<time>` dans le HTML de `/fr/blog` et de `/fr/galerie`. Présente sur l'accueil, `journee-ia`, `faq`, `formations`, `glossaire`, `a-propos`, `mentions-legales`. Les autres pages n'ont pas été contrôlées une par une sur ce point.

### 3.4 `/fr/preferences-cookies` (important, N28)

Servie en « index, follow », mais exclue du plan du site (`src/app/sitemap.ts:252`). Page technique : la passer en `robots: { index: false, follow: true }` dans `src/app/[locale]/preferences-cookies/page.tsx`. L'ancienne version n'a pas de `robots` non plus : défaut ancien.

### 3.5 Liens répétés et ancre vide (mineur, N20)

- Même adresse plus de deux fois dans `<main>` : accueil (`/fr/journee-ia`), `methodologie` (`/fr/journee-ia`), `cartographie` (`/fr`), `appel` (`/fr/contact`), `blog` (rubriques), `presse` et `kit-media` (l'une vers l'autre), `avis` et `avis/charte` (`/fr/avis/deposer`).
- `/fr/presse` : un lien vers `/fr/presse/kit-media` sans texte d'ancre.

### 3.6 Lien du menu sans préfixe `/fr`

`/apporteur/dossier/retrouver` est lié depuis l'en-tête ou le pied de 61 des 64 pages rendues (les trois autres sont des 404). La route existe hors locale (`src/app/apporteur/dossier/retrouver`). C'est une porte privée liée sur tout le site : vérifier qu'elle est bien en `noindex` dans ses deux versions. NON VÉRIFIÉ ici.

### 3.7 Image du premier écran

Une image en `fetchpriority="high"` existe sur : accueil, `audit`, `prix-audit-ia`, `implementation` (et ses index), `secteurs`, `galerie`, `guides`, `stack-ia`, `cartographie`, les sept `pour/*`. Aucune sur : `journee-ia`, `tarifs`, `formations`, `un-a-un`, `sites-web-augmentes`, `a-propos`, `faq`, `blog`, `glossaire`, `ressources`, `contact`, `methodologie`, `transparence`, `presse`. Le brief demande que le visuel du héros soit l'élément LCP, chargé en priorité. À regarder page par page ; aucun temps mesuré ici.

### 3.8 `llms.txt`

`src/app/_llms/reference.ts:136`, `:161-162` cite `/prix-audit-ia`. Aucune ligne pour les sept pages `/fr/pour/<public>`, pourtant allumées et au plan (`src/app/sitemap.ts:901-908`). La norme (N26) demande une ligne pour une page d'offre. À faire par PC 3, qui tient ces fichiers. Le reste des fichiers `llms` n'a pas été relu.

### 3.9 En-tête et pied de page

Comparaison des adresses écrites dans le code. Présentes dans l'ancien pied, absentes du nouveau : `/certification-qualiopi`, `/espace-formateur` (remplacée par `/espace-formateur/connexion`). Ajoutées : `/plan-du-site`, `/recherche`, `/ressources`. Les liens de l'ancien en-tête viennent de `src/content/services.ts` et n'ont pas été comparés un à un. Maillage et pages orphelines : NON AUDITÉS.

## 4. Pages mesurées : valeurs et notes

Lecture des colonnes. T = longueur du title servi. D = longueur de la description. Mots = mots dans `<main>`, HTML initial. Liens = liens internes distincts dans `<main>`. FAQ = questions du JSON-LD retrouvées à l'identique. Toutes ces pages ont : un seul h1, aucun saut de titre, canonical sur soi, hreflang `fr` et `x-default` seulement, aucune image sans `alt`.

Les notes jugent le HTML mesuré. Elles ne jugent ni la vitesse, ni la comparaison avec l'ancienne version quand elle n'a pas été faite. Une régression bloquante prouvée plafonne à 6.

### 4.1 Version 2027 (clé « nouvelle »)

| Page                              | T   | D   | H2  | Mots  | Liens | JSON-LD propre à la page                                           | SEO      | GEO        | À reprendre                                                  |
| --------------------------------- | --- | --- | --- | ----- | ----- | ------------------------------------------------------------------ | -------- | ---------- | ------------------------------------------------------------ |
| `/fr`                             | 52  | 140 | 10  | 1 766 | 46    | WebPage, Service, FAQPage (8), ItemList                            | 9        | 9          | lien `/fr/journee-ia` répété                                 |
| `/fr/journee-ia`                  | 59  | 155 | 8   | 1 508 | 18    | Service, WebPage, FAQPage (8)                                      | 8,5      | 9          | `?depuis=` ; h1 de plus de 10 mots ; pas d'image prioritaire |
| `/fr/tarifs`                      | 60  | 146 | 5   | 915   | 12    | CollectionPage, ItemList, FAQPage (8)                              | 8,5      | 9          | `?depuis=`                                                   |
| `/fr/appel`                       | 32  | 141 | 3   | 485   | 9     | WebPage, FAQPage (6)                                               | 9        | 8,5        | 3 H2 seulement                                               |
| `/fr/audit`                       | 58  | 149 | 8   | 708   | 13    | Service, CollectionPage, ItemList, FAQPage (7), HowTo, ImageObject | 8,5      | 9          | `?depuis=`                                                   |
| `/fr/prix-audit-ia`               | 47  | 150 | 3   | 467   | 10    | Service, WebPage, FAQPage (5)                                      | 8,5      | 8,5        | `?depuis=` ; h1 sans le mot « prix »                         |
| `/fr/formations`                  | 59  | 128 | 7   | 670   | 33    | Service, CollectionPage, ItemList, FAQPage (7)                     | **6**    | 7          | § 2.2                                                        |
| `/fr/un-a-un`                     | 55  | 152 | 8   | 793   | 22    | Service, WebPage, FAQPage (8)                                      | 8,5      | 9          | `?depuis=`                                                   |
| `/fr/implementation`              | 58  | 149 | 7   | 882   | 26    | Service, CollectionPage, ItemList, FAQPage (7)                     | 8,5      | 9          | `?depuis=`                                                   |
| `/fr/implementation/par-fonction` | 56  | 147 | 2   | 220   | 15    | CollectionPage, ItemList                                           | 7,5      | 6,5        | page mince, pas de questions                                 |
| `/fr/implementation/par-techno`   | 59  | 156 | 3   | 439   | 16    | CollectionPage, ItemList, FAQPage (4)                              | 7,5      | 8          | description 156 ; h1 sans mot-clé                            |
| `/fr/sites-web-augmentes`         | 57  | 155 | 9   | 849   | 35    | Service, CollectionPage, ItemList, FAQPage (7), HowTo              | 8        | 9          | title « Chatbot IA », h1 « Sites web IA »                    |
| `/fr/sites-web-augmentes/shopify` | 53  | 152 | 7   | 525   | 18    | Service, WebPage, FAQPage (5), HowTo                               | 8,5      | 9          | `?depuis=`                                                   |
| `/fr/a-propos`                    | 55  | 151 | 8   | 843   | 18    | AboutPage, FAQPage (8), Person, ProfessionalService                | 8,5      | 9          | D-LB ouverte                                                 |
| `/fr/faq`                         | 58  | 129 | 4   | 1 046 | 105   | CollectionPage                                                     | **6**    | **6**      | § 2.1                                                        |
| `/fr/faq/par-thematique`          | 59  | 150 | 2   | 143   | 13    | CollectionPage, ImageObject                                        | 7,5      | 6,5        | page mince, pas d'ItemList                                   |
| `/fr/faq/ai-act-2026`             | 58  | 140 | 8   | 919   | 12    | WebPage, FAQPage (6)                                               | 9        | 9          | `?depuis=`                                                   |
| `/fr/guide-ia`                    | 59  | 153 | 8   | 1 263 | 8     | WebPage, CreativeWork, FAQPage (6), ImageObject                    | 9        | 9          | `?depuis=`                                                   |
| `/fr/secteurs`                    | 51  | 148 | 5   | 654   | 18    | CollectionPage, ItemList, FAQPage (4)                              | 8,5      | 8,5        | h1 long ; `?depuis=`                                         |
| `/fr/blog`                        | 57  | 142 | 6   | 438   | 20    | CollectionPage, ItemList, FAQPage (4)                              | 8        | 8          | pas de date ; rendu sans articles (base factice)             |
| `/fr/glossaire`                   | 59  | 150 | 6   | 4 559 | 112   | CollectionPage, DefinedTermSet                                     | 9        | 9          | `?depuis=`                                                   |
| `/fr/ressources`                  | 59  | 148 | 5   | 241   | 17    | CollectionPage                                                     | 8        | 7          | page mince, pas d'ItemList ni de questions                   |
| `/fr/contact`                     | 49  | 148 | 3   | 365   | 6     | ContactPage, FAQPage (5)                                           | 9        | 9          | rien de notable                                              |
| `/fr/recherche` (noindex)         | 56  | 112 | 2   | 136   | 21    | WebPage                                                            | 9        | sans objet | rien de notable                                              |
| `/fr/methodologie`                | 55  | 136 | 6   | 800   | 7     | Article, WebPage, FAQPage (7), HowTo                               | 8,5      | 9          | lien répété ; `?depuis=`                                     |
| `/fr/transparence`                | 55  | 147 | 6   | 482   | 9     | WebPage, FAQPage (4)                                               | 9        | 9          | `?depuis=`                                                   |
| `/fr/presse`                      | 63  | 129 | 11  | 1 252 | 34    | CollectionPage, ImageObject                                        | 7,5      | 8          | title 63 et `absolute` ; ancre vide ; 11 H2                  |
| `/fr/presse/kit-media`            | 59  | 149 | 10  | 967   | 32    | ContactPage, ImageObject                                           | 8        | 8          | title `absolute` ; 10 H2                                     |
| `/fr/mentions-legales`            | 50  | 150 | 13  | 924   | 5     | WebPage                                                            | 8,5      | 8          | suffixe « · Axion-IA »                                       |
| `/fr/politique-confidentialite`   | 39  | 137 | 26  | 7 542 | 5     | WebPage                                                            | 8,5      | 8          | suffixe « · Axion-IA »                                       |
| `/fr/centre-aide`                 | 55  | 148 | 4   | 290   | 18    | CollectionPage, ItemList                                           | 8,5      | 7,5        | rendu sans articles (base factice)                           |
| `/fr/plan-du-site`                | 51  | 149 | 4   | 349   | 51    | WebPage + CollectionPage, ItemList                                 | 9        | 8,5        | rien de notable                                              |
| `/fr/avis` (noindex en rendu)     | 48  | 139 | 4   | 188   | 5     | aucun                                                              | non noté | non noté   | état vide : base factice                                     |
| `/fr/avis/charte`                 | 47  | 156 | 4   | 687   | 5     | WebPage                                                            | 8,5      | 8          | description 156                                              |
| `/fr/galerie`                     | 58  | 136 | 6   | 423   | 24    | CollectionPage + ImageGallery, FAQPage (4), Organization, WebSite  | **6**    | 7          | § 2.4                                                        |
| `/fr/guides` (noindex en rendu)   | 54  | 135 | 3   | 249   | 6     | CollectionPage, FAQPage (4)                                        | non noté | non noté   | hub vide : noindex voulu (`guides/page.tsx:83`)              |
| `/fr/stack-ia`                    | 59  | 153 | 5   | 852   | 15    | CollectionPage, ItemList, FAQPage (4)                              | 9        | 9          | `?depuis=`                                                   |
| `/fr/cartographie`                | 57  | 155 | 7   | 416   | 5     | Service, WebPage, FAQPage (5)                                      | 8,5      | 8,5        | lien `/fr` répété                                            |
| `/fr/charte-editoriale`           | 56  | 152 | 8   | 507   | 6     | Article, WebPage, FAQPage (4)                                      | 9        | 9          | `?depuis=`                                                   |
| `/fr/corrections`                 | 48  | 152 | 5   | 493   | 7     | WebPage, FAQPage (4)                                               | 9        | 9          | rien de notable                                              |
| `/fr/accessibilite`               | 42  | 144 | 7   | 730   | 4     | WebPage                                                            | 9        | 8          | rien de notable                                              |
| `/fr/sous-processeurs`            | 54  | 147 | 10  | 4 084 | 6     | CollectionPage, ItemList, FAQPage (6)                              | 9        | 9          | rien de notable                                              |
| `/fr/pour/tpe`                    | 53  | 153 | 9   | 1 051 | 15    | Service, WebPage, ItemList, FAQPage (4)                            | 8,5      | 9          | `?depuis=` ; absente de `llms.txt`                           |
| `/fr/pour/pme`                    | 60  | 142 | 9   | 1 038 | 15    | idem                                                               | 8,5      | 9          | idem                                                         |
| `/fr/pour/eti`                    | 52  | 142 | 9   | 1 046 | 15    | idem                                                               | 8,5      | 9          | idem                                                         |
| `/fr/pour/grands-groupes`         | 53  | 140 | 9   | 1 030 | 14    | idem                                                               | 8,5      | 9          | idem                                                         |
| `/fr/pour/associations`           | 57  | 153 | 9   | 997   | 14    | idem                                                               | 8,5      | 9          | idem                                                         |
| `/fr/pour/administrations`        | 59  | 146 | 9   | 1 001 | 15    | idem                                                               | 8,5      | 9          | idem                                                         |
| `/fr/pour/federations`            | 50  | 146 | 9   | 1 040 | 14    | idem                                                               | 8,5      | 9          | idem                                                         |
| `/fr/preferences-cookies`         | 34  | 136 | 3   | 285   | 6     | WebPage                                                            | 7        | sans objet | § 3.4                                                        |
| `/fr/confirmation` (noindex)      | 27  | 48  | 1   | 71    | 5     | aucun                                                              | 9        | sans objet | conforme à N28                                               |

Les sept pages `pour/*` ont le même plan (27 titres, 9 H2). Leurs title, description et h1 sont tous différents. Le taux de texte commun entre elles n'a pas été mesuré : à faire avant de les juger sur la cannibalisation.

### 4.2 Ancienne version encore servie (clé « ancienne ») : état de départ à ne pas perdre

Ces valeurs sont le « avant ». La version 2027 de ces pages devra faire au moins aussi bien.

| Page                                 | T   | D   | H2  | Mots  | Liens | JSON-LD propre à la page                                | Remarque                                                        |
| ------------------------------------ | --- | --- | --- | ----- | ----- | ------------------------------------------------------- | --------------------------------------------------------------- |
| `/fr/devenir-commercial-ia`          | 31  | 153 | 8   | 1 135 | 9     | WebPage, FAQPage (8), JobPosting                        | title sans suffixe ; pas de bloc « en bref »                    |
| `/fr/implantations`                  | 57  | 129 | 4   | 514   | 46    | Service, WebPage, ItemList                              | lien `/fr/appel?rdv=…&depuis=…`                                 |
| `/fr/equipe`                         | 60  | 142 | 5   | 699   | 9     | CollectionPage, ItemList, FAQPage (6)                   | title sans suffixe                                              |
| `/fr/roi`                            | 59  | 147 | 5   | 2 021 | 68    | WebApplication, WebPage, ItemList, FAQPage, ImageObject | 7 questions du JSON-LD hors `<details>` : identité non vérifiée |
| `/fr/simulateur` (noindex, nofollow) | 54  | 129 | 0   | 131   | 0     | aucun                                                   | même h1 que `/fr/roi`                                           |
| `/fr/comparaisons`                   | 57  | 150 | 4   | 330   | 6     | CollectionPage                                          |                                                                 |
| `/fr/observatoire-ia`                | 74  | 154 | 5   | 416   | 2     | Dataset, WebPage, FAQPage                               | title de 74 caractères                                          |
| `/fr/actualites`                     | 58  | 144 | 1   | 120   | 4     | CollectionPage, ItemList                                | rendu sans articles                                             |
| `/fr/formations/metiers`             | 54  | 140 | 5   | 1 040 | 33    | Course × 9, CollectionPage, ItemList, FAQPage           | les 9 `Course` sont à garder                                    |
| `/fr/formations/secteurs`            | 53  | 144 | 5   | 987   | 32    | Course × 8, CollectionPage, ItemList, FAQPage           | les 8 `Course` sont à garder                                    |
| `/fr/ce-que-l-ia-fait`               |     |     |     |       |       |                                                         | 404 voulu, clé éteinte ; titre doublé (§ 2.3)                   |
| `/fr/ils-parlent-de-nous`            |     |     |     |       |       |                                                         | 404 voulu, clé éteinte ; titre doublé (§ 2.3)                   |

Point d'attention : `/fr/formations/metiers` et `/fr/formations/secteurs` émettent 9 et 8 `Course`. La page mère a perdu les siens à l'allumage (§ 2.2). Le même risque pèse sur ces deux pages.

## 5. Pages non auditées

Version 2027 non rendue (clé « ancienne », aperçu réservé à l'administrateur) ou gabarit non atteint faute de données :

- Offres : `audit-niveau` (cible, stratégique PME, stratégique ETI), `audit-demande`, `mise-en-place-brique` (9 pages), `formations-metiers`, `formations-secteurs`, `interventions` (4 pages), `interventions-demande`, `simulateur`, `simulateur-tunnel`, `diagnostic`, `demande-devis`.
- Contenus : `blog-rubrique`, `blog-facette`, `actualites`, `actualite`, `comparatifs`, `comparatif-fiche`, `observatoire`, `connaissances`, `barometre`, `questionnaire-barometre`, `podcast`, `cas-usage-hub`, `cas-usage` (3 pages), `secteur-activite`.
- Local et avis : `implantations`, `region`, `ville`, `prestation-ville`, `avis-fiche`, `avis-facette`, `avis-deposer`, `avis-donner`, `avis-collaborateur`.
- Confiance : `equipe-hub`, `equipe-williams`, `ils-parlent-de-nous`, `presse-communique`.
- Landings : `landing`, `landing-apporteurs`, `landing-annonce`, `landing-tour`, `landing-qr`, `memo-isere`, `visibilite-entreprise`.
- Privées : `portail`, `porte-formateur`, `espace-formateur`, `porte-apporteur`, `confirmation-newsletter`, `erreur`.

Clés « nouvelle » non mesurées ici (gabarits à paramètre ou pages à jeton) : `formation-fiche`, `mise-en-place-fonction`, les douze autres pages `sites-web-gabarit`, `faq-fiche`, `faq-thematique` (par catégorie), `secteur`, `blog-article`, `glossaire-fiche`, `aide-article`, `galerie-fiche`, `guide`, `stack-ia-outil`, les sept autres pages `legal`, `espace-ressources`, `verifier-attestation`, `questionnaire-client`, `desabonnement`, `mes-donnees`, `vivier-opposition`, `appel-annuler`, `appel-reporter`, les sous-pages d'`appel`.

## 6. GEO et « visuel avant le texte »

Constats sur les pages 2027 mesurées :

- **Réponse directe en tête** : le bloc `data-en-bref` est présent une fois sur toutes les pages 2027 indexables contrôlées. Sa longueur (30 à 45 mots) n'a pas été comptée page par page.
- **Questions et réponses visibles** : présentes et identiques au JSON-LD sur 36 des pages mesurées (35 par l'outil, plus `/fr/sous-processeurs` vérifiée à la main). Absentes sur `/fr/implementation/par-fonction`, `/fr/faq/par-thematique`, `/fr/ressources`, `/fr/centre-aide`, `/fr/presse`.
- **Rendu serveur** : tout le texte compté est dans le HTML initial, sans JavaScript. C'est le point fort du socle.
- **Entités** : une seule `Organization` complète par page, sauf `/fr/galerie`. `Service` présent sur toutes les pages d'offre.
- **Cohérence des prix d'une page à l'autre** : NON VÉRIFIÉE.
- **Sources et auteur visibles** : NON VÉRIFIÉS page par page.

Comment garder le contenu utile sans alourdir l'écran, par type de page :

| Type de page                                                      | Ce qui reste visible                                   | Ce qui passe en repliable `<details>` natif                                      | Ce qui passe en légende                                                          |
| ----------------------------------------------------------------- | ------------------------------------------------------ | -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Accueil, offres                                                   | le bloc « en bref » sous le h1, un chiffre par section | la FAQ entière (première question ouverte), le détail du déroulé, les conditions | une phrase sous chaque schéma, qui redit le fait dessiné (prix, durée, livrable) |
| Hubs (`faq`, `ressources`, `centre-aide`, index de mise en place) | 2 lignes de réponse sous chaque titre de groupe        | la liste complète des questions ou des fiches du groupe                          | sans objet                                                                       |
| Pages `pour/<public>`                                             | une phrase propre au public sous chaque H2             | les exemples de tâches, la FAQ                                                   | une légende sous la carte du public                                              |
| Pages de confiance                                                | la date de mise à jour, le lien vers le fondateur      | les détails de méthode, les sources                                              | sans objet                                                                       |
| Glossaire                                                         | la définition en une phrase par terme                  | le développement du terme                                                        | sans objet                                                                       |

Règles à tenir : `<details>` natifs seulement, contenu présent dans le HTML au chargement ; tout fait dessiné dans un visuel existe aussi en texte ; aucun texte masqué par `display:none` ou hors écran ; la version téléphone ne cache jamais la phrase sous le h1.

Pour `/fr/implementation/par-fonction` (220 mots), `/fr/faq/par-thematique` (143 mots) et `/fr/ressources` (241 mots) : ajouter 3 ou 4 questions visibles en repliable et une phrase de réponse sous chaque carte. Le texte s'ajoute sous les visuels, il ne les remplace pas.

## 7. Plan de correction

### 7.1 Régressions bloquantes, à corriger avant tout nouvel allumage

| #   | Quoi                                                          | Où                                                            | Valeur                                                    |
| --- | ------------------------------------------------------------- | ------------------------------------------------------------- | --------------------------------------------------------- |
| 1   | `ItemList` et `FAQPage` du hub FAQ                            | `src/app/[locale]/faq/_v2027/CorpsHub.tsx`                    | § 2.1                                                     |
| 2   | Inventaire des questions perdues du hub FAQ                   | production, ancienne page                                     | § 2.1, point 3                                            |
| 3   | `Course` de `/fr/formations`                                  | `src/app/[locale]/formations/page.tsx`, branche 2027 (l. 135) | § 2.2                                                     |
| 4   | `HowTo` de `/fr/formations`                                   | décision PC 3, essai D21                                      | § 2.2                                                     |
| 5   | Titre 404 doublé                                              | `src/app/[locale]/not-found.tsx:26`                           | `title: { absolute: "Page introuvable · Axion-IA.com" },` |
| 6   | Liens `/fr/appel?depuis=…`                                    | boutons d'appel des dossiers `_v2027`                         | lien nu `/fr/appel`, `prefetch={false}`                   |
| 7   | `Organization` et `WebSite` de `/fr/galerie`                  | `src/app/[locale]/galerie/page.tsx`, branche 2027 (l. 261)    | références par `@id`                                      |
| 8   | Avant d'allumer `formations-metiers` et `formations-secteurs` | leurs versions 2027                                           | garder les 9 et 8 `Course`                                |

### 7.2 Corrections communes, une seule fois dans le socle

1. **Garde de non-régression du JSON-LD à l'allumage.** Un test qui rend chaque page dans ses deux versions et refuse que la 2027 émette moins de types que l'ancienne, sauf liste de retraits signés. C'est la garde O3 de l'alignement ; elle aurait arrêté § 2.1 et § 2.2.
2. **Garde « pas de `appel?` »** dans les dossiers `_v2027` (§ 3.1).
3. **Un seul chemin pour les métadonnées** : `buildProductMetadata` partout. Retirer `title: { absolute }` de `src/app/[locale]/presse/_v2027/meta-2027.ts:29` et `:42`, avec des titres propres de 45 caractères au plus. Propositions : « Salle de presse : faits et communiqués » (38) ; « Kit média : logos, portrait, contact » (36).
4. **Suffixe « · Axion-IA.com »** sur les titres des pages légales (§ 2.6).
5. **Descriptions à 155 caractères au plus** : `/fr/implementation/par-techno` et `/fr/avis/charte` (un caractère à retirer chacune).
6. **Date de mise à jour** en `<time datetime>` sur `/fr/blog` et `/fr/galerie`, inscrite dans `DATES_EDITORIALES` (`src/lib/seo/fraicheur.ts`).
7. **`noindex, follow`** sur `/fr/preferences-cookies` (§ 3.4).
8. **`llms.txt`** : une ligne par page `/fr/pour/<public>` (PC 3).
9. **Ancre du lien** `/fr/presse` → `/fr/presse/kit-media` : texte « Kit média et contact presse ».

### 7.3 Pages sous 9 : action par page

| Page                                 | Action                                                                                                                                                                                                                                                       |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `/fr/faq`                            | § 7.1, lignes 1 et 2                                                                                                                                                                                                                                         |
| `/fr/formations`                     | § 7.1, lignes 3 et 4 ; description de 128 caractères à porter vers 140-155 avec un fait concret                                                                                                                                                              |
| `/fr/galerie`                        | § 7.1, ligne 7 ; date visible ; `googlebot` par l'aide commune                                                                                                                                                                                               |
| `/fr/presse`, `/fr/presse/kit-media` | § 7.2, points 3 et 9 ; ramener à 9 H2 au plus                                                                                                                                                                                                                |
| `/fr/preferences-cookies`            | § 7.2, point 7                                                                                                                                                                                                                                               |
| `/fr/implementation/par-fonction`    | ajouter 3 ou 4 questions visibles et une phrase par fonction                                                                                                                                                                                                 |
| `/fr/implementation/par-techno`      | description à 155 ; h1 avec le mot-clé, par exemple « Mise en place de l'IA : neuf façons de la brancher »                                                                                                                                                   |
| `/fr/faq/par-thematique`             | `ItemList` des thématiques ; une phrase par thématique                                                                                                                                                                                                       |
| `/fr/ressources`                     | `ItemList` des ressources ; 3 questions visibles                                                                                                                                                                                                             |
| `/fr/sites-web-augmentes`            | mettre title et h1 sur le même mot-clé. Le h1 dit « Sites web IA », le title dit « Chatbot IA », qui est aussi le sujet de la page fille `chatbot-rag`. Proposition de title : « Sites web IA : votre site répond aux clients » (44 caractères hors suffixe) |
| `/fr/blog`                           | date visible ; à remesurer avec une vraie base                                                                                                                                                                                                               |
| `/fr/centre-aide`                    | à remesurer avec une vraie base                                                                                                                                                                                                                              |
| Toutes les pages du § 3.1            | lien nu vers `/fr/appel`                                                                                                                                                                                                                                     |
| `/fr/journee-ia`                     | h1 à 10 mots au plus ; image du héros en priorité                                                                                                                                                                                                            |
| `/fr/prix-audit-ia`                  | h1 avec « prix », par exemple « Prix d'un audit IA : combien ça coûte ? »                                                                                                                                                                                    |
| Pages légales                        | § 7.2, point 4                                                                                                                                                                                                                                               |

## 8. Classement et suite

Classement des pages 2027 mesurées, par note SEO puis GEO :

1. **9 et plus** : accueil, `contact`, `faq/ai-act-2026`, `guide-ia`, `glossaire`, `transparence`, `stack-ia`, `charte-editoriale`, `corrections`, `sous-processeurs`, `plan-du-site`, `accessibilite`, `appel`.
2. **8,5** : `journee-ia`, `tarifs`, `audit`, `prix-audit-ia`, `un-a-un`, `implementation`, `sites-web-augmentes/shopify`, `a-propos`, `secteurs`, `methodologie`, `cartographie`, les sept `pour/*`, `avis/charte`, pages légales, `centre-aide`.
3. **8** : `sites-web-augmentes`, `blog`, `ressources`, `presse/kit-media`.
4. **7 à 7,5** : `implementation/par-fonction`, `implementation/par-techno`, `faq/par-thematique`, `presse`, `preferences-cookies`.
5. **6, régression prouvée** : `faq`, `formations`, `galerie`.

Suite à donner, dans l'ordre :

1. Corriger les huit lignes du § 7.1.
2. Poser la garde du § 7.2, point 1. Elle fait le travail que cet audit n'a pas pu finir : comparer les deux versions de **toutes** les pages.
3. Relancer cet audit pour les pages du § 5, avec un accès d'aperçu administrateur ou une base de test, et depuis un poste qui joint le site en ligne.
4. Mesurer la vitesse sur téléphone (LCP, CLS, TBT, trois passes, médiane) pour les pages allumées. Rien n'est chiffré ici.
