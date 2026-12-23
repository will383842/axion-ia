# Audit SEO et GEO des pages d'images (22/12/2026)

Audit en lecture seule, sur le commit `3f64b418`. Aucun code modifié. Pages visées : la liste `/fr/galerie` et les pages `/fr/galerie/<slug>`, plus les 68 fiches à importer.

**Limite principale : le site en ligne n'a pas pu être lu.** Le réseau de la session refuse `axion-ia.com` (403 du proxy). Tout ce qui suit vient du code et des fichiers du dépôt. « RÉUSSI » veut donc dire « le code le fait », pas « vu en ligne ».

## 1. Verdict

1. La base technique est bonne : canonique unique, anglais jamais annoncé, pages cachées en `noindex` et hors du plan, HTML complet sans JavaScript, robots d'IA acceptés.
2. Le balisage `ImageObject` est riche. Licence, crédit et créateur sont présents sur chaque image libre.
3. Les 68 textes sont vraiment différents : **aucune paire au-dessus de 15 %** de texte commun (maximum mesuré : 12,5 %).
4. **À corriger avant l'import** : 11 titres sur 68 seront coupés au milieu d'une phrase, dans le H1.
5. **À corriger avant l'import** : les 28 fiches du lot `banque-2026-12` sont plus faibles (moins de 300 mots, `alt` trop longs, descriptions trop courtes, crédit absent du fichier).
6. **Défaut de droits** : la nouvelle grille pose « CC BY » sur toute image qui n'est pas un logo, même sous « tous droits réservés ».
7. **Maillage faible** : toutes les pages d'une rubrique montrent presque les mêmes images voisines, y compris des images cachées. Aucune page de service ne renvoie vers une image.
8. **Entité incohérente** : le JSON-LD nomme l'entreprise « Axion-IA » ici et « Axion-IA.com » ailleurs, sous le même identifiant.
9. Trois points demandent une décision du propriétaire : les paires bannière et carré, les deux pages « apporteur d'affaires », les promesses gravées dans les visuels.
10. Ordre conseillé : lots 1 et 2, puis import, puis lots 3 à 8.

**Pourquoi « avant l'import »** : le semis crée les fiches une seule fois et ne les modifie jamais ensuite (`scripts/seed-images.cjs:1020-1034`). Un texte corrigé plus tard dans `fiches.json` n'arrivera pas en base. Au 22/12/2026 à 14 h 41 UTC, le workflow `image-bank-seed.yml` n'avait pas tourné depuis le 03/12 : rien n'indique que les 68 fiches soient déjà en base. Le vérifier avant de commencer. Si elles y sont, il faudra une mise à jour ciblée en base.

## 2. Grille d'audit

Abréviations : `fiche` = `src/app/[locale]/galerie/[slug]/page.tsx` ; `liste` = `src/app/[locale]/galerie/page.tsx` ; `corps` = `src/app/[locale]/galerie/_v2027/CorpsFiche.tsx` ; `grille` = `src/app/[locale]/galerie/_v2027/commun.tsx` ; `seo` = `src/server/image-bank/services/image-seo.service.ts` ; `graphe` = `src/server/image-bank/services/image-jsonld-graph.service.ts` ; `semis` = `scripts/seed-images.cjs` ; `plan` = `src/app/sitemaps/images-fr.xml/route.ts`.

La version 2027 est celle qui est servie en français (`src/lib/refonte/pages.ts:97-98`).

### A. Technique

| Point                                            | Verdict             | Preuve                                                                                                   |
| ------------------------------------------------ | ------------------- | -------------------------------------------------------------------------------------------------------- |
| HTTPS                                            | RÉUSSI (code)       | HSTS dans `next.config.ts:35` ; en ligne : NON VÉRIFIABLE                                                |
| Code 200                                         | NON VÉRIFIABLE      | réseau refusé ; slug inconnu = 404 (`fiche`, `notFound()`)                                               |
| Canonique unique                                 | RÉUSSI              | `fiche:132`, `liste:99-116`                                                                              |
| Robots `index`, `max-image-preview:large`        | RÉUSSI              | `fiche:177-179`, `liste:129`                                                                             |
| Un seul H1                                       | RÉUSSI              | `corps:78` ; vues : `_v2027/Corps.tsx` par `Heros2027`                                                   |
| H1 complet et lisible                            | **ÉCHOUÉ**          | coupe à 60 signes (`utils/title.ts`), 11 fiches, § 3.1                                                   |
| Hiérarchie des titres                            | RÉUSSI              | un H2 par section, un H3 dans « À propos » (`corps:181-191`)                                             |
| Langue                                           | RÉUSSI              | `lang` = langue de la page (`src/app/[locale]/layout.tsx:400`), `inLanguage: fr-FR` dans le JSON-LD      |
| Aucune adresse `/en/` annoncée                   | RÉUSSI              | `fiche:137`, `liste` (`isEnLocaleDisabled`), `plan` (`EN_ENABLED`)                                       |
| Anglais dans le JSON-LD                          | **ÉCHOUÉ** (mineur) | `WebSite.inLanguage` cite `en-US` (`graphe`, `buildWebSite`)                                             |
| Pagination                                       | RÉUSSI              | chaque page est sa propre canonique ; page trop grande = 404 (`liste:197`)                               |
| Adresses `?module=`                              | RÉUSSI              | canonique propre, filtres fins en `noindex` (`filtres.ts`, `vueIndexable`)                               |
| Vues sans image annoncées au plan                | NON VÉRIFIABLE      | la page passe en `noindex` si 0 image, le plan ne compte pas (`plan:201`) ; dépend de la base            |
| Redirections                                     | RÉUSSI              | 308 des anciens hubs, 301 des images retirées (`src/lib/galerie/redirections-g9-3.ts`)                   |
| Images cachées (41) en `noindex` et hors du plan | RÉUSSI              | `src/server/image-bank/indexabilite.ts:56-70`, `plan:215`                                                |
| Images cachées non liées ailleurs                | **ÉCHOUÉ**          | `image-bank.service.ts:285` ne filtre que les retirées : elles peuvent paraître dans « Images voisines » |

### B. Image

| Point                                     | Verdict                | Preuve                                                                                                                            |
| ----------------------------------------- | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| AVIF et WebP                              | RÉUSSI                 | les 68 fiches ont `.webp`, `.avif` et `-thumb.webp` ; `next.config.ts:163`                                                        |
| Dimensions des 68 fiches                  | RÉUSSI                 | mesurées sur les fichiers : 68 sur 68 exactes                                                                                     |
| Dimensions des 133 anciennes              | **ÉCHOUÉ** (semis)     | 84 sur 133 différentes du fichier, dont 58 avec de mauvaises proportions (`semis:42`, annexe A) ; valeur en base : NON VÉRIFIABLE |
| Poids                                     | RÉUSSI pour les 68     | toutes sous 200 Ko ; 67 images sur 377 au-dessus dans le dossier, 341 Ko au plus                                                  |
| `alt` en français, unique                 | RÉUSSI                 | aucun doublon exact                                                                                                               |
| `alt` de 30 à 125 signes (charte § 13.5)  | **ÉCHOUÉ**             | 28 fiches de 146 à 250 signes, § 3.2                                                                                              |
| Nom de fichier                            | RÉUSSI                 | descriptif, en français, identique au slug                                                                                        |
| Image principale prioritaire, sans `lazy` | RÉUSSI                 | `fiche:297`, `corps:126`                                                                                                          |
| Vignette                                  | **ÉCHOUÉ** (anciennes) | 72 des 133 anciennes n'ont pas de `-thumb.webp`, donc pas de `thumbnailUrl` (`seo:236`)                                           |
| Plan d'images complet                     | RÉUSSI (code)          | même règle que la page (`plan:215`) ; plafond de 1 000 lignes (`plan:119`) ; contenu réel NON VÉRIFIABLE                          |
| `og:image` présente                       | RÉUSSI                 | `fiche:150-158`                                                                                                                   |
| Taille déclarée de `og:image`             | **ÉCHOUÉ**             | toujours « 1200 × 630 » (`fiche:154`) ; vrai pour 14 des 68 images seulement                                                      |
| Crédit XMP dans le fichier                | **ÉCHOUÉ**             | absent des 28 WebP de `banque-2026-12`, présent dans les 40 autres                                                                |
| Crédit XMP dans le JPG téléchargé         | **ÉCHOUÉ**             | gardé seulement pour les droits réservés (`telecharger/route.ts:153-168`) : le JPG d'une image CC BY le perd                      |

### C. Données structurées

| Point                                                                       | Verdict                                          | Preuve                                                                                                                                                |
| --------------------------------------------------------------------------- | ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ImageObject` : adresse, nom, description, légende, taille, format, langue  | RÉUSSI                                           | `seo:183-240`                                                                                                                                         |
| `license`, `acquireLicensePage`, `creditText`, `copyrightNotice`, `creator` | RÉUSSI                                           | `seo:132-145` ; absents à raison pour logos et droits réservés                                                                                        |
| `datePublished`, `dateModified`                                             | RÉUSSI (code)                                    | `seo:241-243` ; fiabilité : voir lot 6                                                                                                                |
| `representativeOfPage`, `primaryImageOfPage`, `mainEntity`                  | RÉUSSI                                           | `seo:198`, `graphe` (`buildWebPage`)                                                                                                                  |
| `thumbnailUrl`                                                              | RÉUSSI pour les 68, **ÉCHOUÉ** pour 72 anciennes | voir B                                                                                                                                                |
| Texte gravé dans l'image (`text`)                                           | **ÉCHOUÉ** pour les 68                           | `texteImage` existe dans les fiches mais `semerFiches` ne l'écrit pas (`semis:1002-1019`)                                                             |
| `BreadcrumbList` = fil visible                                              | RÉUSSI                                           | même liste pour les deux (`FilAriane.tsx`)                                                                                                            |
| Rubrique dans le fil                                                        | **ÉCHOUÉ**                                       | absente pour `proposition` et `graphique`, soit 55 des 68 fiches (`hub-contenu.ts`, `CONTEXTE_MODULE_FR`)                                             |
| `FAQPage` = questions visibles                                              | RÉUSSI                                           | même liste (`Faq.tsx`) ; 3 ou 4 questions propres par fiche, plus une question de licence commune                                                     |
| Auteur de la `FAQPage`                                                      | **ÉCHOUÉ** (mineur)                              | le fondateur est déclaré auteur de toutes les FAQ (`src/lib/seo.ts`, `buildFaqJsonLd`), alors que la page signe « Axion IA SAS »                      |
| `Organization` cohérente                                                    | **ÉCHOUÉ**                                       | « Axion-IA » (`graphe:27`) contre « Axion-IA.com » (`src/lib/seo.ts:1322`), même `@id` ; sur la liste, un troisième nom, « Axion IA SAS » (`seo:125`) |
| `speakable` pointe du vrai contenu                                          | **ÉCHOUÉ**                                       | vise `.image-about` et `.image-description`, absents de la version 2027 (`corps`) ; propriété non prévue sur `ImageObject` par schema.org             |
| `ImageObject` de la liste                                                   | **ÉCHOUÉ** (mineur)                              | sans `name` ni `thumbnailUrl` (`graphe`, `itemListElementDe`)                                                                                         |
| Champs vides                                                                | RÉUSSI                                           | champs absents omis, pas écrits vides                                                                                                                 |

### D. Contenu et qualité

| Point                                    | Verdict                   | Preuve                                                                                                                                                                  |
| ---------------------------------------- | ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Texte propre à chaque image              | RÉUSSI                    | aucune paire au-dessus de 15 %, § 3.4                                                                                                                                   |
| Texte propre d'au moins 300 mots         | **ÉCHOUÉ** pour 28 des 68 | § 3.2 ; 241 anciennes fiches versionnées aussi, annexe B                                                                                                                |
| Réponse directe en tête                  | RÉUSSI                    | le résumé vient juste sous le H1 (`corps:79-83`)                                                                                                                        |
| Première phrase de la description        | facultatif                | 68 sur 68 commencent par une question ; le résumé, au-dessus, répond déjà                                                                                               |
| Formules répétées                        | **ÉCHOUÉ** (mineur)       | « Écrivez-nous pour en parler » dans 16 fiches, « Racontez-nous votre situation par la page de contact » dans 12, « Il travaille avec vos logiciels actuels » dans 6    |
| Date, auteur, licence visibles           | RÉUSSI                    | `corps:84-108`, section « Licence et citation »                                                                                                                         |
| Date de mise à jour juste                | **ÉCHOUÉ** (mineur)       | comparaison à la milliseconde (`corps:100`) : une fiche neuve affiche « Publié le » et « Mis à jour le » le même jour                                                   |
| Liens vers les pages de service          | RÉUSSI pour 66 des 68     | les 2 pages « apporteur » n'ont que `/fr/contact` ; la page ajoute toujours la Journée IA et le contact (`fiche`)                                                       |
| Retour des pages de service vers l'image | **ÉCHOUÉ**                | seules les pages villes le font (`LienImageVille.tsx`) ; rien sur audit, formations, mise en place, Journée IA                                                          |
| Images voisines proches du sujet         | **ÉCHOUÉ**                | tri par « mise en avant » puis date, jamais par sujet (`image-bank.service.ts:272`) : 38 des 68 fiches sont dans `proposition` et montreront presque les mêmes 8 images |

### E. GEO (être cité par les IA)

| Point                                    | Verdict             | Preuve                                                                                                           |
| ---------------------------------------- | ------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Texte servi par le serveur               | RÉUSSI              | composants serveur, FAQ en `<details>`, JSON-LD dans le HTML                                                     |
| Passages courts citables                 | RÉUSSI              | résumé, légende, réponses de FAQ courtes                                                                         |
| Description lisible par blocs            | **ÉCHOUÉ** (mineur) | 130 à 200 mots en un seul paragraphe pour 40 fiches (`corps:188`), contraire à la charte V2 et V3                |
| Questions propres à l'image              | RÉUSSI              | 3 à 4 par fiche                                                                                                  |
| Nom « Axion-IA.com » dans les 68 fiches  | RÉUSSI              | aucune occurrence d'« Axion-IA » seul                                                                            |
| Nom dans les anciennes fiches et le code | **ÉCHOUÉ**          | 210 des 241 fiches versionnées ; liens « Axion-IA à … » (`image-liens.service.ts:25`)                            |
| `robots.txt` et robots d'IA              | RÉUSSI (code)       | règle commune, seuls 3 collecteurs bloqués (`src/app/robots.ts`) ; blocage éventuel du pare-feu : NON VÉRIFIABLE |
| `llms.txt`                               | RÉUSSI (code)       | cite la galerie, la licence et le plan d'images ; `llms-full.txt` cite rubriques et images phares                |
| Légende et crédit à reprendre            | RÉUSSI              | crédit complet à copier (`corps`, bloc `gg-code`)                                                                |
| Licence affichée juste                   | **ÉCHOUÉ**          | « CC BY » posé sur toute image hors logo (`grille`, `GrilleImages2027`)                                          |

### F. Harmonie

| Point                                                      | Verdict               | Preuve                                                                                                                                   |
| ---------------------------------------------------------- | --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Marque dans les titres                                     | RÉUSSI pour 65 des 68 | la marque n'est citée que dans les 2 pages « apporteur » (3 champs). La règle qui retire la marque ignore « .com » (`utils/title.ts:16`) |
| Titres de 60 signes au plus                                | **ÉCHOUÉ**            | 11 `title` et 2 `metaTitle`, § 3.1                                                                                                       |
| Titres des vues `?module=`                                 | **ÉCHOUÉ** (mineur)   | 61 à 77 signes, marque comprise (`hub-contenu.ts`, `hub-contenu-vues.ts`)                                                                |
| Descriptions de 150 à 160 signes                           | **ÉCHOUÉ**            | 54 des 68 sous 150 : 28 très courtes (111 à 138), 26 entre 140 et 149, sans gravité                                                      |
| Faux client, faux témoignage, « zéro erreur », pourcentage | RÉUSSI                | aucun dans les 68 textes                                                                                                                 |
| Promesses gravées dans l'image                             | **À TRANCHER**        | § 3.5                                                                                                                                    |
| Mots interdits côté clients                                | **À TRANCHER**        | 2 pages « apporteur d'affaires », § 3.6                                                                                                  |

## 3. Pages à problème

Le préfixe `axion-ia-` est retiré partout.

### 3.1 Titres coupés (13 fiches)

Résultat calculé avec la règle de `cleanImageTitle`.

| Fiche                                                             | Champ     | Ce qui sera affiché                                        |
| ----------------------------------------------------------------- | --------- | ---------------------------------------------------------- |
| `journee-ia-audit-formation-entreprise`                           | H1        | Journée IA : un audit le matin, vos équipes formées        |
| `formation-intelligence-artificielle-equipes`                     | H1        | Formation IA des équipes : tout le monde, pas seulement    |
| `appels-offres-reponses-preparees-ia`                             | H1        | Appels d'offres : lire les pièces et préparer un brouillon |
| `automatisation-devis-entreprise`                                 | H1        | Devis automatisés : préparer vos propositions              |
| `automatisation-publication-contenus`                             | H1        | Publication de contenus : un calendrier éditorial qui se   |
| `commande-vocale-outils-entreprise-ia`                            | H1        | Commande vocale : dicter une demande à vos outils          |
| `sous-titrage-automatique-videos-ia`                              | H1        | Sous-titrage automatique : rendre vos vidéos lisibles      |
| `tri-traitement-emails-ia`                                        | H1        | Tri des e-mails : une boîte de réception triée avant votre |
| `conseil-ia-taches-avant-logiciels-banniere`                      | H1        | Conseil en IA pour PME : partir des tâches, pas            |
| `devenir-apporteur-affaires-banniere`                             | H1        | Apporteur d'affaires Axion-IA.com : présenter, nous        |
| `espace-travail-ia-tableau-de-bord-banniere`                      | H1        | Poste de travail avec tableau de bord : l'IA prépare       |
| `journee-ia-audit-matin-formation-apres-midi-banniere`            | `<title>` | Déroulé de la Journée IA : qui fait quoi, matin            |
| `transformation-ia-plus-de-productivite-emails-relances-banniere` | `<title>` | Étude comptable : former l'équipe à trier ses e-mails      |

### 3.2 Les 28 fiches faibles du lot `banque-2026-12`

Mots = titre, résumé, légende, `alt`, description et FAQ propre. La cible de 300 mots vient de la consigne des autres lots ; ce n'est pas un seuil connu des moteurs.

| Fiche                                         | Mots | Description méta | `alt` |
| --------------------------------------------- | ---- | ---------------- | ----- |
| `assistant-ia-bras-droit-dirigeant`           | 263  | 117              | 249   |
| `journee-ia-audit-formation-entreprise`       | 243  | 113              | 203   |
| `audit-ia-gains-productivite-rentabilite`     | 241  | 113              | 195   |
| `maitrise-couts-entreprise-ia`                | 235  | 115              | 205   |
| `formation-intelligence-artificielle-equipes` | 237  | 133              | 186   |
| `coaching-ia-dirigeants-entreprise`           | 237  | 114              | 203   |
| `appels-offres-reponses-preparees-ia`         | 241  | 116              | 180   |
| `automatisation-devis-entreprise`             | 237  | 115              | 158   |
| `automatisation-publication-contenus`         | 227  | 123              | 164   |
| `commande-vocale-outils-entreprise-ia`        | 226  | 122              | 146   |
| `crm-ia-suivi-clients-banniere`               | 240  | 124              | 162   |
| `sous-titrage-automatique-videos-ia`          | 213  | 112              | 157   |
| `tri-traitement-emails-ia`                    | 235  | 114              | 179   |
| `chatbot-ia-site-web-visiteurs`               | 228  | 122              | 156   |
| `referencement-seo-geo-visible-google-ia`     | 244  | 131              | 170   |
| `associations-benevoles-ia-banniere`          | 253  | 127              | 247   |
| `associations-benevoles-ia-carre`             | 252  | 114              | 247   |
| `batiment-devis-chantier-ia-banniere`         | 242  | 111              | 235   |
| `batiment-devis-chantier-ia-carre`            | 250  | 112              | 235   |
| `bras-droit-ia-assistant-banniere`            | 247  | 121              | 238   |
| `bras-droit-ia-assistant-carre`               | 250  | 126              | 234   |
| `conseil-ia-taches-avant-logiciels-banniere`  | 284  | 127              | 250   |
| `conseil-ia-taches-avant-logiciels-carre`     | 271  | 138              | 245   |
| `devenir-apporteur-affaires-banniere`         | 257  | 137              | 244   |
| `devenir-apporteur-affaires-carre`            | 250  | 129              | 245   |
| `salaries-heures-rendues-ia-banniere`         | 265  | 116              | 233   |
| `salaries-heures-rendues-ia-carre`            | 256  | 122              | 244   |
| `espace-travail-ia-tableau-de-bord-banniere`  | 253  | 113              | 246   |

### 3.3 Paires bannière et carré (6 paires, 12 pages)

Ce sont les pages les plus proches entre elles : même visuel, même sujet, deux adresses. Elles risquent de se concurrencer. Leurs titres parlent du format (« visuel carré », « bannière »), que personne ne cherche.

| Paire                                | Texte commun | Similarité des `alt` | Même mot-clé principal                            |
| ------------------------------------ | ------------ | -------------------- | ------------------------------------------------- |
| `devenir-apporteur-affaires-`        | 12,5 %       | 0,76                 | oui                                               |
| `bras-droit-ia-assistant-`           | 12,1 %       | 0,77                 | oui, et aussi `assistant-ia-bras-droit-dirigeant` |
| `associations-benevoles-ia-`         | 11,7 %       | 0,78                 | oui                                               |
| `salaries-heures-rendues-ia-`        | 10,3 %       | 0,72                 | non                                               |
| `batiment-devis-chantier-ia-`        | 9,9 %        | 0,67                 | oui                                               |
| `conseil-ia-taches-avant-logiciels-` | moins de 5 % | moins de 0,6         | non                                               |

### 3.4 Mesure des doublons

- **Méthode** : part de suites de 5 mots communes, rapportée au texte le plus court, sur le texte propre. Les 68 fiches entre elles, puis contre 241 anciennes fiches versionnées.
- **Titres, titres méta, descriptions, résumés, `alt`, légendes** : aucun doublon exact.
- **Au-dessus de 15 %** : 0 paire. Au-dessus de 5 % : 11 paires, toutes entre les 68.
- **Autres paires au-dessus de 5 %, les plus nettes** : `chiffre-d-affaires-prospects-rendez-vous-ia-carre` et `tresorerie-devis-factures-relances-ia-carre` (7,0 %) ; `ventes-prospection-en-continu-ia-carre` et `appels-d-offres-reponses-preparees-plus-vite-ia-carre` (5,9 %) ; `batiment-devis-chantier-ia-*` et `bras-droit-ia-assistant-*` (6,3 et 7,8 %) ; `devenir-apporteur-affaires-carre` et `salaries-heures-rendues-ia-carre` (7,3 %).
- **Titres proches** (mots communs, 0,5) : les deux pages « apporteur » ; `journee-ia-audit-formation-entreprise` et `journee-ia-audit-matin-formation-apres-midi-banniere`. Leurs résumés sont proches aussi (0,47).
- **Titres méta proches d'une ancienne fiche** (0,5) : `chiffre-d-affaires-prospects-rendez-vous-ia-carre` et `audit-ia-votre-avance-concurrents-benchmark-carre` ; `transformation-ia-plus-de-chiffre-affaires-prospection-banniere` et `proposition-showroom-mur-services-formations-audit-photo`.
- **Phrases entières reprises** : une fiche atteint 20 % de ses phrases de description dans `marge-produire-autant-avec-moins-de-couts-ia-carre`, `chiffre-d-affaires-prospects-rendez-vous-ia-carre` et `couts-moins-de-saisie-d-erreurs-de-reprises-ia-carre`. Ce sont des appels à écrire et des phrases de présentation, courtes.

### 3.5 Promesses gravées dans l'image (décision du propriétaire)

La charte veut que toute promesse chiffrée vienne du catalogue. Ces visuels ne portent pas de chiffre mais annoncent un résultat fort. Les textes autour expliquent le mécanisme et ne promettent rien. D'autres images sont cachées pour « promesse-garantie », mais la règle écrite dit aussi qu'un slogan général ne suffit pas (`images-masquees.ts`).

- « Explosion de votre… » : `marge-produire-autant-avec-moins-de-couts-ia-carre`, `rentabilite-taches-automatisees-ia-carre`, `chiffre-d-affaires-prospects-rendez-vous-ia-carre`.
- « Chute » ou « plongent » : `charges-de-personnel-allegees-ia-carre`, `frais-generaux-administratif-allege-ia-carre`, `erreurs-de-saisie-donnees-d-un-outil-a-l-autre-ia-carre`, `couts-moins-de-saisie-d-erreurs-de-reprises-ia-carre`.
- « S'envolent », « multipliés », « distancés » : `ventes-prospection-en-continu-ia-carre`, `appels-d-offres-reponses-preparees-plus-vite-ia-carre`, `concurrents-distances-prendre-de-l-avance-ia-carre`.
- Résultat affirmé : `resultat-compte-de-resultat-ia-carre`, `plus-de-clients-moins-de-charges-ia-carre`, `architecte-ia-gagner-plus-outils-choisis-carre`, `architecte-ia-reduire-les-couts-bon-modele-carre`.
- « Des heures gagnées dès le lendemain » : `journee-ia-audit-matin-formation-apres-midi-banniere`.

### 3.6 Pages « apporteur d'affaires »

`devenir-apporteur-affaires-banniere` et `devenir-apporteur-affaires-carre`. La charte (§ 2) interdit ce mot côté clients, et la règle de masquage `hors-charte` vise justement la mention « apporteur ». La bannière porte aussi « indépendants » dans ses mots-clés, affichés sur la page. Les publier dans la galerie, au milieu des images pour dirigeants, contredit ces deux règles.

### 3.7 Anciennes fiches

- Mauvaises proportions dans le semis : 58, annexe A.
- Moins de 300 mots : 241, annexe B.
- Marque sans « .com » dans le titre méta : 10 pages de logos et d'icônes (`icone-app-fond-creme-500px`, `icone-app-transparent`, `logo-blanc-fond-transparent-haute-resolution-site-web`, `logo-format-cercle-avatar-profil-linkedin-reseaux`, `logo-horizontal-fond-blanc`, `logo-horizontal-fond-blanc-500px`, `logo-horizontal-fond-blanc-bordure-orange`, `logo-horizontal-transparent`, `logo-officiel-optimise-web-500kb-usage-general`, `logo-plat-couleur-fond-blanc-usage-standard-large`).

## 4. Plan de correction

Chaque lot est indépendant et tient dans une PR. Les tests cités comme « nouveau » sont à écrire ; les autres existent.

### Bloquant pour la qualité

**Lot 1. Textes des 28 fiches, avant l'import**

| Quoi faire                                                                                                 | Fichiers                                                                                            | Preuve                                                                                                                                                        |
| ---------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Raccourcir les 11 `title` et 2 `metaTitle` du § 3.1 à 60 signes, phrase entière                            | `docs/image-bank/banque-2026-12/fiches.json`, `docs/image-bank/banque-services-2026-12/fiches.json` | nouveau cas dans `src/server/image-bank/__tests__/galerie-perfection-fiches.spec.ts` : pour les 4 lots, `cleanImageTitle(x) === x` sur `title` et `metaTitle` |
| Ramener les 28 `alt` à 30-125 signes ; mettre le détail visuel dans la description                         | `banque-2026-12/fiches.json`                                                                        | même test : longueur de `alt`                                                                                                                                 |
| Porter les 28 `metaDescription` à 140-160 signes                                                           | idem                                                                                                | même test : longueur                                                                                                                                          |
| Enrichir les 28 textes à 300 mots, avec un métier, un exemple et une 4e question propres. Ne rien inventer | idem                                                                                                | même test : 300 mots au moins, et la garde de ressemblance déjà présente reste verte                                                                          |
| Remplacer « visuel carré » et « bannière » dans les titres par le sujet                                    | idem                                                                                                | relecture                                                                                                                                                     |

**Lot 2. Droits et crédit**

| Quoi faire                                                                                                          | Fichiers                                                                                                         | Preuve                                                                                                                  |
| ------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| N'afficher « CC BY » que si l'image n'est ni un logo ni sous droits réservés : appeler `estSousDroitsReserves(img)` | `src/app/[locale]/galerie/_v2027/commun.tsx`                                                                     | nouveau test de rendu : image `all-rights-reserved` sans « CC BY », image `cc-by-4.0` avec                              |
| Écrire le crédit XMP dans les 28 WebP                                                                               | `scripts/image-bank/ecrire-xmp.mts`, `public/images/`, `docs/image-bank/credit-xmp-public-images.manifeste.json` | étendre aux 28 le cas XMP de `lots-transfo-archi.spec.ts`                                                               |
| Garder le crédit XMP dans le JPG téléchargé des images CC BY aussi                                                  | `src/app/[locale]/galerie/[slug]/telecharger/route.ts` (l. 153)                                                  | nouveau cas à côté de `droits-reserves-telechargement.spec.ts` : le JPG d'une image CC BY contient titulaire et licence |

**Lot 3. Images voisines**

| Quoi faire                                                                                                                                 | Fichiers                                                                     | Preuve                                                                                                                                             |
| ------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Exclure les images cachées (`SANS_IMAGES_MASQUEES`)                                                                                        | `src/server/image-bank/services/image-bank.service.ts` (`findRelatedImages`) | nouveau test : une image de `IMAGES_MASQUEES` n'est jamais rendue                                                                                  |
| Classer par proximité : même famille ou thème, même sous-module, mots-clés communs, puis rubrique ; départager de façon stable par le slug | idem, `src/content/galerie/classement.ts`                                    | nouveau test : deux fiches de familles différentes n'ont pas la même liste ; chaque image visible d'un jeu d'essai est liée par au moins une autre |

**Lot 4. Une seule entité**

| Quoi faire                                                       | Fichiers                                                        | Preuve                                                                                                                                         |
| ---------------------------------------------------------------- | --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Nommer l'`Organization` et le `WebSite` « Axion-IA.com »         | `graphe` (l. 27 et libellés de secours)                         | nouveau cas dans `hub-graph.spec.ts` et `g9-6-donnees-structurees.spec.tsx` : un seul nom par `@id`, égal à celui de `buildOrganizationJsonLd` |
| Sur la liste, réduire `creator` à `{ "@id": … }`, comme la fiche | `graphe` (`buildGalleryHubGraph`)                               | même test ; adapter le cas existant qui attend le créateur                                                                                     |
| Remplacer « Axion-IA à … » par « Axion-IA.com à … »              | `src/server/image-bank/services/image-liens.service.ts` (l. 25) | `image-faq-liens-fiche.spec.ts`                                                                                                                |

**Décisions attendues du propriétaire** (rien à coder avant)

1. **Paires bannière et carré (§ 3.3).** Conseil : ne pas semer les 6 versions carrées tant que ce n'est pas tranché. Soit une seule page par visuel, avec les deux formats à télécharger ; soit deux pages vraiment différentes, chacune sur un métier ou une question à part.
2. **Pages « apporteur d'affaires » (§ 3.6).** Conseil : ne pas les semer dans la galerie, ou les ajouter à `IMAGES_MASQUEES` avec le motif `hors-charte`.
3. **Promesses gravées (§ 3.5).** Garder, cacher ou refaire les visuels.

### Important

**Lot 5. Données structurées de la fiche**

| Quoi faire                                                                                                                          | Fichiers                                                                                          | Preuve                                                                                                                            |
| ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Faire viser à `speakable` des éléments présents (`h1`, `[data-en-bref]`, `figcaption`) sur `WebPage`, et le retirer d'`ImageObject` | `graphe`, `seo`                                                                                   | nouveau test : chaque sélecteur déclaré trouve un élément dans le HTML rendu de la version 2027                                   |
| Déclarer la taille réelle de `og:image`                                                                                             | `fiche` (l. 150-158)                                                                              | nouveau test sur `generateMetadata` : image 1080 × 1080 déclarée 1080 × 1080                                                      |
| Écrire `texteImage` dans `embeddedText` à la création                                                                               | `semis` (`semerFiches`) ; sinon `docs/image-bank/transcriptions.json` pour les 36 fiches absentes | tests `seed-images-fiches-*.spec.ts` : `embeddedText` présent. Attention : ce texte devient visible et porte les slogans du § 3.5 |
| Donner la bonne signature à la FAQ : `authorId` = l'`Organization`, sauf photo du fondateur                                         | `src/components/pages-2027/socle/Faq.tsx`, `corps`                                                | nouveau test de rendu                                                                                                             |
| Ajouter `name` et `thumbnailUrl` aux images de la liste                                                                             | `graphe`, `liste` (`versHubImage`)                                                                | `hub-graph.spec.ts`                                                                                                               |
| Retirer `en-US` de `WebSite.inLanguage` tant que l'anglais est coupé                                                                | `graphe`                                                                                          | `hub-graph.spec.ts`                                                                                                               |
| Comparer les dates au jour, pas à la milliseconde                                                                                   | `corps` (l. 100)                                                                                  | nouveau test de rendu : mêmes jours, une seule date                                                                               |

**Lot 6. Fiabilité du semis**

| Quoi faire                                                                                                                                                                                                                                           | Fichiers                                                     | Preuve                                                                                              |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| Ne plus réécrire une image inchangée. En portée « toutes », `update` touche les 133 lignes : `updatedAt` bouge, donc `lastmod`, « Mis à jour le », `dateModified` et l'adresse `?v=…` des images sans empreinte. Il remet aussi `isPublished` à vrai | `semis` (l. 1178 et 1226)                                    | étendre `tests/unit/seo/seed-images-nepas-ecraser.spec.ts` : un 2e passage n'appelle aucun `update` |
| Lire les dimensions dans le fichier, pas dans le slug                                                                                                                                                                                                | `semis` (`DIMENSIONS`)                                       | nouveau test : dimensions du semis = dimensions des 133 fichiers                                    |
| Corriger les lignes déjà en base, après lecture : largeur, hauteur, orientation, ratio                                                                                                                                                               | script de correction à blanc puis appliqué, sauvegarde avant | relevé avant et après ; la mise à jour doit laisser les autres colonnes intactes                    |
| Produire les 72 vignettes manquantes et remplir `thumbnailPath`                                                                                                                                                                                      | `public/images/`, `semis`                                    | test : chaque image du semis a ses 3 fichiers                                                       |

Le déclenchement automatique du semis après une mise en ligne n'apparaît dans aucun passage enregistré du workflow (0 sur 26). Le risque ci-dessus est donc endormi, mais revient au premier lancement en portée « toutes ». Pour l'import des 68 fiches, utiliser `nouvelles-seulement`.

**Lot 7. Liens internes**

| Quoi faire                                                                                                             | Fichiers                                                                                                            | Preuve                                                                                                                                              |
| ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ajouter la rubrique au fil et le bloc « En lien » pour `proposition` et `graphique`                                    | `src/app/[locale]/galerie/hub-contenu.ts` (`CONTEXTE_MODULE_FR`), ou lien selon `angle.offre` de la fiche           | `g9-6-donnees-structurees.spec.tsx` : 4 niveaux pour `module=proposition`                                                                           |
| Ajouter 3 ou 4 images de la galerie, indexables et liées, sur audit, formations, mise en place, Journée IA et coaching | pages de service, nouveau composant sur le modèle de `LienImageVille.tsx`, `src/server/image-bank/liens-croises.ts` | nouveau test : chaque page de service rend au moins un lien vers une fiche indexable ; aucun vers une image cachée. Poids de page sous les cliquets |

**Lot 8. Harmonie des textes**

| Quoi faire                                                                                                           | Fichiers                                                 | Preuve                                                   |
| -------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- | -------------------------------------------------------- |
| Règle unique : pas de marque dans le titre d'une image, sauf logos ; retirer aussi « Axion-IA.com » en fin de titre  | `src/server/image-bank/utils/title.ts`                   | test unitaire : « X — Axion-IA.com » devient « X »       |
| Ramener les titres des vues à 60 signes, marque comprise (retirer « licence CC BY », gardé dans la description)      | `hub-contenu.ts`, `hub-contenu-vues.ts`                  | `hub-textes.spec.tsx` : longueur de `buildHubTitle`      |
| Remplacer « Axion-IA » seul par « Axion-IA.com » dans les anciennes fiches en base, après avoir compté les cas réels | requête en lecture, puis chaîne `galerie-reecriture.yml` | `scripts/image-bank/controle-en-ligne.mjs` ou compte à 0 |
| Couper la description en paragraphes de 2 ou 3 phrases à l'affichage                                                 | `corps` (l. 188)                                         | nouveau test de rendu : plusieurs `<p>`, même texte      |
| Varier ou retirer les formules d'appel répétées : la page a déjà ses boutons                                         | `fiches.json` des lots `transfo` et `archi`              | test : aucune phrase identique dans plus de 3 fiches     |

### Facultatif

Leur effet sur les moteurs ou les IA est faible ou non établi.

| Point                                                                        | Fichiers                       | Pourquoi facultatif                                                                                                                                                                                                           |
| ---------------------------------------------------------------------------- | ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Garder ou non `FAQPage`                                                      | `corps`                        | Plusieurs sources indiquent que Google n'affiche plus de résultat enrichi FAQ depuis le 07/05/2026 ([résumé](https://www.elementera.com/blog/google-has-removed-faq-rich-results)). Le balisage reste valide : aucune urgence |
| Enrichir `llms.txt`                                                          | `src/app/_llms/`               | D'après des [comptes rendus du guide de Google](https://www.searchenginejournal.com/googles-new-ai-search-guide-calls-aeo-and-geo-still-seo/575026/), Google ne s'en sert pas. L'effet sur les autres IA n'est pas établi     |
| Enrichir les 241 anciennes fiches à 300 mots                                 | base, `galerie-reecriture.yml` | Aucun seuil de mots connu. Commencer par les pages qui ont déjà des impressions                                                                                                                                               |
| Retirer `image:title`, `image:caption`, `image:license` des images d'épingle | `plan` (l. 152)                | Balises abandonnées par Google, sans danger                                                                                                                                                                                   |
| Compter les images avant d'annoncer une vue dans le plan                     | `plan`, `vues-indexables.ts`   | Utile seulement si une vue est vide                                                                                                                                                                                           |
| Prévoir plus de 1 000 images dans le plan                                    | `plan` (l. 119)                | Le volume actuel est loin du plafond                                                                                                                                                                                          |
| Commencer la description par une réponse plutôt qu'une question              | `fiches.json`                  | Le résumé répond déjà juste au-dessus                                                                                                                                                                                         |
| Retirer `keywords` et `accessibilityControl`                                 | `fiche`, `seo`                 | Pas d'effet connu                                                                                                                                                                                                             |
| Mettre à jour `docs/image-bank/README.md` (hubs, anglais, compteurs)         | ce fichier                     | Documentation interne                                                                                                                                                                                                         |

Référence officielle pour la licence des images : [métadonnées d'image, Google](https://developers.google.com/search/docs/appearance/structured-data/image-license-metadata). Le balisage doit être présent à chaque endroit où l'image paraît, ce que le site fait déjà.

## 5. Ce qui n'a pas pu être vérifié

- **Le site en ligne** : codes HTTP, HTML servi, `images-fr.xml`, `robots.txt`, `llms.txt`, en-têtes. Un seul essai fait sur 5 adresses, toutes refusées par le réseau de la session. Le contrôle des 30 pages prévu n'a donc pas eu lieu. À faire depuis un poste qui a accès : `node scripts/image-bank/controle-en-ligne.mjs --delai=1000 --limite=30`.
- **La base de production** : textes réels, dimensions, vignettes, dates, présence des 68 fiches. Les comparaisons utilisent les fiches versionnées, qui peuvent différer de la base.
- **Les anciens textes du semis des 133 images** : ils sont tirés du slug et remplacés ensuite en base ; ils n'ont pas été comparés.
- **Le pare-feu** : il peut bloquer des robots d'IA que `robots.txt` accepte.
- **Vitesse d'affichage** : aucune mesure, aucun build, aucun test lancé (dépendances non installées).
- **Images ouvertes à l'œil** : non. Les textes gravés viennent du champ `texteImage`.
- **Sources Google sur les FAQ et `llms.txt`** : lues par des articles tiers, pas sur la page officielle.

## Annexe A : images anciennes dont le semis déclare de mauvaises proportions (58)

Préfixe `axion-ia-` retiré. « réel » = fichier du dépôt ; « semis » = valeur écrite par `DIMENSIONS`.

| Image                                                                    | Réel        | Semis       |
| ------------------------------------------------------------------------ | ----------- | ----------- |
| `audit-entreprise-metro-gagner-temps-reduire-couts-affiche`              | 1536 × 1024 | 1080 × 1920 |
| `audit-ia-avantage-competitif-decisions-resultats-banniere`              | 1536 × 1024 | 1920 × 1080 |
| `audit-ia-choix-rentable-benefices-immediats-roi-garanti-carre`          | 1536 × 1024 | 1200 × 1200 |
| `audit-ia-entreprise-prete-intelligence-artificielle-banniere`           | 1774 × 887  | 1920 × 1080 |
| `audit-ia-levier-croissance-mesurable-cartographie-roi-banniere`         | 1774 × 887  | 1920 × 1080 |
| `audit-ia-methode-5-etapes-analyse-roi-recommandations-infographie`      | 1704 × 923  | 1200 × 1600 |
| `audit-ia-plus-valeur-moins-perte-performances-decuplees-carre`          | 1536 × 1024 | 1200 × 1200 |
| `audit-ia-solutions-artisans-commercants-tpe-pme-eti-banniere`           | 1774 × 887  | 1920 × 1080 |
| `audit-ia-transformer-defis-opportunites-leviers-valeur-banniere`        | 1774 × 887  | 1920 × 1080 |
| `audit-ia-votre-avance-concurrents-benchmark-carre`                      | 1536 × 1024 | 1200 × 1200 |
| `audit-ia-vous-gagnez-temps-argent-zero-perte-100-gain-carre`            | 1536 × 1024 | 1200 × 1200 |
| `audit-processus-automatiser-temps-couts-productivite-infographie`       | 1254 × 1254 | 1200 × 1600 |
| `automatisation-ia-avant-apres-tableau-bord-45-pourcent-photo-carre`     | 1536 × 1024 | 1200 × 1200 |
| `automatisation-ia-benefices-concrets-mesurables-durables-banniere`      | 1536 × 1024 | 1920 × 1080 |
| `boite-mail-liberte-automatisation-emails-ia-affiche`                    | 1448 × 1086 | 1080 × 1920 |
| `comparatif-actions-humaines-vs-automatisation-ia-7-etapes-infographie`  | 1024 × 1536 | 1200 × 1600 |
| `dirigeant-1to1-15h-liberees-35-efficacite-25-productivite-infographie`  | 1024 × 1536 | 1200 × 1600 |
| `dirigeant-1to1-moins-stress-clarte-performance-photo-banniere`          | 1536 × 1024 | 1920 × 1080 |
| `dirigeant-1to1-moins-subir-plus-piloter-impact-durable-photo-banniere`  | 1536 × 1024 | 1920 × 1080 |
| `dirigeant-1to1-ouvrir-ralentit-entreprise-12h-semaine-photo-banniere`   | 1536 × 1024 | 1920 × 1080 |
| `dirigeant-1to1-reprendre-controle-journee-avant-apres-photo-banniere`   | 1536 × 1024 | 1920 × 1080 |
| `dirigeant-1to1-temps-plus-grand-atout-liberer-sablier-photo-banniere`   | 1536 × 1024 | 1920 × 1080 |
| `equipe-1to1-tous-profils-manager-rh-marketing-ops-photo-banniere`       | 1536 × 1024 | 1920 × 1080 |
| `equipe-ia-service-humain-12-personnes-photo-groupe`                     | 1536 × 1024 | 1920 × 1080 |
| `facturation-automatique-flux-ia-tva-zero-saisie-infographie`            | 900 × 1600  | 1200 × 1600 |
| `flux-facturation-ia-zero-saisie-manuelle-infographie`                   | 900 × 1600  | 1200 × 1600 |
| `formation-acculturation-ia-tpe-pme-eti-2026-photo-banniere`             | 1536 × 1024 | 1920 × 1080 |
| `formation-ia-comprendre-creer-transformer-humaine-augmentee-banniere`   | 1536 × 1024 | 1920 × 1080 |
| `formation-ia-moins-stress-clarte-une-journee-photo-banniere`            | 1536 × 1024 | 1920 × 1080 |
| `formation-ia-vous-gagnez-concretement-5-benefices-banniere`             | 1536 × 1024 | 1920 × 1080 |
| `generation-contenu-6-formats-4-minutes-brief-ia-infographie`            | 900 × 1600  | 1200 × 1600 |
| `gestion-stocks-prevision-j45-commandes-automatiques-ia-infographie`     | 900 × 1600  | 1200 × 1600 |
| `graphique-adoption-ia-72-pourcent-2024-mckinsey-dataviz`                | 1536 × 1024 | 1200 × 900  |
| `graphique-ia-imperatif-performance-fosse-concurrentiel-dataviz`         | 1536 × 1024 | 1200 × 900  |
| `graphique-ia-maintenant-attendre-explorer-integrer-dominer-infographie` | 1536 × 1024 | 1200 × 1600 |
| `graphique-performance-ia-kpi-20-60-pourcent-dataviz`                    | 1536 × 1024 | 1200 × 900  |
| `graphique-processus-5-etapes-timeline-infographie`                      | 1672 × 941  | 1200 × 1600 |
| `icone-app-fond-creme`                                                   | 1254 × 1254 | 500 × 200   |
| `icone-app-fond-creme-500px`                                             | 500 × 500   | 500 × 200   |
| `icone-app-transparent`                                                  | 1024 × 1024 | 500 × 200   |
| `intervention-ia-france-toutes-regions-photo-banniere`                   | 1536 × 1024 | 1920 × 1080 |
| `logo-horizontal-fond-blanc`                                             | 1672 × 941  | 500 × 200   |
| `logo-horizontal-fond-blanc-500px`                                       | 500 × 281   | 500 × 200   |
| `logo-horizontal-fond-blanc-bordure-orange`                              | 1920 × 819  | 500 × 200   |
| `logo-horizontal-transparent`                                            | 1024 × 1024 | 500 × 200   |
| `lyon-formation-ia-presquile-fourviere-se-former-banniere`               | 1535 × 1024 | 1920 × 1080 |
| `paris-consultante-tour-eiffel-performance-28-pourcent-banniere`         | 1536 × 1024 | 1920 × 1080 |
| `paris-formation-ia-haussmann-se-former-comprendre-agir-banniere`        | 1536 × 1024 | 1920 × 1080 |
| `paris-ia-reussite-entreprise-sacre-coeur-banniere`                      | 1536 × 1024 | 1920 × 1080 |
| `paris-tour-eiffel-services-ia-carte-france-carre`                       | 1536 × 1024 | 1200 × 1200 |
| `proposition-booster-productivite-equipes-automatiser-affiche`           | 1536 × 1024 | 1080 × 1920 |
| `proposition-ia-pour-tous-artisans-tpe-pme-banniere`                     | 1774 × 887  | 1920 × 1080 |
| `proposition-ia-simplifie-interventions-photo-banniere`                  | 1536 × 1024 | 1920 × 1080 |
| `proposition-outdoor-formations-audit-implementations-affiche`           | 1600 × 983  | 1080 × 1920 |
| `proposition-showroom-mur-services-formations-audit-photo`               | 1600 × 983  | 1920 × 1080 |
| `proposition-solutions-ia-chaque-realite-5-secteurs-banniere`            | 1774 × 887  | 1920 × 1080 |
| `proposition-temps-vers-argent-croissance-photo-banniere`                | 1536 × 1024 | 1920 × 1080 |
| `publicite-outdoor-ia-rapporte-concretement-productivite-affiche`        | 1600 × 983  | 1080 × 1920 |

## Annexe B : anciennes fiches dont le texte propre fait moins de 300 mots (241 sur 241)

Compté sur les textes versionnés (`propositions-essai/fiches-validees.json`, `williams/fiches.json`), pas sur la base. Préfixe `axion-ia-` retiré, nombre de mots entre parenthèses.

`logo-plat-couleur-fond-blanc-usage-standard-large` (174), `logo-horizontal-transparent` (175), `logo-officiel-optimise-web-500kb-usage-general` (178), `logo-horizontal-fond-blanc-500px` (180), `logo-horizontal-fond-blanc-bordure-orange` (187), `icone-app-fond-creme-500px` (188), `methode-intervention-sur-mesure-objectifs-mesurables-banniere` (192), `logo-blanc-fond-transparent-haute-resolution-site-web` (193), `logo-format-cercle-avatar-profil-linkedin-reseaux` (193), `logo-horizontal-fond-blanc` (197), `hero-ville-courbevoie-consultant-ia-formation-pme` (199), `hero-ville-versailles-consultant-ia-formation-pme` (199), `photo-atelier-ia-groupe-collaborateurs-ordinateurs-ecrans` (199), `hero-ville-amiens-consultant-ia-formation-pme` (200), `paris-tour-eiffel-services-ia-carte-france-carre` (202), `hero-ville-creteil-consultant-ia-formation-pme` (203), `hero-ville-tourcoing-consultant-ia-formation-pme` (203), `icone-app-transparent` (203), `hero-ville-boulogne-billancourt-consultant-ia-pme` (204), `hero-ville-grenoble-consultant-ia-formation-pme` (204), `meilleur-candidat-etoile-or-parmi-200-cv-3-min-banniere` (204), `paris-formation-ia-haussmann-se-former-comprendre-agir-banniere` (204), `icone-app-fond-creme` (206), `hero-ville-le-havre-consultant-ia-formation-pme` (207), `hero-ville-rueil-malmaison-consultant-ia-pme` (207), `personnalisation-temps-reel-2847-visiteurs-experience-unique-ia-banniere` (207), `hero-ville-clermont-ferrand-consultant-ia-pme` (208), `marches-publics-score-opportunites-dossier-prepare-ia-banniere` (208), `optimisation-vente-viande-boucherie-flux-ia-carre` (208), `hero-ville-caen-consultant-ia-formation-pme` (209), `hero-ville-toulon-consultant-ia-formation-pme` (209), `hero-ville-villeurbanne-consultant-ia-formation-pme` (209), `hero-ville-le-mans-consultant-ia-formation-pme` (210), `paris-ia-reussite-entreprise-sacre-coeur-banniere` (210), `audit-processus-automatiser-temps-couts-productivite-infographie` (211), `graphique-ia-maintenant-attendre-explorer-integrer-dominer-infographie` (211), `hero-ville-bordeaux-consultant-ia-formation-pme` (211), `hero-ville-brest-consultant-ia-formation-pme` (211), `hero-ville-dunkerque-consultant-ia-formation-pme` (211), `hero-ville-rouen-consultant-ia-formation-pme` (211), `paris-consultante-tour-eiffel-performance-28-pourcent-banniere` (211), `hero-ville-saint-chamond-consultant-ia-pme` (212), `hero-ville-vitry-sur-seine-consultant-ia-pme` (212), `intervention-ia-france-toutes-regions-photo-banniere` (212), `hero-ville-saint-denis-consultant-ia-formation-pme` (213), `williams-jullin-reunion-dirigeant` (213), `graphique-ia-imperatif-performance-fosse-concurrentiel-dataviz` (214), `graphique-performance-ia-kpi-20-60-pourcent-dataviz` (214), `hero-ville-saint-etienne-consultant-ia-formation-pme` (214), `formation-ia-moins-stress-clarte-une-journee-photo-banniere` (215), `graphique-roi-implementation-ia-pme-courbe-croissance` (215), `hero-ville-colombes-consultant-ia-formation-pme` (215), `onboarding-rh-j-5-j90-90-pourcent-automatise-collaborateur-banniere` (215), `formation-ia-vous-gagnez-concretement-5-benefices-banniere` (216), `gestion-factures-comptabilite-capture-extraction-validation-ia-banniere` (216), `hero-ville-avignon-consultant-ia-formation-pme` (216), `williams-jullin-discussion-atelier-bureau` (216), `audit-ia-synthese-executive-roi-priorites-implementation` (217), `formation-ia-1-jour-reserver-session-carre` (217), `gestion-stocks-boucherie-zero-rupture-zero-surstock-ia-carre` (217), `hero-ville-angers-consultant-ia-formation-pme` (217), `hero-ville-tours-consultant-ia-formation-pme` (217), `intervention-ia-rapide-resultats-concrets-entreprise-carre` (217), `hero-ville-strasbourg-consultant-ia-formation-pme` (218), `audit-ia-vous-gagnez-temps-argent-zero-perte-100-gain-carre` (219), `cas-concret-rapport-hebdomadaire-automatique-carre` (219), `formation-ia-groupe-collaborateurs-salle-aprentissage-carre` (219), `hero-ville-argenteuil-consultant-ia-formation-pme` (219), `hero-ville-saint-marcellin-consultant-ia-pme` (219), `formation-ia-intelligence-collective-equipe-innovation-carre` (220), `hero-ville-besancon-consultant-ia-formation-pme` (220), `hero-ville-roubaix-consultant-ia-formation-pme` (220), `lyon-formation-ia-presquile-fourviere-se-former-banniere` (220), `detection-profil-ideal-foule-ia-ne-cherche-pas-elle-trouve-carre` (221), `dirigeant-1to1-moins-stress-clarte-performance-photo-banniere` (221), `hero-ville-asnieres-sur-seine-consultant-ia-pme` (221), `hero-ville-cannes-consultant-ia-formation-pme` (221), `inondation-emails-mur-brisant-automatisation-ia-banniere` (221), `audit-ia-tableau-bord-kpi-avant-apres-transformation-carre` (222), `graphique-processus-5-etapes-timeline-infographie` (222), `hero-ville-dijon-consultant-ia-formation-pme` (222), `hero-ville-romans-sur-isere-consultant-ia-pme` (222), `audit-ia-votre-avance-concurrents-benchmark-carre` (223), `garantie-resultats-satisfaction-accompagnement-ia-carre` (223), `hero-ville-annecy-consultant-ia-formation-pme` (223), `hero-ville-aulnay-sous-bois-consultant-ia-pme` (223), `hero-ville-nanterre-consultant-ia-formation-pme` (224), `cas-concret-score-sante-client-alerte-retention-carre` (225), `cas-concret-chatbot-service-client-24h-carre` (226), `cas-concret-comptes-rendus-reunions-automatiques-sans-effort-carre` (226), `cas-concret-soirees-admin-devis-factures-automatiques-pme-carre` (226), `devis-envoye-28-secondes-avant-raccrochage-client-affiche` (226), `formation-ia-comprendre-creer-transformer-humaine-augmentee-banniere` (226), `formation-ia-resultats-mesurables-avant-apres-application-carre` (226), `generation-contenu-6-formats-4-minutes-brief-ia-infographie` (226), `audit-ia-entreprise-prete-intelligence-artificielle-banniere` (227), `comparatif-actions-humaines-vs-automatisation-ia-7-etapes-infographie` (227), `hero-ville-nancy-consultant-ia-formation-pme` (227), `hero-ville-nimes-consultant-ia-formation-pme` (227), `audit-ia-transformer-defis-opportunites-leviers-valeur-banniere` (228), `cas-concret-leads-reponse-4-minutes-conversion-carre` (228), `citation-investir-connaissance-liberte-demain-editorial` (228), `formation-equipe-ia-40-pourcent-productivite-100-mesure-carre` (228), `tri-emails-inbox-3h-a-20min-entonnoir-ia-banniere` (228), `formation-1-jour-progresser-sur-mesure-generique-carre` (229), `hero-ville-marseille-consultant-ia-formation-pme` (229), `traitement-courrier-intelligent-ia-3h-a-20min-affiche` (229), `audit-entreprise-metro-gagner-temps-reduire-couts-affiche` (230), `audit-ia-plus-valeur-moins-perte-performances-decuplees-carre` (230), `automatisation-ia-performance-86-pourcent-gain-temps-couts-carre` (230), `cas-concret-onboarding-client-automatique-post-signature-carre` (230), `dirigeant-1to1-15h-liberees-35-efficacite-25-productivite-infographie` (230), `flux-facturation-ia-zero-saisie-manuelle-infographie` (230), `formation-acculturation-ia-tpe-pme-eti-2026-photo-banniere` (230), `hero-ville-montpellier-consultant-ia-formation-pme` (230), `hero-ville-mulhouse-consultant-ia-formation-pme` (230), `hero-ville-nice-consultant-ia-formation-pme` (230), `hero-ville-orleans-consultant-ia-formation-pme` (230), `hero-ville-paris-consultant-ia-formation-pme` (230), `commande-fournisseur-5-etapes-ventes-stock-boulangerie-carre` (231), `crm-scoring-contacts-action-automatique-bon-moment-banniere` (231), `hero-ville-reims-consultant-ia-formation-pme` (231), `audit-ia-solutions-artisans-commercants-tpe-pme-eti-banniere` (232), `dirigeant-1to1-ouvrir-ralentit-entreprise-12h-semaine-photo-banniere` (232), `formation-ia-1-jour-sur-mesure-generique-reserver-carre` (232), `hero-ville-aubervilliers-consultant-ia-formation-pme` (232), `hero-ville-lyon-consultant-ia-formation-pme` (232), `hero-ville-nantes-consultant-ia-formation-pme` (232), `hero-ville-poitiers-consultant-ia-formation-pme` (232), `relance-clients-boutique-sms-anniversaire-fidelisation-ia-carre` (232), `commande-farine-boulangerie-automatique-sans-saisie-carre` (233), `crm-boutique-12-clients-absents-34-pourcent-retour-relance-carre` (233), `hero-ville-perpignan-consultant-ia-formation-pme` (233), `cas-concret-emails-80-pourcent-traites-auto-carre` (234), `citation-avenir-prepare-aujourd-hui-comprendre-agir-editorial` (234), `dirigeant-1to1-moins-subir-plus-piloter-impact-durable-photo-banniere` (234), `boite-mail-liberte-automatisation-emails-ia-affiche` (235), `cerveau-ia-analyse-donnees-60-min-a-4-min-carre` (235), `formation-ia-1-journee-gains-mesurables-carre` (235), `formation-ia-benefices-premier-jour-formateur-photo-carre` (235), `audit-ia-identification-gains-potentiels-automatisation-banniere` (236), `audit-ia-schema-bilan-forces-faiblesses-opportunites-carre` (236), `catalogue-services-ia-b2b-consulting-formation-france-banniere` (236), `citation-clarte-serenite-resultats-toujours-editorial` (236), `devis-automatise-30-secondes-envoi-gain-temps-banniere` (236), `facturation-automatique-flux-ia-tva-zero-saisie-infographie` (236), `formation-ia-avant-apres-une-journee-resultats-photo-carre` (236), `audit-ia-evaluation-maturite-digitale-entreprise-banniere` (237), `dirigeant-1to1-reprendre-controle-journee-avant-apres-photo-banniere` (237), `gestion-stocks-prevision-j45-commandes-automatiques-ia-infographie` (237), `hero-ville-rennes-consultant-ia-formation-pme` (237), `audit-ia-une-journee-mois-gagnes-switch-on-carre` (238), `commande-fournisseur-45min-a-0min-automatique-boulangerie-carre` (238), `compte-rendu-reunion-ecrit-automatiquement-equipe-bureau-banniere` (238), `equilibre-moins-effort-plus-resultats-optimisation-ia-carre` (238), `equipe-1to1-tous-profils-manager-rh-marketing-ops-photo-banniere` (238), `equipe-ia-service-humain-12-personnes-photo-groupe` (238), `hero-ville-limoges-consultant-ia-formation-pme` (238), `hero-ville-montelimar-consultant-ia-formation-pme` (238), `photo-formateur-ia-presentation-tableau-equipe-entreprise` (238), `williams-jullin-visite-atelier-industriel-tablette` (238), `audit-ia-cartographie-outils-existants-systeme-information-banniere` (239), `cas-concret-tresorerie-previsionnelle-automatique-carre` (239), `cas-concret-contenu-1-idee-5-posts-carre` (240), `envoi-message-numerique-automatique-campagne-email-affiche` (240), `proposition-solutions-ia-chaque-realite-5-secteurs-banniere` (240), `equipe-1to1-une-personne-grandir-competence-performance-photo-carre` (241), `relance-clients-nuit-virement-3200-euros-ia-carre` (241), `audit-ia-methode-5-etapes-analyse-roi-recommandations-infographie` (242), `cas-concret-saisie-commandes-unique-zero-erreur-carre` (242), `photo-formation-ia-salle-conference-participants-eclairage` (242), `veille-concurrentielle-847-sources-12-signaux-ia-banniere` (242), `hero-ville-metz-consultant-ia-formation-pme` (243), `proposition-booster-productivite-equipes-automatiser-affiche` (243), `proposition-showroom-mur-services-formations-audit-photo` (243), `selection-meilleur-candidat-pyramide-cv-ia-affiche` (243), `williams-jullin-journee-ia-sante` (243), `gain-productivite-45-pourcent-bureau-implementation-ia-banniere` (244), `reunion-chaos-ia-clarifie-contexte-decision-actions-affiche` (244), `cas-concret-appel-offres-2h-au-lieu-2-semaines-carre` (245), `reunion-1-heure-compte-rendu-4-minutes-ia-sablier-banniere` (245), `traitement-reclamations-312-semaine-4-minutes-ia-banniere` (245), `equipe-experts-ia-accompagnement-360-transformation-digitale-carre` (246), `recrutement-ia-8-semaines-a-3-semaines-80-pourcent-automatise-banniere` (246), `reduction-dechets-viande-300-a-47-euros-reassort-ia-carre` (246), `relance-clients-zero-manuel-100-pourcent-automatique-carre` (246), `hero-ville-montreuil-consultant-ia-formation-pme` (247), `proposition-moins-taches-plus-valeur-carre` (247), `tableau-bord-boucherie-zero-invendu-zero-rupture-zero-calcul-carre` (247), `tri-emails-847-recus-1-compte-ia-carre` (247), `proposition-temps-precieux-taches-processus-intelligents-carre` (248), `validation-document-tampon-comptabilite-controle-ia-carre` (248), `williams-jullin-plans-atelier-menuiserie` (248), `williams-jullin-presentation-ia-controle-qualite-industrie` (248), `proposition-temps-vers-argent-croissance-photo-banniere` (249), `audit-ia-avantage-competitif-decisions-resultats-banniere` (250), `cas-concret-impayes-relance-clients-automatique-argent-recupere-carre` (250), `proposition-globe-4-services-formations-audit-implementations-carre` (251), `cas-concret-classement-automatique-documents-carre` (252), `prevision-tresorerie-90-jours-zero-saisie-zero-surprise-banniere` (253), `reporting-executif-ca-1248000-euros-marge-leads-ia-banniere` (254), `selection-cv-200-candidatures-3-minutes-entonnoir-ia-banniere` (254), `tampon-validation-encre-terracotta-automatisation-documents-banniere` (254), `dirigeant-1to1-temps-plus-grand-atout-liberer-sablier-photo-banniere` (255), `graphique-adoption-ia-72-pourcent-2024-mckinsey-dataviz` (255), `proposition-ia-simplifie-interventions-photo-banniere` (255), `publicite-outdoor-ia-rapporte-concretement-productivite-affiche` (255), `resultats-clients-temoignages-cas-concrets-pme-carre` (255), `support-client-reclamation-reponse-ia-34-secondes-affiche` (255), `audit-ia-levier-croissance-mesurable-cartographie-roi-banniere` (256), `hero-ville-aix-en-provence-consultant-ia-formation-pme` (256), `photo-celebration-formation-ia-reussie-equipe-satisfaite` (256), `transcription-audio-flux-donnees-ia-automatique-carre` (256), `automatisation-ia-benefices-concrets-mesurables-durables-banniere` (257), `veille-marches-publics-47000-sources-opportunites-ia-banniere` (257), `audit-ia-analyse-processus-entreprise-consultant-banniere` (258), `williams-jullin-echange-atelier-ceramique` (258), `planning-chantier-gantt-ia-conflits-detectes-temps-reel-banniere` (259), `architecture-groupe-international-consolidation-financiere-rh-banniere` (260), `reunion-compte-rendu-ia-vue-aerienne-table-carre` (260), `transcription-reunion-microphone-60min-a-5min-ia-banniere` (260), `pipeline-marketing-lead-qualifie-scoring-crm-ia-banniere` (261), `proposition-outdoor-formations-audit-implementations-affiche` (262), `photo-formation-ia-equipe-mixte-exercices-pratiques-resultat` (263), `proposition-ia-pour-tous-artisans-tpe-pme-banniere` (263), `accueil-client-vip-automatique-onboarding-crm-banniere` (265), `5-heures-saisie-supprimees-gain-temps-entreprise-ia-banniere` (266), `citation-ia-ne-remplace-pas-humain-revele-potentiel-editorial` (266), `transformation-chaos-devis-rentabilite-croissance-banniere` (266), `dispatch-interventions-carte-technicien-bon-endroit-ia-banniere` (267), `formation-ia-entreprises-vue-isometrique-participants-carre` (267), `pipeline-lead-ia-zero-intervention-humaine-7-etapes-banniere` (267), `hero-ville-lille-consultant-ia-formation-pme` (268), `audit-ia-chaos-ordre-performance-gain-temps-couts-carre` (269), `cas-concret-80-pourcent-flux-sans-intervention-carre` (271), `cas-concret-veille-concurrentielle-digest-quotidien-alertes-marche-carre` (271), `automatisation-ia-triangle-temps-couts-resultats-100-gagnant-carre` (272), `automatisation-ia-avant-apres-tableau-bord-45-pourcent-photo-carre` (278), `audit-ia-choix-rentable-benefices-immediats-roi-garanti-carre` (279), `rapport-performance-hebdomadaire-automatique-lundi-matin-banniere` (282), `analyse-contrat-clauses-risque-68-pages-2-minutes-ia-banniere` (290).
