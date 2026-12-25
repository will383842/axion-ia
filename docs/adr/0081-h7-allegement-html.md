# ADR 0081 — H7 : alléger le HTML servi aux robots d'exploration

- **Statut** : **PROPOSÉ** — accord de principe de Will pour H7 (allégement des pages pour l'exploration Google), **à condition de ne dégrader AUCUN seuil Web Vitals** (LCP ≤ 1 800 ms, INP ≤ 100 ms, CLS = 0, TBT ≤ 150 ms, First Load JS ≤ 75 KB gz ; `/appel` 110 KB). Chaque PR du plan reste soumise à cette condition ; le lot L1 (`inlineCss`) demande une validation explicite après mesure : **mesuré le 2026-12-24, non retenu** (§ 8).
- **Date** : 2026-12-07
- **Auteur** : Claude (concepteur Opus), sous mandat de Will
- **Référence** : plan privé `seo-outil/H-exploration-robots.md` (lot H7) ; plan d'exécution `docs/plans/h7-plan-execution.md` ; mesures brutes `docs/mesures/2026-12-07-h7-poids-html-avant.jsonl` ; `next.config.ts` (`experimental.inlineCss`) ; doc Next `node_modules/next/dist/docs/01-app/03-api-reference/05-config/01-next-config-js/inlineCss.md`.
- **Aucun code n'est modifié par cet ADR.**

## 1. Contexte

Le rapport d'exploration H (07/12/2026) a relevé que l'accueil pèse **964 Ko décompressés**, dont **512 Ko de données React** (flux RSC embarqué) et **290 Ko de CSS injecté**, pour **13 Ko de texte**. Google tronque un fichier HTML au-delà de **2 Mo** décompressés (une page à 1,36 Mo a déjà été vue) et le budget d'exploration se dépense en octets et en temps de réponse (682 ms moyens, 3,51 Go en 90 jours).

### 1.1 Comment la mesure a été faite (et ses limites)

- La politique réseau de la session de conception **refuse `axion-ia.com`** (403 du proxy) et le stockage des artefacts CI : ni `curl` sur la prod, ni lecture des rapports Lighthouse post-déploiement n'ont été possibles. On ne l'a pas contourné.
- Mesure faite sur un **rendu local du même commit** (`d39de871`, `main` du 2026-12-07) : `next build --webpack --experimental-build-mode compile` avec les stubs de build (ADR 0026), puis `next start` et `curl` de chaque URL. Le HTML est analysé par un script qui sépare `<style>`, balises `self.__next_f.push` (flux RSC), JSON-LD, DOM et texte, et classe les lignes du flux RSC (lignes `T` de CSS, de JSON-LD, messages i18n, arbre).
- **Validation contre la prod** : l'accueil local pèse **967 700 octets, dont 293 Ko de `<style>` et 515 Ko de flux RSC** ; le rapport H mesurait en prod **964 Ko / 290 Ko / 512 Ko**. Écart < 1 % : la composition locale est représentative.
- **Limites** : les contenus issus de la base (articles de blog, fiches `connaissances`, avis, actualités) sont vides avec le stub ; les articles n'ont donc **pas** pu être mesurés (le lot L0 les mesure en prod). Le payload RSC de **navigation** (`?_rsc=`) n'a pas été mesuré en local (le proxy le redirige) ; d'après la doc Next, la navigation vers une page prérendue charge le CSS par `<link>` et ne porte donc pas la copie du CSS.
- Octets = mesure déterministe, une passe suffit (AGENTS.md). Aucun chiffre de **temps** n'est tiré de cette session.

### 1.2 Mesures « avant » (Ko décompressés, 1 Ko = 1 000 octets)

Les 15 pages stratégiques de `_AUDIT/AUDIT-WEB-VITALS-2026-BUDGETS.md`, plus `/appel` et un échantillon villes / FAQ / listes. « RSC » = total des balises `self.__next_f.push` ; « dont CSS » et « dont JSON-LD » = lignes `T` du flux qui recopient la feuille et les données structurées.

| Page                    | URL demandée (→ finale)                              |  HTML | gzip | `<style>` | RSC | dont CSS | dont JSON-LD | JSON-LD HTML (blocs) | DOM | Texte | Liens |
| ----------------------- | ---------------------------------------------------- | ----: | ---: | --------: | --: | -------: | -----------: | -------------------: | --: | ----: | ----: |
| Accueil                 | `/fr`                                                |   968 |  151 |       293 | 515 |      296 |           26 |               25 (5) | 131 |    13 |   128 |
| Interventions           | `/fr/interventions` (→ `/fr/formations`)             | 1 107 |  165 |       287 | 590 |      291 |           27 |              30 (12) | 195 |    17 |   118 |
| Essentielle             | `/fr/interventions/essentielle` (→ `/fr/formations`) | 1 107 |  165 |       287 | 590 |      291 |           27 |              30 (12) | 195 |    17 |   118 |
| Audit                   | `/fr/audit`                                          | 1 174 |  167 |       287 | 619 |      291 |           17 |               19 (9) | 245 |    20 |   112 |
| Audit flash             | `/fr/audit/flash` (→ `/fr/journee-ia`)               |   929 |  141 |       294 | 498 |      298 |           15 |               15 (5) | 118 |    15 |    89 |
| Implementation          | `/fr/implementation`                                 | 1 168 |  169 |       287 | 638 |      291 |           17 |              18 (10) | 221 |    27 |   110 |
| Cas concrets            | `/fr/cas-concrets` (→ `/fr/methodologie`)            |   849 |  129 |       287 | 457 |      291 |           12 |               12 (6) |  88 |     9 |    70 |
| Méthodologie            | `/fr/methodologie`                                   |   849 |  129 |       287 | 457 |      291 |           12 |               12 (6) |  88 |     9 |    70 |
| Comparaisons            | `/fr/comparaisons`                                   |   775 |  119 |       287 | 419 |      291 |            6 |                6 (3) |  59 |     5 |    72 |
| Stack IA                | `/fr/stack-ia`                                       | 1 004 |  145 |       287 | 549 |      291 |           11 |               11 (5) | 153 |    18 |    92 |
| Implantations           | `/fr/implantations`                                  |   836 |  121 |       287 | 449 |      291 |           10 |               10 (2) |  86 |     5 |   112 |
| Région                  | `/fr/implantations/ile-de-france`                    | 1 027 |  137 |       287 | 582 |      291 |           14 |                9 (3) | 144 |    11 |   459 |
| Ville                   | `/fr/implantations/ile-de-france/paris`              |   820 |  128 |       287 | 444 |      291 |           12 |               11 (3) |  73 |    13 |    91 |
| Réserver                | `/fr/reserver` (→ `/fr/appel`)                       |   745 |  114 |       287 | 401 |      291 |            8 |                7 (3) |  45 |     3 |    68 |
| Contact                 | `/fr/contact`                                        |   781 |  119 |       287 | 407 |      291 |            7 |                7 (4) |  76 |     5 |    75 |
| Appel                   | `/fr/appel`                                          |   745 |  114 |       287 | 401 |      291 |            8 |                7 (3) |  45 |     3 |    68 |
| Ville                   | `/fr/implantations/auvergne-rhone-alpes/lyon`        |   826 |  129 |       287 | 448 |      291 |           12 |               12 (3) |  75 |    14 |    99 |
| Ville                   | `/fr/implantations/ile-de-france/acheres`            |   771 |  119 |       287 | 417 |      291 |           11 |               10 (3) |  53 |     7 |    72 |
| Ville                   | `/fr/implantations/ile-de-france/alfortville`        |   772 |  119 |       287 | 417 |      291 |           11 |               10 (3) |  54 |     7 |    72 |
| FAQ (hub)               | `/fr/faq`                                            | 1 032 |  176 |       287 | 512 |      291 |           66 |               68 (6) | 161 |    21 |   174 |
| FAQ (fiche)             | `/fr/faq/agent-ia-definition`                        |   845 |  128 |       287 | 454 |      291 |            9 |                9 (4) |  91 |     8 |    94 |
| FAQ (fiche)             | `/fr/faq/accompagnement-post-implementation`         |   842 |  127 |       287 | 452 |      291 |            9 |                9 (4) |  90 |     8 |    94 |
| Blog (liste, base vide) | `/fr/blog`                                           |   746 |  115 |       287 | 403 |      291 |            6 |                6 (2) |  46 |     4 |    74 |

Constat annexe : 5 des 15 « pages stratégiques » du fichier de budgets **redirigent** (`/interventions`, `/interventions/essentielle`, `/audit/flash`, `/cas-concrets`, `/reserver`). La liste est à rafraîchir (lot L0).

### 1.3 Causes, par ordre de poids

1. **Le CSS global est servi deux fois sur chaque page : 578 à 592 Ko, soit 49 à 78 % du HTML.** `experimental.inlineCss: true` (`next.config.ts`, posé le 2026-05-14 pour supprimer une ressource bloquante) injecte la feuille globale (285 Ko minifiés) dans un `<style>` **et** la recopie dans le flux RSC (ligne `T` de 291 Ko). C'est une limite écrite de la fonction : « _Styles are duplicated during initial page load — once within `<style>` tags for SSR and once in the RSC payload_ » (doc Next, `inlineCss.md`). Le commentaire de `next.config.ts` estimait « ~5-10 KB de CSS inline par route » : la réalité est **cinquante fois plus**. Plancher : une page quasi vide (`/fr/appel`, 3 Ko de texte) pèse **745 Ko**. En compressé, les deux copies valent ~85 Ko sur 114 Ko (gzip : la fenêtre de 32 Ko ne déduplique pas deux blocs distants de 300 Ko).
2. **La feuille globale contient le CSS des écrans authentifiés.** Tailwind lit tout `src/` : console d'administration, espaces apporteur et formateur, questionnaire. Recompilée en excluant `src/app/[locale]/(admin)`, `src/app/{apporteur,formateur,questionnaire}`, `src/features/admin-*`, `src/components/{admin,espace-formateur}`, la feuille passe de **291 042 à 231 268 octets (−60 Ko, −21 %)** ; ×2 tant que `inlineCss` est actif. (Exclure tout `src/features` donnerait 229 661 octets, mais des pages publiques en importent : ce n'est pas faisable.)
3. **Les longues listes de liens sont des composants clients sérialisés.** Chaque `Link` de `@/i18n/navigation` porte dans le flux RSC `ref`, `locale`, `localeCookie`, `prefetch`, `className`… : **318 à 407 octets de props par lien**, en plus de la balise `<a>` du DOM. Page région Île-de-France : **455 liens, 145 Ko de props** (14 % de la page). Ces `Link` déclenchent aussi des préchargements `?_rsc=` que Googlebot rejoue (rapport H : 55 % des passages).
4. **Les données structurées sont, elles aussi, en double** (HTML + ligne `T` du flux) : 2 × 25 Ko sur l'accueil (dont 15 Ko d'`ImageObject`), **2 × 66 Ko sur `/fr/faq`** (`FAQPage` de 60 Ko), et sur **toutes** les pages le graphe du layout `Organization` + `WebSite` + `SiteNavigationElement` (2 × 4,2 Ko).
5. **Messages i18n envoyés au client sur toutes les pages : 6,2 Ko**, dont `podcast` (2,6 Ko) et `chatbot` (1,1 Ko) qui ne servent qu'au formulaire podcast et au widget de discussion (éteint en prod).
6. En-tête + pied : 33 Ko de DOM et ~8 Ko de flux par page ; `className` Tailwind : 28 à 88 Ko de flux par page. Poids réel mais diffus : **hors périmètre H7** (gain faible par PR, risque visuel élevé).

## 2. Décision

Alléger le HTML par **six petites PR indépendantes**, chacune mesurée avant/après en octets sur les mêmes URL, et gardée par un test. Ordre : d'abord la garde (L0), puis les lots sans risque de temps (L2 à L5), enfin le lot à risque de temps (L1), seul, mesuré sur plusieurs déploiements.

| Lot    | Changement                                                                                                                                                                | Gain attendu (HTML décompressé)                                                           | Risque Web Vitals                                                                                                                                      |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **L0** | Garde « Poids du HTML » en Gate B (cliquet par page = mesure + 2 %, plafond absolu 1,5 Mo) + mesure prod (articles, `?_rsc=`) + liste des 15 pages rafraîchie             | 0 (instrument)                                                                            | nul                                                                                                                                                    |
| **L2** | Sortir de la feuille publique le CSS de la console, des espaces apporteur/formateur et du questionnaire (feuilles propres à leurs layouts)                                | **−120 Ko par page** tant qu'`inlineCss` est actif ; −60 Ko de feuille externe sinon      | nul à favorable (moins de CSS à analyser)                                                                                                              |
| **L3** | Liens des longues listes (région, hub implantations, hub FAQ, communes proches) en `<a href>` serveur, `prefetch` absent                                                  | **−60 à −90 Ko** sur les 13 pages régions ; −10 à −30 Ko sur les hubs ; moins de `?_rsc=` | nul (liens hors du pli ; navigation pleine page sur ces listes)                                                                                        |
| **L4** | Graphe JSON-LD du layout réduit à des références `@id` hors accueil et `/a-propos` ; `ImageObject` de l'accueil et `FAQPage` du hub FAQ ramenés à l'utile (validation R3) | **−7 Ko** par page ; −20 à −30 Ko accueil ; jusqu'à −100 Ko `/fr/faq`                     | nul                                                                                                                                                    |
| **L5** | `podcast` et `chatbot` retirés des messages globaux, fournis là où ils servent                                                                                            | **−3,7 Ko** par page                                                                      | nul                                                                                                                                                    |
| **L1** | `experimental.inlineCss: false` : la feuille repasse en `<link>` (mise en cache, servie une fois par Cloudflare et par le cache de rendu de Google)                       | **−578 à −592 Ko par page** (−60 à −78 %)                                                 | **à mesurer** : une ressource bloquante revient (FCP/LCP), mais 290 Ko de texte quittent le flux RSC hydraté (TBT) et ~43 Ko gzip quittent chaque HTML |

**Projection si les six lots passent** (avant → après, Ko) : accueil 968 → ~340 ; ville Paris 820 → ~230 ; région IDF 1 027 → ~360 ; hub FAQ 1 032 → ~350 ; `/fr/appel` 745 → ~155. Sans L1 (si L1 est refusé) : accueil ~815, ville ~690, région ~820.

### 2.1 Pourquoi L1 n'est pas tranché d'avance

`inlineCss` a été posé pour gagner « ~50-150 ms p75 » de FCP/LCP en supprimant une requête bloquante. Mais ce gain a été estimé pour 5-10 Ko de CSS ; il en coûte aujourd'hui **~85 Ko gzip par HTML** (une copie à l'en-tête, une à la fin du flux, qui concurrence l'image LCP et le JavaScript) et **290 Ko de texte que React traite à l'hydratation** — sur un TBT mobile mesuré à 700-860 ms (cliquet post-déploiement à 950 ms, cible 150 ms). Le signe net sur LCP et TBT n'est donc **pas connu** : on le mesure, on ne le suppose pas. L1 passe en dernier, seul dans son créneau de déploiement, avec le protocole du § 4.

## 3. Ce qui ne change pas

- Aucun bucket `size-limit` (First Load JS) ne bouge : aucun lot n'ajoute de JavaScript client. L3 et L5 en retirent marginalement du flux, pas des chunks.
- Le JSON-LD reste **dans le HTML servi** (verrou `tests/unit/seo/jsonld-dans-le-html-servi.spec.ts`) : L4 le réduit, ne le diffère pas.
- `affiliation` → `#organization` (ADR 0080) continue de résoudre : L4 garde l'`@id` `https://axion-ia.com/#organization`.
- Contrat de build `stub.invalid` (ADR 0026) inchangé.

## 4. Mesures de contrôle et critères d'arrêt

- **Octets** (L0 à L5) : une passe du script de L0 sur le build de la PR, comparée à `main`. Le cliquet de Gate B est abaissé **dans la PR qui fait le gain** (seuil aligné d'abord, blocage ensuite).
- **Temps** (L1 seulement, et L2 par prudence) : lecture du `lhci` post-déploiement **desktop (2 passes) et mobile (3 passes, médiane)** sur les **deux** déploiements qui précèdent et les **deux** qui suivent ; RUM `/api/vitals` p75 sur 7 jours avant / 7 jours après.
- **Retour arrière immédiat de L1** si l'un de ces signaux se produit : une assertion `error` nouvelle du `lhci` post-déploiement sur deux déploiements consécutifs ; LCP RUM p75 > 1 800 ms ou en hausse de plus de 10 % ; CLS RUM p75 > 0 ; INP RUM p75 > 100 ms (150 ms sur `/appel`) alors qu'il ne l'était pas ; **TBT** : médiane mobile post-déploiement (`lighthouserc.postdeploy.mobile.json`, 3 runs) au-dessus du cliquet actuel de 950 ms, ou en hausse de plus de 10 % sur la ligne de base de deux déploiements avant L1.

## 5. Risques

| Risque                                                                                   | Lot | Parade                                                                                                                                                                                                                                                  |
| ---------------------------------------------------------------------------------------- | --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Régression FCP/LCP par la feuille bloquante revenue                                      | L1  | Protocole § 4 ; L2 d'abord (feuille plus petite) ; retour arrière d'une ligne                                                                                                                                                                           |
| Flash de page non stylée ou CLS                                                          | L1  | La feuille `<link>` est dans le `<head>` et bloque le rendu : pas de FOUC. Garde E2E existante (CLS) + `lhci`                                                                                                                                           |
| Classe Tailwind manquante sur une page publique qui rend un composant d'un dossier exclu | L2  | Lister les imports croisés (`src/features/**` importés par `src/app/[locale]/**` public) avant exclusion ; garde : recompilation de la feuille publique et comparaison des classes utilisées par les pages publiques ; captures Playwright des 15 pages |
| Doublon de base CSS sur la console (feuille admin autonome)                              | L2  | Hors budget public (ADR 0049) ; mesuré, accepté                                                                                                                                                                                                         |
| Perte de la navigation client sur les listes en `<a>`                                    | L3  | Limité aux listes longues sous le pli ; l'en-tête, le pied et les appels à l'action gardent `Link`                                                                                                                                                      |
| Perte d'un résultat enrichi par réduction du JSON-LD                                     | L4  | Revue R3 (données structurées) ; test des résultats enrichis sur 5 URL avant/après ; aucun type retiré d'une page qui y a droit                                                                                                                         |
| Formulaire podcast ou widget sans traductions                                            | L5  | Test de rendu du composant sous son fournisseur local ; E2E existant du formulaire                                                                                                                                                                      |
| Le garde de poids rougit des PR sans rapport                                             | L0  | Cliquet par page aligné sur la mesure + 2 % ; message qui dit quelle page, quel poste a grossi                                                                                                                                                          |

## 6. Retour arrière

Chaque lot est une PR autonome qui se défait par `git revert` puis le créneau de mise en ligne suivant (12 h / 17 h / 22 h, ou `gh workflow run` sur demande de Will). L1 se défait en remettant `inlineCss: true` (une ligne) ; le cliquet de Gate B relevé dans la même PR de retour. Aucun lot ne touche la base, le worker ou un contrat app↔worker : la fenêtre app/worker ne s'applique pas.

## 7. Conséquences

- Le commentaire de `next.config.ts` sur `inlineCss` (« ~5-10 KB ») est corrigé dans L1, quelle que soit l'issue.
- Le poids HTML devient une gate bloquante (L0), comme le poids du bundle.
- La liste des 15 pages stratégiques de `_AUDIT/AUDIT-WEB-VITALS-2026-BUDGETS.md` est rafraîchie (L0) : 5 entrées redirigent.

## 8. Conclusion du lot L1 (H7b), 2026-12-24 : `inlineCss` reste à `true`

**Le CSS reste dans la page.** L1 n'est pas retenu ; H7b est clos. Aucun code n'a changé.

- **Mesure** : deux builds de production du même commit (`11741e89f`), seule différence `experimental.inlineCss`, en local, sur six pages (accueil, formation, article, ville, `/appel`, cas concret).
- **Poids** : sans CSS dans la page, le HTML compressé perd 50 à 65 Ko, soit 39 à 57 % ; le navigateur demande en échange 2 à 4 feuilles externes par page (35 à 51 Ko compressés).
- **Affichage à la première visite** : pas de gain net. En Lighthouse mobile simulé, un gain de premier affichage (75 ms, formation), deux pertes (`/appel` 100 ms, cas concret 78 ms), le reste sous la dispersion. Sur un réseau bridé qui respecte les priorités, le premier affichage recule de 120 à 350 ms sur les six pages.
- **Page suivante de la même visite** : égale ou un peu plus rapide sur ce même réseau bridé ; mais une feuille pas encore en cache coûte un aller-retour (premier affichage plus tardif de 516 à 572 ms sur deux enchaînements, latence simulée de 562 ms).
- **Limites** : aucune mesure en ligne (Cloudflare, HTTP/3, Early Hints), INP non mesurable en laboratoire, effet sur l'exploration par les moteurs non mesuré.

**Rouvrir** seulement par un essai mesuré en ligne, seul dans sa mise en ligne, avec les critères d'arrêt du § 4 et l'accord de Will. Piste non mesurée, sans aller-retour ajouté : alléger la feuille elle-même.
