# Audit de qualité visuelle, refonte 2027 : lot 3 « autres »

Date : 22/12/2026. Rôle : directeur artistique. Audit seul : aucun code de page n'est modifié par ce document.

Pages du lot (18) : `/fr/avis`, `/fr/avis/deposer`, `/fr/presse`, `/fr/actualites`, `/fr/connaissances`, `/fr/guides`, `/fr/stack-ia`, `/fr/cartographie`, `/fr/observatoire-ia`, `/fr/podcast`, `/fr/ils-parlent-de-nous`, `/fr/audit/demande`, `/fr/interventions/demande`, `/fr/centre-aide`, `/fr/retrouvez`, `/fr/recherche`, `/fr/plan-du-site`, `/fr/methodologie`.

## 0. À lire d'abord : conditions de l'audit et limites

- **Sources lues, toutes accessibles** : le brief `refonte-2027/BRIEF-QUALITE-FABLE.md` (axion-plans-prive, `main`), le guide de conviction (`pc/guide-conviction`, `guide/GUIDE-CONVICTION-CONTENU.md`, § 0, 1, 2, 2 bis, 3) et la charte `docs/charte/CHARTE-AXION-IA-COM.md`.
- **Le site en ligne n'était pas joignable** depuis cette session (le réseau de la session refuse `axion-ia.com`). Les captures ont donc été faites sur **le site lancé en local** (`next dev`, commit `ab8d1bc2` de `main`), avec une base de données locale **vide**.
- **Conséquence à garder en tête** : les listes alimentées par la base sont vides dans mes captures (avis, brèves d'actualité, fiches de connaissances, guides, communiqués, passages presse, résultats de l'Observatoire). J'ai donc jugé **l'état vide** de ces pages. Si la production a du contenu, les notes des points 2 et 5 peuvent monter d'un point ; le premier écran, lui, ne change pas.
- **Pages éteintes** (clé à « ancienne » dans `src/lib/refonte/pages.ts`) vues par le mécanisme d'aperçu (`/api/refonte/apercu?on=1`, session admin locale), sans toucher `pages.ts` : `actualites`, `connaissances`, `observatoire-ia`, `podcast`, `ils-parlent-de-nous`. `/fr/retrouvez` n'a pas de clé dans `pages.ts` (page fermée, vue en aperçu aussi).
- **Captures** : 1440 × 900 et 390 × 844, page entière et premier écran seul, toutes regardées une par une. Elles ne sont pas jointes au dépôt (consigne : un seul fichier).
- **Ce qui n'a pas été mesuré** : LCP, CLS et INP (un serveur de développement ne donne pas de chiffres fiables), et les contrastes au colorimètre. Le point 8 est donc noté sur ce qui se voit et se relève dans le rendu (dimensions des images, taille des cibles, débordement, structure). **Aucune note de 9 ou 10 n'est donnée au point 8 tant que LCP et contrastes ne sont pas mesurés en production.**
- **Deux écarts entre le guide et le brief** : le guide (v1.2 du 05/12) emploie « Diagnostic IA » et « sous 10 jours ouvrés » ; le brief du 22/12 les interdit. J'ai appliqué le brief, plus récent.

## 1. La page de référence, `/fr/devenir-commercial-ia`

Ce qui la rend réussie, relevé dans les captures et dans `_v2027/Corps.tsx` + `public/refonte/pages/landing-apporteurs.css`.

| Sujet             | Ce que fait la page                                                                                                                                                                                                                                                                           |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Premier écran     | Quatre mots de titre (« Présentez. Soyez payé. »), **un chiffre géant** (500 € HT, brique), une seule ligne d'appui, un bouton plein, un bouton contour discret, une illustration à aplats propre à la page (personnage, bulle « Payé. »). Tout tient dans 1440 × 900. Aucun paragraphe.      |
| Couleurs          | Fond ivoire avec un halo pêche très doux ; texte encre ; un seul accent fort (brique). Toutes les couleurs passent par des jetons (0 code en dur dans la feuille).                                                                                                                            |
| Aplats et rythme  | Chaque section change de fond : **mocha → pêche → safran → sable → brique foncée → ivoire → mocha**. On sait toujours où l'on est. Alternance dense / qui respire / sombre.                                                                                                                   |
| Visuels           | Une scène illustrée par étape (4 scènes), des chiffres très grands dans les cartes (600 €, 2 000 €), des pictogrammes sur aplat brique. Jamais deux blocs de texte à la suite.                                                                                                                |
| Texte             | 408 mots en ordinateur, 351 en mobile, un seul bloc de plus de 3 lignes en ordinateur. Les titres ont un mot en italique brique.                                                                                                                                                              |
| Mobile            | **Composé à part** : chaque texte existe en version courte (`.lap-m`) et longue (`.lap-d`) ; les étapes perdent leur paragraphe ; le bouton prend toute la largeur ; une **barre collante** garde le bouton sous le pouce (CSS seul, `position: sticky`). Cibles de 44 px, aucun débordement. |
| Mouvement         | Apparition pilotée par le défilement (`animation-timeline: view()`), coupée par `prefers-reduced-motion`.                                                                                                                                                                                     |
| Reste perfectible | Le premier bouton est à 738 px en 1440 × 900 (limite basse) ; trois blocs de plus de 3 lignes en mobile (règles des primes).                                                                                                                                                                  |

**Le registre à réutiliser** : un chiffre ou un objet mis en scène en haut, des aplats francs qui alternent, un visuel par idée, un texte court par écran, un mobile réécrit, un bouton toujours proche.

## 2. Tableau des notes

Points du brief : **1** premier écran · **2** texte et visuels · **3** message de dirigeant · **4** couleurs et style · **5** modernité · **6** mobile · **7** ordinateur · **8** technique. « Blocs longs » = blocs de texte de plus de 3 lignes sans visuel dans le corps de page (ordinateur / mobile, relevé automatique dans le rendu, accordéons fermés exclus).

| Page                     |  1  |  2  |  3  |  4  |  5  |  6  |  7  |  8  | Total /80 | Blocs longs | Écrans (1440 / 390) |
| ------------------------ | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-------: | :---------: | :-----------------: |
| `/ils-parlent-de-nous`   |  2  |  3  |  3  |  8  |  3  |  5  |  4  |  6  |    34     |    0 / 2    |      3,1 / 4,5      |
| `/avis/deposer`          |  3  |  5  |  4  |  7  |  4  |  4  |  6  |  5  |    38     |    0 / 0    |      3,5 / 6,1      |
| `/avis`                  |  3  |  5  |  4  |  8  |  4  |  6  |  5  |  7  |    42     |    4 / 0    |      3,6 / 5,2      |
| `/actualites`            |  3  |  4  |  6  |  8  |  4  |  6  |  5  |  7  |    43     |    1 / 2    |      3,1 / 5,0      |
| `/interventions/demande` |  4  |  5  |  5  |  7  |  5  |  4  |  7  |  6  |    43     |    0 / 0    |      3,8 / 6,8      |
| `/connaissances`         |  3  |  5  |  6  |  8  |  4  |  6  |  5  |  7  |    44     |    1 / 1    |      3,3 / 5,1      |
| `/presse`                |  5  |  6  |  5  |  8  |  6  |  3  |  7  |  6  |    46     |    3 / 8    |     11,9 / 18,9     |
| `/guides`                |  4  |  5  |  6  |  8  |  5  |  6  |  6  |  7  |    47     |    0 / 3    |      3,6 / 5,3      |
| `/retrouvez`             |  5  |  6  |  3  |  8  |  6  |  5  |  7  |  7  |    47     |    6 / 8    |      5,3 / 9,0      |
| `/podcast`               |  4  |  6  |  6  |  8  |  6  |  5  |  6  |  7  |    48     |    1 / 2    |      4,3 / 7,1      |
| `/recherche`             |  5  |  6  |  4  |  8  |  5  |  7  |  6  |  7  |    48     |    0 / 0    |      2,5 / 4,4      |
| `/stack-ia`              |  4  |  7  |  5  |  8  |  6  |  6  |  7  |  7  |    50     |    0 / 3    |      5,8 / 8,8      |
| `/audit/demande`         |  5  |  6  |  7  |  8  |  7  |  4  |  7  |  6  |    50     |    0 / 0    |      5,0 / 7,2      |
| `/observatoire-ia`       |  5  |  6  |  5  |  8  |  7  |  6  |  7  |  7  |    51     |    5 / 4    |      6,0 / 9,0      |
| `/cartographie`          |  5  |  7  |  8  |  8  |  6  |  6  |  7  |  7  |    54     |    4 / 3    |      5,7 / 8,3      |
| `/plan-du-site`          |  6  |  8  |  5  |  9  |  8  |  5  |  8  |  6  |    55     |    2 / 3    |      5,0 / 8,2      |
| `/methodologie`          |  7  |  7  |  8  |  9  |  7  |  6  |  8  |  7  |    59     |    1 / 3    |      5,8 / 8,5      |
| `/centre-aide`           |  6  |  8  |  6  |  9  |  8  |  7  |  8  |  8  |    60     |    0 / 1    |      3,8 / 5,9      |

**Aucune page du lot n'atteint 9 sur les huit points. Aucune ne passe la priorité 1 du brief (héros).** Les 18 pages ont donc un plan de reprise (§ 5).

## 3. Classement, de la pire à la meilleure

1. `/ils-parlent-de-nous` (34) : un héros de texte sur aplat brique, puis « Aucun passage pour le moment ». Rien à voir, rien à gagner.
2. `/avis/deposer` (38) : 23 champs en une colonne, des émojis dans les titres, un code QR « Vous préférez sur mobile ? » affiché… sur mobile.
3. `/avis` (42) : héros de texte seul sur aplat brique, quatre cartes de texte, état vide.
4. `/actualites` (43) : le gabarit « liste » nu, sans visuel, liste vide.
5. `/interventions/demande` (43) : 17 champs, émojis, « Intégration », « 1-à-1 », aucun visuel.
6. `/connaissances` (44) : même gabarit que les actualités ; un seul chiffre sauve le haut de page.
7. `/presse` (46) : riche mais interminable (18,9 écrans en mobile), deux défauts d'affichage visibles, un interdit de texte.
8. `/guides` (47) : même gabarit, une illustration en plus, liste vide.
9. `/retrouvez` (47) : bien dessinée, mais elle parle d'annuaires et montre du code HTML à un dirigeant.
10. `/podcast` (48) : le formulaire arrive avant qu'on ait compris l'offre ; héros sans image.
11. `/recherche` (48) : page d'outil correcte, sans aucun visuel.
12. `/stack-ia` (50) : cartes d'outils réussies, mais vocabulaire de technicien et héros sans bouton.
13. `/audit/demande` (50) : bon titre de gain, formulaire trop long en mobile.
14. `/observatoire-ia` (51) : belle section sombre, mais titre sans gain et trois sections vides.
15. `/cartographie` (54) : le meilleur message du gabarit « liste » ; héros sans bouton.
16. `/plan-du-site` (55) : parti pris visuel net (organigramme, pastille inclinée) ; déborde en 390 px.
17. `/methodologie` (59) : la plus proche de la référence pour les aplats ; titre mal coupé.
18. `/centre-aide` (60) : la mieux tenue ; il lui manque un titre de gain et un bouton.

## 4. Défauts communs à tout le lot (à corriger une fois, dans le socle)

Chaque ligne dit où corriger. Ces corrections remontent la note de plusieurs pages d'un coup : à faire **avant** les plans par page.

| N°  | Défaut constaté                                                                                                                                                                                                                                                                                                                                                                    | Pages touchées                                                                                                       | Où corriger                                                                                                                                                                                     |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | **Le bandeau « nuit » de fin de page montre une maison** (toit en pente, cheminée, pots de fleurs, cactus, petites maisons au loin). Interdit par la priorité 4 du brief. Il est le même sur toutes les pages : « jamais le même visuel que la page voisine » est aussi enfreint.                                                                                                  | avis, guides, stack-ia, cartographie, observatoire-ia, podcast, audit/demande (et tout le site)                      | `src/components/pages-2027/socle/BandeauNuit.tsx` : remplacer par un immeuble de bureaux ou un atelier éclairé, mêmes dimensions (CLS 0) ; prévoir 3 ou 4 variantes de scène choisies par page. |
| C2  | **Le gabarit « liste » est recopié à l'identique** sur cinq pages : fond pêche, fil d'Ariane, titre « Sujet : mots en italique », carte « En bref » de 5 à 7 lignes, pastille safran, date. Seul le texte change. C'est exactement l'interdit de la priorité 2 (« la même suite de blocs que la page voisine »).                                                                   | actualites, connaissances, guides, stack-ia, cartographie                                                            | `public/refonte/pages/actualites-connaissances.css`, `galerie-guides-stack.css` et les `Corps*.tsx` : garder les composants, donner à chaque page son héros (voir plans).                       |
| C3  | **« En bref » est un paragraphe posé dans le premier écran** (5 à 10 lignes en mobile). Le brief dit « pas de paragraphe » en héros. Le contenu est utile aux moteurs : on le garde, mais **sous** le premier écran, ou réduit à une ligne d'appui en haut avec la version longue juste après.                                                                                     | actualites, connaissances, guides, stack-ia, cartographie, presse, interventions/demande, observatoire               | Composant « En bref » du socle : ajouter une variante `court` (une ligne) et sortir le bloc long du héros.                                                                                      |
| C4  | **Lien « ‹ Accueil » en double** sous le fil d'Ariane (qui dit déjà « Accueil › … »).                                                                                                                                                                                                                                                                                              | actualites, connaissances, guides, stack-ia, cartographie                                                            | Gabarit liste : retirer le lien de retour quand le fil d'Ariane est présent.                                                                                                                    |
| C5  | **Héros sans bouton principal**. Premier bouton relevé à plus de 1 700 px du haut.                                                                                                                                                                                                                                                                                                 | actualites, guides, stack-ia, cartographie, ils-parlent-de-nous, podcast, interventions/demande                      | Plans par page.                                                                                                                                                                                 |
| C6  | **Formulaire commun trop long en mobile** (15 à 17 champs sur une colonne, bouton d'envoi à 3 ou 4 écrans du haut), avec des **émojis** dans les pastilles de sujet et la ligne de réassurance (hors charte : la charte dessine ses pictogrammes), les mots « Timing souhaité », « Intégration », « Coaching 1-à-1 », « consultant senior », et un exemple de budget « 10-20 k€ ». | audit/demande, interventions/demande, presse                                                                         | `src/components/forms/UnifiedContactForm.tsx` + `public/refonte/pages/formulaires.css` : découpage en étapes (§ 6), pictogrammes du socle à la place des émojis, vocabulaire du guide (§ 3.3).  |
| C7  | **Cibles tactiles sous 44 px dans les formulaires** : case de consentement native (24 × 24, et 15 × 16 sur avis/deposer), bouton « Ajouter des détails » (20 à 26 px de haut), bouton d'information 24 × 24, lien « CC BY 4.0 » (22 px).                                                                                                                                           | audit/demande, interventions/demande, presse, avis/deposer, podcast, observatoire-ia                                 | `formulaires.css`, `avis.css` : zone de clic de 44 px (la case peut rester petite à l'œil).                                                                                                     |
| C8  | **Aucune animation ni survol travaillé** dans 10 feuilles sur 15 (0 `transition`, 0 `animation`). Les pages sont immobiles, « trop droites ».                                                                                                                                                                                                                                      | avis, presse, actualites, connaissances, guides, stack-ia, ils-parlent-de-nous, centre-aide, retrouvez, methodologie | Créer dans `public/refonte/socle-2027.css` une apparition au défilement commune (même recette que `landing-apporteurs.css`, coupée par `prefers-reduced-motion`) et un survol de carte commun.  |
| C9  | **Pas de barre d'action collante en mobile** hors page de référence. Sur 13 pages le bouton d'action disparaît dès qu'on défile.                                                                                                                                                                                                                                                   | toutes sauf formulaires courts                                                                                       | Sortir `.lap-barre` de `landing-apporteurs.css` vers le socle (`.p27-barre`), réutilisable.                                                                                                     |
| C10 | **Deux styles de questions-réponses** : le composant `Faq` du socle (cartes arrondies) et des `<details>` bruts avec triangle du navigateur.                                                                                                                                                                                                                                       | ils-parlent-de-nous, avis/deposer (« Précisions facultatives »)                                                      | Utiliser `src/components/pages-2027/socle/Faq.tsx` partout.                                                                                                                                     |
| C11 | **États vides sans dessin** : une phrase grise (« Aucun passage pour le moment », « La veille arrive », « Aucune fiche publiée », « L'enquête est en cours », « Aucun communiqué »).                                                                                                                                                                                               | ils-parlent-de-nous, actualites, connaissances, guides, observatoire-ia, presse, avis                                | Créer un composant `EtatVide` au socle : pictogramme sur aplat, une ligne, un bouton vers la page utile.                                                                                        |
| C12 | **Titres coupés par leurs deux-points** : « Notre méthode / : de l'audit aux », « Outils IA en entreprise : / lesquels… ». Les titres en « Sujet : promesse » sont aussi trop longs (9 à 12 mots, 3 à 4 lignes).                                                                                                                                                                   | methodologie, plan-du-site, stack-ia, cartographie, actualites, connaissances, guides, centre-aide, audit/demande    | `Titre.tsx` : espace insécable avant « : » ; et réécrire les titres (plans par page), le mot-clé passant en surtitre.                                                                           |
| C13 | **Pied de page : « © 2026 AXION IA SAS, start-up française »**. Le brief réserve « AXION IA SAS » aux mentions légales et aux CGV. À faire trancher par Will (une mention de droit d'auteur peut être une exception voulue).                                                                                                                                                       | tout le site                                                                                                         | Pied du socle.                                                                                                                                                                                  |
| C14 | **Bouton avec deux flèches** (« Voir le kit média → → », « Télécharger → → », « Demander une interview → → »).                                                                                                                                                                                                                                                                     | presse                                                                                                               | `presse/_v2027/Morceaux.tsx` : le bouton du socle ajoute déjà la flèche, retirer celle du libellé.                                                                                              |

Ce qui est **bon partout** et qu'il ne faut pas casser : aucune couleur écrite en dur dans les 15 feuilles relevées (0 code hexadécimal, 0 `rgb()`), toutes les couleurs rendues se rattachent aux jetons de la charte (encre, ivoire, papier, brique `#b23f16`, brique foncée, mocha, sable, pêche, safran, et les jetons d'appoint `--color-pep-*` pour les icônes d'outils) ; logo rectangle ; polices de la charte ; toutes les images portent `width` et `height` ; aucun débordement horizontal sauf `/plan-du-site` en 390 px.

## 5. Plans de reprise, page par page

Règles valables pour tous les plans :

- **Aucun chiffre nouveau.** Chaque chiffre cité ci-dessous est déjà à l'écran ou dans le code de la page ; le prix se lit de `src/content/pricing.ts`, la règle de remboursement de `src/content/journee-ia-commun.ts` (jamais retapés).
- **Les titres de gain proposés sont des propositions à faire valider par Will.** Ils ne promettent aucun montant.
- **SEO et GEO** : le mot-clé du `h1` actuel est conservé (dans le titre ou en surtitre intégré au `h1`), `title`, description, canonical et JSON-LD inchangés ; « En bref » et les questions-réponses restent rendus côté serveur, sous le premier écran.
- **Interdits du brief (point 9)** respectés dans toutes les propositions.
- Pour chaque page : **parti pris visuel** (une phrase, propre à la page), héros, sections, mobile, fichiers.

### 5.1 `/fr/ils-parlent-de-nous` (34/80)

Constat : héros = aplat brique foncé + titre + 2 lignes ; ni image ni bouton ; ensuite « Aucun passage pour le moment », trois règles en texte, des questions en `<details>` bruts, des liens non soulignés dans une phrase (« Salle de presse et kit média. Corrections. »). Colonne de texte à gauche, moitié droite vide en 1440.

Parti pris : **un kiosque** — les passages sont des unes de journal épinglées, légèrement inclinées.

| Section actuelle                         | Remplacer par                                                                                                                                                                                                                                                           |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Héros texte sur brique                   | Deux zones sur ivoire. À gauche : surtitre « Ils parlent de nous », titre de gain, une ligne, bouton « Réserver un appel », lien discret « Vous êtes journaliste ? ». À droite : pile de 3 coupures dessinées (SVG, aplats pêche, safran, papier), inclinées de 2 à 4°. |
| « Aucun passage pour le moment »         | Composant `EtatVide` (C11) : la pile de coupures vide + une ligne + bouton « Voir la salle de presse ». Quand des passages existent : grille « bento », la première carte en grand, logo du média, date en pastille.                                                    |
| « Comment nous choisissons » (3 phrases) | Trois cartes à pictogramme sur fond sable : « Vrai », « Jamais recopié », « Vérifié chaque mois », 6 mots de texte chacune.                                                                                                                                             |
| Questions en `<details>` bruts           | Composant `Faq` du socle.                                                                                                                                                                                                                                               |
| « Parlons de votre projet »              | Garder, sur mocha, avec la scène d'entreprise (C1).                                                                                                                                                                                                                     |

- Titre de gain proposé : **« Votre temps et votre marge, vus par la presse »** (surtitre dans le `h1` : « Ils parlent de nous »).
- Mobile : coupures en une rangée qui défile, cartes de règles réduites à leur titre, barre collante « Réserver un appel ».
- Fichiers : `src/app/[locale]/ils-parlent-de-nous/_v2027/Corps.tsx`, `commun.tsx`, `public/refonte/pages/ils-parlent-de-nous.css`, nouveau `visuels.tsx`.
- Remarque : la page reste éteinte tant qu'il n'y a pas de passage réel (le guide § 2.4 interdit toute preuve fabriquée). Ne pas l'allumer vide.

### 5.2 `/fr/avis/deposer` (38/80)

Constat : héros de texte sur brique foncé ; 23 champs ; émojis (étoile, silhouette, appareil photo) dans les titres de groupes ; bloc code QR affiché aussi en mobile ; case de consentement native de 15 × 16 px ; `<details>` brut ; bouton d'envoi au 4e écran en mobile.

Parti pris : **cinq grandes étoiles à toucher** — la note est le héros.

| Section actuelle                    | Remplacer par                                                                                                                                                                                                                  |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Héros texte + « Comment ça marche » | Héros ivoire à deux zones : à gauche titre + une ligne ; à droite, directement, l'étape 1 du formulaire (les 5 étoiles en 56 px). Les 3 étapes deviennent une frise fine sous le titre (3 pastilles numérotées, titres seuls). |
| Bloc code QR                        | Visible à partir de 768 px seulement.                                                                                                                                                                                          |
| Titres à émojis                     | Pictogrammes du socle (trait, couleur brique).                                                                                                                                                                                 |
| Formulaire d'un bloc                | Quatre étapes (voir § 6.3).                                                                                                                                                                                                    |
| « Voir aussi » (liens nus)          | Trois pastilles-liens du socle.                                                                                                                                                                                                |

- Titre proposé : **« Dites-nous ce que la journée vous a fait gagner »** (surtitre : « Déposer un avis »).
- Fichiers : `src/app/[locale]/avis/deposer/_v2027/CorpsDeposer.tsx`, `public/refonte/pages/avis.css`, et le composant de formulaire d'avis qu'il appelle.

### 5.3 `/fr/avis` (42/80)

Constat : héros de texte seul sur aplat brique foncé (titre « Avis clients Axion-IA.com », une ligne, un bouton) ; 4 cartes de texte sans pictogramme (4 blocs longs en ordinateur) ; 3 étapes en liste ; liens nus ; bandeau maison.

Parti pris : **la règle du jeu affichée comme un tableau d'honneur** — quatre engagements en très grand, l'état vide assumé.

| Section actuelle                    | Remplacer par                                                                                                                                                                                                                                                                                                 |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Héros brique texte seul             | Deux zones : titre + ligne + bouton « Déposer un avis » ; à droite une grande carte d'avis **vide** dessinée (5 étoiles en contour, lignes de texte en attente) avec la pastille inclinée « Relu à la main ». Garder l'aplat brique (c'est la seule page du lot qui ouvre en sombre : c'est sa personnalité). |
| « Ce que nous respectons » 4 cartes | Grille bento 2 × 2 de tailles inégales, un pictogramme et 2 à 4 mots par carte : « Relu à la main », « Négatifs publiés », « Du plus récent au plus ancien », « Aucune contrepartie ». Le texte d'explication passe en légende d'une ligne.                                                                   |
| « Comment ça marche »               | Frise horizontale à 3 pastilles reliées (verticale en mobile).                                                                                                                                                                                                                                                |
| Avis (quand il y en aura)           | Cartes de hauteurs inégales, note en chiffre très grand, prestation en pastille.                                                                                                                                                                                                                              |

- Titre proposé : **« Ce que nos clients y ont gagné, sans filtre »** (surtitre : « Avis clients Axion-IA.com »). Tant qu'aucun avis n'est publié : **« Des avis relus à la main, positifs comme négatifs »** (aucune promesse sans preuve, guide § 2.4).
- Mobile : la carte d'avis vide passe sous le bouton, réduite ; cartes d'engagement en 2 colonnes de pictogrammes.
- Fichiers : `src/app/[locale]/avis/_v2027/CorpsHub.tsx`, `CorpsHubVide.tsx`, `commun.tsx`, `contenu-2027.ts`, `public/refonte/pages/avis.css`.

### 5.4 `/fr/actualites` (43/80)

Constat : gabarit liste (C2) ; « En bref » de 7 lignes en mobile ; aucun visuel sur toute la page ; liste vide ; premier bouton à 1 843 px ; fin de page = texte sur mocha sans image.

Parti pris : **un fil de dépêches** — chaque brève est un ticket daté sur une ligne de temps.

| Section actuelle             | Remplacer par                                                                                                                                                                                                                               |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Héros pêche + « En bref »    | Deux zones : titre court + une ligne + bouton « Réserver un appel » + lien « Suivre le flux RSS » ; à droite une colonne de 3 tickets de dépêche dessinés qui se chevauchent, dates en pastilles safran. « En bref » descend sous le héros. |
| « Les dernières brèves »     | Ligne de temps verticale : date à gauche en gros, carte à droite, source en pastille. Vide : `EtatVide` + bouton « Lire les analyses du blog ».                                                                                             |
| « Comment nous choisissons » | Garder les 3 cartes à pictogramme, en une rangée sur fond sable, texte limité à une ligne.                                                                                                                                                  |
| Fin sur mocha                | Ajouter la scène d'entreprise (C1).                                                                                                                                                                                                         |

- Titre proposé : **« L'IA qui change vos marges, triée pour vous »** (surtitre : « Actualités IA pour dirigeants »).
- Fichiers : `src/app/[locale]/actualites/_v2027/Corps.tsx`, `commun.tsx`, `contenu-2027.ts`, `public/refonte/pages/actualites-connaissances.css`.

### 5.5 `/fr/interventions/demande` (43/80)

Constat : pastille noire « Formation · Coaching » ; titre « Votre besoin, en quelques mots » (aucun gain) ; « En bref » de 5 lignes dans le héros (et carte « En bref » **vide** en mobile : seul le titre s'affiche) ; fil d'Ariane « Coaching IA › Demande » alors que la page sert toutes les interventions ; 17 champs ; émojis ; carte « Réserver un appel » illustrée d'une enveloppe ; aucun visuel.

Parti pris : **trois gestes** — « Vous décrivez, nous lisons, nous répondons » devient une frise animée qui avance avec les étapes du formulaire.

| Section actuelle                       | Remplacer par                                                                                                                                                   |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Héros + « En bref » + 3 pictos         | Titre de gain + une ligne ; les 3 pictogrammes deviennent la **barre de progression** du formulaire (l'étape active en brique). « En bref » sous le formulaire. |
| Pastilles de sujet à émojis            | Pastilles à pictogrammes du socle ; libellés : « Journée IA », « Audit IA », « Mise en place », « Formation », « Coaching individuel », « Devis ».              |
| Formulaire d'un bloc                   | Trois étapes (§ 6.2).                                                                                                                                           |
| « Vous préférez en parler ? » 4 cartes | Une carte large « Réserver un appel » (pictogramme téléphone) + 3 pastilles-liens.                                                                              |
| Ligne de réassurance à émojis          | 4 pictogrammes du socle ; remplacer « Lu par un consultant senior » par « Lu par un collaborateur Axion-IA.com ».                                               |

- Titre proposé : **« Dites-nous où vos équipes perdent du temps »** (surtitre : « Demande d'intervention »).
- Fichiers : `src/app/[locale]/interventions/demande/_v2027/CorpsDemande.tsx`, `contenu-2027.ts`, `public/refonte/pages/interventions.css`, `src/components/forms/UnifiedContactForm.tsx`.

### 5.6 `/fr/connaissances` (44/80)

Constat : gabarit liste (C2) ; un bon élément, la carte « 8 pts de hausse du taux d'usage de l'IA en un an (entreprises de 10 salariés ou plus), Insee, 2025 » ; aucun autre visuel ; liste vide.

Parti pris : **un fichier à fiches** — des fiches cartonnées qui dépassent d'un tiroir, chacune avec son chiffre.

| Section actuelle          | Remplacer par                                                                                                                                                                                                        |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Héros pêche + « En bref » | Deux zones : titre + ligne + champ de recherche (c'est l'action principale de la page) ; à droite, **le chiffre Insee mis en scène en très grand** (« 8 pts », source en légende avec lien), sur une fiche inclinée. |
| « Parcourir les fiches »  | Grille de fiches à onglet coloré par famille (chiffres, méthodes, comparatifs, définitions). Vide : `EtatVide` + liens vers le glossaire et le blog.                                                                 |
| Questions                 | Garder (`Faq`).                                                                                                                                                                                                      |

- Titre proposé : **« Des chiffres sûrs pour décider vite »** (surtitre : « Base de connaissances IA »).
- À vérifier avant de mettre le chiffre en héros : que la carte porte bien le lien profond vers la source Insee (guide § 2.5 : source nommée, date, lien).
- Fichiers : `src/app/[locale]/connaissances/_v2027/CorpsListe.tsx`, `contenu-2027.ts`, `public/refonte/pages/actualites-connaissances.css`.

### 5.7 `/fr/presse` (46/80)

Constat : contenu solide (portrait, faits clés, galerie, porte-parole, formulaire), bon héros en deux zones avec bento. Mais : 11,9 écrans en ordinateur et **18,9 en mobile** ; « En bref » de 10 lignes en mobile ; tuiles du héros collées et tronquées (« CommuniquéLancem… », « ParutionsFormaVers… ») ; boutons à deux flèches (C14) ; 8 blocs longs en mobile ; « AXION IA SAS » en clair dans les faits clés et la FAQ (interdit hors mentions légales et CGV : à trancher par Will, une salle de presse peut le justifier) ; plusieurs portraits en extérieur (bord de mer, muret, terrasse) qui ne disent pas « entreprise » (priorité 4) ; formulaire de 14 champs ; « Aucun communiqué » en état vide.

Parti pris : **un dossier de presse ouvert sur un bureau** — fiche d'identité, portrait, citations, tout se prend en un geste.

| Section actuelle                                    | Remplacer par                                                                                                                                                                                                                                     |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Héros : paragraphe encadré + bento                  | Garder les deux zones. Remplacer le paragraphe par 3 faits en pastilles (« Dans vos locaux », « Partout en France », prix de la Journée IA lu de `pricing.ts`). Corriger les tuiles (espace entre étiquette et titre, coupe propre sur 2 lignes). |
| Faits clés                                          | Bandeau de 4 chiffres ou faits en très grand, sur mocha.                                                                                                                                                                                          |
| « Autres portraits » (4 grandes photos + 4 boutons) | Une rangée de vignettes avec un seul bouton « Télécharger les portraits » ; **mettre en premier les photos en situation de travail** (atelier, réunion, visite d'usine : elles existent dans la galerie) et reléguer les portraits en extérieur.  |
| Galerie (12 vignettes + légendes soulignées)        | 6 vignettes + « Voir la galerie » ; légendes en survol ou sous l'image en petit, non soulignées.                                                                                                                                                  |
| Communiqué (filtre + état vide)                     | Masquer le filtre tant qu'il n'y a pas de communiqué ; `EtatVide`.                                                                                                                                                                                |
| Porte-parole                                        | Garder (c'est la meilleure section) ; citation en très grand.                                                                                                                                                                                     |
| Formulaire de 14 champs                             | Étapes du formulaire commun (§ 6.1), ou repli derrière le bouton « Demander une interview ».                                                                                                                                                      |

- Titre proposé : **« L'IA qui rend du temps et de la marge aux dirigeants »** (surtitre : « Salle de presse Axion-IA.com »).
- Mobile : objectif **8 écrans au plus** : portraits et galerie en rangées qui défilent, FAQ fermée, formulaire derrière un bouton, barre collante « Demander une interview ».
- Fichiers : `src/app/[locale]/presse/_v2027/Corps.tsx`, `Morceaux.tsx`, `PhotosFondateur.tsx`, `SectionsPlus.tsx`, `contenu-2027.ts`, `public/refonte/pages/presse.css`.

### 5.8 `/fr/guides` (47/80)

Constat : gabarit liste (C2) ; illustration d'écran correcte mais sous la ligne de flottaison en mobile ; liste vide (« guides en rédaction ») ; 3 liens nus ; bandeau maison.

Parti pris : **un plan de route** — chaque guide est une étape sur un itinéraire dessiné.

| Section actuelle          | Remplacer par                                                                                                                                                         |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Héros pêche + « En bref » | Deux zones : titre + ligne + bouton « Réserver un appel » ; à droite un itinéraire dessiné (ligne pointillée, 3 jalons) qui déborde du bloc vers la section suivante. |
| « Les guides piliers »    | Cartes-jalons posées le long de l'itinéraire, numérotées, durée de lecture en pastille. Vide : `EtatVide` + 3 pastilles-liens (blog, outils, connaissances).          |
| Questions + fin           | Garder ; scène d'entreprise (C1).                                                                                                                                     |

- Titre proposé : **« Pilotez l'IA au lieu de la subir »** (surtitre : « Guides IA pour dirigeants » ; « piloter plutôt que subir » est déjà dans le `h1` et dans le lexique du guide).
- Fichiers : `src/app/[locale]/guides/_v2027/CorpsListe.tsx`, `contenu-2027.ts`, `public/refonte/pages/galerie-guides-stack.css`.

### 5.9 `/fr/retrouvez` (47/80)

Constat : jolie illustration en étoile (un « A » au centre, 6 pictogrammes) et vrai bouton en héros. Mais le fond est faible : paragraphe de 4 à 6 lignes ; 14 cartes-annuaires identiques avec une simple initiale ; une section « technologies » (Claude, ChatGPT, Voyage AI, GitHub « le service qui héberge le code du site ») ; et une section **« Codes demandés par les annuaires » qui affiche du code HTML brut**. 6 blocs longs en ordinateur, 8 en mobile, 9 écrans en mobile. Aucun bénéfice pour un dirigeant.

Parti pris : **une carte de présence** — Axion-IA.com au centre, les lieux où nous trouver autour, reliés.

| Section actuelle                        | Remplacer par                                                                                                                                                              |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Héros                                   | Garder la composition ; paragraphe → une ligne ; pastilles « En ligne : n » et « Bientôt : n » calculées depuis `donnees.ts`.                                              |
| « Où nous trouver » (cartes à initiale) | Deux groupes visuels : **« En ligne »** en cartes pleines (bordure brique, bouton), **« Bientôt »** en une seule ligne de pastilles grises. On divise la hauteur par deux. |
| « Les technologies… »                   | Une rangée de 4 pastilles, phrase en mots de dirigeant (« les outils d'IA avec lesquels nous travaillons ») ; retirer GitHub (aucun intérêt pour le lecteur).              |
| « Codes demandés par les annuaires »    | **Sortir du champ de vision** : accordéon fermé en bas de page, titré « Pour les annuaires » (le lien doit rester dans le HTML servi si l'annuaire l'exige).               |
| Fin « Des gains à identifier »          | Garder, avec scène d'entreprise.                                                                                                                                           |

- Titre proposé : **« Partout où vous cherchez du temps à regagner »** (surtitre : « Retrouvez Axion-IA.com »).
- Mobile : 5 écrans au plus ; « Bientôt » en pastilles ; FAQ fermée.
- Fichiers : `src/app/[locale]/retrouvez/_v2027/Corps.tsx`, `contenu-2027.ts`, `donnees.ts`, `visuels.tsx`, `public/refonte/pages/retrouvez.css`.

### 5.10 `/fr/podcast` (48/80)

Constat : héros centré de texte (« Votre podcast, tourné chez vous », joli souligné à la main) sans image ; **le formulaire de 9 champs arrive avant l'explication** ; paragraphe de 7 lignes sur pêche ; premier bouton d'action à 2 603 px (3 639 px en mobile) ; bandeau maison.

Parti pris : **un plateau de tournage dans une entreprise** — micro, caméra, et le dirigeant chez lui, à son poste.

| Section actuelle                   | Remplacer par                                                                                                                                                                                                            |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Héros centré + formulaire immédiat | Deux zones : titre + ligne + bouton « Demander un tournage » (ancre vers le formulaire) ; à droite scène illustrée (micro sur pied, caméra, dirigeant dans son atelier ou son bureau), onde sonore qui déborde du cadre. |
| Paragraphe pêche + 3 coches        | 3 cartes « Vous repartez avec » : « Tournage dans vos locaux », « Son, image et montage », « Vidéo et audio, libres d'usage », un pictogramme chacune.                                                                   |
| « Comment ça se passe »            | Frise à 3 étapes avec scènes (comme la référence).                                                                                                                                                                       |
| Formulaire                         | Après la frise, sur aplat mocha, en 2 étapes en mobile (entreprise et activité ; puis nom, e-mail, téléphone, ville, consentement).                                                                                      |
| « Pourquoi nous le faisons »       | Citation en très grand sur safran.                                                                                                                                                                                       |

- Titre proposé : **« Faites connaître votre entreprise, sans quitter vos locaux »** (surtitre : « Podcast dirigeants »).
- Fichiers : `src/app/[locale]/podcast/_v2027/Corps.tsx`, `contenu-2027.ts`, `public/refonte/pages/landings-portes.css` (ou la feuille propre à la page, à vérifier dans `FeuillePages2027`), nouveau `visuels.tsx`.

### 5.11 `/fr/recherche` (48/80)

Constat : page d'outil propre (champ, 6 suggestions, 5 entrées, « Pas trouvé ? »). Aucun visuel, titre sans gain, moitié droite vide en 1440.

Parti pris : **une loupe géante** dont la lentille montre les rubriques.

| Section actuelle      | Remplacer par                                                                                                                                                        |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Héros                 | Champ de recherche plus grand (c'est le bouton principal) ; à droite, loupe dessinée (aplats safran et encre) dont la lentille contient 3 pictogrammes de rubriques. |
| « Ou entrez par ici » | Grille bento : « La Journée IA » en grande carte brique avec son prix lu de `pricing.ts`, les 4 autres en petites cartes à pictogramme.                              |
| « Pas trouvé ? »      | Garder.                                                                                                                                                              |

- Titre proposé : **« Trouvez en dix secondes ce qui vous fait gagner du temps »** — si « dix secondes » gêne (chiffre non sourcé), prendre **« Trouvez vite ce qui vous fait gagner du temps »** (surtitre : « Recherche »).
- Fichiers : `src/app/[locale]/recherche/_v2027/Corps.tsx`, `contenu-2027.ts`, `public/refonte/pages/contact-recherche.css`.

### 5.12 `/fr/stack-ia` (50/80)

Constat : bonnes cartes d'outils (icône colorée, une ligne d'usage, groupes « Penser, Produire, Capturer, Construire, Relier »), bonne section « Ce qu'on a écarté ». Mais : gabarit liste (C2), pas de bouton en héros (premier à 3 979 px), **vocabulaire de technicien** (« stack », « doctrine », « Vercel AI SDK », « n8n », « Cursor », « Claude Code »), deux séries de questions qui se répètent (« Questions sur le choix des outils » puis « Notre doctrine, en détail »), liens séparés par un point isolé.

Parti pris : **une boîte à outils ouverte** — chaque outil rangé dans le compartiment de la tâche qu'il accélère.

| Section actuelle          | Remplacer par                                                                                                                                                                                                                                                                                |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Héros pêche + « En bref » | Deux zones : titre + ligne + bouton « Réserver un appel » ; à droite la boîte à outils en coupe (5 compartiments aux couleurs des 5 usages).                                                                                                                                                 |
| « Les outils, par usage » | Garder les cartes ; renommer les groupes par **tâche de dirigeant** (« Rédiger et analyser », « Résumer une réunion », « Relier vos logiciels »…) selon le dictionnaire du guide § 3.3. Replier « Construire » (outils de développeur) dans un accordéon « Pour votre équipe informatique ». |
| « Ce qu'on a écarté »     | Garder, sur mocha, croix en safran.                                                                                                                                                                                                                                                          |
| Deux FAQ                  | Une seule ; les questions de « doctrine » fusionnées, le mot « doctrine » remplacé par « nos règles de choix ».                                                                                                                                                                              |

- Titre proposé : **« Les bons outils d'IA, ceux qui vous rendent des heures »** (surtitre : « Outils IA en entreprise »).
- Fichiers : `src/app/[locale]/stack-ia/_v2027/Corps.tsx`, `contenu-2027.ts`, `public/refonte/pages/galerie-guides-stack.css`.

### 5.13 `/fr/audit/demande` (50/80)

Constat : meilleur titre du lot côté message (« dites-nous ce que vous voulez gagner », souligné à la main) et formulaire visible dès le premier écran en ordinateur. Mais : titre de 5 lignes en 1440 ; « six questions » annoncées pour 15 champs ; en mobile le bouton d'envoi est à plus de 3 écrans ; « Timing souhaité », « 10-20 k€ » ; aucun visuel hors formulaire ; bandeau maison.

Parti pris : **un compteur de gains qui attend d'être rempli** — heures et euros à zéro, « à chiffrer avec vous ».

| Section actuelle                | Remplacer par                                                                                                                                                                                                          |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Héros : titre long + formulaire | Titre raccourci sur 2 lignes ; sous le titre, 3 pastilles « Réponse d'un spécialiste », « Devis écrit », « Rien à payer en ligne » (déjà dans le texte de la page) ; petit visuel de compteur au-dessus du formulaire. |
| Formulaire                      | Trois étapes (§ 6.1) ; l'annonce devient « Trois étapes, deux minutes » **seulement si** la durée est vérifiée, sinon « Trois étapes ».                                                                                |
| « Plutôt en parler ? »          | Garder la carte ; pictogramme téléphone.                                                                                                                                                                               |
| « Avant d'envoyer »             | Garder (`Faq`).                                                                                                                                                                                                        |

- Titre proposé : **« Dites-nous ce que vous voulez gagner »** (surtitre : « Votre audit IA »).
- Fichiers : `src/app/[locale]/audit/demande/_v2027/Corps.tsx`, `public/refonte/pages/audit.css`, `formulaires.css`, `src/components/forms/UnifiedContactForm.tsx`.

### 5.14 `/fr/observatoire-ia` (51/80)

Constat : section « Méthode et limites » sur noir très réussie (4 cartes à pictogramme, limites dites franchement), grand macaron « CC BY 4.0 », bons chiffres de cadrage (16 questions, 13 régions, 30 secteurs, 4 tailles). Mais : titre de 9 mots sur 4 lignes sans gain ; la phrase « L'enquête est en cours… » répétée dans deux sections vides ; filtre de résultats affiché alors qu'il n'y a rien à filtrer ; 5 blocs longs ; bandeau maison.

Parti pris : **un tableau de bord qui se remplit** — jauges et barres, vides aujourd'hui, pleines demain.

| Section actuelle                 | Remplacer par                                                                                                                                                               |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Héros                            | Titre court ; les 4 chiffres de cadrage **dans** le héros, en très grand, à la place du paragraphe ; garder l'illustration et le bouton « Répondre à l'étude ».             |
| « Constats phares » (vide)       | Tant que l'échantillon est insuffisant : une seule section « Résultats à venir » avec jauge de collecte dessinée (sans chiffre inventé) et le bouton. Supprimer le doublon. |
| « Détail par question » (filtre) | Masqué tant qu'il n'y a pas de résultats.                                                                                                                                   |
| « Méthode et limites »           | Garder telle quelle.                                                                                                                                                        |
| « Répondez à l'étude »           | Garder le macaron ; l'incliner légèrement et le faire déborder sur la section suivante.                                                                                     |

- Titre proposé : **« Où en sont vos concurrents avec l'IA ? »** (surtitre : « Observatoire de l'IA dans les entreprises françaises 2026 »).
- Fichiers : `src/app/[locale]/observatoire-ia/_v2027/Corps.tsx`, `Courbe.tsx`, `contenu-2027.ts`, `public/refonte/pages/comparatifs-observatoire.css`.

### 5.15 `/fr/cartographie` (54/80)

Constat : le fond est bon (service par service, frise du déroulé, 3 livrables, exemple en barres clairement étiqueté « fictif »). Mais : gabarit liste (C2) ; pas de bouton en héros (premier à 3 904 px) ; « En bref » de 6 lignes ; bandeau maison alors que le titre de fin est « Une cartographie, chez vous ».

Parti pris : **le plan d'une entreprise vu du dessus** — six services comme six pièces d'un plan, les gains repérés par des épingles.

| Section actuelle          | Remplacer par                                                                                                                                                                                                                                              |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Héros pêche + « En bref » | Deux zones : titre + ligne + bouton « Réserver un appel » + lien « Voir la Journée IA » ; à droite le **plan de l'entreprise** (6 zones : direction, commercial, administratif, production, accueil et clients, ressources humaines) avec épingles safran. |
| « Service par service »   | Fusionner avec le plan : au survol ou au toucher d'une zone, sa carte s'allume. En mobile, plan réduit + 6 pastilles.                                                                                                                                      |
| « Le déroulé »            | Frise reliée par un trait (aujourd'hui 4 points isolés), sur aplat sable.                                                                                                                                                                                  |
| « Un exemple fictif »     | Garder les barres et la mention « Exemple d'illustration : ce n'est pas un résultat client » ; passer la section sur mocha pour le rythme.                                                                                                                 |
| Fin                       | Scène d'entreprise (C1).                                                                                                                                                                                                                                   |

- Titre proposé : **« Voyez où votre entreprise perd du temps et de la marge »** (surtitre : « Cartographie IA de l'entreprise »).
- Fichiers : `src/app/[locale]/cartographie/_v2027/Corps.tsx`, `contenu-2027.ts`, `src/app/[locale]/cartographie/contenu.ts`, `public/refonte/pages/galerie-guides-stack.css`.

### 5.16 `/fr/plan-du-site` (55/80)

Constat : vrai parti pris (organigramme dessiné, pastille safran inclinée « 7 rubriques, 47 liens »), rubriques en cartes à en-tête coloré, bonne carte noire « Pour les moteurs et les assistants d'IA ». Mais : **la page déborde en 390 px** (rendu sur environ 440 px de large : la rangée de pastilles et le bouton « Chercher » sortent de l'écran) ; titre de 4 lignes sans gain ; paragraphe de 4 à 6 lignes ; 8,2 écrans en mobile.

| Section actuelle   | Remplacer par                                                                                                                                              |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Héros              | Garder l'organigramme et la pastille. Titre court, une ligne à la place du paragraphe, champ de recherche comme action principale.                         |
| Débordement mobile | **Priorité** : contraindre la rangée de pastilles (`overflow-x: auto` sur son conteneur, `min-width: 0` sur l'enfant de grille) et empiler champ + bouton. |
| Rubriques          | Garder ; en mobile, rubriques **fermées par défaut** sauf « Prestations » (les en-têtes ont déjà un chevron) : on passe de 8 écrans à 4 environ.           |
| Fin                | Garder.                                                                                                                                                    |

- Titre proposé : **« Allez droit à ce qui vous fait gagner du temps »** (surtitre : « Plan du site »).
- Fichiers : `src/app/[locale]/plan-du-site/_v2027/Corps.tsx`, `contenu-2027.ts`, `visuels.tsx`, `public/refonte/pages/plan-du-site.css`.

### 5.17 `/fr/methodologie` (59/80)

Constat : la plus proche de la référence : ivoire → pêche → mocha → safran → brique foncée → ivoire → mocha ; 4 temps numérotés ; calcul du gain en 5 étapes ; « Bras droit IA » mis en avant sur safran ; règle de remboursement avec sa condition et son lien CGV. Restent : titre coupé « Notre méthode / : de l'audit aux / gains mesurés » ; paragraphe de 3 lignes (6 en mobile) en héros ; l'illustration (courbe à 4 points) est faible et passe sous la ligne de flottaison en mobile ; les 4 cartes de temps portent 4 à 6 lignes de texte chacune ; en mobile elles sont en rangée coupée sans indice de défilement ; section « Bras droit IA » = un encadré de texte sur un grand aplat vide ; 0 animation.

Parti pris : **un chemin à quatre bornes** — la courbe du héros se prolonge et traverse la page.

| Section actuelle              | Remplacer par                                                                                                                                                                                                           |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Héros                         | Titre sur 2 lignes ; le paragraphe devient les 4 temps en pastilles numérotées (« Journée IA », « Rapport chiffré », « Mise en place », « Gains mesurés ») ; la courbe grossit et **déborde** vers la section suivante. |
| « Les 4 temps »               | Une scène illustrée par temps (comme les étapes de la référence) ; texte réduit à la phrase en gras ; le détail derrière « Le détail ». Mobile : pile verticale reliée par la courbe, plus de rangée coupée.            |
| « Chaque gain se calcule »    | Garder ; relier les 5 cases par des flèches ; dernière case (« Des euros par an ») plus grande.                                                                                                                         |
| « Le Bras droit IA »          | Deux zones : texte à gauche, visuel à droite (un assistant sur un écran de bureau, à dessiner) ; bouton « Voir le détail du Bras droit IA ».                                                                            |
| « Notre façon de travailler » | 3 pictogrammes ; la carte de remboursement en plus grand, montant lu du code.                                                                                                                                           |

- Titre proposé : **« De l'audit aux gains mesurés, en quatre temps »** (surtitre : « Notre méthode »).
- Fichiers : `src/app/[locale]/methodologie/_v2027/Corps.tsx`, `contenu-2027.ts`, `visuels.tsx`, `public/refonte/pages/methodo-transparence.css`.

### 5.18 `/fr/centre-aide` (60/80)

Constat : la mieux tenue : héros en deux zones avec illustration (bulles « ? » et « ✓ »), 2 chiffres (6 questions, 6 thèmes), champ de recherche, **grille de 6 cartes en aplats francs** (safran, mocha, brique, pêche, noir, sable), liste de questions en cartes. Restent : titre sans gain, paragraphe de 3 lignes (5 en mobile) qui énumère les thèmes déjà montrés dessous, pas de bouton, « 1 article » sur chaque carte (compteur qui dessert), un terme de technicien dans un résumé (nom de l'hébergeur et de la ville du centre de données), 0 animation.

| Section actuelle         | Remplacer par                                                                                                                          |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| Héros                    | Titre de gain ; supprimer le paragraphe (une ligne) ; champ de recherche plus large, action principale ; lien discret « Nous écrire ». |
| Grille des thèmes        | Garder ; tailles inégales (2 grandes, 4 petites) ; masquer le compteur tant qu'il vaut 1.                                              |
| « Toutes les questions » | Garder ; remplacer le détail d'hébergement par « hébergé dans l'Union européenne ».                                                    |
| Fin                      | Garder ; ajouter le bouton « Réserver un appel » à côté de « Nous écrire ».                                                            |

- Titre proposé : **« Vos réponses en une minute, pour décider sans attendre »** — ou, sans durée : **« Des réponses courtes pour décider sans attendre »** (surtitre : « Centre d'aide »).
- Fichiers : `src/app/[locale]/centre-aide/_v2027/CorpsAide.tsx`, `contenu-2027.ts`, `structure-2027.ts`, `public/refonte/pages/aide.css`.

## 6. Formulaires longs en mobile : découpage en étapes

Principes communs aux trois formulaires :

- Chaque étape tient dans **un écran de 390 × 844** ; le bouton « Continuer » (puis « Envoyer ») est dans une **barre collante en bas**, à portée de pouce, avec « Retour » en lien discret.
- Progression visible en haut (« Étape 2 sur 3 », pastilles pleines ou vides).
- Le champ en erreur garde le lecteur sur son étape, message sous le champ, focus posé dessus.
- **Sans JavaScript, tout le formulaire reste visible et envoyable** (les étapes sont des `<fieldset>` montrés ensemble par défaut ; le découpage est une amélioration).
- En ordinateur, garder une seule page en deux colonnes (pas d'étapes au-dessus de 768 px).
- Cibles de 44 px (C7), pictogrammes du socle à la place des émojis (C6).
- Le contrôle anti-robot et le champ piège restent dans la dernière étape.

### 6.1 `/fr/audit/demande` (15 champs → 3 étapes)

| Étape               | Champs                                                                                                                                      | Bouton             |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| 1. Votre besoin     | « Votre message » (ce que vous voulez gagner), pièces jointes repliées derrière « Ajouter un document »                                     | Continuer          |
| 2. Votre entreprise | Société, ville, puis facultatifs repliés : effectif, secteur, « Quand souhaitez-vous commencer ? » (au lieu de « Timing souhaité »), budget | Continuer          |
| 3. Vous joindre     | Civilité, prénom, nom, e-mail, téléphone, consentement                                                                                      | Envoyer ma demande |

### 6.2 `/fr/interventions/demande` (17 champs → 3 étapes)

| Étape               | Champs                                                                   | Bouton             |
| ------------------- | ------------------------------------------------------------------------ | ------------------ |
| 1. Votre sujet      | Les 6 pastilles de sujet (2 colonnes, 48 px de haut) + « Votre message » | Continuer          |
| 2. Votre entreprise | Société, ville, détails facultatifs repliés, pièces jointes repliées     | Continuer          |
| 3. Vous joindre     | Civilité, prénom, nom, e-mail, téléphone, consentement                   | Envoyer ma demande |

Les trois pictogrammes « Vous décrivez, nous lisons, nous répondons » servent de barre de progression.

### 6.3 `/fr/avis/deposer` (23 champs → 4 étapes)

| Étape             | Champs                                                                                              | Bouton           |
| ----------------- | --------------------------------------------------------------------------------------------------- | ---------------- |
| 1. Votre note     | 5 étoiles de 56 px, prestation, mois et année sur une ligne                                         | Continuer        |
| 2. Votre avis     | Texte (les 3 questions d'aide en pastilles au-dessus du champ, pas en texte gris), titre facultatif | Continuer        |
| 3. Vous           | Prénom, nom, e-mail ; « Précisions facultatives » repliées                                          | Continuer        |
| 4. Photo et envoi | Photo facultative (bouton « Passer »), type de photo, consentement                                  | Envoyer mon avis |

Le bloc code QR est masqué sous 768 px.

Fichiers pour les trois : `src/components/forms/UnifiedContactForm.tsx` (6.1 et 6.2), le formulaire d'avis appelé par `avis/deposer/_v2027/CorpsDeposer.tsx` (6.3), `public/refonte/pages/formulaires.css`, `avis.css`.

## 7. Ordre de travail conseillé

1. **Socle d'abord** : C1 (bandeau de fin), C9 (barre collante), C11 (état vide), C8 (apparition et survol), C12 (titres), C6 et C7 (formulaire commun). Ces six chantiers touchent 16 pages sur 18.
2. **Corrections rapides et sûres** : débordement de `/plan-du-site` en 390 px, tuiles et doubles flèches de `/presse` (C14), lien « ‹ Accueil » en double (C4), code QR en mobile sur `/avis/deposer`.
3. **Les cinq pages du gabarit liste** ensemble (C2), en donnant à chacune son héros : cartographie, stack-ia, guides, connaissances, actualites.
4. **Pages les plus faibles** : ils-parlent-de-nous, avis, avis/deposer, interventions/demande, podcast.
5. **Finitions** : presse, retrouvez, observatoire-ia, recherche, audit/demande, methodologie, centre-aide.

## 8. Décisions à demander à Will

1. « AXION IA SAS » dans le pied de page (droit d'auteur) et dans la salle de presse : exception admise ou à retirer ?
2. Les 18 titres de gain proposés au § 5 (chacun garde le mot-clé actuel en surtitre).
3. `/fr/ils-parlent-de-nous` : la garder éteinte tant qu'il n'y a aucun passage réel ?
4. `/fr/retrouvez` : sortir la section « Codes demandés par les annuaires » de la vue (accordéon fermé) ?
5. `/fr/stack-ia` : replier les outils de développeur derrière « Pour votre équipe informatique » ?
6. Mesures restant à faire en production pour clore le point 8 : LCP mobile, CLS et contrastes des 18 pages.
