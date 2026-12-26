# Audit de qualité visuelle, refonte 2027 : lot 2 « ressources »

Audit du 22/12/2026, sans aucune modification du code des pages. Grille : `refonte-2027/BRIEF-QUALITE-FABLE.md` (dépôt des plans), avec la charte `docs/charte/CHARTE-AXION-IA-COM.md`.

## 0. À lire d'abord

### Sources

| Source                                                                                       | État                                                                                                                                       |
| -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Brief qualité (`axion-plans-prive`, `main`, `refonte-2027/BRIEF-QUALITE-FABLE.md`)           | lu en entier                                                                                                                               |
| Charte (`docs/charte/CHARTE-AXION-IA-COM.md`)                                                | lue : § 1 (pages visuelles, règles V1 à V12), § 4 et 4 bis (couleurs, gris), § 6 (proportions, rythme), liste des détails D et des blocs B |
| Guide de conviction (`axion-plans-prive`, `pc/guide-conviction`)                             | lu : § 0, § 2 (offre, prix, chiffres permis), § 2 bis, § 3.1                                                                               |
| Page de référence `/fr/devenir-commercial-ia` (`_v2027/Corps.tsx`, `landing-apporteurs.css`) | capturée et regardée en 1440 et 390 px                                                                                                     |

Aucune source n'était inaccessible.

### Conditions de capture (à connaître pour lire les notes)

- **La production n'était pas joignable** depuis la session (le réseau de la session refuse `axion-ia.com`). Tout a été capturé sur le site lancé en développement, au commit `ab8d1bc2` de `main`, base de données factice (`stub.invalid`). Depuis, `main` a reçu #4416 (35 lignes de plus dans `socle-2027.css` : appui des boutons, repère « + » des questions) : sans effet sur les constats ci-dessous.
- **Pages éteintes** : vues dans leur version v2027 par le mécanisme d'aperçu (`src/lib/refonte/apercu.ts`), forcé en local par une retouche non commitée. `src/lib/refonte/pages.ts` n'a pas été touché.
- **Blog** : le dépôt ne contient aucun article (ils vivent dans la base de production). La liste et l'article ont été vus avec l'article d'exemple figé du dépôt (`blog/apercu-gabarit/[gabarit]/exemple-article.ts`), injecté en local, sans gabarit (`BLOG_GABARITS_V2` éteint). Les notes du blog jugent donc la mise en page, pas le contenu réel.
- **Captures** : Playwright, page entière et premier écran seul, 1440 × 900 et 390 × 844, puis un passage de mesures à 360 × 740. Chaque capture a été regardée. Elles ne sont pas dans le dépôt (livraison en un seul fichier).
- **Non mesuré** : LCP, INP, CLS (un serveur de développement ne donne pas de temps fiable, cf. `AGENTS.md`) ; focus au clavier. La note du point 8 repose sur ce qui a été mesuré : contrastes (axe-core 4.11, règle `color-contrast`, dans `<main>`, aux deux largeurs), débordements, cibles tactiles, dimensions des images, défauts d'affichage.

### Ce que couvre réellement le lot

| Adresse demandée                            | Ce qui répond                                                                                                                                | Clé (`pages.ts`)                   | État public  |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- | ------------ |
| `/fr/ressources`                            | page v2027                                                                                                                                   | `ressources`                       | en ligne     |
| `/fr/faq`                                   | page v2027                                                                                                                                   | `faq`                              | en ligne     |
| `/fr/glossaire`                             | page v2027                                                                                                                                   | `glossaire`                        | en ligne     |
| `/fr/guide-ia`                              | page v2027                                                                                                                                   | `guide-ia`                         | en ligne     |
| `/fr/roi`                                   | page v2027                                                                                                                                   | `simulateur`                       | en ligne     |
| `/fr/cas-concrets` et ses fiches            | **redirection 301 vers `/fr/methodologie`** (`next.config.ts`, cas concrets éteints le 08/11/2026, retrait juridique). Aucune page à juger.  | aucune                             | redirigé     |
| `/fr/comparaisons` et fiche                 | pages v2027 vues en aperçu                                                                                                                   | `comparatifs`, `comparatif-fiche`  | **éteintes** |
| `/fr/secteurs` et fiche                     | pages v2027                                                                                                                                  | `secteurs`, `secteur`              | en ligne     |
| `/fr/blog` et article                       | pages v2027 (données d'essai)                                                                                                                | `blog`, `blog-article`             | en ligne     |
| `/fr/pour/tpe`, `/pme`, `/eti`              | pages v2027, un seul gabarit                                                                                                                 | `pour-tpe`, `pour-pme`, `pour-eti` | en ligne     |
| `/fr/ce-que-l-ia-fait` et un cas            | pages v2027 vues en aperçu (404 pour le public)                                                                                              | `cas-usage-hub`, `cas-usage`       | **éteintes** |
| `/fr/interventions`                         | **redirection 308 vers `/fr/formations`** (pas de page propre). `/fr/formations` est notée pour information.                                 | `formations`                       | redirigé     |
| `/fr/interventions/dirigeants` (page fille) | page v2027 vue en aperçu. Doublon déclaré de `/fr/un-a-un` (canonique), redirection proposée dans `docs/refonte/PROPOSITION-REDIRECTION.md`. | `interventions`                    | **éteinte**  |

Fiches retenues : `/fr/comparaisons/cabinet-ia-vs-saas-generique`, `/fr/secteurs/comptabilite_finance`, `/fr/ce-que-l-ia-fait/trier-les-e-mails`.

### Verdict en une ligne

**Aucune page du lot n'atteint 9 sur les huit points.** Les couleurs sont tenues (jetons partout, aucun bleu, aucun défaut de contraste relevé). Ce qui manque : un premier écran qui annonce un gain sans paragraphe, de vraies différences entre pages voisines, un mobile réellement allégé, et de la vie (inclinaisons, chevauchements, mouvement). Six défauts d'affichage sont à corriger tout de suite (§ 5).

---

## 1. La page de référence : ce qui la rend réussie

`/fr/devenir-commercial-ia`, 1440 et 390 px.

- **Premier écran** : trois mots (« Présentez. _Soyez payé._ »), puis **500 € HT en géant orange brique**. Le chiffre est le visuel. Une illustration propre à la page à droite (personnage, bulle « Payé. »). Un bouton principal, un secondaire en contour.
- **Rythme des fonds**, tous différents : ivoire en dégradé pêche, **mocha**, pêche vif, **safran**, sable, **brique foncé**, ivoire, **mocha**. Trois aplats forts sur huit sections : la page ne reste jamais deux écrans sur du clair.
- **Peu de mots** : 408 mots à l'ordinateur, 351 au téléphone, médiane de 12 mots par paragraphe, aucun bloc de plus de 3 lignes à l'ordinateur.
- **Chaque section est un objet** : 4 cartes à scène illustrée numérotées, 3 cartes à chiffre (600 €, 2 000 €), un « 500 € » géant sur brique, 3 tuiles brique à pictogramme.
- **Un mot en italique serif de couleur par titre**, partout.
- **Mobile composé à part** : textes raccourcis (« À votre nom. Prête à partager. »), cartes empilées à illustration plein cadre, bouton à 639 px (dans le premier écran), barre d'appel fixe en bas.
- Limites vues : deux sections (« Votre page web », « Votre espace ») réduites à un titre quand leurs captures manquent ; aucune animation d'entrée.

C'est ce registre (un chiffre ou un objet géant, des aplats forts qui alternent, 400 mots, un mobile réécrit) qui sert d'étalon ci-dessous.

---

## 2. Notes par page

Points du brief : **1** premier écran · **2** texte et visuel · **3** message de gain · **4** couleurs et style · **5** modernité · **6** mobile · **7** ordinateur · **8** technique.

| Page                                     | 1   | 2   | 3   | 4   | 5   | 6   | 7   | 8   | Moyenne |
| ---------------------------------------- | --- | --- | --- | --- | --- | --- | --- | --- | ------- |
| `/fr/interventions/dirigeants`           | 6   | 6   | 7   | 6   | 4   | 6   | 5   | 6   | 5,8     |
| `/fr/blog/<article>`                     | 6   | 6   | 6   | 8   | 6   | 5   | 6   | 5   | 6,0     |
| `/fr/ce-que-l-ia-fait` (hub)             | 6   | 6   | 6   | 7   | 6   | 8   | 5   | 7   | 6,4     |
| `/fr/glossaire`                          | 6   | 6   | 5   | 7   | 6   | 6   | 7   | 8   | 6,4     |
| `/fr/ressources`                         | 6   | 7   | 6   | 8   | 6   | 6   | 6   | 8   | 6,6     |
| `/fr/faq`                                | 6   | 7   | 5   | 7   | 7   | 8   | 6   | 7   | 6,6     |
| `/fr/pour/eti`                           | 7   | 6   | 8   | 8   | 7   | 5   | 7   | 8   | 7,0     |
| `/fr/comparaisons` (liste)               | 7   | 8   | 5   | 7   | 6   | 7   | 8   | 8   | 7,0     |
| `/fr/comparaisons/<fiche>`               | 7   | 8   | 6   | 8   | 6   | 5   | 8   | 8   | 7,0     |
| `/fr/blog` (liste)                       | 6   | 7   | 6   | 7   | 7   | 8   | 7   | 8   | 7,0     |
| `/fr/pour/tpe`                           | 7   | 6   | 9   | 8   | 7   | 5   | 7   | 8   | 7,1     |
| `/fr/pour/pme`                           | 7   | 6   | 9   | 8   | 7   | 5   | 7   | 8   | 7,1     |
| `/fr/secteurs` (liste)                   | 6   | 8   | 8   | 8   | 8   | 6   | 8   | 7   | 7,4     |
| `/fr/roi`                                | 7   | 8   | 7   | 9   | 8   | 7   | 6   | 8   | 7,5     |
| `/fr/guide-ia`                           | 8   | 7   | 7   | 8   | 8   | 8   | 7   | 7   | 7,5     |
| `/fr/ce-que-l-ia-fait/trier-les-e-mails` | 8   | 8   | 8   | 8   | 8   | 7   | 6   | 8   | 7,6     |
| `/fr/secteurs/comptabilite_finance`      | 8   | 8   | 9   | 8   | 8   | 7   | 7   | 7   | 7,8     |
| _Pour information :_ `/fr/formations`    | 8   | 9   | 9   | 9   | 9   | 9   | 8   | 8   | 8,6     |

`/fr/cas-concrets` (liste et fiche) : non noté, redirigé.

### Mesures relevées dans le rendu

« Blocs longs » = paragraphes ou éléments de liste de **plus de 3 lignes et d'au moins 20 mots**, sans visuel à l'intérieur, visibles (questions repliées exclues). Ordinateur 1440 / téléphone 390.

| Page                     | Mots visibles (ord. / tél.) | Blocs longs (ord. / tél.) | Plus long bloc au téléphone | Bouton principal du héros (bas, en px : ord. / tél.) | Visuel du héros au téléphone        |
| ------------------------ | --------------------------- | ------------------------- | --------------------------- | ---------------------------------------------------- | ----------------------------------- |
| Référence apporteurs     | 408 / 351                   | 0 / 3                     | 6 lignes                    | 798 / 639                                            | sous le bouton, 358 × 298           |
| ressources               | 237 / 237                   | 1 / 1                     | 7 lignes                    | 655 / 568                                            | 180 × 152, sous le bouton           |
| faq                      | 481 / 261                   | 1 / 0                     | aucun                       | **aucun bouton** (champ de recherche)                | 180 px, sous le cachet              |
| glossaire                | 571 / 357                   | 1 / 3                     | 9 lignes                    | **aucun bouton**                                     | 180 px, coupé par le pli (664-844)  |
| guide-ia                 | 836 / 516                   | 5 / 3                     | 11 lignes                   | 722 / 358                                            | vignette en haut à gauche           |
| roi                      | 546 / 368                   | 2 / 2                     | 6 lignes                    | le simulateur tient lieu de bouton                   | simulateur, à partir de 390 px      |
| comparaisons (liste)     | 386 / 386                   | 1 / 2                     | 8 lignes                    | 611 / 480                                            | 358 × 281, au ras du pli (564-846)  |
| comparaisons (fiche)     | 612 / 611                   | 1 / 2                     | 8 lignes                    | 612 / 521                                            | 358 × 230 (605-835)                 |
| secteurs (liste)         | 420 / 406                   | 2 / 3                     | 7 lignes                    | 698 / 579                                            | **aucun**                           |
| secteurs (fiche)         | 494 / 494                   | 2 / 3                     | 8 lignes                    | 629 / 649                                            | photo coupée par le pli (774-997)   |
| blog (liste)             | 673 / 522                   | 2 / 2                     | 7 lignes                    | **aucun bouton** (recherche)                         | image à la une, 358 × 201 (657-859) |
| blog (article)           | 453 / 250                   | 1 / 3                     | 6 lignes                    | sans objet                                           | image 390 × 219                     |
| pour/tpe                 | 900 / 906                   | 5 / 7                     | 8 lignes                    | 640 / 521                                            | 342 × 228, coupé (638-866)          |
| pour/pme                 | 889 / 895                   | 5 / 7                     | 8 lignes                    | 640 / 545                                            | coupé (662-890)                     |
| pour/eti                 | 893 / 899                   | 5 / 7                     | 8 lignes                    | 724 / 545                                            | coupé (662-890)                     |
| ce-que-l-ia-fait (hub)   | 678 / 381                   | 2 / 2                     | 8 lignes                    | 630 / 556                                            | mini-schéma sous le bouton          |
| trier-les-e-mails        | 572 / 524                   | 2 / 2                     | 8 lignes                    | 626 / 487                                            | coupé (564-894)                     |
| interventions/dirigeants | 252 / 201                   | 0 / 0                     | aucun                       | **870** (héros de 934 px) / 624                      | **hors écran** (819-1058)           |
| formations               | 319 / 189                   | 0 / 0                     | aucun                       | 775 / 341                                            | 358 × 239 (448-687), visible        |

Autres relevés, toutes pages :

- **Couleurs** : aucune couleur écrite en dur dans les feuilles du lot (0 code hexadécimal, 0 `rgb()`). Toutes les couleurs opaques rendues correspondent à un jeton de `globals.css`. Aucun bleu. Restent des teintes fabriquées par `color-mix()` qui ne portent pas de nom dans la charte (§ 4, défaut C12).
- **Contrastes** : 0 défaut relevé par axe-core dans `<main>`, aux deux largeurs, sur les 19 pages (limite de l'outil : le texte posé sur un dégradé ou une image n'est pas évalué).
- **Débordement horizontal** : aucun à 360, 390 et 1440 px, sauf l'article de blog (+310 px à 390, + 340 px à 360).
- **Images** : toutes ont `width` et `height`, sauf une image de l'article de blog.
- **Mouvement** : aucune animation active sur 13 pages sur 19 ; quelques-unes sur `roi`, les deux pages secteur (téléphone) et les deux pages « Ce que l'IA fait ». En mouvement réduit : 0 partout (respecté).
- **Interdits du point 9** : aucun trouvé dans les contenus du lot (recherche dans les fichiers `contenu-2027.ts` et les corps). Le seuil « 10 000 € HT » affiché vient d'une constante du code (`src/content/journee-ia-commun.ts`).

---

## 3. Constats et plans de reprise, de la pire à la meilleure

Règles communes à tous les plans :

- **Aucun chiffre nouveau.** Les seuls chiffres cités sont déjà dans le code ou sur la page : 1 490 € HT, seuil de 10 000 € HT (avec sa condition et le lien CGV), 15 personnes, 4 h, 90 jours, 105 mots, 87 réponses, 8 sujets, 40 pages, 13 outils, 10 secteurs, 24 tâches, 7 h, 218 jours, 60 %, 40 % / 53 % / 38 % (Baromètre France Num 2026), 4 / 9 / 8 formations.
- **SEO et GEO intacts** (priorité 3 du brief) : le texte du `h1` actuel reste dans le `h1`, en sur-titre de petite taille au-dessus de la ligne de gain (défaut C2) ; « En bref » reste dans le HTML avec son `id` (`axion-direct-answer`), il change seulement de place ou devient repliable ; `title`, description, canonique, JSON-LD et liens internes ne changent pas. Les titres proposés sont à valider par Will avant d'être écrits.
- **Charte** : chaque section refaite est un bloc B du § 8 bis (cité entre parenthèses), fonds alternés (V5), un mot en italique serif par titre.

### 3.1 `/fr/interventions/dirigeants` (5,8) · éteinte

**Vu.** Le bon titre (« pilotez, ne subissez plus ») et une bonne ligne d'appui, puis tout retombe : une carte blanche de 46 mots sur 5 lignes, deux pastilles, deux boutons ; le héros fait 934 px, le bouton principal finit à 870 px (au ras du pli, sous le bandeau cookies). L'illustration (loupe, sablier, courbe) est posée comme un rectangle sans cadre. Ensuite cinq sections ivoire ou sable, dont deux sable de suite : 4 mini-cartes de cinq mots, **une section qui ne contient qu'une seule carte en demi-largeur**, 3 cartes de format, 3 questions en demi-largeur, des pilules. Aucun aplat fort avant le bandeau final, aucun chiffre mis en scène, aucun déroulé, pas de Bras droit IA. 252 mots, 4 527 px : la page paraît vide plutôt que légère. Au téléphone, « En bref » replié est une boîte blanche sans repère, l'illustration est hors du premier écran.

**Défaut d'affichage.** Le bouton « Demander cette journée » a son texte collé au contour (aucune marge intérieure).

**Décision à prendre avant tout travail.** La page est un doublon déclaré de `/fr/un-a-un` (canonique ailleurs, redirection proposée). Si la redirection est retenue, ne pas la reprendre : corriger seulement le bouton pour les trois autres pages filles qui partagent `CorpsIntervention.tsx`.

**Plan de reprise (si la page reste).** Parti pris : _le bureau du dirigeant, une seule chaise_ ; tout est au singulier.

| Section                  | Aujourd'hui                                      | À faire                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------------ | ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Héros                    | titre, appui, paragraphe, 2 pastilles, 2 boutons | Sur-titre « Coaching IA pour dirigeants » ; ligne de gain « **Pilotez**, ne subissez plus » ; appui actuel gardé. Sortir « En bref » sous le héros (bande sable). Un bouton principal ; « Demander cette journée » en lien discret. Chiffre mis en scène à droite : « **1** dirigeant · **1** journée » en géant sur aplat mocha incliné (D16), l'illustration actuelle dans une arche (D5). Hauteur visée : 760 px. |
| Ce que vous emportez     | 4 mini-cartes                                    | Une « note de cadrage » dessinée : feuille blanche inclinée de 2°, quatre lignes cochées (secteur, leviers, priorités, note à votre nom), tampon rond « À votre nom » (D10). Bloc B16.                                                                                                                                                                                                                               |
| Le format                | 1 carte seule                                    | Fusionner avec la section suivante.                                                                                                                                                                                                                                                                                                                                                                                  |
| Une personne ou l'équipe | 3 cartes                                         | Comparatif visuel à 3 colonnes (B6) sur **aplat safran** : « 1 personne · sur devis », « Une équipe · 1 490 € HT », « Un groupe · sur devis », la colonne coaching en encre, plus haute et débordante ; la tuile « Vision IA stratégique · 5 à 10 leviers classés » y entre comme détail.                                                                                                                            |
| (nouveau) Déroulé        | absent                                           | Section **mocha**, frise à 3 galets (B4) avec les mots déjà écrits : « prendre de la hauteur », « classer les leviers », « repartir avec des priorités claires ».                                                                                                                                                                                                                                                    |
| Questions                | demi-largeur                                     | Modèle à deux colonnes du socle (C6).                                                                                                                                                                                                                                                                                                                                                                                |
| Pour aller plus loin     | pilules sur sable                                | Passer sur ivoire, ou fondre dans le bandeau final.                                                                                                                                                                                                                                                                                                                                                                  |

Mobile : appui d'une ligne, bouton, puis le chiffre « 1 dirigeant · 1 journée » avant l'illustration ; « En bref » en `details` avec repère « + » ; barre d'appel fixe.

Fichiers : `src/app/[locale]/interventions/coaching-decouverte/_v2027/CorpsIntervention.tsx` et `config-intervention.ts`, `src/app/[locale]/interventions/dirigeants/_v2027/contenu-2027.ts`, `public/refonte/pages/interventions.css`. Les trois autres pages filles héritent : les regarder après.

### 3.2 `/fr/blog/<article>` (6,0) · en ligne (vue sur l'article d'exemple)

**Vu.** En-tête propre : rubrique en capitales brique, titre fort, chapô, signature de Williams Jullin avec photo, grande image arrondie. Le corps déçoit : à l'ordinateur, un sommaire à gauche, une colonne de lecture d'environ 500 px, **et le tiers droit vide** ; deux encadrés pêche (« Point clé », « L'essentiel ») qui disent presque la même chose l'un sous l'autre ; le tableau n'a aucune mise en forme ; aucun appel à l'action avant le bas de page. Au téléphone, bonne idée (sections en accordéons numérotés, 250 mots au lieu de 453), mais **la page déborde de 310 px** : un lien long n'est pas coupé, le navigateur dézoome toute la page.

**Plan de reprise.** Parti pris : _un article se lit comme un dossier annoté_, avec une marge utile.

| Zone                 | À faire                                                                                                                                                                                                                       |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Débordement          | `overflow-wrap: anywhere` sur `.a-txt` (paragraphes, liens, cellules) ; tableau dans un conteneur à défilement horizontal propre (`overflow-x: auto`, bord arrondi).                                                          |
| Tableau              | Style du socle : en-tête mocha à texte ivoire, lignes alternées sable, première colonne en gras. Au téléphone : une carte par ligne.                                                                                          |
| Point clé, essentiel | Un seul encadré « L'essentiel » en tête (aplat safran, pictogramme, corps 20 px). Si les deux champs existent, le point clé devient la phrase d'accroche et l'essentiel la liste dessous.                                     |
| Colonne droite       | À l'ordinateur, grille à 3 colonnes : sommaire collant, texte (62 caractères au plus), **marge droite collante** : carte « La Journée IA · 1 490 € HT · dans vos locaux » avec bouton « Réserver un appel », puis le partage. |
| Fil de l'article     | Après la 2ᵉ section, un bandeau incliné (D15) d'une ligne vers la Journée IA. Les citations gardent leur serif brique.                                                                                                        |
| Premier écran        | Rapprocher l'image : ligne d'auteur sur une ligne, image visible aux deux tiers à 1440 × 900.                                                                                                                                 |
| Mobile               | Marge entre « Point clé » et « L'essentiel » ; barre d'appel fixe déjà présente à garder.                                                                                                                                     |

Fichiers : `src/app/[locale]/blog/_v2027/CorpsArticle.tsx`, `public/refonte/pages/blog.css` (bloc `.a-*`), `public/refonte/pages/blog-gabarit-*.css`. À revoir ensuite sur un vrai article de la base, gabarits allumés.

### 3.3 `/fr/ce-que-l-ia-fait` (hub) (6,4) · éteinte

**Vu.** L'idée est la bonne (montrer l'IA qui prépare et le dirigeant qui valide, avec une démonstration animée), l'exécution est inégale. Le héros reprend le gabarit des comparatifs (voir C5) avec un paragraphe de 35 mots en carte et un visuel sage. La démonstration animée, meilleure pièce de la page, est une colonne de 350 px perdue au centre de 1440 px, suivie d'un paragraphe de 60 mots. Puis un mur de 9 petites cases de fonctions « en préparation », une section « selon votre organisation » faite de **six phrases nues en trois colonnes** (l'écran le plus pauvre du lot), et une carte « Mise en place » presque vide à côté de la carte brique de la Journée IA. Titres tous en forme de question, alignements mêlés (centré, à gauche), tailles de titres inégales. Le téléphone est bien allégé (381 mots contre 678).

**Plan de reprise.** Parti pris : _la pile « À valider »_ : tout ce que l'IA prépare arrive dans une corbeille, et le dirigeant coche.

| Section                  | À faire                                                                                                                                                                                                                                                                                                                                                          |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Héros                    | Sur-titre « Ce que l'IA fait pour vous » ; ligne de gain « L'IA prépare, vous validez : **des heures rendues** chaque semaine » ; un bouton. **La démonstration animée monte dans le héros**, à droite, grande (520 px), à la place de la carte statique. Fond propre à la page : aplat mocha (pas le dégradé pêche des comparatifs). « En bref » sous le héros. |
| Comment l'IA prépare     | Devient un schéma de parcours à 4 nœuds sur toute la largeur (B13) : reçu → préparé → prêt → validé, chaque nœud avec l'objet de la démonstration. Le paragraphe de 60 mots passe en légende de 2 lignes.                                                                                                                                                        |
| Quelles tâches           | Grille bento (B10) : les 3 cas publiés en grandes tuiles illustrées (une vedette, deux moyennes, reprise des visuels des pages de cas), les 9 fonctions en préparation en une rangée de pastilles à pictogramme sous un seul libellé « Bientôt ».                                                                                                                |
| Selon votre organisation | 6 tuiles à pictogramme en couleurs de rôle (D21), chacune liée à `/fr/pour/<public>` et reprenant l'illustration de la page liée en vignette. Plus aucune phrase nue.                                                                                                                                                                                            |
| Par où commencer         | Avant / après en deux cartes (B5) : « D'abord : la Journée IA · 1 490 € HT » (brique, avec la phrase du seuil et sa condition), flèche, « Ensuite : la mise en place · sur devis écrit » (encre, pleine, avec 3 coches). Plus de carte vide.                                                                                                                     |
| Titres                   | Tous alignés à gauche, même taille ; garder la forme de question (utile aux moteurs) mais un mot serif par titre.                                                                                                                                                                                                                                                |

Mobile : garder l'allègement actuel ; la démonstration juste sous le bouton, en 300 px de haut.

Fichiers : `src/app/[locale]/ce-que-l-ia-fait/_v2027/Corps.tsx`, `contenu-2027.ts`, `donnees.ts`, `sprites.tsx`, `public/refonte/pages/cas-usage-hub.css`. Rappel : les clés `cas-usage-hub` et `cas-usage` s'allument ensemble.

### 3.4 `/fr/glossaire` (6,4) · en ligne

**Vu.** **Même squelette que la FAQ, bloc pour bloc** : héros en aplat brique, champ de recherche, cachet safran incliné (« 105 mots, 10 familles »), carte « En bref », visuel rond à pointillés, tuiles bento de 10 couleurs, bande mocha de cartes, accordéons sur sable, bandeau de nuit. C'est exactement ce que le brief interdit entre pages voisines. Le visuel « A–Z en clair » est propre à la page mais purement typographique. « Six mots pour commencer » : six cartes de texte tronqué, sans pictogramme. « Comment lire ce glossaire » : **un bloc de 67 mots sans aucun visuel**, 9 lignes au téléphone. Au téléphone, « En bref » reste déplié (6 lignes) alors que la FAQ le retire, et le visuel est coupé par le pli.

**Plan de reprise.** Parti pris : _le dictionnaire qu'on feuillette_ : des onglets alphabétiques et des fiches.

| Section                | À faire                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Héros                  | Changer de fond pour se distinguer de la FAQ : **encre**, avec une pile de trois fiches de définition inclinées qui se chevauchent à droite (un mot réel du glossaire sur chaque fiche : « Agent IA », « Hallucination », « AI Act », avec leur première ligne). Sur-titre « Glossaire de l'IA en entreprise » ; ligne de gain « **105 mots** pour piloter vos projets sans jargon » ; le champ de recherche est l'action principale, avec un vrai bouton « Chercher ». « En bref » sous le héros, replié au téléphone. |
| Choisissez une famille | Garder les tuiles, mais sur 4 couleurs au plus (C12) et en tailles inégales : la famille « Fondamentaux » en tuile vedette double.                                                                                                                                                                                                                                                                                                                                                                                      |
| Six mots               | Six fiches à pictogramme (un par mot), première ligne de définition entière au lieu d'un texte coupé par « … », légère inclinaison alternée (D16), sur safran au lieu de mocha (la FAQ garde le mocha).                                                                                                                                                                                                                                                                                                                 |
| Comment lire           | Remplacer le bloc de 67 mots par 3 pas numérotés à galets (B4) : « Vous découvrez : les six mots », « Vous préparez un projet : Usages et Sécurité », « Un mot vous échappe : la recherche ». Le texte complet reste dans un « En savoir plus » replié.                                                                                                                                                                                                                                                                 |
| Les 105 mots           | Ajouter un rail alphabétique collant (A à Z) au-dessus des accordéons ; à l'ordinateur, deux colonnes d'accordéons.                                                                                                                                                                                                                                                                                                                                                                                                     |
| Pour aller plus loin   | Ajouter la tuile Bras droit IA du socle (C10).                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |

Mobile : héros en 3 éléments (titre, recherche, cachet), fiches du visuel en bandeau horizontal de 120 px sous la recherche.

Fichiers : `src/app/[locale]/glossaire/_v2027/Corps.tsx`, `contenu-2027.ts`, `Pictos.tsx`, `RechercheMots.tsx`, `public/refonte/pages/glossaire.css`, `public/refonte/pages/glossaire-ressources.css` (feuille partagée avec `ressources` : vérifier les deux pages).

### 3.5 `/fr/ressources` (6,6) · en ligne

**Vu.** Héros sur encre, propre, mais le titre nomme la rubrique (« Ressources IA pour décider plus vite »), le « En bref » de 38 mots tient 4 lignes dans le héros (7 au téléphone), et le visuel (quatre cartes de couleur autour d'un disque) est générique ; au téléphone il tombe sous le bouton en 180 × 152. Deux bonnes sections : les 3 tuiles à chiffre (105 mots, 87 réponses, 3 sources) et le Baromètre sur safran (40 %, 53 %, 38 %, source citée). Le reste est plat : « Toutes les ressources » aligne 10 petites tuiles blanches basses, presque vides ; « Les dernières publications » était vide en local (base absente : à revoir en production). Au téléphone, les chiffres du Baromètre partent en défilement horizontal sans indice (« 53 % » coupé). Pas de Bras droit IA.

**Plan de reprise.** Parti pris : _le comptoir_ : trois portes d'entrée géantes, pas un annuaire.

| Section                | À faire                                                                                                                                                                                                                                                                                                                                                           |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Héros                  | Sur-titre « Ressources IA » ; ligne de gain « **Gagnez du temps**, décidez plus vite » ; appui d'une ligne « Glossaire, réponses, guide et chiffres, sans jargon. » ; un bouton. Visuel : **les trois tuiles à chiffre montent dans le héros**, inclinées et qui se chevauchent (105, 87, 3), à la place des quatre cartes abstraites. « En bref » sous le héros. |
| Que voulez-vous faire  | Supprimée (montée dans le héros).                                                                                                                                                                                                                                                                                                                                 |
| Baromètre              | Garder le safran. Chiffres en 10 rem (charte § 1.2), barres horizontales comparant 13 % (2024) et 40 % (2026) puisque les deux valeurs sont sur la page. Au téléphone : trois chiffres empilés, pas de défilement.                                                                                                                                                |
| Toutes les ressources  | Grille bento (B10) de tailles inégales : vedette « Guide IA entreprise » avec la couverture du guide (image déjà servie sur `/fr/guide-ia`), vedette « Simulateur de gains », puis 8 tuiles à pictogramme en couleurs de rôle. Passer sur mocha pour casser la suite de clairs.                                                                                   |
| Dernières publications | Cartes à scène illustrée du blog (composant `GrilleB`). État vide : la section disparaît au lieu d'afficher « Aucune ressource publiée ».                                                                                                                                                                                                                         |
| (nouveau)              | Bloc Bras droit IA du socle avant le bandeau final (C10).                                                                                                                                                                                                                                                                                                         |

Fichiers : `src/app/[locale]/ressources/_v2027/Corps.tsx`, `contenu-2027.ts`, `icones-2027.tsx`, `final-2027.tsx`, `public/refonte/pages/ressources.css`, `glossaire-ressources.css`.

### 3.6 `/fr/faq` (6,6) · en ligne

**Vu.** Héros en aplat brique : vivant, avec un bon visuel (bulles autour d'un « ? ») et un cachet safran incliné. Mais pas de gain dans le titre, pas de bouton principal (seulement la recherche), et le héros fait 974 px à l'ordinateur. Les tuiles de sujets sont gaies mais sur 8 couleurs. « Toutes les questions » : la première famille est ouverte et déroule **26 liens de texte en une colonne de 1 100 px**, la moitié droite reste vide. Le téléphone est le meilleur du lot (261 mots, « En bref » retiré, carrousel à points).

**Défaut d'affichage.** Le chiffre en filigrane des tuiles est écrit deux fois : « 2626 » pour 26 questions, « 1010 », « 1818 », « 99 ». Cause : `public/refonte/pages/faq.css` pose `content: attr(data-n)` à la fois sur `.fq-n[data-n]::before` (lignes 194-195) et sur `.fq-n::after` (lignes 2745-2746). Supprimer l'une des deux règles.

**Plan de reprise.** Parti pris : _la question se pose, la réponse tombe_ : garder l'aplat brique et les bulles, qui lui appartiennent (c'est le glossaire qui change de héros).

| Section              | À faire                                                                                                                                                                                                                                                                                                                                             |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Héros                | Sur-titre « Questions fréquentes sur l'IA en entreprise » ; ligne de gain « **87 réponses** pour décider sans perdre de temps » ; la recherche devient l'action principale avec un bouton « Chercher » en ivoire à texte brique foncé (charte § 6) ; « En bref » sous le héros ; ligne RSS et date dans le pied de section. Hauteur visée : 760 px. |
| Choisissez un sujet  | Corriger le filigrane ; 4 couleurs au plus (C12) ; tuile « Général » en vedette double.                                                                                                                                                                                                                                                             |
| Trois questions      | Les réponses courtes en gros (24 px, serif pour le premier mot), une bulle de question inclinée qui déborde de chaque carte (D12).                                                                                                                                                                                                                  |
| Toutes les questions | À l'ordinateur : familles en onglets à gauche (pictogramme et nombre), questions de la famille choisie à droite en deux colonnes ; toujours rendues côté serveur. Plus de colonne de 26 liens.                                                                                                                                                      |
| (nouveau)            | Après « Toutes les questions », bandeau incliné double (D15) : « La Journée IA · 1 490 € HT · dans vos locaux ».                                                                                                                                                                                                                                    |

Fichiers : `src/app/[locale]/faq/_v2027/CorpsHub.tsx`, `contenu-2027.ts`, `RechercheFaq.tsx`, `public/refonte/pages/faq.css`.

### 3.7 `/fr/pour/tpe`, `/fr/pour/pme`, `/fr/pour/eti` (7,1 · 7,1 · 7,0) · en ligne

**Vu.** Le meilleur **message** du lot : les cinq gains sont exactement les mots attendus (Rentabilité, Chiffre d'affaires, Masse salariale mieux pilotée, Productivité, Temps), les tâches sont en avant / après avec garde-fou, le Bras droit IA est là. Chaque page a sa propre illustration de héros (boutique, bureau partagé, sites reliés). Mais :

- **Le texte domine** : environ 900 mots (plus du double de la référence), 5 blocs longs à l'ordinateur, 7 au téléphone. Le téléphone n'est pas allégé (906 mots contre 900) : seuls des carrousels changent.
- **Les cinq gains, cœur de la page, sont traités en petites cartes blanches** à mini-pictogramme et 3 à 5 lignes de texte : l'écran qui devrait être le plus fort est le plus discret.
- La phrase du remboursement (34 mots en gras) fait 6 lignes à l'ordinateur, 8 au téléphone.
- Deux sections ivoire de suite ; la section de 3 cartes de texte (« Une petite équipe, des journées pleines ») n'a aucun visuel.
- **Les trois pages ont exactement les mêmes dix sections sur les mêmes fonds.** Seuls les textes et l'illustration changent.
- Héros : paragraphe de 37 à 40 mots ; au téléphone l'illustration est coupée par le pli.
- ETI : « process » et, sur la PME, « CRM, reporting » sont du jargon (dictionnaire du guide, § 3.3).

**Plan de reprise.** Un socle commun allégé, plus **une section signature par public** pour que les trois pages ne se ressemblent plus.

| Section                  | À faire (commun)                                                                                                                                                                                                                                                                                                                                                                  |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Héros                    | Sur-titre « L'IA pour les TPE » (ou PME, ETI) ; ligne de gain seule en gros : « Plus de temps pour vos **clients** », « La même équipe produit **plus** », « Une organisation qui tient la **croissance** » (remplace « des process », à valider). Appui d'une ligne (15 mots) ; « En bref » sous le héros. Au téléphone : illustration **avant** le paragraphe, recadrée en 4:3. |
| Ce que vous y gagnez     | **Devient l'écran fort** : aplat brique, cinq grands mots en couleurs successives (D4) ou cinq tuiles de rôle (D21) de tailles inégales, « Rentabilité » en vedette ; une ligne de 12 mots par gain, le reste replié. Aucun chiffre.                                                                                                                                              |
| Ce que l'IA prépare      | Garder les cartes avant / après. Au téléphone : 3 visibles, « Voir les 3 autres ».                                                                                                                                                                                                                                                                                                |
| Section d'enjeux         | Voir la section signature ci-dessous.                                                                                                                                                                                                                                                                                                                                             |
| Journée IA pas à pas     | Frise horizontale à galets (B4) sur sable, pour ne plus avoir deux ivoire de suite.                                                                                                                                                                                                                                                                                               |
| La Journée IA, chez vous | Le prix en géant ; la phrase du seuil coupée en deux niveaux : « Au moins 10 000 € HT de gains identifiés par an » en gros (formule déjà utilisée sur la fiche secteur), puis « Sinon, la journée est remboursée intégralement », condition et lien CGV en petit. Texte importé des constantes, jamais retapé.                                                                    |
| Questions                | Modèle à deux colonnes du socle (C6).                                                                                                                                                                                                                                                                                                                                             |

Section signature (remplace les 3 cartes de texte) :

- **TPE** : « La journée du gérant », frise d'une journée (matin terrain, midi devis, soir factures) où les tâches du soir passent en « préparé par l'IA » (B7), avec les mots déjà sur la page (devis, dépenses, relances, avis).
- **PME** : « Service par service », schéma à 5 nœuds (commercial, administration, comptabilité, planning, direction) reliés par une demande qui circule « du devis à la facture » (formule de la page) (B13).
- **ETI** : « Plusieurs sites, une même règle », carte schématique de trois sites reliés (reprise de l'illustration du héros) avec trois étiquettes : « Commencer là où ça coince », « Des règles communes », « La DSI associée » (B11 simplifié).

Mobile : viser 500 mots visibles ; textes d'enjeux et de garde-fous repliés ; barre d'appel fixe.

Fichiers : `src/app/[locale]/pour/[public]/_v2027/CorpsPour.tsx`, `contenu-2027.ts`, `icones.tsx`, `public/refonte/pages/pour.css` (72 lignes aujourd'hui, sans règle de mouvement réduit), `src/app/[locale]/secteurs/_v2027/commun.tsx` et `public/refonte/pages/secteurs.css` (feuille partagée : vérifier les pages secteur). Les quatre autres pages « pour » héritent du gabarit : prévoir leur section signature.

### 3.8 `/fr/comparaisons` (liste) (7,0) · éteinte

**Vu.** Le héros le plus net du lot : tout tient en 671 px, un seul bouton, un schéma propre à la page (un « ? » relié à trois options). Les 3 cartes de comparatifs avec leur en-tête « A ou B » sont bonnes, la section de questions à deux colonnes est le bon modèle. Mais la page est **pâle et sage** : ivoire, sable, ivoire, pêche, ivoire, sans aucune section sombre ou vive avant le bandeau final ; aucun chiffre, aucune inclinaison ; le titre est une question, sans gain. « En bref » fait 8 lignes au téléphone.

**Plan de reprise.** Parti pris : _la balance_ : deux plateaux, partout.

| Section            | À faire                                                                                                                                                                                                                                                                                                      |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Héros              | Sur-titre « Comparatifs IA » ; ligne de gain « Logiciel, prestataire ou équipe : **le bon choix** pour votre rentabilité » ; garder le schéma, l'animer (les trois traits se tracent, D22) ; fond propre : aplat sable profond avec la bande brique, pour ne plus partager le dégradé des pages de cas (C5). |
| Notre règle du jeu | Passe sur **encre** : trois cachets ronds inclinés (D10) « Critères publiés », « Sources citées », « Intérêt dit ». C'est la preuve de la page, elle mérite l'écran fort.                                                                                                                                    |
| Trois comparatifs  | Cartes plus grandes, les deux pictogrammes sur deux plateaux inclinés en sens contraire ; survol : la carte se redresse.                                                                                                                                                                                     |
| Votre cas          | Garder l'illustration ; fond safran doux pour ajouter un aplat vif.                                                                                                                                                                                                                                          |
| En bref            | Replié au téléphone (`details` ouvert à l'ordinateur).                                                                                                                                                                                                                                                       |

Fichiers : `src/app/[locale]/comparaisons/_v2027/Corps.tsx`, `commun.tsx`, `contenu-2027.ts`, `visuels/Visuels.tsx`, `public/refonte/pages/comparatifs-observatoire.css` (aucune règle `prefers-reduced-motion` aujourd'hui : en ajouter une avec toute animation).

### 3.9 `/fr/comparaisons/<fiche>` (7,0) · éteinte

**Vu.** Structure solide et ton honnête : bandeau encre « Notre intérêt : Axion-IA.com réalise des projets sur mesure. Lisez avec cette réserve. », deux options « à armes égales », tableau de six critères, trois cartes « Si… alors… », sources citées sur encre. Mais le héros est le même que celui de la liste (seuls les pictogrammes changent), le titre fait 11 mots, tout est droit, et **le téléphone n'est pas allégé** : 611 mots comme à l'ordinateur, 9 487 px de haut, le tableau devient six cartes empilées.

**Plan de reprise.** Parti pris : _le face-à-face_ : deux colonnes de couleur qui descendent toute la page.

| Section       | À faire                                                                                                                                                                                                             |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Héros         | Sur-titre « Comparatif » ; ligne de gain « IA toute prête ou sur mesure : **ne payez que l'utile** » (à valider) ; les deux cartes du visuel inclinées en sens contraire et se chevauchant sous la pastille « ou ». |
| Quand choisir | **Remonte juste après le héros** : c'est la réponse, elle vient d'abord (point 3 du brief). Trois grandes cartes, la conclusion en 28 px brique.                                                                    |
| Deux options  | Chaque option garde sa couleur (ivoire, safran) dans toutes les sections suivantes.                                                                                                                                 |
| Six critères  | Tableau à en-tête collant ; au téléphone, un sélecteur à deux onglets (« Outil prêt » / « Sur mesure ») qui n'affiche qu'une colonne à la fois : environ 1 000 px de moins.                                         |
| Sources       | Garder l'encre ; la liste « Ce que ce comparatif ne dit pas » en trois pastilles barrées.                                                                                                                           |

Fichiers : `src/app/[locale]/comparaisons/[slug]/_v2027/Corps.tsx`, `../_v2027/commun.tsx`, `visuels/Visuels.tsx`, `src/content/comparaisons.ts`, `public/refonte/pages/comparatifs-observatoire.css`.

### 3.10 `/fr/blog` (liste) (7,0) · en ligne (vue avec des articles d'essai)

**Vu.** Un héros en deux zones avec l'article à la une et sa scène illustrée : vivant. Mais la zone de gauche empile six éléments (titre, « En bref » de 38 mots sur 5 lignes, cachet, recherche, cinq pastilles, date), le héros fait 948 px, et il n'y a ni gain ni bouton principal. Les cartes d'articles à scène illustrée sont réussies. Ensuite la page est pâle (sable, ivoire, sable, pêche, ivoire) ; à l'ordinateur les quatre réponses de la FAQ sont toutes dépliées en demi-largeur. Au téléphone : bon carrousel, mais une césure malheureuse dans une carte de rubrique (« ga-gner »).

**Plan de reprise.** Parti pris : _la une d'un journal_.

| Section           | À faire                                                                                                                                                                                                                                                                                                                            |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Héros             | La une prend les deux tiers (image plein cadre, titre de l'article en gros posé sur un aplat mocha qui déborde sur l'image). Colonne gauche réduite à : sur-titre « Le blog de l'IA en entreprise », ligne de gain « **Gagner du temps**, décider sur des chiffres », recherche. « En bref » et pastilles sous le héros, en bande. |
| Derniers articles | Mosaïque inégale : le 2ᵉ article en carte double, les autres en cartes simples ; passer sur ivoire.                                                                                                                                                                                                                                |
| Rubriques         | Section **mocha**, les cinq rubriques en grandes pastilles inclinées de couleur (D12).                                                                                                                                                                                                                                             |
| Explorer          | Fusionner avec « Rubriques » (deux rangées de pastilles) : une section de moins.                                                                                                                                                                                                                                                   |
| Questions         | Repliées, modèle à deux colonnes (C6).                                                                                                                                                                                                                                                                                             |
| Césure            | `hyphens: manual` sur `.b-rub small` (retirer `hyphens: auto`, `blog.css` ligne 967).                                                                                                                                                                                                                                              |

Fichiers : `src/app/[locale]/blog/_v2027/Corps.tsx`, `nv.tsx`, `commun.tsx`, `public/refonte/pages/blog.css`. Les pages de rubrique et de pagination partagent ces composants.

### 3.11 `/fr/secteurs` (liste) (7,4) · en ligne

**Vu.** Une vraie personnalité : collage de trois photos inclinées avec cachet brique « 10 secteurs », grille de 10 cartes à photo et aplat de couleur, section brique, cartes avant / après en pastels. Les mots sont justes (« moins de tâches répétitives, plus de rentabilité »). Trois défauts : le titre fait **14 mots sur 4 lignes**, le héros porte un paragraphe de 38 mots, et **au téléphone le héros n'a plus aucun visuel** (le collage est retiré) : c'est un héros de texte seul, que le brief refuse. Le téléphone garde presque tous les mots (406 contre 420).

**Plan de reprise.** Parti pris à garder : _le mur de photos de métiers_.

| Section      | À faire                                                                                                                                                                                                                                                                                                                                               |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Héros        | Sur-titre « L'IA par secteur » ; ligne de gain « Moins de tâches répétitives, **plus de rentabilité** » (6 mots) ; appui « Dix métiers, chacun avec ses tâches et son vocabulaire. » ; « En bref » sous le héros. Au téléphone : **remettre le collage**, en bandeau de trois photos inclinées de 150 px avec le cachet, entre le titre et le bouton. |
| Grille       | Rien à changer ; ajouter un léger redressement au survol.                                                                                                                                                                                                                                                                                             |
| Journée IA   | Trois cartes : ajouter un galet horaire (matin, après-midi, soir) et relier les cartes par une trajectoire pointillée (D19).                                                                                                                                                                                                                          |
| L'IA prépare | Au téléphone, montrer deux cartes entières l'une sous l'autre plutôt qu'un carrousel coupé.                                                                                                                                                                                                                                                           |
| Cibles       | Les 4 liens fléchés sous 44 px (C13).                                                                                                                                                                                                                                                                                                                 |

Fichiers : `src/app/[locale]/secteurs/_v2027/CorpsHub.tsx`, `contenu-2027.ts`, `blocs.tsx`, `public/refonte/pages/secteurs.css`.

### 3.12 `/fr/roi` (7,5) · en ligne

**Vu.** Le parti pris le plus fort du lot : **le simulateur est dans le héros**. La suite montre au lieu de dire : formule en 4 cartes reliées par « × », maquette du rapport sur safran, formule « gains moins coûts » en pilules, quatre tuiles encre à chiffre (24 tâches, 7 h, 218 jours, 60 %). Couleurs exemplaires. Défauts : titre de **12 mots** sur 4 lignes, en forme de question ; paragraphe de 40 mots dans le héros (6 lignes au téléphone, ce qui pousse le simulateur à 390 px) ; à l'ordinateur, quatre sections sont collées à gauche avec la moitié droite vide (citation mocha, « Gains moins coûts », hypothèses, questions).

**Plan de reprise.**

| Section           | À faire                                                                                                                                                                                                                                                                                                                                      |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Héros             | Sur-titre « Simulateur de gains » ; ligne de gain « Trouvez les tâches qui vous **coûtent le plus cher** » (9 mots) ; appui d'une ligne « Une dizaine de questions, un rapport sans inscription. » ; « En bref » sous le héros. Au téléphone, le simulateur commence à 280 px. Carte du simulateur légèrement inclinée, ombre colorée (D17). |
| Citation mocha    | Deux zones : la phrase à gauche, à droite un visuel « estimation → mesure » (deux jauges, la seconde marquée « Journée IA »).                                                                                                                                                                                                                |
| Gains moins coûts | Formule centrée sur toute la largeur, en grand : carte encre « Gains », signe « − », quatre pilules, signe « = », carte brique « Gain net » ; les signes en 4 rem.                                                                                                                                                                           |
| Le modèle         | Les 4 tuiles à chiffre sur toute la largeur en 10 rem ; les 7 hypothèses en deux colonnes.                                                                                                                                                                                                                                                   |
| Questions         | Modèle à deux colonnes (C6).                                                                                                                                                                                                                                                                                                                 |
| (nouveau)         | Bloc Bras droit IA après « Et ensuite ? » (C10).                                                                                                                                                                                                                                                                                             |

Fichiers : `src/app/[locale]/roi/_v2027/Corps.tsx`, `contenu-2027.ts`, `pictos-2027.tsx`, `public/refonte/pages/simulateur.css`.

### 3.13 `/fr/guide-ia` (7,5) · en ligne

**Vu.** La page la plus proche de la référence : couverture du guide inclinée sur une forme organique, cachet « 40 pages », quatre vraies pages à feuilleter sur mocha (une preuve), 13 outils en pilules avec numéro de page sur safran, téléphone composé à part (vignette, titre, formulaire immédiat, barre fixe). Ce qui la retient sous 9 : le héros porte un paragraphe de 35 mots **et une mention de 78 mots** (7 lignes à l'ordinateur, 11 au téléphone), répétée à l'identique plus bas ; le deux-points du titre tombe en début de ligne (« : où l'IA ») ; safran employé deux fois ; sommaire et questions en lignes plates ; deux liens de 24 px de haut.

**Plan de reprise.**

| Section        | À faire                                                                                                                                                                                                                                                                                                                                                                                 |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Héros          | Sur-titre « Guide IA entreprise » ; ligne de gain « Où l'IA vous fait **gagner** » ; appui actuel (« 40 pages gratuites pour décider avant d'investir. ») ; « En bref » sous le héros. Mention sous le formulaire : une ligne (« 1 à 2 e-mails par mois, désinscription en un clic. ») et le détail complet dans un `details` « Vos données », à l'identique dans les deux formulaires. |
| Au sommaire    | Frise numérotée horizontale (B7) : six galets 01 à 06 avec leurs pages, le galet actif agrandi.                                                                                                                                                                                                                                                                                         |
| Pour qui       | Quatre cartes en couleurs de rôle au lieu de quatre cartes blanches ; texte « Lundi matin » en une ligne, le reste replié.                                                                                                                                                                                                                                                              |
| Recevoir (bis) | Passer de safran à brique (bouton ivoire à texte brique foncé) : un seul aplat safran sur la page.                                                                                                                                                                                                                                                                                      |
| Questions      | Modèle à deux colonnes (C6).                                                                                                                                                                                                                                                                                                                                                            |
| Cibles         | Liens « Le simulateur de gains » et « AI Act » à 44 px de haut (C13).                                                                                                                                                                                                                                                                                                                   |

Fichiers : `src/app/[locale]/guide-ia/_v2027/Corps.tsx`, `contenu-2027.ts`, `public/refonte/pages/guide-ia.css`.

### 3.14 `/fr/ce-que-l-ia-fait/trier-les-e-mails` (7,6) · éteinte

**Vu.** Un visuel de héros parlant (des enveloppes en vrac deviennent une boîte triée en trois couleurs), un titre de résultat en 8 mots, un bon rythme clair / sombre, une démonstration animée de boîte de réception. Défauts : paragraphe de 37 mots dans le héros ; à l'ordinateur la démonstration est collée à gauche sur 400 px, les deux tiers droits vides ; la section « cas type » est éclatée (4 étapes sur 2 colonnes, petit tableau, 4 phrases) ; beaucoup de texte utile est caché derrière de petits liens (« Détails », « Limites », « Bientôt ») ; neuf titres en forme de question ; le téléphone fait 9 034 px avec presque autant de mots.

**Plan de reprise.**

| Section       | À faire                                                                                                                                                                                                               |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Héros         | Sur-titre « Trier vos e-mails avec l'IA » ; ligne de gain « Vos e-mails triés, vos **réponses préparées** » ; « En bref » sous le héros ; fond propre à la page (C5).                                                 |
| Démonstration | Deux zones : la boîte animée à gauche (480 px), à droite trois légendes numérotées qui s'allument avec l'animation (« classé », « brouillon prêt », « vous validez ») ; les limites en pastille visible, pas en lien. |
| Cas type      | Une seule frise à 4 galets (B4) sur toute la largeur, puis l'avant / après en deux cartes (B5) ; les quatre bénéfices en pictogrammes sous la frise.                                                                  |
| Fiable ?      | Garder ; déplier le détail à l'ordinateur.                                                                                                                                                                            |
| Mobile        | Fusionner « secteurs » et « autres tâches » en une rangée de pastilles : environ 1 200 px de moins.                                                                                                                   |

Fichiers : `src/app/[locale]/ce-que-l-ia-fait/trier-les-e-mails/_v2027/Corps.tsx`, `contenu-2027.ts`, `sprite.tsx`, `../_v2027/commun.tsx`, `public/refonte/pages/cas-usage-emails.css`. Les deux autres cas (`veille-appels-d-offres`, `tableaux-de-bord-sans-excel`) sont à regarder avec la même grille.

### 3.15 `/fr/secteurs/comptabilite_finance` (7,8) · en ligne

**Vu.** La meilleure page du lot : titre de gain exact (« moins de saisie, plus de conseil »), vraie photo inclinée, cinq cartes de tâches avant / après, un « avant → après » illustré, le prix en carte encre avec le seuil de remboursement et sa condition, le Bras droit IA. Ce qui manque pour 9 : paragraphe de 31 mots dans le héros (6 lignes au téléphone, la photo passe sous le pli) ; pas de mot en serif dans le titre ; **deux sections mocha de suite** (Bras droit, puis questions) ; au téléphone, le Bras droit replié laisse un grand vide mocha.

**Défaut d'affichage.** À 1440 px, le titre « Vos questions sur l'IA dans la comptabilité » est coupé au milieu du mot (« comptabilit / é ») : la colonne du titre est trop étroite et `overflow-wrap: anywhere` s'applique. À vérifier sur les 9 autres secteurs.

**Plan de reprise.**

| Section     | À faire                                                                                                                                                                                                               |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Héros       | Sur-titre « L'IA pour experts-comptables » ; ligne de gain « Moins de saisie, **plus de conseil** » ; appui de 15 mots ; « En bref » sous le héros. Au téléphone : photo en bandeau 16:9 entre le titre et le bouton. |
| Questions   | Passer sur sable ; colonne du titre à 12 caractères au moins, `overflow-wrap: break-word`, `hyphens: manual`.                                                                                                         |
| Bras droit  | Au téléphone : texte visible (3 lignes) avec l'illustration, pas d'accordéon.                                                                                                                                         |
| Vocabulaire | Pilules inclinées en alternance (D12), sur pêche.                                                                                                                                                                     |
| Cibles      | Les 5 liens sous 44 px (C13).                                                                                                                                                                                         |

Fichiers : `src/app/[locale]/secteurs/_v2027/CorpsSecteur.tsx`, `blocs.tsx`, `commun.tsx`, `contenu-2027.ts`, `public/refonte/pages/secteurs.css`.

### 3.16 Pour information : `/fr/formations` (8,6)

Destination de `/fr/interventions`. Bonne page : titre de gain (« des équipes plus productives »), illustration avec trois cartes inclinées qui débordent (« 4 Générales », « 9 Métiers », « 8 Secteurs »), aplats mocha, safran et brique, téléphone allégé (189 mots, bouton à 341 px). Reste : paragraphe du héros à sortir, questions en demi-largeur (C6), carte « Votre formation » presque vide. C'est, avec la référence, le modèle à suivre pour le lot.

---

## 4. Défauts communs au lot (à corriger une fois, dans le socle)

Socle : `public/refonte/socle-2027.css` et `src/components/pages-2027/socle/` (`Titre.tsx`, `Section.tsx`, `Faq.tsx`, `BandeauNuit.tsx`, `BlocBrasDroit.tsx`, `BoutonAppel.tsx`).

| N°  | Défaut                                                                                                                                                                                                                                                 | Pages touchées                                                                      | Correction proposée dans le socle                                                                                                                                                                                                          |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| C1  | **Un paragraphe « En bref » de 31 à 46 mots dans le premier écran** (4 à 5 lignes à l'ordinateur, 6 à 8 au téléphone). Le brief dit : pas de paragraphe.                                                                                               | 14 pages sur 17                                                                     | Un composant `EnBref` unique, placé en bande **sous** le héros, ouvert à l'ordinateur, replié au téléphone (`details`), même `id` et même texte qu'aujourd'hui. La FAQ et le blog le font déjà au téléphone.                               |
| C2  | **Le titre nomme la rubrique au lieu d'annoncer un gain**, ou fait 11 à 14 mots.                                                                                                                                                                       | ressources, faq, glossaire, blog, comparaisons, roi, secteurs, hub des cas          | `Titre.tsx` : un `h1` à deux niveaux, sur-titre (mot-clé actuel, 16 px, capitales) et ligne de gain (8 à 10 mots, un mot serif). Le texte du `h1` reste complet pour les moteurs.                                                          |
| C3  | **Le bandeau cookies recouvre le bas du héros au premier passage** : le bouton principal est caché à 1440 × 900, le visuel au téléphone.                                                                                                               | toutes                                                                              | Bandeau en carte d'angle (bas à gauche, 420 px) à l'ordinateur ; au téléphone, deux lignes au plus et boutons sur une rangée. Hors lot, mais il fausse chaque premier écran.                                                               |
| C4  | **Le même bandeau final** (« nuit, maison éclairée ») ferme 11 pages, la variante « maison aux fenêtres » 4 autres. Le brief demande de ne jamais reprendre le visuel de la page voisine.                                                              | presque toutes                                                                      | `BandeauNuit.tsx` : une scène par famille (ressources, secteurs, publics, comparatifs, blog), même composition, sujet différent ; ou un final sans illustration quand la page a déjà son visuel fort.                                      |
| C5  | **Deux héros en série.** « Ivoire en dégradé pêche, pastille, titre noir, visuel à droite, bande brique » : comparaisons (liste et fiche), hub et cas, interventions, formations. « Aplat brique, recherche, cachet, visuel rond » : FAQ et glossaire. | 8 pages                                                                             | Garder un gabarit par famille au plus, et faire varier fond, composition et visuel d'une page à l'autre (plans ci-dessus). Écrire le parti pris de chaque page en tête de sa PR.                                                           |
| C6  | **Questions en demi-largeur à l'ordinateur**, moitié droite vide.                                                                                                                                                                                      | guide-ia, roi, blog, article, interventions, formations                             | `Faq.tsx` : le modèle à deux colonnes déjà utilisé par comparaisons et secteurs (titre et pictogramme à gauche, questions à droite) devient le seul.                                                                                       |
| C7  | **Pages pâles** : aucune section sombre ni vive entre le héros et le final.                                                                                                                                                                            | comparaisons, blog, interventions                                                   | Règle de recette dans la charte (§ 6, rythme) rappelée dans `Section.tsx` : au moins une section mocha ou encre et une section en aplat vif par page ; jamais deux fonds identiques de suite (vu sur secteur, pour, interventions).        |
| C8  | **Téléphone non allégé** : mêmes mots qu'à l'ordinateur, pages de 8 500 à 9 500 px.                                                                                                                                                                    | pour (3), comparatif fiche, secteurs, cas e-mails                                   | Généraliser au socle les utilitaires du blog (`data-m`, `.m-clip`, `.m-car`) : texte secondaire replié, 3 éléments visibles puis « Voir les autres », un indice visible sur chaque défilement horizontal.                                  |
| C9  | **Presque aucun mouvement** : 13 pages sur 19 sans aucune animation ; aucune inclinaison ni chevauchement sur la moitié du lot. C'est le « trop droit » de Will.                                                                                       | la plupart                                                                          | Dans le socle, une apparition au défilement en CSS seul (`animation-timeline: view()`, repli sans effet), un redressement au survol des cartes inclinées, le tout sous `prefers-reduced-motion: no-preference`. Zéro JavaScript décoratif. |
| C10 | **Bras droit IA absent** alors que le brief demande de le mettre en avant et que `BlocBrasDroit.tsx` existe.                                                                                                                                           | ressources, faq, glossaire, guide-ia, roi, comparaisons, hub des cas, interventions | Une version courte du bloc (une ligne, l'illustration des blocs empilés) insérable avant le bandeau final.                                                                                                                                 |
| C11 | **Trois noms de police serif** selon les pages : `fraunces`, `Fraunces`, `Fraunces Italique 2027`.                                                                                                                                                     | tout le lot                                                                         | Une seule déclaration dans `socle-2027.css`, reprise par toutes les feuilles de page.                                                                                                                                                      |
| C12 | **Teintes sans nom** : rose pâle, vert d'eau, or pâle et un vert obtenus par `color-mix()` ; 8 à 10 couleurs de tuiles sur FAQ et glossaire, quand la charte limite les aplats d'appoint.                                                              | faq, glossaire, secteurs, pour, cas, blog                                           | Donner un jeton nommé à chaque teinte douce (charte § 5.2 et § 17, décision de Will) ou les ramener aux jetons existants ; quatre couleurs de tuiles au plus par grille.                                                                   |
| C13 | **Cibles sous 44 px** : liens fléchés et liens de bas de section (24 px de haut).                                                                                                                                                                      | guide-ia, secteurs (2), cas (2), interventions, article                             | `.p27 a.lien-fl, .p27 .p27-lien { min-height: 44px; display: inline-flex; align-items: center; }`.                                                                                                                                         |
| C14 | **Grenoble** : aucune page du lot ne le cite dans son corps ; toutes disent « partout en France ». Le brief demande que Grenoble ne soit jamais caché.                                                                                                 | tout le lot                                                                         | À trancher par Will : une ligne commune dans le bandeau final ou le pied (« Basés à Grenoble, nous intervenons partout en France »), écrite une fois.                                                                                      |

---

## 5. Défauts d'affichage à corriger tout de suite

Indépendants des plans de reprise ; chacun tient en quelques lignes.

| N°  | Page                                | Défaut                                                                                         | Où                                                                                                |
| --- | ----------------------------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| D1  | `/fr/faq` (en ligne)                | Chiffre en filigrane écrit deux fois (« 2626 », « 1010 », « 99 »).                             | `public/refonte/pages/faq.css`, lignes 194-195 et 2745-2746 : deux `content: attr(data-n)`.       |
| D2  | `/fr/blog/<article>` (en ligne)     | Débordement horizontal au téléphone (+310 px) dès qu'un lien ou un mot long est dans le corps. | `public/refonte/pages/blog.css`, bloc `.a-txt` : pas d'`overflow-wrap`.                           |
| D3  | `/fr/secteurs/<secteur>` (en ligne) | Titre des questions coupé au milieu d'un mot à 1440 px.                                        | `public/refonte/pages/secteurs.css` (à localiser : colonne du titre de la section des questions). |
| D4  | `/fr/interventions/*` (éteintes)    | Bouton secondaire « Demander cette journée » sans marge intérieure.                            | `public/refonte/pages/interventions.css` ou classe du bouton dans `CorpsIntervention.tsx`.        |
| D5  | `/fr/ce-que-l-ia-fait` (éteinte)    | Carte « Mise en place » presque vide à côté de la carte de la Journée IA.                      | `src/app/[locale]/ce-que-l-ia-fait/_v2027/Corps.tsx`, section « Par où commencer ».               |
| D6  | `/fr/ressources` (en ligne)         | Au téléphone, chiffres du Baromètre en défilement horizontal sans indice (« 53 % » coupé).     | `public/refonte/pages/ressources.css`, liste des chiffres.                                        |
| D7  | `/fr/glossaire` (en ligne)          | Au téléphone, « En bref » déplié sur 6 lignes (la FAQ voisine le retire).                      | `src/app/[locale]/glossaire/_v2027/Corps.tsx`.                                                    |
| D8  | `/fr/blog` (en ligne)               | Césure automatique dans les cartes de rubrique (« ga-gner »).                                  | `public/refonte/pages/blog.css`, ligne 967.                                                       |

---

## 6. Classement, de la pire à la meilleure

1. `/fr/interventions/dirigeants` : 5,8 (éteinte ; doublon de `/fr/un-a-un`, à trancher avant reprise)
2. `/fr/blog/<article>` : 6,0
3. `/fr/ce-que-l-ia-fait` (hub) : 6,4 (éteinte)
4. `/fr/glossaire` : 6,4
5. `/fr/ressources` : 6,6
6. `/fr/faq` : 6,6
7. `/fr/pour/eti` : 7,0
8. `/fr/comparaisons` (liste) : 7,0 (éteinte)
9. `/fr/comparaisons/<fiche>` : 7,0 (éteinte)
10. `/fr/blog` (liste) : 7,0
11. `/fr/pour/tpe` : 7,1
12. `/fr/pour/pme` : 7,1
13. `/fr/secteurs` (liste) : 7,4
14. `/fr/roi` : 7,5
15. `/fr/guide-ia` : 7,5
16. `/fr/ce-que-l-ia-fait/trier-les-e-mails` : 7,6 (éteinte)
17. `/fr/secteurs/comptabilite_finance` : 7,8

Hors classement : `/fr/cas-concrets` (redirigé) ; `/fr/formations` (8,6, destination de `/fr/interventions`).

### Ordre de travail conseillé

1. **Les huit défauts d'affichage du § 5** (une PR courte, quatre concernent des pages en ligne).
2. **Le socle** : C1 (« En bref » sous le héros), C2 (titre à deux niveaux), C6 (questions à deux colonnes), C13 (cibles), C9 (mouvement). Ces cinq corrections font gagner un à deux points aux points 1, 6 et 7 sur presque tout le lot, sans toucher aux pages une par une.
3. **Les pages en ligne les plus faibles** : article de blog, glossaire, ressources, FAQ.
4. **Les pages « pour »** : alléger et donner une section signature par public (sept pages héritent du gabarit).
5. **Les pages éteintes**, avant leur allumage : hub des cas, comparaisons, interventions (après la décision sur le doublon).

### À revoir en production

Dès que le site est joignable : LCP, CLS et INP des pages en ligne (médiane de plusieurs passages), focus au clavier, la liste et un article réels du blog, la section « Dernières publications » de `/fr/ressources`, et les neuf autres fiches secteur pour le défaut D3.
