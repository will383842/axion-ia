# Relevé charte des pages 2027 allumées

Relevé du 26/12/2026 sur `origin/main`, commit `620b79e404eb260807e6a27156767530da527dfd`. Lecture seule : aucun fichier du site n’a été modifié.

## L’essentiel

- **123 clés allumées** sur 133 dans `src/lib/refonte/pages.ts`. 107 ont été affichées et mesurées, 16 seulement lues dans le code (liste plus bas).
- **Il reste du bleu visible** à trois endroits : les liens de glossaire des pages « Sites web par sujet », la pastille « Audit IA » cochée des formulaires de demande d’intervention et de devis, et l’ombre du bouton de la candidature d’apporteur. Les trois sont sûrs à corriger.
- **Les h2 n’ont pas la même taille d’une page à l’autre** : 72 px sur 30 pages, 56 px sur 55 (ordinateur, 1 440 px). La charte (§ 7) demande 72 px ; le socle déclare 56 px (`public/refonte/socle-2027.css:27`). C’est la décision la plus importante de ce relevé.
- **366 lignes de texte** contiennent un tiret long ou un émoji, surtout la FAQ, les formations et les pages légales.
- **Aucune page mesurée n’a plus d’un h1.**

## Total par famille

Chaque constat est compté une fois, même si plusieurs pages l’affichent.

| Famille | Total | Sûr à corriger | À décider | Unité |
| --- | ---: | ---: | ---: | --- |
| Bleu, gris ou code couleur hors charte | 14 | 9 | 5 | constats |
| Tirets longs et émojis | 366 | 138 | 228 | lignes de code (dont 2 avec émoji) |
| Plus d’un h1 | 0 | 0 | 0 | pages |
| Cibles tactiles sous 44 px au téléphone | 10 | 10 | 0 | constats |
| Cibles sous 44 px à l’ordinateur seulement | 4 | 0 | 4 | constats |
| Taille de h2 différente de la charte | 66 | 0 | 66 | pages (plus 4 pages qui mêlent 72 et 56 px) |
| En-tête ou pied différent du socle | 11 | 0 | 9 | constats (dont 2 déjà décidés) |

## Comment lire ce relevé

- **Sûr** : affichage pur, sans effet sur le sens, le droit ou un autre écran. **À décider** : choix de style, texte légal ou contractuel, dérogation déjà prise, ou composant partagé avec un écran hors relevé.
- **Mesure** : 389 adresses affichées dans un navigateur à 390 px puis 1 440 px, à partir d’une copie locale du commit, volets repliés puis ouverts. 20 d’entre elles répondent 404 faute de base (ou par construction) et comptent pour la clé `erreur`. Le site en ligne n’était pas joignable depuis cette session (accès réseau refusé).
- **Sans base de données** : les pages qui en dépendent s’affichent vides (listes d’articles, d’avis, d’offres) ou répondent 404. Leurs contenus venus de la base (articles de blog, avis, offres, actualités) ne sont pas relevés.
- **Non mesurées, lues dans le code seulement** : `blog-article`, `actualite`, `avis-fiche`, `avis-facette`, `avis-donner`, `avis-collaborateur`, `galerie-fiche`, `guide`, `espace-formateur`, `verifier-attestation`, `questionnaire-client`, `appel-annuler`, `appel-reporter`, `presse-communique`, `carriere-offre`, `carriere-postuler`. Pour elles, les cibles tactiles et la taille des h2 restent à mesurer ; « 0 » n’y vaut pas un feu vert.
- **Liens dans une phrase** : non comptés comme cibles tactiles (exception habituelle des règles d’accessibilité ; la charte ne la mentionne pas).
- **Tirets « rendu » ou « code »** : « rendu » = vu à l’écran ; « code » = texte affiché dans un état non atteint (message d’erreur, étape suivante, page à jeton, fiche non ouverte). Les noms de données structurées et les titres d’onglet ne sont pas comptés.
- La charte interdit les émojis comme visuels (§ 11). Elle **ne dit rien des tirets longs** : la règle n’existe que dans `tests/unit/refonte/tirets-longs-emojis-contenus.spec.ts`.

## Fichiers protégés par AGENTS.md

AGENTS.md ne contient pas de liste intitulée « fichiers protégés ». Voici ce qu’il encadre, et ce que cela change pour les corrections.

| Fichier | Règle d’AGENTS.md | Touché par une correction ? |
| --- | --- | --- |
| `docs/charte/CHARTE-AXION-IA-COM.md` | source unique ; un changement de style s’y fait d’abord, sur décision de Will | oui, si l’échelle des h2, le bleu Systeme.io ou les tirets changent de règle |
| `src/app/globals.css`, jetons `--color-pep-*`, `--color-role-*`, `--color-chart-*` | viennent de la charte | non : tous les jetons nécessaires existent déjà |
| `src/lib/prisma.ts`, `src/lib/redis.ts`, `src/env.ts`, `src/server/exporters/knowledge-rss.ts`, `src/server/exporters/knowledge-sitemap.ts`, `Dockerfile`, `.github/workflows/deploy-coolify.yml` | contrat `stub.invalid`, ne pas toucher sans propager | non |
| Bloc d’en-tête d’`AGENTS.md` | réécrit par `next dev`, ne pas retirer | non |
| Tout texte visible | lire d’abord le Guide de conviction v2 | oui, pour les tirets longs et les émojis |

Hors AGENTS.md, une précaution : `src/content/legal.ts` porte les CGV, dont l’empreinte est scellée à la signature des devis (`src/content/cgv-empreinte.ts`). Y changer un seul tiret change cette empreinte.

## Tableau par page

« h2 » : taille la plus fréquente, téléphone puis ordinateur, suivie des autres tailles présentes à l’ordinateur. « NM » : non mesuré.

| Clé | Adresses mesurées | Couleurs | Tirets, émojis (lignes) | h1 | Cibles < 44 px | h2 (px) | En-tête, pied | Classement |
| --- | ---: | --- | ---: | --- | --- | --- | --- | --- |
| `accueil` | 1 | 0 | 0 | 1 | 0 | 31,6 / 72 (aussi 48) | socle | rien à signaler |
| `journee-ia` | 1 | 0 | 0 | 1 | 1 constat | 31,6 / 72 | différent | Sûr |
| `appel` | 2 | 1 constat | 3 | 1 | 0 | 24 / 30 (aussi 28, 18) | socle | Sûr + À décider |
| `audit` | 1 | 0 | 0 | 1 | 0 | 31,6 / 72 | socle | rien à signaler |
| `audit-niveau` | 2 | 0 | 0 | 1 | 0 | 31,6 / 72 (aussi 56) | socle | À décider |
| `audit-demande` | 1 | 0 | 0 | 1 | 0 | 31,6 / 72 (aussi 30,4) | socle | rien à signaler |
| `prix-audit-ia` | 1 | 0 | 0 | 1 | 0 | 31,6 / 72 | socle | rien à signaler |
| `formations` | 1 | 0 | 0 | 1 | 0 | 31,6 / 72 | socle | rien à signaler |
| `formation-fiche` | 22 | 0 | 162 | 1 | 0 | 31,6 / 72 (aussi 56) | socle | À décider |
| `coaching` | 1 | 0 | 0 | 1 | 0 | 31,6 / 72 (aussi 56) | socle | À décider |
| `mise-en-place` | 1 | 0 | 0 | 1 | 0 | 31,6 / 72 (aussi 48, 16) | socle | rien à signaler |
| `mise-en-place-fonction` | 1 | 0 | 0 | 1 | 0 | 29,6 / 56 | socle | À décider |
| `mise-en-place-brique` | 9 | 0 | 0 | 1 | 0 | 29,6 / 56 | socle | À décider |
| `mise-en-place-index` | 2 | 0 | 0 | 1 | 0 | 29,6 / 56 | socle | À décider |
| `sites-web` | 1 | 0 | 0 | 1 | 0 | 31,6 / 72 | socle | rien à signaler |
| `sites-web-gabarit` | 3 | 1 constat | 0 | 1 | 2 constats | 31,6 / 72 (aussi 20) | socle | Sûr |
| `formations-metiers` | 1 | 0 | 0 | 1 | 0 | 31,6 / 72 (aussi 56) | socle | À décider |
| `formations-secteurs` | 1 | 0 | 0 | 1 | 1 constat | 31,6 / 72 | socle | Sûr |
| `interventions` | 4 | 0 | 2 | 1 | 0 | 29,6 / 56 | socle | Sûr + À décider |
| `interventions-demande` | 1 | 1 constat | 0 | 1 | 0 | 29,6 / 56 | socle | Sûr + À décider |
| `tarifs` | 1 | 0 | 0 | 1 | 0 | 31,6 / 72 | différent | déjà décidé |
| `a-propos` | 1 | 0 | 0 | 1 | 0 | 29,6 / 56 | socle | À décider |
| `faq` | 1 | 0 | 0 | 1 | 0 | 31,6 / 72 | socle | rien à signaler |
| `faq-thematique` | 9 | 0 | 9 | 1 | 0 | 31,6 / 72 (aussi 16) | socle | Sûr |
| `faq-fiche` | 86 | 0 | 89 | 1 | 0 | 31,6 / 72 (aussi 22) | socle | Sûr |
| `ai-act` | 1 | 0 | 0 | 1 | 0 | 31,6 / 72 | socle | rien à signaler |
| `guide-ia` | 1 | 0 | 0 | 1 | 0 | 31,6 / 72 | socle | rien à signaler |
| `simulateur` | 1 | 1 constat | 6 | 1 | 0 | 31,6 / 72 | socle | Sûr |
| `simulateur-tunnel` | 1 | 0 | 6 | 1 | 0 | aucun h2 visible | différent | Sûr + À décider |
| `secteurs` | 1 | 0 | 0 | 1 | 0 | 31,6 / 72 | socle | rien à signaler |
| `secteur` | 10 | 0 | 0 | 1 | 0 | 31,6 / 72 (aussi 40) | socle | rien à signaler |
| `blog` | 1 | 0 | 0 | 1 | 0 | 31,6 / 72 | socle | rien à signaler |
| `blog-rubrique` | 6 | 0 | 0 | 1 | 1 constat | 29,6 / 56 (aussi 24, 72) | socle | Sûr + À décider |
| `blog-facette` | 2 | 0 | 0 | 1 | 0 | 31,6 / 72 | socle | rien à signaler |
| `blog-article` | 0 (code) | 4 constats | 0 | NM | NM | NM | socle (code) | Sûr + À décider |
| `glossaire` | 1 | 0 | 0 | 1 | 0 | 31,6 / 72 | socle | rien à signaler |
| `glossaire-fiche` | 11 | 0 | 0 | 1 | 0 | 31,6 / 72 (aussi 22, 21,8) | socle | rien à signaler |
| `ressources` | 1 | 0 | 0 | 1 | 0 | 31,6 / 72 | socle | rien à signaler |
| `barometre` | 1 | 0 | 0 | 1 | 0 | 29,6 / 56 | socle | À décider |
| `contact` | 1 | 0 | 0 | 1 | 0 | 29,6 / 56 | socle | À décider |
| `confirmation` | 1 | 0 | 0 | 1 | 0 | 29,6 / 56 | socle | À décider |
| `recherche` | 1 | 0 | 0 | 1 | 0 | 29,6 / 56 | socle | À décider |
| `methodologie` | 1 | 1 constat | 0 | 1 | 0 | 29,6 / 56 | socle | Sûr + À décider |
| `transparence` | 1 | 1 constat | 0 | 1 | 0 | 29,6 / 56 (aussi 24) | socle | Sûr + À décider |
| `presse` | 2 | 0 | 0 | 1 | 0 | 29,6 / 56 | socle | À décider |
| `comparatifs` | 1 | 0 | 0 | 1 | 0 | 29,6 / 56 | socle | À décider |
| `comparatif-fiche` | 3 | 0 | 0 | 1 | 0 | 29,6 / 56 | socle | À décider |
| `observatoire` | 1 | 0 | 0 | 1 | 0 | 29,6 / 56 | socle | À décider |
| `implantations` | 1 | 0 | 0 | 1 | 0 | 31,6 / 64 (aussi 72, 56) | socle | À décider |
| `legal` | 7 | 0 | 31 | 1 | 0 | 19,1 / 26 (aussi 56) | socle | À décider |
| `aide` | 7 | 0 | 0 | 1 | 0 | 29,6 / 56 (aussi 36) | socle | À décider |
| `aide-article` | 6 | 0 | 2 | 1 | 0 | 29,6 / 56 (aussi 36) | socle | Sûr + À décider |
| `plan-du-site` | 1 | 0 | 0 | 1 | 0 | 29,6 / 56 (aussi 36) | socle | À décider |
| `erreur` | 20 | 0 | 0 | 1 | 0 | 28 / 48 (aussi 19, 16) | socle | À décider |
| `actualites` | 1 | 0 | 0 | 1 | 0 | 29,6 / 56 | socle | À décider |
| `actualite` | 0 (code) | 0 | 0 | NM | NM | NM | socle (code) | à mesurer |
| `connaissances` | 1 | 0 | 0 | 1 | 0 | 29,6 / 56 | socle | À décider |
| `landing-apporteurs` | 2 | 0 | 0 | 1 | 0 | 29,6 / 56 | socle | À décider |
| `cas-usage-hub` | 1 | 0 | 0 | 1 | 0 | 31,6 / 72 | socle | rien à signaler |
| `cas-usage` | 3 | 0 | 0 | 1 | 0 | 31,6 / 72 (aussi 40) | socle | rien à signaler |
| `cas-concrets` | 68 | 0 | 0 | 1 | 0 | 29,6 / 56 (aussi 41,6, 40, 48) | socle | À décider |
| `avis` | 1 | 0 | 0 | 1 | 0 | 29,6 / 56 (aussi 29,6) | socle | À décider |
| `avis-fiche` | 0 (code) | 0 | 0 | NM | NM | NM | socle (code) | à mesurer |
| `avis-facette` | 0 (code) | 0 | 0 | NM | NM | NM | socle (code) | à mesurer |
| `avis-charte` | 1 | 0 | 0 | 1 | 0 | 29,6 / 56 | socle | À décider |
| `avis-deposer` | 1 | 0 | 3 | 1 | 0 | 29,6 / 56 | socle | Sûr + À décider |
| `avis-donner` | 0 (code) | 0 | 0 | NM | NM | NM | socle (code) | à mesurer |
| `avis-collaborateur` | 0 (code) | 0 | 0 | NM | NM | NM | socle (code) | à mesurer |
| `galerie` | 1 | 0 | 0 | 1 | 0 | 29,6 / 56 | socle | À décider |
| `galerie-fiche` | 0 (code) | 0 | 0 | NM | NM | NM | socle (code) | à mesurer |
| `guides` | 1 | 0 | 0 | 1 | 0 | 29,6 / 56 | socle | À décider |
| `guide` | 0 (code) | 0 | 0 | NM | NM | NM | socle (code) | à mesurer |
| `stack-ia` | 1 | 1 constat | 0 | 1 | 0 | 29,6 / 56 | socle | À décider |
| `stack-ia-outil` | 11 | 0 | 9 | 1 | 0 | 29,6 / 56 | socle | Sûr + À décider |
| `cartographie` | 1 | 0 | 0 | 1 | 0 | 29,6 / 56 | socle | À décider |
| `charte-editoriale` | 1 | 1 constat | 0 | 1 | 0 | 28 / 49,3 (aussi 48) | socle | Sûr + À décider |
| `corrections` | 1 | 1 constat | 0 | 1 | 0 | 28 / 49,3 (aussi 48) | socle | Sûr + À décider |
| `accessibilite` | 1 | 0 | 3 | 1 | 0 | 19,1 / 26 | socle | À décider |
| `sous-processeurs` | 1 | 0 | 29 | 1 | 0 | 20 / 24 (aussi 56) | socle | À décider |
| `retrouvez` | 1 | 0 | 0 | 1 | 0 | 29,6 / 56 | socle | À décider |
| `landing-annonce` | 2 | 0 | 0 | 1 | 0 | 29,6 / 56 | différent | À décider |
| `landing-qr` | 1 | 1 constat | 0 | 1 | 0 | aucun h2 visible | différent | À décider |
| `porte-formateur` | 4 | 0 | 0 | 1 | 0 | aucun h2 visible | socle | rien à signaler |
| `espace-formateur` | 0 (code) | 1 constat | 11 | NM | NM | NM | différent | Sûr + À décider |
| `porte-apporteur` | 1 | 0 | 0 | 1 | 0 | aucun h2 visible | différent | À décider |
| `diagnostic` | 1 | 0 | 0 | 1 | 0 | 29,6 / 56 | socle | À décider |
| `demande-devis` | 2 | 1 constat | 0 | 1 | 0 | 29,6 / 56 | socle | Sûr + À décider |
| `podcast` | 1 | 0 | 0 | 1 | 0 | 29,6 / 56 (aussi 24) | socle | À décider |
| `memo-isere` | 1 | 0 | 0 | 1 | 0 | 29,6 / 56 | socle | À décider |
| `visibilite-entreprise` | 1 | 0 | 0 | 1 | 0 | 29,6 / 56 | socle | À décider |
| `confirmation-newsletter` | 1 | 0 | 0 | 1 | 0 | 29,6 / 56 | socle | À décider |
| `questionnaire-barometre` | 1 | 0 | 0 | 1 | 0 | 20 / 20 (aussi 56, 36) | socle | À décider |
| `espace-ressources` | 3 | 1 constat | 0 | 1 | 1 constat | aucun h2 visible | différent | Sûr + À décider |
| `verifier-attestation` | 0 (code) | 0 | 0 | NM | NM | NM | différent | À décider |
| `questionnaire-client` | 0 (code) | 0 | 0 | NM | NM | NM | différent | À décider |
| `desabonnement` | 1 | 0 | 0 | 1 | 0 | aucun h2 visible | socle | rien à signaler |
| `mes-donnees` | 2 | 0 | 1 | 1 | 0 | 29,6 / 56 | socle | À décider |
| `vivier-opposition` | 1 | 0 | 2 | 1 | 0 | 20,7 / 28 | socle | À décider |
| `robot` | 1 | 0 | 0 | 1 | 0 | 29,6 / 56 | socle | À décider |
| `pour-tpe` | 1 | 0 | 0 | 1 | 0 | 29,6 / 56 | socle | À décider |
| `pour-pme` | 1 | 0 | 0 | 1 | 0 | 29,6 / 56 | socle | À décider |
| `pour-associations` | 1 | 0 | 0 | 1 | 0 | 29,6 / 56 | socle | À décider |
| `pour-administrations` | 1 | 0 | 0 | 1 | 0 | 29,6 / 56 | socle | À décider |
| `pour-federations` | 1 | 0 | 0 | 1 | 0 | 29,6 / 56 | socle | À décider |
| `appel-annuler` | 0 (code) | 0 | 1 | NM | NM | NM | socle (code) | Sûr |
| `appel-reporter` | 0 (code) | 0 | 1 | NM | NM | NM | socle (code) | Sûr |
| `presse-communique` | 0 (code) | 0 | 0 | NM | NM | NM | socle (code) | à mesurer |
| `preferences-cookies` | 1 | 0 | 0 | 1 | 0 | 29,6 / 56 | socle | À décider |
| `carrieres` | 1 | 0 | 0 | 1 | 0 | 29,6 / 56 | socle | À décider |
| `carriere-offre` | 0 (code) | 0 | 0 | NM | NM | NM | socle (code) | à mesurer |
| `carriere-postuler` | 0 (code) | 0 | 0 | NM | NM | NM | socle (code) | à mesurer |
| `candidature-spontanee` | 1 | 0 | 0 | 1 | 1 constat | aucun h2 visible | socle | Sûr |
| `carrieres-widget` | 1 | 0 | 0 | 1 | 0 | aucun h2 visible | différent | À décider |
| `carrieres-widget-builder` | 1 | 0 | 3 | 1 | 2 constats | 29,6 / 56 (aussi 20) | socle | Sûr + À décider |
| `completer-candidature` | 1 | 0 | 0 | 1 | 0 | aucun h2 visible | socle | rien à signaler |
| `candidature-supprimer` | 1 | 0 | 0 | 1 | 0 | aucun h2 visible | socle | rien à signaler |
| `apporteur-dossier` | 1 | 1 constat | 5 | 1 | 0 | 29,6 / 56 (aussi 30) | socle | Sûr + À décider |
| `apporteur-commissions` | 1 | 0 | 0 | 1 | 0 | aucun h2 visible | différent | À décider |
| `apporteur-video` | 1 | 0 | 2 | 1 | 0 | 29,6 / 56 (aussi 40, 16) | différent | Sûr + À décider |
| `apporteur-video-merci` | 1 | 0 | 1 | 1 | 0 | 24,6 / 40 | différent | Sûr + À décider |
| `livres` | 1 | 0 | 1 | 1 | 0 | 29,6 / 56 | socle | Sûr + À décider |
| `livre-fiche` | 1 | 0 | 3 | 1 | 1 constat | 29,6 / 56 (aussi 48, 24) | socle | Sûr + À décider |
| `departement` | 3 | 0 | 0 | 1 | 0 | 29,6 / 56 | socle | À décider |

## Détail : couleurs

| Pages | Fichier:ligne | Constat | Classement | Note |
| --- | --- | --- | --- | --- |
| `sites-web-gabarit` | `src/components/marketing/TermesGlossaireLies.tsx:40` | lien `text-primary`, bleu `#1a4dd9` mesuré à l’écran (le bloc est hors de `.p27`, la règle de rattrapage du socle ne l’atteint pas) | **Sûr** | 12 pages du gabarit appellent ce bloc ; 3 mesurées |
| `interventions-demande`, `demande-devis` | `src/components/forms/UnifiedContactForm.tsx:334` | pastille « Audit IA » cochée : texte et bord `#1a4dd9`, fond `#e8efff`, mesurés après un clic | **Sûr** | couleur choisie par `src/content/services-visual.ts:37` (`accent: "primary"`) |
| `apporteur-dossier` | `src/components/forms/commercial-application/ui.tsx:195` | ombre bleue `rgba(26,77,217,0.6)` sous le bouton principal, mesurée | **Sûr** | le fond, lui, passe bien en brique |
| `stack-ia` | `public/refonte/pages/galerie-guides-stack.css:217` | pastille violette `#7a2c96` (`--color-role-specialiste`) sur une carte d’outil | **À décider** | jeton de la charte, mais réservé aux rôles, avec forme et libellé (§ 5.3) |
| `blog-article` | `public/refonte/pages/partenaires.css:68, 69, 74, 80` | bleu ciel `#dbeffb` `#b5dcf3`, `#0f5c8a`, gris bleuté `#3f4a52` (encart Systeme.io) | **À décider** | dérogation de Will du 20/12 écrite en tête de feuille (ligne 2) ; contredit « aucun bleu » (§ 5) |
| `blog-article` | `public/refonte/pages/partenaires.css:26, 29` | `#8f1239` (framboise foncé) hors jetons | **À décider** | même dérogation du 20/12 |
| `blog-article` | `public/refonte/pages/blog-gabarit-chiffres.css:11, 69, 86` | `#f1ece1` hors charte : `--color-sable` n’existe pas, c’est donc la valeur de repli qui s’affiche | **Sûr** | jeton attendu : `--color-sand` |
| `blog-article` | `public/refonte/pages/blog-gabarit-cas.css:62 ; blog-gabarit-definition.css:36` | `--color-surface` n’existe pas, repli `#fff` | **Sûr** | jeton attendu : `--color-paper` |
| `methodologie`, `transparence`, `charte-editoriale`, `corrections` | `public/refonte/pages/methodo-transparence.css:412` | `--color-bg-sand` et `--color-ivoire` n’existent pas : le fond déclaré ne s’applique pas | **Sûr** | jeton attendu : `--color-sand` ou `--color-bg` |
| `espace-ressources` | `public/refonte/pages/espaces-connectes.css:105` | texte indicatif en `--color-gray-600` (`#6b6155`), gris absent du § 4 bis | **Sûr** | jeton attendu : `--color-fg-muted` |
| `simulateur` | `public/refonte/pages/simulateur.css:10 à 303 (35 codes) ; rgba() 44, 48, 164, 182` | codes hexadécimaux en dur, tous égaux à une couleur de la charte | **Sûr** | à remplacer par les jetons, rendu identique |
| `landing-qr` | `public/refonte/pages/landing-qr.css:7 à 14` | 8 codes en dur, égaux aux jetons du socle | **À décider** | page servie sans `globals.css` : elle redéclare ses jetons |
| `espace-formateur` | `src/components/portail/SignaturePad.tsx:77, 145, 175` | encre `#111111`, bord et texte `neutral` (gris froids) du cadre de signature | **À décider** | composant aussi utilisé par le portail et la console |
| `appel` | `src/app/[locale]/appel/_v2027/sprite-2027.ts:7` | 122 codes en dur dans les symboles SVG ; un seul hors charte et hors jetons : `#3b2c22` | **Sûr** | les autres sont des couleurs du socle |

Aucune classe `blue-`, `sky-`, `indigo-`, `gray-900` ou `slate-` dans les fichiers des pages allumées. Les autres `primary` trouvés (`src/components/ui/button.tsx:10, 15, 22, 24`, `checkbox.tsx:25, 26`, `StickyMobileCta.tsx:67`) s’affichent en brique ou ne sont pas utilisés avec cette variante. Dix autres codes hors charte des feuilles `blog-gabarit-*.css` sont des valeurs de repli dont le jeton existe : ils ne s’affichent jamais.

## Détail : tirets longs et émojis

| Fichier | Lignes | Nombre | Pages | Vu | Classement |
| --- | --- | ---: | --- | --- | --- |
| `src/content/formations/catalog-v2.ts` | 217, 221, 453, 455, 481, 639, 695, 759, 760, 764, 767, 839, 1044, 1046, 1048, 1372, 1375, 1376, 1379, 1653, 1669, 1670, 1672, 1675, 1679, 1716, 1909, 1968, 1972, 1973, 1976, 1981, 2199, 2209, 2247, 2255, 2263, 2267, 2268, 2269, 2272, 2273, 2277, 2501, 2553, 2561, 2565, 2569, 2570, 2571, 2573, 2574, 2579, 2815, 2825, 2862, 2870, 2878, 2886, 2891, 2896, 3209, 3216, 3253, 3257, 3269, 3273, 3274, 3283, 3514, 3570, 3583, 3585, 3586, 3589, 3592, 3790, 3864, 3865, 3870, 4168, 4172, 4184, 4192, 4198, 4199, 4200, 4201, 4202, 4206, 4458, 4505, 4513, 4521, 4522, 4523, 4525, 4526, 4527, 4528, 4531, 4757, 4761, 4797, 4801, 4805, 4809, 4821, 4822, 4825, 4826, 4831, 5052, 5062, 5112, 5116, 5122, 5123, 5125, 5126, 5130, 5351, 5391, 5403, 5415, 5420, 5422, 5423, 5426, 5429, 5621, 5626, 5672, 5680, 5688, 5692, 5693, 5694, 5696, 5698, 5702, 6046, 6054, 6090, 6102, 6110, 6114, 6119, 6121, 6124, 6338, 6378, 6390, 6398, 6402, 6406, 6409, 6412, 6416, 6627, 6637, 6671 | 162 | `formation-fiche` | rendu | **À décider** |
| `src/app/[locale]/faq/_v2027/contenu-faq-2027.ts` | 144, 378, 379, 428, 473, 474, 479, 609, 705, 800, 841, 842, 877, 938, 994, 1004, 1006, 1054, 1055, 1060, 1090, 1144, 1436, 1451, 1480, 1496, 1497, 1504, 1545, 1547, 1590, 1634, 1698, 1701, 1729, 1870, 1871, 1910, 1963, 1965, 1989, 2009, 2133, 2165, 2216, 2231, 2793, 2794, 2823, 2865, 2935, 3006, 3071, 3131, 3167, 3168, 3213, 3214, 3250, 3318, 3387, 3438, 3620, 3685, 3694, 3719, 3746, 3776, 3809, 3909, 3966, 3968, 4018, 4033, 4058, 4100, 4101, 4150, 4215, 4249, 4263, 4267, 4371, 4416, 4450, 4464, 4467, 4490, 4507 | 89 | `faq-thematique`, `faq-fiche` | 84 rendu, 5 code | **Sûr** |
| `src/content/legal.ts` | 112, 131, 267, 601, 648, 688, 700, 749, 779, 958, 969, 989, 993, 997, 1378, 1382, 1389, 1393, 1394, 1414, 1418, 1446, 1450, 1457, 1461, 1465, 1469, 1475 | 28 | `legal` | rendu | **À décider** |
| `src/content/subprocessors.ts` | 117, 168, 249, 265, 290, 325, 332, 376, 399, 526, 655, 734, 770, 796, 800, 822, 846, 890, 926, 943 | 20 | `sous-processeurs` | rendu | **À décider** |
| `src/content/stack-ia-details.ts` | 69, 137, 169, 187, 228, 239, 280, 375, 384 | 9 | `stack-ia-outil` | rendu | **Sûr** |
| `src/app/[locale]/sous-processeurs/page.tsx` | 83, 85, 99, 129, 135, 472, 529, 583, 589 | 9 | `sous-processeurs` | rendu | **À décider** |
| `src/app/[locale]/espace-formateur/_v2027/AFaire.tsx` | 233, 295, 296, 342 | 4 | `espace-formateur` | code | **Sûr** |
| `src/components/roi/v2/ReportView.tsx` | 161, 175, 210, 357 | 4 | `simulateur`, `simulateur-tunnel` | code | **Sûr** |
| `src/components/careers/WidgetBuilder.tsx` | 213, 221, 235 (émoji : 213) | 3 | `carrieres-widget-builder` | rendu | **Sûr** |
| `src/components/forms/commercial-application/CommercialApplicationWizard.tsx` | 375, 394, 484 (émoji : 375) | 3 | `apporteur-dossier` | rendu | **Sûr** |
| `src/content/livres.ts` | 114, 120, 153 | 3 | `livres`, `livre-fiche` | rendu | **Sûr** |
| `src/app/[locale]/appel/reserver/actions.ts` | 202, 432, 535 | 3 | `appel` | code | **Sûr** |
| `src/content/prevention-violences.ts` | 49, 53 | 2 | `legal` | rendu | **À décider** |
| `src/components/reviews/ChampsAvisClient.tsx` | 119, 138 | 2 | `avis-deposer` | rendu | **Sûr** |
| `src/app/[locale]/accessibilite/_v2027/CorpsAccessibilite.tsx` | 118, 157 | 2 | `accessibilite` | 1 rendu, 1 code | **À décider** |
| `src/components/forms/commercial-application/ui.tsx` | 315, 332 | 2 | `apporteur-dossier`, `apporteur-video` | code | **Sûr** |
| `src/app/[locale]/centre-aide/_v2027/contenu-2027.ts` | 16, 24 | 2 | `aide-article` | code | **Sûr** |
| `src/app/[locale]/espace-formateur/remuneration/_v2027/Honoraires.tsx` | 188, 221 | 2 | `espace-formateur` | code | **Sûr** |
| `src/app/[locale]/espace-formateur/sessions/[id]/_v2027/Formation.tsx` | 282, 338 | 2 | `espace-formateur` | code | **Sûr** |
| `src/components/espace-formateur/EcheancesFormateur.tsx` | 78, 113 | 2 | `espace-formateur` | code | **Sûr** |
| `src/components/roi/v2/ReportEmailForm.tsx` | 122, 146 | 2 | `simulateur`, `simulateur-tunnel` | code | **Sûr** |
| `src/content/visio-annonce-textes.ts` | 102 | 1 | `legal` | rendu | **À décider** |
| `src/components/reviews/ReviewQrCta.tsx` | 43 | 1 | `avis-deposer` | rendu | **Sûr** |
| `src/app/[locale]/accessibilite/page.tsx` | 160 | 1 | `accessibilite` | rendu | **À décider** |
| `src/app/[locale]/mes-donnees/_v2027/contenu-2027.ts` | 24 | 1 | `mes-donnees` | rendu | **À décider** |
| `src/app/[locale]/vivier-opposition/page.tsx` | 75 | 1 | `vivier-opposition` | rendu | **À décider** |
| `src/app/[locale]/vivier-opposition/_v2027/Vivier2027.tsx` | 74 | 1 | `vivier-opposition` | code | **À décider** |
| `src/app/[locale]/interventions/dirigeant-vision-strategique/_v2027/contenu-2027.ts` | 84 | 1 | `interventions` | code | **Sûr** |
| `src/app/[locale]/interventions/dirigeants/_v2027/contenu-2027.ts` | 64 | 1 | `interventions` | code | **Sûr** |
| `src/app/[locale]/espace-formateur/mission/[token]/_v2027/Mission.tsx` | 117 | 1 | `espace-formateur` | code | **Sûr** |
| `src/app/[locale]/appel/_v2027/jeton.tsx` | 316 | 1 | `appel-annuler`, `appel-reporter` | code | **Sûr** |
| `src/components/booking/CalendlySlotPicker.tsx` | 396 | 1 | `apporteur-video-merci` | code | **Sûr** |

Pourquoi « à décider » : les textes légaux engagent la société, et le catalogue des formations (`catalog-v2.ts`) est aussi lu par des documents de formation côté serveur. Dans ce catalogue, seules les lignes vues à l’écran sont listées ; d’autres tirets y existent.

## Détail : cibles tactiles sous 44 px

### Au téléphone (390 px)

| Pages | Fichier:ligne | Constat | Classement |
| --- | --- | --- | --- |
| `journee-ia` | `src/app/[locale]/journee-ia/_v2027/contenu-2027.ts:298` | lien « Calculez vos gains avec le simulateur » (réponse de FAQ) : 22 px de haut | **Sûr** |
| `sites-web-gabarit` | `src/components/marketing/TermesGlossaireLies.tsx:40` | liens du glossaire : 24 px de haut | **Sûr** |
| `sites-web-gabarit` | `src/components/marketing/TermesGlossaireLies.tsx:49` | « Voir tout le glossaire » : 21 px de haut | **Sûr** |
| `formations-secteurs` | `public/refonte/pages/formations-listes.css:220 (texte : src/app/[locale]/formations/secteurs/_v2027/contenu-2027.ts:76)` | lien « Un échange » : 24 px de haut | **Sûr** |
| `blog-rubrique` | `src/app/[locale]/blog/_v2027/CorpsRubrique.tsx:142` | fil d’Ariane, « Blog » : 32 px de large, 5 rubriques mesurées | **Sûr** |
| `candidature-spontanee` | `src/app/[locale]/carrieres/candidature-spontanee/_v2027/Corps.tsx:99` | « Voir les offres ouvertes » : 24 px de haut | **Sûr** |
| `carrieres-widget-builder` | `src/components/careers/WidgetBuilder.tsx:151` | liste des villes : 41 px de haut | **Sûr** |
| `carrieres-widget-builder` | `src/components/careers/WidgetBuilder.tsx:193` | curseur du nombre d’offres : 16 px de haut | **Sûr** |
| `livre-fiche` | `src/app/[locale]/livres/[slug]/_v2027/Corps.tsx:56` | fil d’Ariane, « Livres » : 43 px de large | **Sûr** |
| `espace-ressources` | `src/components/espace-ressources/v2027/Chassis.tsx:130` | « Nous écrire. » : 21 px de haut | **Sûr** |

### À l’ordinateur seulement (1 440 px)

Conformes au téléphone. À décider : la charte (§ 14) demande 44 × 44 px sans distinguer les écrans.

| Pages | Fichier:ligne | Constat |
| --- | --- | --- |
| toutes les pages avec le pied du socle | `public/refonte/nav-2027.css:1348, 1830` | liens du pied : 32 px de haut |
| `audit`, `audit-niveau`, `audit-demande`, `prix-audit-ia` | `public/refonte/pages/audit.css:199` | fil d’Ariane : 20 px de haut |
| `journee-ia` | `public/refonte/pages/journee-ia.css:53` | fil d’Ariane : 24 px de haut |
| `sites-web`, `sites-web-gabarit` | `public/refonte/pages/sites-web.css:119` | fil d’Ariane : 24 px de haut |

## Détail : tailles de h2

Règle de la charte (§ 7) : `clamp(1.85rem, 1rem + 4vw, 4.5rem)`, soit 31,6 px à 390 px et 72 px à 1 440 px. Règle du socle : `clamp(1.85rem, 1rem + 3vw, 3.5rem)`, soit 29,6 px et 56 px.

| Groupe | Pages | Liste |
| --- | ---: | --- |
| 72 px, conforme à la charte | 30 | `accueil`, `journee-ia`, `audit`, `audit-niveau`, `audit-demande`, `prix-audit-ia`, `formations`, `formation-fiche`, `coaching`, `mise-en-place`, `sites-web`, `sites-web-gabarit`, `formations-metiers`, `formations-secteurs`, `tarifs`, `faq`, `faq-thematique`, `faq-fiche`, `ai-act`, `guide-ia`, `simulateur`, `secteurs`, `secteur`, `blog`, `blog-facette`, `glossaire`, `glossaire-fiche`, `ressources`, `cas-usage-hub`, `cas-usage` |
| 56 px, taille du socle | 55 | `mise-en-place-fonction`, `mise-en-place-brique`, `mise-en-place-index`, `interventions`, `interventions-demande`, `a-propos`, `blog-rubrique`, `barometre`, `contact`, `confirmation`, `recherche`, `methodologie`, `transparence`, `presse`, `comparatifs`, `comparatif-fiche`, `observatoire`, `aide`, `aide-article`, `plan-du-site`, `actualites`, `connaissances`, `landing-apporteurs`, `cas-concrets`, `avis`, `avis-charte`, `avis-deposer`, `galerie`, `guides`, `stack-ia`, `stack-ia-outil`, `cartographie`, `retrouvez`, `landing-annonce`, `diagnostic`, `demande-devis`, `podcast`, `memo-isere`, `visibilite-entreprise`, `confirmation-newsletter`, `mes-donnees`, `robot`, `pour-tpe`, `pour-pme`, `pour-associations`, `pour-administrations`, `pour-federations`, `preferences-cookies`, `carrieres`, `carrieres-widget-builder`, `apporteur-dossier`, `apporteur-video`, `livres`, `livre-fiche`, `departement` |
| Autre taille dominante | 11 | `appel` (30 px), `implantations` (64 px), `legal` (26 px), `erreur` (48 px), `charte-editoriale` (49,3 px), `corrections` (49,3 px), `accessibilite` (26 px), `sous-processeurs` (24 px), `questionnaire-barometre` (20 px), `vivier-opposition` (28 px), `apporteur-video-merci` (40 px) |
| 72 et 56 px sur la même clé | 6 | `audit-niveau`, `formation-fiche`, `coaching`, `formations-metiers`, `blog-rubrique`, `implantations` |
| Aucun h2 visible | 9 | `simulateur-tunnel`, `porte-formateur`, `espace-ressources`, `desabonnement`, `candidature-spontanee`, `carrieres-widget`, `completer-candidature`, `candidature-supprimer`, `apporteur-commissions` |

**À décider** : aligner le socle sur la charte (une ligne, `public/refonte/socle-2027.css:27`), ou inscrire 56 px dans la charte et réduire les pages à 72 px. Les deux changent l’affichage de dizaines de pages.

Les pages à 72 px redéfinissent la taille dans leur propre feuille : `accueil.css:21`, `audit.css:65`, `blog.css:745`, `cas-usage-emails.css:38`, `cas-usage-hub.css:11`, `cas-usage-tableau.css:38`, `cas-usage-veille.css:38`, `coaching.css:910`, `faq.css:1625`, `formations.css:1017`, `glossaire-ressources.css:556`, `guide-ia.css:62`, `journee-ia.css:49`, `mise-en-place.css:16`, `secteurs.css:70`, `simulateur.css:38`, `sites-web.css:21`, `tarifs.css:41` (dans `public/refonte/pages/`). Autres échelles : `implantations.css:449` (64 px au plus), `charte-corrections.css:18`, `aide.css:712`, `legal.css:171`, `erreur.css:229`, `appel.css:104`.

## Détail : en-tête et pied

Partout ailleurs, l’en-tête `nv-hd` et le pied `pd-pied` du socle sont présents et identiques. Les écarts ci-dessous semblent voulus (tunnels, espaces, pages servies à part) ; ils restent à confirmer.

| Pages | Fichier:ligne | Écart | Classement |
| --- | --- | --- | --- |
| `simulateur-tunnel` | `src/components/lp/FunnelShellStyle.tsx:28, 29` | en-tête et pied du socle masqués (tunnel) | **À décider** |
| `landing-annonce` | `src/components/recrutement/TunnelFacebookShell.tsx:29, 30, 38 ; src/app/[locale]/apporteur-affaires/_v2027/Coquille.tsx:17, 18` | en-tête et pied du socle masqués sur /fr/indeed et /fr/leboncoin ; pied seul masqué sur /fr/apporteur-affaires, remplacé par un pied réduit | **À décider** |
| `apporteur-video`, `apporteur-video-merci`, `apporteur-commissions` | `src/app/[locale]/apporteur-affaires/_v2027/Coquille.tsx:17, 18, 65` | en-tête et pied du socle masqués, pied réduit `atn-pied` | **À décider** |
| `carrieres-widget` | `src/app/[locale]/carrieres/widget/layout.tsx:27, 28` | en-tête et pied du socle masqués (cadre intégré chez un tiers) | **À décider** |
| `journee-ia` | `public/refonte/pages/journee-ia.css:143` | bandeau d’appel du pied retiré, décision de Will du 19/12 (commentaire de la feuille) | Déjà décidé |
| `tarifs` | `public/refonte/pages/tarifs.css:202` | bandeau d’appel du pied retiré, décision de Will du 19/12 (commentaire de la feuille) | Déjà décidé |
| `espace-ressources`, `verifier-attestation` | `src/components/espace-ressources/v2027/Chassis.tsx:70, 126` | deux en-têtes et deux pieds : ceux du socle, plus `hd` et `ft` propres à l’espace (mesuré sur la connexion ; `verifier-attestation` lu dans le code) | **À décider** |
| `espace-formateur` | `src/app/[locale]/espace-formateur/_coquille-2027.tsx:63` | en-tête d’espace `ef-hd` ajouté sous celui du socle (lu dans le code) | **À décider** |
| `porte-apporteur` | `src/components/pages-2027/portes/CartePorte2027.tsx:39` | en-tête propre `lp-entete`, aucun pied | **À décider** |
| `landing-qr` | `src/app/qr/[slug]/_v2027/html-qr.tsx:77, 87` | en-tête et pied propres `lp-tete`, `lp-pied` | **À décider** |
| `questionnaire-client` | `src/app/questionnaire/layout.tsx` | mise en page à part, sans en-tête ni pied du socle (lu dans le code) | **À décider** |

## Détail : h1

Un seul h1 sur chaque page mesurée. `carrieres-widget` a un h1 réservé aux lecteurs d’écran (`src/app/[locale]/carrieres/widget/_v2027/Corps.tsx:65`), ce qui est correct. Les fichiers qui en écrivent plusieurs (`centre-aide/_v2027/CorpsAide.tsx:187, 334, 452`, `cas-concrets/_v2027/Hub.tsx:260, 276`, `Rappels2027.tsx:18, 73`) servent des pages ou des états différents, jamais ensemble.

## Décisions attendues de Will

1. Échelle des h2 : 72 px (charte) ou 56 px (socle) partout ?
2. Tirets longs : inscrire la règle dans la charte, et l’appliquer ou non aux textes légaux et au catalogue des formations ?
3. Encart Systeme.io bleu ciel : confirmer la dérogation du 20/12 et l’écrire dans la charte, ou passer l’encart aux couleurs de la charte ?
4. Espace ressources : garder deux en-têtes et deux pieds, ou n’en garder qu’un ?
5. Cibles de 44 px : exiger aussi cette taille à l’ordinateur (pied et fil d’Ariane) ?
