# Hub de la banque d'images `/fr/galerie` : classement et visibilité (plan 2027)

> Document de conception. **Aucune ligne du site n'est modifiée par ce document.**
> Branche `galerie/hub-conception`, 3 décembre 2026. Maquette : [`maquette.html`](./maquette.html).

## Résumé (15 lignes)

1. Aujourd'hui, `/fr/galerie` affiche toutes les images à la suite, 24 par page, sur 10 à 11 pages, triées par « mise en avant », puis par nombre d'intégrations, puis par date. Il n'y a aucun regroupement par sujet.
2. Les 64 images de villes sont mélangées au reste, et le filtre « villes » n'existe pas dans les pastilles du hub.
3. Ce qui est faux aujourd'hui : l'image de **Grenoble apparaît sur le hub** ; les vignettes sont **recadrées** en 4/3 alors que 41 images sur 297 sont en hauteur et 109 sont carrées ; le badge de chaque carte affiche le nom technique (`implementations`).
4. Le JSON-LD du hub déclare deux pages pour la même adresse (`WebPage` et `CollectionPage`). Les images listées n'y portent **ni licence ni crédit** : Google demande pourtant ces données à chaque endroit où l'image paraît.
5. Les 62 images « masquées » (en noindex, décision G9-10e) restent affichées sur le hub et listées dans son JSON-LD.
6. Les fichiers images ne contiennent **aucune** métadonnée IPTC/XMP (0 sur 200 vérifiés). Le code qui l'écrit existe déjà pour les épingles (`src/server/epingles/xmp.ts`).
7. Beaucoup de choses sont déjà bien faites (fiches, plan des images, robots, llms.txt, pagination, filtres en liens) : liste au § 2.1, **à ne pas refaire**.
8. Proposition : le hub devient un **sommaire par thème**. On y trouve 8 sections de 4 à 6 images, chacune avec « Voir les N images ». Les villes sont rangées à part, par région.
9. La mise en place sur mesure (82 images, soit 37 % de la banque connue du dépôt) est découpée en **8 tâches du quotidien** (e-mails, devis et factures, stocks…).
10. Le classement est une **liste fermée**, relue à l'œil, dans un fichier de contenu. Il n'y a pas de migration de base, donc aucun risque entre l'app et le worker.
11. Vignettes en **cadre carré, image entière** (`object-contain` sur fond sable), dimensions réservées : CLS 0.
12. Filtres : de simples liens. **Zéro JavaScript client ajouté**, et la page reste un composant serveur.
13. Neuf PR, numérotées de L1 à L9 : L1, L2, L7 et L8 sont indépendantes. L4 à L6 viennent après L3, et L9 se fait après la mise en ligne. Chaque PR précise les fichiers qu'elle touche et ses tests.
14. Rien n'est promis sur les IA : Google indique qu'**aucune optimisation spéciale** n'est requise pour les fonctions IA. On travaille ce que les sources officielles décrivent : indexation, extrait, données structurées, crédit, liens internes.
15. Trois décisions reviennent à Will (§ 6) : le sort des images masquées sur le hub, la redirection de `?page=N` et la mesure Lighthouse post-déploiement de `/fr/galerie`.

---

## 0. Limites de cet audit (à lire d'abord)

- **Le site en ligne n'a pas pu être lu depuis cette session.** `axion-ia.com` et `developers.google.com` sont hors du réseau autorisé de l'environnement cloud. Le proxy a répondu 403 et le DNS « ENOTFOUND ». Pour que la prochaine passe lise le site, il faut ajouter ces deux domaines aux réglages réseau de l'environnement.
- L'audit s'appuie donc sur **le code de `main` au commit `d5dd36be`** et sur les données du dépôt :
  - la graine `prisma/seeds/image-bank/seed-images.ts` (215 images) ;
  - les fiches Williams `docs/image-bank/williams/fiches.json` (8 images) ;
  - les fichiers de `public/images/` (297 visuels principaux).
- La base de production compte environ 243 images selon la demande, et le dépôt en décrit 223. Au moins une image en ligne n'est pas dans la graine : `axion-ia-dirigeant-1to1-temps-plus-grand-atout-liberer-sablier-photo-banniere`, citée par `llms.txt`. **Le classement de L3 se finalise donc sur la base** (requête en lecture seule, § 5 L3).
- Les sources officielles ont été lues par la recherche web. Les pages elles-mêmes n'ont pas pu être ouvertes. Chaque règle citée au § 3 renvoie à sa page, à relire avant de fusionner.

---

## 1. Inventaire (dépôt)

| Rubrique (`module`)                         | Graine | Williams |  Total | Sous-classement en base           |
| ------------------------------------------- | -----: | -------: | -----: | --------------------------------- |
| `implementations` (Mise en place sur mesure) |     81 |        1 | **82** | aucun (`subModule` vide partout)  |
| `ville` (Présence locale)                    |     64 |        — | **64** | `targetCity`, `geoPlacename`      |
| `interventions` (Formations & interventions) |     20 |        3 | **23** | aucun                             |
| `audits`                                     |     17 |        2 | **19** | aucun                             |
| `proposition` (Nos propositions)             |     11 |        — | **11** | —                                 |
| `logo`                                       |      9 |        — |  **9** | —                                 |
| `un-a-un` (Coaching individuel)              |      8 |        2 | **10** | —                                 |
| `graphique` (Infographies)                   |      5 |        — |  **5** | —                                 |

Formats mesurés sur les 297 fichiers WebP principaux : **147 paysage, 109 carrés, 41 en hauteur**. Les affiches sont en 9:16 et les infographies en 3:4.

Villes de la graine, par région (avec `src/content/villes/data/*.ts`) :

| Région                     | Images | Villes (★ = page de la ville en `noindex`, donc fiche image en `noindex`)                                                                                    |
| -------------------------- | -----: | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Île-de-France              |     19 | Paris ×5, Argenteuil, Asnières-sur-Seine, Aubervilliers, Aulnay-sous-Bois, Boulogne-Billancourt, Colombes, Courbevoie, Montreuil, Saint-Denis, Créteil★, Nanterre★, Rueil-Malmaison★, Versailles★, Vitry-sur-Seine★ |
| Auvergne-Rhône-Alpes       |  11 (dont Grenoble) | Lyon ×2, Annecy, Clermont-Ferrand, Romans-sur-Isère, Saint-Étienne, Villeurbanne, Montélimar★, Saint-Chamond★, Saint-Marcellin★ ; **Grenoble exclue du hub** |
| Provence-Alpes-Côte d'Azur |      6 | Aix-en-Provence, Avignon, Marseille, Nice, Toulon, Cannes★                                                                                                    |
| Grand Est                  |      5 | Metz, Mulhouse, Nancy, Reims, Strasbourg                                                                                                                      |
| Hauts-de-France            |      5 | Amiens, Dunkerque, Lille, Tourcoing, Roubaix★                                                                                                                 |
| Normandie                  |      3 | Caen, Le Havre, Rouen                                                                                                                                         |
| Nouvelle-Aquitaine         |      3 | Bordeaux, Limoges, Poitiers★                                                                                                                                  |
| Occitanie                  |      3 | Montpellier, Nîmes, Perpignan                                                                                                                                 |
| Pays de la Loire           |      3 | Angers, Le Mans, Nantes                                                                                                                                       |
| Bourgogne-Franche-Comté    |      2 | Besançon, Dijon                                                                                                                                               |
| Bretagne                   |      2 | Brest, Rennes                                                                                                                                                 |
| Centre-Val de Loire        |      2 | Orléans, Tours                                                                                                                                                |

---

## 2. Audit factuel du code

### 2.1 Déjà bien fait : à garder, à ne pas refaire

| Sujet                    | Constat (fichier)                                                                                                                                                                                                                                                                                        |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| JSON-LD des fiches       | `ImageObject` complet : `license`, `acquireLicensePage`, `creditText`, `creator`, `copyrightNotice`, `caption`, `contentLocation`, `uploadDate`. Il est relié en `@graph` (Organization, WebSite, WebPage, BreadcrumbList) dans `image-jsonld-graph.service.ts` + `image-seo.service.ts`. Un test le couvre : `g9-6-donnees-structurees.spec.tsx`. |
| Crédit visible = JSON-LD | `figcaption` de la fiche : « © année Titulaire · Licence CC BY 4.0 », même valeur que `creditText` (`[slug]/page.tsx` l. 481-491).                                                                                                                                                                       |
| Visuel principal (LCP)   | `<picture>` AVIF + WebP, `srcset`, `width`/`height`, `fetchPriority="high"`, et aucune image recadrée sur la fiche (`h-auto w-full`).                                                                                                                                                                     |
| Texte de l'image         | Le texte lu dans l'image est rendu en HTML natif dans un `<details>`, sans JS (V2-21).                                                                                                                                                                                                                   |
| Hiérarchie de la fiche   | Un seul H1, des H2 (Description, FAQ, Licence, Images similaires…) et des H3 en dessous. FAQ visible = `FAQPage`.                                                                                                                                                                                        |
| Indexation des fiches    | `isGalleryPageIndexable` est la règle unique : FR seulement, contenu substantiel, ville indexée et image non masquée. Elle est partagée par le meta robots, les deux plans d'images et `llms.txt` (`indexabilite.ts`).                                                                                    |
| Plan du site d'images    | `/sitemaps/images-fr.xml` : `image:loc` versionnée `?v=`, sans les balises abandonnées par Google, filtrée par la même règle.                                                                                                                                                                            |
| robots                   | Autorise `/_next/image` et `/_next/static`. Interdit `*/telecharger`. **Aucun robot d'IA bloqué** (`robots.ts`).                                                                                                                                                                                          |
| `llms.txt`               | Ligne « Banque d'images » (licence, attribution) et section « Images phares », liste fermée relue à l'œil (`_llms/images-phares.ts`).                                                                                                                                                                     |
| Pagination               | Chaque page porte **sa propre canonique** (`?page=N`). Les pages hors bornes répondent 404 (`pagination-canonique.spec.tsx`). C'est conforme à Google.                                                                                                                                                    |
| Filtres                  | Liens HTML, 0 JS, ordre de paramètres fixe, 404 pour un module inconnu, `noindex,follow` pour une vue réelle vide (`filtres.ts`, `hub-filtres.spec.ts`).                                                                                                                                                  |
| Textes                   | H1, titre, méta, intro et FAQ propres au hub et à chaque rubrique, sans montant ni promesse (`hub-contenu.ts`, `hub-textes.spec.tsx`).                                                                                                                                                                    |
| Prix                     | Montants retirés des titres et `alt` affichés (`visuelsSansPrix`).                                                                                                                                                                                                                                       |
| Grenoble sur les fiches  | Absente des « Images similaires » des autres fiches (`sans-grenoble.ts`).                                                                                                                                                                                                                                |
| Contact                  | Le bandeau de la fiche pointe vers `/contact` et `/journee-ia`, jamais vers `/appel`.                                                                                                                                                                                                                    |
| Mise en page             | Un `<div>` et non un second `<main>` (GEO-123). `max-image-preview: large` sur le hub et les fiches.                                                                                                                                                                                                     |
| Budget                   | Bucket `size-limit` « Routes /galerie ≤ 75 KB gz », déjà bloquant (`package.json` l. 304).                                                                                                                                                                                                              |

### 2.2 Défauts constatés (classés par gravité)

| #   | Défaut                                                                                                                                                                                                                                                                                                                                                       | Où                                                  | Règle touchée                                                       |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------- | ------------------------------------------------------------------- |
| D1  | **Grenoble paraît sur le hub.** `buildWhere` ne l'exclut pas. Son image (`axion-ia-hero-ville-grenoble-consultant-ia-formation-pme`) sort donc dans « Toutes » et dans `?module=ville`, en carte et dans l'`ItemList` JSON-LD.                                                                                                                                | `galerie/page.tsx` `buildWhere`                     | Grenoble seulement sur sa propre fiche                              |
| D2  | **Vignettes recadrées** : `aspect-[4/3]` + `object-cover`. Une affiche 9:16 perd plus de la moitié de sa hauteur, et le texte gravé est coupé. Or le motif « image coupée » est l'un des quatre défauts graves de `images-masquees.ts` : le hub crée le défaut que la fiche évite.                                                                              | `GalleryGrid.tsx` l. 109-122                        | Photos jamais recadrées                                             |
| D3  | **Aucun classement** : une seule grille triée par mise en avant, intégrations et date. 82 images de mise en place sont noyées dans 10 à 11 pages.                                                                                                                                                                                                             | `galerie/page.tsx`                                  | Demande (1) de Will                                                 |
| D4  | **Les villes ne sont pas filtrables** : `FILTER_MODULES` omet `ville`, alors que la rubrique existe et que `HubOffres` a même un lien prévu pour elle.                                                                                                                                                                                                         | `galerie/page.tsx` l. 323                           | Classement                                                          |
| D5  | Le badge de carte affiche le **nom technique** du module (`implementations`, `un-a-un`).                                                                                                                                                                                                                                                                     | `GalleryGrid.tsx` l. 130-134                        | Lisibilité, cohérence avec `LIBELLES_PUBLICS_FR`                    |
| D6  | JSON-LD du hub : **deux nœuds de page** pour la même URL (`WebPage` + `CollectionPage`, qui est déjà un type de `WebPage`). `WebPage.primaryImageOfPage` pointe vers `#collection`, qui n'est pas une image.                                                                                                                                                    | `buildGalleryHubGraph`                              | Cohérence du graphe                                                 |
| D7  | Les `ImageObject` de l'`ItemList` du hub n'ont **ni `license`, ni `acquireLicensePage`, ni `creditText`, ni `creator`, ni `copyrightNotice`**. Google : « structured data is needed for every instance an image is used ».                                                                                                                                     | `buildGalleryHubGraph`                              | Métadonnées d'image Google                                          |
| D8  | `ItemList.numberOfItems` vaut le **total de la vue** (par ex. 243), alors que la liste en contient 24.                                                                                                                                                                                                                                                       | `buildGalleryHubGraph`                              | Cohérence                                                           |
| D9  | Les **62 images masquées** (noindex) restent affichées sur le hub, et celles de la page affichée figurent dans son `ItemList`. Elles sont « cachées de Google » sur leur fiche, mais leur `alt` et leur vignette restent exposés sur une page indexée.                                                                                                | `galerie/page.tsx` `buildWhere`                     | Décision G9-10e (à trancher, § 6)                                   |
| D10 | **Aucune métadonnée IPTC/XMP** dans les fichiers de la banque : 0 sur 200 WebP vérifiés. Le crédit et la licence se perdent dès que l'image est copiée ailleurs.                                                                                                                                                                                              | `public/images/`, import admin                      | Métadonnées d'image Google (voie IPTC)                              |
| D11 | Le hub utilise `gray-*` et des titres sans empattement, alors que la fiche est sur la charte (`bg-sand-deep`, `bg-paper`, `font-serif`, `text-fg-soft`).                                                                                                                                                                                                      | `galerie/page.tsx`, `GalleryGrid.tsx`               | Charte                                                              |
| D12 | Toutes les vues filtrées par un filtre fin sont **indexables** dès qu'elles ont une image (`targetSize`, `targetPersona`, `targetTechno`…). Elles produisent un nombre de combinaisons sans texte propre.                                                                                                                                                    | `generateMetadata`                                  | Navigation à facettes Google                                        |
| D13 | `/fr/galerie` **n'est mesurée par aucune gate réelle** : elle figure dans `lighthouserc.json` (PR-time, gate retirée), pas dans le `lhci` post-déploiement (`deploy-coolify.yml` l. 1069 et suivantes).                                                                                                                                                       | CI                                                  | Budget Web Vitals                                                   |
| D14 | La pagination du hub nu liste **toutes** les pages (1 à 11) et pose `<link rel="prev/next">` dans le corps. C'est sans effet chez Google depuis 2019. Inoffensif, à ne pas étendre.                                                                                                                                                                            | `galerie/page.tsx` l. 214-252                       | —                                                                   |
| D15 | Le H2 « Les images » est en `sr-only`, et les cartes n'ont aucun titre de section : tout le contenu sous le H1 forme un seul bloc.                                                                                                                                                                                                                             | `galerie/page.tsx` l. 211                           | Hiérarchie H1-H6                                                    |

Hors périmètre, mais noté : le `WebSite.potentialAction` (SearchAction) est partagé par tout le site. Google a retiré la boîte de recherche des liens annexes en novembre 2024 : la donnée est inutile, sans être fausse. Ce n'est pas l'objet de ces lots.

---

## 3. Pratiques retenues (sources officielles)

Ces pages de Google ont été repérées par la recherche web le 3 décembre 2026, sans pouvoir être ouvertes (§ 0). **Aucune ne promet une citation par une IA**, et ce plan non plus.

| Règle                                                                                                                                                                                                       | Source                                                                                                                                                                                                                                                |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rien de particulier n'est requis pour paraître dans AI Overviews ou AI Mode. Une page éligible est indexée et peut s'afficher avec un extrait. Il faut laisser le crawl ouvert, faire des liens internes et soigner l'expérience de page. | [AI features and your website](https://developers.google.com/search/docs/appearance/ai-features) ; [Optimizing your website for generative AI features](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide) |
| Bouton Search Console de participation aux fonctions IA, en test au Royaume-Uni (juin 2026) : rien à régler chez nous pour l'instant.                                                                         | [Blog Google, juin 2026](https://blog.google/products-and-platforms/products/search/new-opportunities-control-and-insights-for-website-owners/)                                                                                                        |
| Le texte `alt` est l'attribut le plus important. Il faut placer l'image près du texte qui en parle et utiliser un plan du site d'images.                                                                      | [Google image SEO best practices](https://developers.google.com/search/docs/appearance/google-images)                                                                                                                                                 |
| `license` ou `acquireLicensePage` (au moins un), plus `creditText`, `creator` et `copyrightNotice`. La donnée structurée doit être répétée **à chaque usage de l'image** ; la voie IPTC voyage avec le fichier. | [Image metadata in Google Images](https://developers.google.com/search/docs/appearance/structured-data/image-license-metadata)                                                                                                                        |
| Pagination : chaque page a **sa** canonique, pas celle de la page 1. Pas de `#` pour les numéros. `rel=next/prev` n'est plus utilisé depuis 2019.                                                            | [Pagination and incremental page loading](https://developers.google.com/search/docs/specialty/ecommerce/pagination-and-incremental-page-loading)                                                                                                      |
| Facettes : paramètres `clé=valeur` joints par `&`, ordre constant, 404 pour une combinaison sans résultat. Si une combinaison ne doit pas être indexée, il faut le dire, car le crawl coûte.                  | [Managing crawling of faceted navigation URLs](https://developers.google.com/crawling/docs/faceted-navigation) ; [Crawling December: faceted navigation](https://developers.google.com/search/blog/2024/12/crawling-december-faceted-nav)             |
| `CollectionPage` est un type de `WebPage`. `ImageGallery` est un type de `CollectionPage`, sans propriété propre. `ItemList` porte `itemListElement`, `numberOfItems` et `itemListOrder`.                    | [schema.org/CollectionPage](https://schema.org/CollectionPage), [schema.org/ImageGallery](https://schema.org/ImageGallery), [schema.org/ItemList](https://schema.org/ItemList)                                                                       |
| `llms.txt` est une proposition communautaire. **Aucune page de Google ne dit l'utiliser**, donc on n'en attend aucun effet chez Google. On le garde pour les autres lecteurs, et c'est peu coûteux.           | [llmstxt.org](https://llmstxt.org/)                                                                                                                                                                                                                   |

Ce qu'on **ne fait pas**, faute de base officielle :

- on n'ajoute pas de `speakable` supplémentaire (bêta, réservé à l'actualité) ;
- on ne crée pas de pages pour les IA ;
- on n'écrit **aucun `DigitalSourceType`** dans l'IPTC. `xmp.ts` l'exclut déjà, et la règle « jamais "générée par IA" » s'applique aussi à cette donnée.

---

## 4. Le hub cible (ce que montre la maquette)

### 4.1 Structure de la page `/fr/galerie` (page 1, sans filtre)

```
H1  Banque d'images Axion-IA : l'IA au travail, simplement      (texte existant, hub-contenu.ts)
    p   compteur + licence (existant) · intro (existante)
    nav « Parcourir par thème » : 9 liens d'ancre + liens « voir tout »  (0 JS)
H2  Formations et ateliers            → 6 vignettes · « Voir les 23 images »  (?module=interventions)
H2  Audit IA                          → 6 vignettes · « Voir les 19 images »  (?module=audits)
H2  Coaching individuel               → 4 vignettes · « Voir les 10 images »  (?module=un-a-un)
H2  Mise en place sur mesure : exemples par tâche                         (?module=implementations)
    H3  E-mails et courrier            → 4 vignettes · « Voir les N »  (?module=implementations&theme=emails-courrier)
    H3  Devis, factures et relances    → idem
    H3  Stocks et commandes            → idem
    H3  Recrutement et arrivée d'un salarié
    H3  Réunions et comptes rendus
    H3  Veille et marchés publics
    H3  Clients, ventes et service client
    H3  Tableaux de bord et suivi
H2  Infographies                      → ?module=graphique
H2  Nos propositions                  → ?module=proposition
H2  Logo et identité                  → ?module=logo
H2  Nos villes, région par région     → ?module=ville
    H3  Île-de-France (liste de villes en liens + 1 vignette)  → ?module=ville&region=ile-de-france
    H3  … une H3 par région, dans l'ordre des régions du site
H2  Pour aller plus loin              (existant : HubOffres, jamais /appel)
H2  Questions fréquentes              (existant) → H3 par question
```

Règles de la page :

- **H1 unique**, puis H2 par thème, H3 par sous-thème, région ou question, sans niveau sauté. Le titre d'une carte est une `figcaption`, pas un titre : sinon la page porterait plus de 50 titres.
- **Cadre carré, visuel entier** : `aspect-square`, `object-contain`, fond `--color-sand`, et `width`/`height` réels transmis à `next/image`. Le cadre fixe réserve la place, donc le CLS reste à 0.
- **Vitrines choisies à l'œil**, en liste fermée comme `IMAGES_PHARES`. Une vitrine ne montre ni prix, ni montant, ni pourcentage promis, ni ville du siège, ni Grenoble, ni image masquée. Les images chiffrées restent visibles dans la page « voir tout » de leur thème, conformément à la décision du propriétaire, mais pas en vitrine.
- **Grenoble** n'apparaît ni dans les sections, ni dans la liste des régions, ni dans le JSON-LD du hub, ni dans aucune vue du hub. Elle reste sur sa fiche.
- **Nombre d'images sur la page 1** : environ 50 vignettes (contre 24 aujourd'hui). La première porte `priority`, les autres sont chargées en différé par `next/image`. Il faut vérifier le poids transféré (§ 5 L4, critère d'acceptation).
- **Contact** : bloc existant `HubOffres` (Journée IA, audit, formations, mise en place, coaching, « Écrivez-nous »), **jamais `/appel`**.

### 4.2 Pages « voir tout » (vues existantes, mieux tenues)

- `?module=X` : texte propre (existant), grille carrée, pagination à 24 si besoin.
- `?module=implementations&theme=Y` : **nouveau paramètre `theme`**, avec une liste fermée de 8 valeurs. Ses H1, titre, méta et intro viennent de `hub-contenu.ts`, et les textes de la FAQ suivent les mêmes contrôles que `hub-textes.spec.tsx`.
- `?module=ville&region=Z` : **nouveau paramètre `region`**, avec la liste fermée des régions qui ont au moins une ville. Le filtrage se fait par la table ville → région (`src/content/villes/data`), sans lire `targetRegion`, dont le remplissage en base n'est pas garanti.
- Indexables : le hub nu, `module`, `module+theme` et `module=ville+region`. **Toutes les autres combinaisons** (`targetSize`, `targetPersona`, `targetTechno`, `subModule`, `targetCity` seul…) restent servies mais passent en `noindex,follow`. Elles restent servies pour ne casser aucun lien, et sortent de l'index parce qu'elles n'ont pas de texte propre.
- Pagination du hub nu (`/fr/galerie?page=2…11`) : le hub nu n'a plus de liste paginée. Proposition : **301 vers `/fr/galerie`** (décision § 6).

### 4.3 JSON-LD cible du hub

Un seul `@graph` :

- `Organization` et `WebSite` (existants) ;
- un **seul** nœud de page `["CollectionPage","ImageGallery"]`, qui porte `breadcrumb`, `isPartOf` et `primaryImageOfPage` (la première vitrine) ;
- `BreadcrumbList` ;
- **un `ItemList` par section affichée**, avec `name` = titre H2 ou H3, `numberOfItems` = nombre d'éléments réellement listés et `url` = page « voir tout » ;
- des `ImageObject` reprenant l'`@id` de la fiche (`…/galerie/<slug>#image`, déjà en place), avec en plus `license`, `acquireLicensePage`, `creditText`, `creator` et `copyrightNotice`. Ces valeurs sont **calculées par la même fonction que la fiche** : on factorise, on ne recopie pas.

---

## 5. Plan d'exécution : lots de PR

Règles communes :

- PR en brouillon pendant le travail (CI-LOT1).
- Composants serveur uniquement, **aucun `"use client"` ajouté**.
- Aucune migration Prisma, donc aucun contrat app/worker touché.
- Chaque PR mesure ses octets : `next build --experimental-build-mode compile`, puis lecture de `.next/static/chunks/app/` (AGENTS.md).
- Aucun texte n'emploie « généré(e) par IA », et aucun lien ne pointe vers `/appel`.

| Lot | Titre                                                   | Dépend de | Taille estimée |
| --- | ------------------------------------------------------- | --------- | -------------- |
| L1  | Corriger le hub actuel : Grenoble, cadrage, libellés     | —         | S              |
| L2  | JSON-LD du hub : un nœud de page, licence à chaque image | —         | S              |
| L3  | Classement : liste fermée des thèmes (données seules)    | —         | M (relecture)  |
| L4  | Hub en sections par thème                                | L3        | M              |
| L5  | Villes rangées par région                                | L3, L4    | S-M            |
| L6  | Pages « voir tout » : `theme`, `region`, indexation      | L3        | M              |
| L7  | Crédit et licence écrits dans les fichiers (XMP/IPTC)    | —         | M              |
| L8  | `llms.txt` et plan du site : vues par thème              | L6        | S              |
| L9  | Mesure : Lighthouse post-déploiement + contrôles manuels | L4        | S (CI)         |

### L1 — Corriger le hub actuel (indépendant, à faire en premier)

- **Fichiers**
  - `src/app/[locale]/galerie/page.tsx` : `buildWhere` reçoit une exclusion de Grenoble, par la même règle que `forbidden-claims.estFicheGrenoble`, appliquée sur `targetCity`, `geoPlacename` et le slug. On extrait une fonction `exclureGrenobleDuHub()` dans `src/lib/galerie/sans-grenoble.ts` pour qu'il n'y ait qu'une règle.
  - `src/components/galerie/GalleryGrid.tsx` :
    - cadre `aspect-square` + `object-contain` + fond `bg-sand` ;
    - badge = `LIBELLES_PUBLICS_FR[module]` (ou rien) au lieu du slug ;
    - classes `gray-*` remplacées par les jetons `text-fg`, `text-fg-soft` et `border-sand-deep`.
  - Le changement de cadre touche aussi « Images similaires » sur la fiche et l'aperçu presse (`variant="compact"`) : c'est voulu, puisqu'aucune image ne doit plus être recadrée nulle part.
- **Tests**
  - `src/lib/galerie/__tests__/sans-grenoble.spec.ts` : cas du hub (le `where` ne laisse passer aucune ligne Grenoble).
  - Nouveau `src/app/[locale]/galerie/__tests__/hub-sans-grenoble.spec.tsx` : rendu du hub avec une image Grenoble dans le jeu, ni carte ni `ItemList` ne la contiennent.
  - Nouveau `src/components/galerie/__tests__/GalleryGrid-cadre.spec.tsx` :
    - aucune classe `object-cover` ;
    - `object-contain` présent ;
    - le badge ne contient jamais un slug de `MODULES` ;
    - aucune classe `gray-`.
- **Acceptation** : bucket `/galerie` inchangé à ±0,1 kB (CSS seulement). CLS 0 en local.

### L2 — JSON-LD du hub (indépendant)

- **Fichiers**
  - `src/server/image-bank/services/image-jsonld-graph.service.ts`, fonction `buildGalleryHubGraph` :
    - suppression du `buildWebPage` en double ;
    - nœud `["CollectionPage","ImageGallery"]` avec `breadcrumb`, `isPartOf` et `primaryImageOfPage` = `@id` de la 1re image ;
    - `numberOfItems` = longueur réelle ;
    - accepte `sections: { name, url, images[] }[]`, avec une seule section par défaut pour garder l'appel actuel valide.
  - Les propriétés de licence viennent d'une fonction extraite de `image-seo.service.ts` (`proprietesLicence(image, translation, locale, pageUrl)`), réutilisée telle quelle par la fiche, sans changement de sortie pour elle.
  - Les `ImageObject` de l'`ItemList` les reçoivent. Pour le hub, `acquireLicensePage` = l'URL de la fiche, pas celle du hub.
- **Tests**
  - Nouveau `src/server/image-bank/services/__tests__/hub-graph.spec.ts` :
    - un seul nœud dont le type contient `WebPage` ou `CollectionPage` ;
    - chaque `ImageObject` porte `license`, `acquireLicensePage`, `creditText`, `creator` et `copyrightNotice` ;
    - `numberOfItems === itemListElement.length` ;
    - aucun `@id` en double.
  - `g9-6-donnees-structurees.spec.tsx` doit rester vert sans modification : la preuve que la fiche ne bouge pas.
- **Acceptation** : le test des résultats enrichis de Google et le validateur de schema.org passent sur le HTML du hub servi en local, et **0 erreur**.

### L3 — Classement : liste fermée (données seules, relue par Will)

- **Fichier** : nouveau `src/content/galerie/classement.ts`. C'est du littéral pur, sans import, à lire sur le modèle de `images-masquees.ts`.
  - `THEMES` : liste ordonnée de `{ cle, titre, module, theme? , intro? }`. Elle contient les 7 rubriques et les 8 tâches de la mise en place (§ 4.1).
  - `THEME_DES_IMAGES: Record<slug, cleTheme>` : **chaque** image de `implementations` reçoit exactement une tâche. Les autres rubriques n'ont pas besoin d'entrée, leur module suffit.
  - `VITRINES: Record<cleTheme, slug[]>` : 4 à 6 slugs par thème, **choisis en ouvrant l'image**. On reprend les 7 `IMAGES_PHARES` et les 8 fiches Williams, déjà relues.
- **Proposition de répartition** des 82 images de la mise en place, faite d'après les noms de fichiers et **à confirmer image par image** :

  | Tâche                                         | Indices dans le nom de fichier                                                      | ≈ nb |
  | --------------------------------------------- | ----------------------------------------------------------------------------------- | ---: |
  | E-mails et courrier                           | `tri-emails`, `boite-mail`, `inondation-emails`, `traitement-courrier`, `envoi-message` |   7 |
  | Devis, factures et relances                   | `devis`, `facturation`, `factures`, `relance-clients`, `impayes`, `soirees-admin`, `validation-document`, `tampon` | 15 |
  | Stocks et commandes                           | `commande-`, `gestion-stocks`, `boucherie`, `approvisionnements`, `reduction-dechets` | 11 |
  | Recrutement et arrivée d'un salarié           | `recrutement`, `cv`, `candidat`, `onboarding-rh`                                    |    7 |
  | Réunions et comptes rendus                    | `reunion`, `compte-rendu`, `comptes-rendus`, `transcription`                        |    8 |
  | Veille et marchés publics                     | `veille`, `marches-publics`                                                         |    5 |
  | Clients, ventes et service client             | `crm`, `lead`, `pipeline`, `support-client`, `reclamations`, `accueil-client`, `onboarding-client`, `personnalisation`, `detection-profil` | 15 |
  | Tableaux de bord et suivi                     | `reporting`, `rapport-performance`, `tableau-bord`, `prevision-tresorerie`, `analyse-contrat`, `architecture-groupe`, `planning-chantier`, `dispatch`, `generation-contenu` | 10 |
  | Reste (schémas généraux) → à placer à l'œil   | `automatisation-taches`, `connexion-outils`, `deploiement-ia`, `workflow`, `comparatif`, `equilibre`, `gain-productivite`, `5-heures`, `transformation-chaos`, `cerveau-ia` | ~10 |

- **Requête de contrôle en lecture seule**, à lancer sur la base de production avant de fusionner. Elle compare les slugs publiés aux slugs classés et liste les écarts :
  `SELECT t.slug, a.module FROM image_assets a JOIN image_asset_translations t ON t.image_id=a.id WHERE t.language_code='fr' AND t.is_published AND a.is_active AND a.deleted_at IS NULL AND a.published_at IS NOT NULL;`
  Les noms de colonnes sont à vérifier dans `schema.prisma`.
- **Tests** : nouveau `src/content/galerie/__tests__/classement.spec.ts`.
  - Chaque slug `implementations` de la graine et de `williams/fiches.json` a exactement un thème.
  - Aucun slug classé n'est inconnu de la graine (ou alors il figure dans une liste « hors graine » commentée).
  - Les vitrines ne sont **ni masquées** (`imageEstMasquee`), **ni Grenoble**, et leur slug ne contient **ni `euros`, ni `pourcent`, ni nombre de 2 chiffres ou plus**.
  - De 4 à 6 vitrines par thème.
  - Les clés de thème respectent `^[a-z0-9-]+$`.

### L4 — Hub en sections (après L3)

- **Fichiers**
  - `src/app/[locale]/galerie/page.tsx` : si `isBareHub` est vrai, on affiche les sections et non la grille paginée. Une requête unique `findMany({ where: { …buildWhere, translations: { some: { slug: { in: toutesLesVitrines } } } } })`, puis un `count` groupé par module (`groupBy`) pour les « Voir les N images ».
  - Nouveau `src/components/galerie/SectionTheme.tsx` (serveur) : H2 ou H3, la grille `GalleryGrid` et un lien « Voir les N images ».
  - Nouveau `src/components/galerie/SommaireThemes.tsx` (serveur) : `<nav aria-label="Parcourir par thème">` avec des ancres.
  - `src/app/[locale]/galerie/hub-contenu.ts` : titres des sections et d'une phrase d'intro par thème. Pas de chiffre, contrôlé par `hub-textes.spec.tsx`.
  - `src/server/image-bank/services/image-jsonld-graph.service.ts` : passer `sections` (L2).
  - Stub de build : la requête renvoie `[]` sous `stub.invalid`. Le hub doit alors rendre ses titres, ses textes et des sections vides, sans erreur (ADR 0026).
- **Tests**
  - Nouveau `src/app/[locale]/galerie/__tests__/hub-sections.spec.tsx` :
    - un seul H1, aucune H4 sans H3 parent, aucun saut de niveau ;
    - une H2 par thème, dans l'ordre de `THEMES` ;
    - chaque section a un lien « voir tout » vers une URL valide de `buildQueryString` ;
    - aucun `href` vers `/appel` ;
    - aucun « Grenoble » dans le HTML ;
    - aucun « généré par IA ».
  - Mise à jour de `pagination-canonique.spec.tsx` pour le hub nu, selon la décision du § 6.
- **Acceptation**
  - First Load JS de `/fr/galerie` inchangé : 0 composant client ajouté. Le bucket « Routes /galerie » reste vert.
  - Le poids d'images transféré au premier écran (mobile) est ≤ celui d'aujourd'hui, avec une seule image prioritaire. Les `sizes` sont recalculés pour des colonnes de 2 vignettes au mobile.
  - LCP ≤ 1 800 ms et CLS 0, mesurés en médiane sur 3 passes (L9).

### L5 — Villes rangées par région (après L3 et L4)

- **Fichiers**
  - Nouveau `src/lib/galerie/villes-par-region.ts`, fonction pure. Elle fait passer le slug de ville par `slugVilleImage` (`indexabilite.ts`), le rattache à sa région par `src/content/villes/data/*` et donne le libellé de la région. **Grenoble est retirée ici**, par une règle unique et testée.
  - `page.tsx` : section H2 « Nos villes, région par région », une H3 par région, une liste de villes en liens vers leur fiche image et une vignette par région. Les villes dont la fiche est en `noindex` (★ au § 1) restent en lien simple, sans vignette.
- **Tests** : nouveau `src/lib/galerie/__tests__/villes-par-region.spec.ts`.
  - Chaque ville de la graine a une région.
  - Grenoble est absente de toutes les sorties.
  - Les régions sont dans l'ordre du site.
  - Pas de doublon : Paris ×5 donne une ligne « Paris (5 images) ».

### L6 — Pages « voir tout » : `theme`, `region`, indexation (après L3)

- **Fichiers**
  - `src/app/[locale]/galerie/filtres.ts` :
    - ajout de `theme` et `region` à `FILTER_KEYS`, en fin d'ordre fixe, avant `page` ;
    - `hasUnknownFilter` renvoie 404 pour une valeur hors des listes fermées ;
    - `textesDeVue` lit les textes du thème ou de la région ;
    - nouvelle fonction `vueIndexable(filters)`, qui reprend la liste du § 4.2.
  - `page.tsx` :
    - `buildWhere` filtre par slugs (thème) ou par villes (région), en excluant toujours Grenoble ;
    - `robots.index` = `!vueSansImage && vueIndexable(filters)` ;
    - fil d'Ariane visible + `BreadcrumbList` sur 3 niveaux (Accueil › Banque d'images › Thème).
  - `hub-contenu.ts` : H1, titre, méta, intro de 80 à 120 mots et 2 à 3 questions de FAQ par thème et par région. Tout est écrit à partir des faits autorisés (`reecriture/faits-autorises.ts`), **sans rien inventer**.
  - Redirection 301 de `?page=N` sans filtre (si Will la valide) dans `page.tsx`, par `permanentRedirect`.
- **Tests**
  - `hub-filtres.spec.ts` : `theme` ou `region` inconnu → 404 ; ordre des paramètres ; `vueIndexable` vrai pour les 4 formes, faux pour les autres.
  - `hub-textes.spec.tsx` : étendu aux nouveaux textes (pas de montant, pas de chiffre, pas de jargon, pas de Grenoble hors AURA, pas d'« IA » qui « génère »).
  - `pagination-canonique.spec.tsx` : la canonique propre de `?module=implementations&theme=…&page=2`.

### L7 — Crédit et licence dans les fichiers (indépendant)

- **Fichiers**
  - Nouveau `src/server/image-bank/xmp-banque.ts`. Il réutilise `src/server/epingles/xmp.ts` (fonction pure, déjà sans `DigitalSourceType` ni GPS) et y met : `xmpRights:WebStatement` = URL de la licence CC BY 4.0, `plus:Licensor/LicensorURL` = fiche, `photoshop:Credit` = `creditText`, `dc:rights` = `copyrightNotice` et `dc:creator`.
  - Branchement dans l'import admin (`image-bank.service.ts`) **et** nouveau script `scripts/image-bank/ecrire-xmp.mts`, en `--essai` par défaut et `--appliquer` pour les fichiers existants.
  - ⚠️ Réécrire un fichier change son `fileHash`, donc le `?v=` de toutes ses URLs (JSON-LD, plan des images, `src`). C'est voulu, puisque l'invalidation passe par l'URL, mais il faut le faire **une seule fois, en un seul lot**.
  - ⚠️ Le volume d'images sur le VPS est à surveiller : réécriture en place, pas de copie (règles disque d'AGENTS.md).
- **Tests** : nouveau `src/server/image-bank/__tests__/xmp-banque.spec.ts`. On écrit dans un WebP de test, on relit, puis on vérifie que les 5 champs sont présents, qu'il n'y a pas de `DigitalSourceType` et pas de GPS, et que les pixels sont identiques (même décodage).

### L8 — `llms.txt` et plan du site (après L6)

- **Fichiers**
  - `src/app/_llms/images-phares.ts` ou un nouveau `src/app/_llms/galerie-themes.ts` : section « Banque d'images par thème ». On y met une ligne par vue indexable de L6 (titre + URL + nombre d'images), sans prix ni chiffre promis et sans Grenoble.
  - `src/app/sitemap.ts` : les vues indexables de L6 entrent dans `pages.xml`, avec `lastmod` = date de la dernière image de la vue. Le plan des **images** ne change pas : une image est rattachée à sa fiche, pas aux vues.
- **Tests** : `src/app/llms-sans-grenoble.spec.ts` (déjà là, doit rester vert) et `src/app/_llms/llms-cible.spec.ts`, étendu à la nouvelle section. Un test du plan du site vérifie que chaque URL de vue est indexable (`vueIndexable`).

### L9 — Mesure (après la mise en ligne de L4)

- **CI** (décision de Will, § 6) : ajouter `--url=https://axion-ia.com/fr/galerie` au job `lhci` post-déploiement (`deploy-coolify.yml`, l. 1069 et suivantes). Lighthouse dure alors environ 3 à 4 min de plus. C'est la seule gate qui mesure la prod.
- **Contrôles à la main** après l'atterrissage, avec en-tête `x-axion-build-sha` à jour :
  - test des résultats enrichis sur `/fr/galerie`, une vue thème et 10 fiches ;
  - inspection d'URL dans la Search Console : hub, 2 vues, 3 fiches ;
  - dans Search Console › Performances › type de recherche « Image », comparaison sur 28 jours avant/après. **Pas d'objectif chiffré promis.**
- **Fiches à contrôler** (pour la reprise de l'audit en ligne) : les 7 `IMAGES_PHARES` + `axion-ia-williams-jullin-portrait-salle-de-reunion` + `axion-ia-hero-ville-lyon-consultant-ia-formation-pme` + `axion-ia-hero-ville-grenoble-consultant-ia-formation-pme`. Pour cette dernière, on vérifie qu'elle reste en ligne et qu'aucune autre page de la galerie ne la cite.

---

## 6. Décisions à prendre par Will

1. **Images masquées sur le hub (D9).** Proposition : les retirer des sections, des vues « voir tout » et du JSON-LD du hub. Leur fiche reste en ligne en `noindex`, et le lien direct marche. Alternative : les garder visibles, mais hors `ItemList`.
2. **`/fr/galerie?page=2…11` (hub nu paginé).** Proposition : 301 vers `/fr/galerie`, puisque chaque image est rangée dans une vue « voir tout » paginée qui a sa propre canonique. Alternative : garder une vue « Toutes les images » paginée à part (`?tout=1`).
3. **Lighthouse post-déploiement sur `/fr/galerie`** (L9) : environ 3 à 4 min de plus par déploiement.
4. **Relecture à l'œil de L3** : la répartition des 82 images de mise en place et les vitrines. C'est le seul travail qui ne peut pas se faire depuis le code.

## 7. Ce que ce plan ne fait pas

- Pas de changement de schéma Prisma, de worker ni de file BullMQ.
- Pas de nouvelle URL en chemin (`/galerie/theme/...`) : le segment `[slug]` des fiches serait voisin, et les paramètres `clé=valeur` sont conformes au guide Google sur les facettes. On peut le reconsidérer plus tard, avec des 301.
- Pas de texte, chiffre, client ou résultat inventé, pas de prix ni de frais de déplacement, pas de lien vers `/appel`.
