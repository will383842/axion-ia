# Audit du parcours apporteur dans son espace — 2026-12-11

Audit en **lecture seule** de `main` (`bd41aa96a`), périmètre `src/app/apporteur/dossier/[id]/[jeton]/**` et
`src/features/apporteurs-reseau/**`, plus la page publique `/fr/apporteur-affaires`. Aucun fichier de code modifié.
Les chemins sont relatifs à la racine du dépôt ; `E/` = `src/app/apporteur/dossier/[id]/[jeton]/`,
`F/` = `src/features/apporteurs-reseau/`.

Tests relancés pendant l'audit (tous verts, 6 fichiers, 115 tests) : `F/__tests__/carte-code.spec.ts`,
`F/__tests__/carte-resolution.spec.ts`, `F/__tests__/carte-visite.spec.ts`, `E/supports/page.spec.tsx`,
`E/supports/kit-reseaux/page.spec.tsx`, `E/_vues/__tests__/vue-mes-supports.spec.tsx`. ⚠️ Certains de ces tests
verts **verrouillent les défauts relevés ci-dessous** (vocabulaire de la carte, voir exigence 4).

---

## 1. Facile, sans se perdre, peu de clics — **PARTIEL**

**Ce qui est conforme**

- « Ma page web » est une entrée du menu, juste après « Accueil » : `E/EspaceCadre.tsx:72` (menu simplifié
  `["accueil", "mapage", "entreprises"]`), libellé `E/textes-espace.ts:32`. Un clic. Bandeau « créer ma page »
  rappelé sur « Mes supports » et « Mon kit réseaux » tant que la page n'est pas en ligne
  (`E/supports/page.tsx:77`, `E/supports/kit-reseaux/page.tsx:75`). Test : `E/EspaceCadre-ma-page-web-ds27.spec.tsx`.
- Fiches/plaquettes : « Mes supports » (1 clic) → bouton « Télécharger le PDF » sur chaque carte (2 clics), avec
  recherche (`E/_vues/VueMesSupports.tsx:160-183`). 13 fiches au catalogue (`F/supports/catalogue.ts`).

**Ce qui fait perdre l'apporteur**

- **Carte de visite cachée** : elle est tout en bas de « Mes supports », dans un `<details>` **fermé**
  (`E/_vues/VueMesSupports.tsx:275-281`). Parcours : menu → défiler ou pastille « À imprimer » → ouvrir le repli →
  télécharger = 3-4 clics, et rien à l'écran ne montre qu'elle est là.
- **Kit réseaux à 4 clics** : menu « Mes supports » → carte « Mon kit réseaux » (section placée **après** « Pour
  moi », `E/_vues/VueMesSupports.tsx:247-265`) → onglet du réseau → télécharger. Le kit n'a pas d'entrée de menu.
- **Deux endroits concurrents pour les visuels réseaux** : « Mon kit réseaux » (`E/supports/kit-reseaux/`) ET
  « Mes outils en ligne » (`E/outils/page.tsx`, bannière LinkedIn, couverture Facebook, visuels de publication),
  ce dernier rangé sous l'onglet **« Mon compte »** (`E/outils/page.tsx` : `actif="documents"`). L'apporteur ne
  sait pas lequel est le bon.
- **YouTube : ABSENT** du kit. Registre à 5 réseaux seulement : Facebook, Instagram, LinkedIn, TikTok, Google
  Business (`F/supports/reseaux/catalogue-reseaux.ts:22-28`) ; aucun fichier ni gabarit YouTube.
- **Google Business : jamais visible dans l'espace (bogue)**. `kitDe(p, google)` masque Google sauf si l'appelant
  passe le résultat de `googleFiche()` (`F/supports/reseaux/catalogue-reseaux.ts:47-50`). Or la page et la route PNG
  appellent `kitDe(personne)` **sans** ce second argument : `E/supports/kit-reseaux/page.tsx:59`,
  `E/supports/kit-reseaux/[reseau]/[visuel]/png/route.ts:77`. Même si l'interrupteur
  `equipe.kit_google_fiche_officielle` est allumé et le lien rempli, l'onglet Google n'apparaît pas et ses images
  répondent 404. Le test `E/supports/kit-reseaux/page.spec.tsx:186-191` ne le voit pas : il **simule** `kitDe`
  (`:70`). À noter aussi : par décision antérieure (`F/supports/reseaux/zones.ts:285-288`), Google ne porte que des
  visuels de la fiche officielle d'Axion-IA.com, jamais une fiche au nom du collaborateur — à reconfirmer avec Will.

**Correctif proposé** : carte de visite ouverte et en tête de « Mes supports » (pas de `<details>`) ; « Mon kit
réseaux » en 2e bloc ou en sous-onglet visible ; fusionner ou retirer « Mes outils en ligne » ; passer
`await googleFiche()` à `kitDe` dans `page.tsx:59` et `route.ts:77` + un test sans mock de `kitDe` ; décision de
Will sur YouTube (gabarit bannière 2560 × 1440 + photo de profil).

## 2. Visuels visibles à l'arrivée, téléchargeables — **PARTIEL**

**Téléchargement : CONFORME**

- Fiches PDF : `E/supports/fiche/[cle]/pdf/route.ts`.
- Carte : recto, verso et recto + verso en un fichier (`E/_vues/VueSupports.tsx:450-455`,
  `E/supports/carte/pdf/route.ts:3`). Test : `E/supports/page.spec.tsx:139`.
- Bannières et photos de profil en PNG : `E/supports/kit-reseaux/[reseau]/[visuel]/png/route.ts`, `?dl=1`
  (`E/_vues/EcranReseauKit.tsx:111`).

**Visibilité à l'arrivée : ABSENTE sur « Mes supports », tardive sur « Mon kit réseaux »**

- « Mes supports » ne montre **aucune miniature**. Les cartes de fiches sont du texte seul, par choix assumé :
  « Hauteurs de carte libres mais sans image : CLS nul » (`E/_vues/VueMesSupports.tsx:5`). L'aperçu recto/verso
  de la carte existe (`E/_vues/VueSupports.tsx:463-472`) mais il est enfermé dans le `<details>` fermé
  (`VueMesSupports.tsx:275`).
- « Mon kit réseaux » : les miniatures existent (`<img loading="lazy">`, `E/_vues/EcranReseauKit.tsx:95-106`)
  mais **après** le pourquoi, la durée, les avertissements et la liste complète des étapes
  (`EcranReseauKit.tsx:49` étapes, `:67` images). À l'arrivée, l'écran montre du texte ; les images sont sous la
  ligne de flottaison.
- Aucun test n'exige une image dans le premier écran de l'une ou l'autre page.

**Correctif proposé** : miniature (PNG/PDF rendu en image, dimensions fixes `width`/`height` → CLS nul) sur chaque
carte de fiche ; aperçu de la carte de visite ouvert ; dans le kit, bloc « Mes images » **avant** les étapes, étapes
repliées. Tests : `data-apercu-visuel` présent avant `data-etapes`, et `<img>` sur chaque `data-carte-support`.

## 3. Visuels propres à chaque apporteur — **PARTIEL**

**Conforme (code)**

- **QR unique** : code aléatoire de 50 bits par apporteur, stable, jamais réattribué, jamais dérivé de l'id ni du
  nom (`F/carte-code.ts:6-25`, création paresseuse `:77+`). Tests : `F/__tests__/carte-code.spec.ts:35`
  (10 000 codes distincts), `:137` (le code ne contient ni id, ni prénom, ni nom).
- **Cible du QR** : sa page `/fr/equipe/<slug>` si elle est en ligne, sinon l'accueil `/fr`
  (`F/carte-resolution.ts:33-43`). Test : `F/__tests__/carte-resolution.spec.ts`.
- **Identité** : carte et fiches remplies avec le dossier de CET apporteur (`F/carte-visite.ts:14-15` : prénom, nom,
  téléphone, e-mail ; `E/supports/fiche/[cle]/pdf/route.ts:115-130` : même identité + QR de son code).
- **Aucun partage entre apporteurs** : le cache mémoire des PNG du kit a pour clé un hachage de la **personne
  entière** (`F/supports/reseaux/rendu/rendu.ts:29-36`) ; les PDF ne sont pas mis en cache ; réponses
  `Cache-Control: private, no-store` (`png/route.ts:28-32`). Les seuls caches partagés sont les polices et les
  cachets de ville (`rendu/polices.ts:26`, `rendu/briques.tsx:419`), sans donnée personnelle.
- **Palette femme prune+or / homme vert+anis** dans le kit : test `F/supports/reseaux/__tests__/socle.spec.ts:271`.

**Écarts**

- **Pas de photo sur la carte de visite** : monogramme seul (`F/carte-visite.ts:76` « la carte reste sans photo »).
- **Pas de téléphone ni d'e-mail sur les visuels du kit** : `PersonneKit` ne porte que prénom, lieu, secteurs,
  photo, URL (`F/supports/reseaux/personne.ts:140-156`). (Peut être voulu sur un réseau social : à confirmer.)
- **Pas de QR dans les visuels du kit** (aucune occurrence `qr` dans `F/supports/reseaux/rendu/`).
- **Palette neutre (brique) tant que la page n'est pas en ligne**, sur la carte (`F/carte-visite-palettes.ts:55-58`)
  et dans le kit « sans page » (`personne.ts:80` `palette: "defaut"`) : l'apporteur sans page n'a pas sa palette.
- **Visuels communs identiques pour tous** dans « Mes outils en ligne » (`F/outils-communication.ts:42-44`, « neutre,
  puisqu'ils sont les mêmes pour tous »).
- **Tests manquants** : aucun test de bout en bout « deux apporteurs → deux QR différents dans le PDF / l'aperçu »,
  ni « deux personnes → deux PNG différents » (le test de cache `socle.spec.ts:248` ne vérifie que la même
  personne).

**Correctif proposé** : test de route avec deux dossiers (codes et SVG du QR différents, noms différents dans le
PDF) ; test `rendreVisuel(CAMILLE)` ≠ `rendreVisuel(JULIEN)` ; décision de Will sur photo de carte, coordonnées et
QR dans le kit, et palette avant mise en ligne.

## 4. Vocabulaire côté clients — **A CORRIGER (PARTIEL)**

Les gardes existent (`src/lib/equipe/garde-independance.ts:11,14,34,41`,
`F/supports/reseaux/textes/vocabulaire.ts:10`) et les fiches PDF sont conformes (« Collaborateur / Collaboratrice
Axion-IA.com », `F/supports/mention.ts:1-11`). Mais **la carte de visite et les outils de communication y
échappent**.

**Endroits fautifs vus par des clients ou des prospects**

| Fichier:ligne                                          | Texte                                                          | Support                                                    |
| ------------------------------------------------------ | -------------------------------------------------------------- | ---------------------------------------------------------- |
| `F/carte-visite-libelles.ts:8`                         | « Apporteur d'affaires indépendant »                           | **carte de visite imprimée** (via `F/carte-visite.ts:108`) |
| `F/carte-visite-libelles.ts:9`                         | « Apporteuse d'affaires indépendante »                         | idem                                                       |
| `F/outils-communication.ts:35`                         | « Apporteuse d'affaires indépendante — réseau Axion-IA.com »   | bannières / signature (outils)                             |
| `F/outils-communication.ts:36`                         | « Apporteur d'affaires indépendant — réseau Axion-IA.com »     | idem                                                       |
| `F/outils-communication.ts:44`                         | « Publié par un apporteur d'affaires indépendant … »           | visuels de publication                                     |
| `F/outils-communication.ts:151`                        | `indépendant` / `indépendante` (gabarit de phrase)             | textes à publier                                           |
| `F/outils-communication.ts:168`                        | « Je suis apporteur d'affaires indépendant pour Axion-IA.com » | post réseaux                                               |
| `F/outils-communication.ts:177`                        | « Apporteur d'affaires indépendant pour Axion-IA.com, … »      | texte court                                                |
| `F/outils-communication.ts:185`                        | idem                                                           | texte court                                                |
| `F/outils-communication.ts:39-40` (`textePageEnLigne`) | reprend `mention(a)`                                           | texte « Ma page est en ligne »                             |

**Côté apporteur, mais qui décrit ce que voit le client**

- `E/_vues/textes-supports.ts:24-25` (choix d'accord de la carte : « Apporteur d'affaires indépendant »).
- `E/outils/OutilsCommunication.tsx:253-254` (même choix dans les outils).
- `E/outils/page.tsx:79` (« La mention « apporteur d'affaires indépendant » y figure déjà »).

**Tests qui verrouillent le mauvais libellé** (à réécrire avec le correctif) : `F/__tests__/carte-visite.spec.ts:79-80`,
`F/__tests__/carte-visite-pdf.spec.tsx:119-120`, `F/__tests__/outils-communication.spec.ts:47,51-52`,
`E/outils/page-ma-page.spec.tsx:57`, `E/outils/les-outils-sont-reserves-aux-apporteurs-signes.spec.tsx:79`.

**Rien trouvé** pour « freelance », « depuis 2023 », « générée par IA » dans le périmètre client (seulement dans les
listes de mots interdits des gardes).

**Hors client (contrats, avenants, e-mails internes) — non fautif, mais point de décision** : le contrat impose
l'inverse. `F/contrat-v2.ts:777` (art. 22 bis.3) : « l'Apporteur se présente comme apporteur d'affaires
indépendant, jamais comme salarié ». Remplacer la mention client par « Collaborateur Axion-IA.com » doit donc être
validé juridiquement (risque de requalification / de présentation trompeuse, cf.
`docs/audits/apporteurs-risque-requalification-2026-11-25.md`) et l'article 22 bis.3 aligné par avenant. Les fiches
résolvent déjà ce point par la phrase de pied `F/supports/mention.ts:18` (« exercent sous leur propre statut
professionnel ») : la même phrase peut accompagner la carte.

**Correctif proposé** : `LIBELLES_CARTE.mentionM/F` → `mentionApporteur(accord)` de `F/supports/mention.ts` ;
`outils-communication.ts` idem ; brancher `motsInterdits(…, "public")` dans un test qui parcourt la carte PDF et
tous les textes d'outils ; décision de Will + juriste sur l'art. 22 bis.3.

## 5. Peu de texte à l'écran — **PARTIEL**

- « Mes supports » : textes courts (`E/_vues/textes-mes-supports.ts`, 283 mots au total), mais chaque carte de
  fiche porte 3 lignes (« Quand », « Pour qui », format) et la page ajoute intro, 3 sous-titres d'aide, et 2 replis.
- « Ma carte de visite » (`E/_vues/VueSupports.tsx:456-560`) : intro, choix d'accord, aide de téléchargement,
  **guide de commande en 5 étapes** et **liste de conseils d'impression** sur le même écran.
- « Mon kit réseaux » : par réseau, pourquoi + durée + avertissements + étapes complètes + aide images + textes à
  copier + prompt photo (`E/_vues/EcranReseauKit.tsx:37-160`, `E/_vues/VueKitReseaux.tsx:102-115`).
- « Ma page web » : `E/ma-page/textes-v2.ts` fait ~1 760 mots.
- « Mes outils en ligne » écrit en 16 px (`E/outils/page.tsx:77`) alors que le reste de l'espace tient 18 px
  (test `E/supports/kit-reseaux/page.spec.tsx:303` « aucun texte sous 18 px », absent pour `outils`).

**Correctif proposé** : guide de commande et conseils d'impression repliés ; étapes du kit repliées sous les images ;
supprimer « Pour qui » quand il répète le titre ; aligner `outils` sur 18 px ou le retirer (cf. exigence 1).

## 6. `/fr/apporteur-affaires` : en-tête réduit au logo — **ABSENT**

- La page (`src/app/[locale]/apporteur-affaires/page.tsx`) n'a **pas de layout propre** et rend
  `FacebookLandingPage` dans le layout de `[locale]`, qui affiche toujours le `<Header />` complet (méga-menu,
  recherche, nav) et le `<Footer />` (`src/app/[locale]/layout.tsx:402,410`).
- Aucun mécanisme de masquage par route (le masquage CSS `:has()` n'existe que pour l'admin, commentaire
  `layout.tsx:397-401`) ; `src/components/recrutement/FacebookLandingPage.tsx` ne contient ni en-tête ni règle de
  masquage. Aucun test ne vérifie l'absence du menu.

**Correctif proposé** : marqueur `data-entete="logo-seul"` posé par `FacebookLandingPage` + règle CSS
`body:has([data-entete="logo-seul"]) [data-site-nav] { display:none }` (même technique que l'admin, garde le SSG
et le budget JS : aucun `headers()`), logo seul non cliquable vers le menu ; test de rendu qui refuse les liens de
nav sur `/fr/apporteur-affaires`. Vérifier sous-pages `/video` et `/video/merci`.

---

## Tableau de priorités

| Priorité | Exigence | Défaut                                                                             | Effort                                 |
| -------- | -------- | ---------------------------------------------------------------------------------- | -------------------------------------- |
| P0       | 4        | Carte de visite imprimée « Apporteur d'affaires indépendant » (client)             | S (+ décision juridique art. 22 bis.3) |
| P0       | 4        | Outils de communication : mention et posts « indépendant » (client)                | S                                      |
| P0       | 6        | `/fr/apporteur-affaires` affiche le menu complet                                   | S                                      |
| P1       | 2        | Aucune miniature sur « Mes supports » ; carte cachée dans un repli fermé           | M                                      |
| P1       | 1        | Google Business jamais affiché (`kitDe` sans `googleFiche()`, test simulé)         | XS                                     |
| P1       | 2        | Kit : images sous les étapes, pas à l'arrivée                                      | S                                      |
| P1       | 1        | Deux endroits pour les visuels réseaux (kit vs « Mes outils » sous « Mon compte ») | S                                      |
| P2       | 1        | YouTube absent du kit                                                              | M (décision Will)                      |
| P2       | 3        | Tests « deux apporteurs → QR / visuels différents » manquants                      | S                                      |
| P2       | 3        | Carte sans photo ; kit sans téléphone/e-mail/QR ; palette neutre sans page         | M (décision Will)                      |
| P3       | 5        | Trop de texte : guide de commande, conseils, étapes du kit, Ma page web            | M                                      |

VERDICT: A CORRIGER
