# Audit de qualité visuelle, lot 1 « menu » (refonte 2027)

Audit du 22/12/2026, sans aucune modification du code des pages. Regard : directeur artistique.
Pages : `/fr`, `/fr/journee-ia`, `/fr/audit`, `/fr/audit/cible`, `/fr/formations`, `/fr/formations/metiers`, `/fr/un-a-un`, `/fr/implementation`, `/fr/implementation/agents`, `/fr/sites-web-augmentes`, `/fr/tarifs`, `/fr/a-propos`, `/fr/contact`, `/fr/appel`.

## 0. À lire d'abord

### Sources lues

| Source                                                                                                | État                                        |
| ----------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| Brief qualité (`axion-plans-prive`, `main`, `refonte-2027/BRIEF-QUALITE-FABLE.md`)                    | lu en entier (version du 22/12, 5 messages) |
| Charte `docs/charte/CHARTE-AXION-IA-COM.md`                                                           | lue (§ 0 à 7, § 15, grille § 1.3)           |
| Guide de conviction (`axion-plans-prive`, `pc/guide-conviction`, `guide/GUIDE-CONVICTION-CONTENU.md`) | lu (§ 0, 2, 2 bis, 3.1, 7, 8, 11)           |
| Page de référence `/fr/devenir-commercial-ia` (`_v2027/Corps.tsx`, `landing-apporteurs.css`)          | code lu, captures regardées                 |

Aucun fichier n'était inaccessible.

### Limites de cet audit (à garder en tête en lisant les notes)

1. **Le site en ligne n'était pas joignable** depuis la session (le réseau de la session refuse `axion-ia.com`). Toutes les captures viennent du site lancé en local (`next dev`), sur `main` au commit `454b034c` (après les PR de finition #4415 et #4416), avec la base de données factice du build. Les 14 pages du lot sont allumées dans `src/lib/refonte/pages.ts` : le mécanisme d'aperçu n'a pas été nécessaire, et ce fichier n'a pas été touché.
2. **LCP, CLS et INP n'ont pas été mesurés** : un serveur de développement ne donne pas de temps fiables (cf. `AGENTS.md`, « les octets se lisent sur une passe, le temps en médiane »). Le point 8 est noté sur ce qui se vérifie sans chronomètre : dimensions des images, priorité de l'image du héros, contrastes, débordement, cibles tactiles, focus. Une note de 8 au point 8 veut dire « rien de faux trouvé », pas « mesuré bon ».
3. **Le sélecteur de créneaux de `/fr/appel` n'a pas pu être jugé** : en local il affiche « Les créneaux ne s'affichent pas pour le moment ».
4. **Le pied de page n'apparaît pas dans les captures « page entière »** de la plupart des pages : il porte `content-visibility: auto` et Chromium ne le peint pas dans une capture hors écran. Vérifié à part en faisant défiler : le pied s'affiche bien. Ce n'est pas un défaut.
5. Aucun bandeau de consentement ne s'est affiché en local : les premiers écrans ont été jugés sans lui. En production il peut recouvrir le bas du premier écran, surtout en mobile.
6. Les noms de couleurs relevés viennent des styles calculés du HTML. Les couleurs à l'intérieur des illustrations chargées comme images (`.svg` en `<img>`) ne sont pas relevées.

### Méthode

- Playwright, Chromium, 1440 × 900 et 390 × 844 : une capture du premier écran seul et une capture page entière par page et par largeur (30 captures page entière, 30 premiers écrans, page de référence comprise). Les captures page entière ont été découpées en planches et **regardées une par une**.
- Mesures relevées dans le rendu : place du H1, du bouton et du visuel par rapport au premier écran ; paragraphes et éléments de liste de plus de 3 lignes ; fonds de section ; couleurs, rattachées aux jetons de `globals.css` ; contrastes ; cibles tactiles ; images sans `width` et `height` ; débordement horizontal.
- Les captures ne sont pas versées dans le dépôt (la livraison est un seul fichier).

### Trois contradictions entre le brief et le guide, à faire trancher par Will

Elles n'ont pas été tranchées ici ; les plans de reprise suivent le brief (plus récent) et n'emploient aucune des formules en cause.

| Sujet             | Brief (22/12)                                               | Guide de conviction                                                     |
| ----------------- | ----------------------------------------------------------- | ----------------------------------------------------------------------- |
| « Diagnostic IA » | interdit (point 9)                                          | c'est le nom à employer (§ 7.2). Les pages du lot disent « un échange » |
| Délai du rapport  | interdit (« sous 10 jours ouvrés »)                         | fait de l'offre (§ 2.2). Non affiché sur les pages du lot               |
| « qui explose »   | « rentabilité qui explose, chiffre d'affaires qui explose » | « Exploser, tripler, doubler : jamais » (§ 11, ligne 1)                 |

## 1. La page de référence : ce qui la rend réussie

`/fr/devenir-commercial-ia`, regardée en 1440 et en 390 px.

| Ce qu'on voit                                                                                                               | Pourquoi ça marche                                               |
| --------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| H1 de 3 mots (« Présentez. Soyez payé. ») puis **« 500 € » en chiffre géant orange brique** (`clamp(4.5rem, 26vw, 9.5rem)`) | le gain se lit avant tout le reste, sans phrase                  |
| Deux zones : texte à gauche, illustration en aplats pêche et safran à droite                                                | la largeur est occupée, l'œil a deux points d'appui              |
| **Chaque section est un aplat plein cadre différent** : ivoire, mocha, pêche, safran, sable, brique, ivoire, mocha          | le rythme vient de la couleur, pas de traits de séparation       |
| Un mot en italique serif de couleur dans chaque titre                                                                       | signature typographique constante                                |
| Étapes en cartes illustrées numérotées sur mocha, primes en cartes à gros chiffre sur safran                                | une idée = une carte + un chiffre ou un dessin                   |
| Mobile : **textes courts écrits à part** (`.lap-m` contre `.lap-d`), cartes en une colonne, barre de bouton collante        | le mobile est allégé, pas écrasé ; le bouton reste sous le pouce |
| 408 mots visibles en ordinateur, 351 en mobile, aucun paragraphe de plus de 3 lignes en ordinateur                          | la page se regarde                                               |
| 21 couleurs relevées, toutes rattachées à un jeton                                                                          | tenue de charte                                                  |

Ses propres faiblesses, à ne pas copier : en mobile l'illustration du héros est coupée par le pli (elle commence à 671 px sur 844) et la barre collante la recouvre ; les sections « Votre page web » et « Votre espace » sont réduites à un titre et une ligne tant que les captures d'écran prévues n'existent pas ; 3 paragraphes de plus de 3 lignes en mobile (conditions des primes).

## 2. Notes

Points du brief : **1** premier écran · **2** texte et visuel · **3** message · **4** couleurs et style · **5** modernité · **6** mobile · **7** ordinateur · **8** technique (voir limite n° 2).

| Page                        | 1   | 2   | 3   | 4   | 5   | 6   | 7   | 8   | Total /80 |
| --------------------------- | --- | --- | --- | --- | --- | --- | --- | --- | --------- |
| `/fr`                       | 7   | 8   | 7   | 9   | 8   | 7   | 8   | 8   | 62        |
| `/fr/journee-ia`            | 5   | 7   | 8   | 9   | 8   | 6   | 8   | 7   | 58        |
| `/fr/audit`                 | 6   | 7   | 7   | 9   | 7   | 6   | 7   | 7   | 56        |
| `/fr/audit/cible`           | 5   | 6   | 6   | 9   | 6   | 5   | 6   | 7   | 50        |
| `/fr/formations`            | 7   | 6   | 6   | 9   | 7   | 7   | 7   | 7   | 56        |
| `/fr/formations/metiers`    | 5   | 5   | 6   | 8   | 4   | 5   | 6   | 6   | 45        |
| `/fr/un-a-un`               | 7   | 8   | 7   | 9   | 8   | 7   | 8   | 7   | 61        |
| `/fr/implementation`        | 6   | 8   | 7   | 9   | 8   | 7   | 8   | 8   | 61        |
| `/fr/implementation/agents` | 6   | 6   | 6   | 9   | 6   | 7   | 6   | 7   | 53        |
| `/fr/sites-web-augmentes`   | 7   | 8   | 8   | 9   | 8   | 8   | 8   | 7   | 63        |
| `/fr/tarifs`                | 4   | 4   | 5   | 9   | 5   | 6   | 6   | 7   | 46        |
| `/fr/a-propos`              | 4   | 3   | 4   | 6   | 4   | 4   | 6   | 7   | 38        |
| `/fr/contact`               | 6   | 7   | 6   | 8   | 6   | 7   | 7   | 7   | 54        |
| `/fr/appel`                 | 6   | 7   | 7   | 8   | 7   | 5   | 6   | 6   | 52        |

**Aucune page n'atteint 9 sur les huit points.** Le point 4 (couleurs) est le seul acquis presque partout. Les points 1 (premier écran) et 6 (mobile) sont les plus faibles du lot.

### Blocs de texte de plus de 3 lignes

Comptage automatique : paragraphes et éléments de liste dont le texte tient sur plus de 3 lignes, contenu replié exclu. La colonne « boîte du héros » ajoute ce que le comptage ne voit pas : la boîte « En bref » ou « réponse » posée dans le premier écran en ordinateur.

| Page                        | Ordinateur | Mobile | Dont sans visuel à côté (mobile) | Boîte de texte dans le héros (ordinateur) |
| --------------------------- | ---------- | ------ | -------------------------------- | ----------------------------------------- |
| `/fr`                       | 3          | 5      | 4                                | non                                       |
| `/fr/journee-ia`            | 5          | 9      | 4                                | paragraphe de 5 lignes                    |
| `/fr/audit`                 | 0          | 0      | 0                                | « L'audit en bref », dépliée, 4 lignes    |
| `/fr/audit/cible`           | 0          | 0      | 0                                | « En bref », dépliée, 4 lignes            |
| `/fr/formations`            | 0          | 0      | 0                                | paragraphe de 3 lignes                    |
| `/fr/formations/metiers`    | 0          | 0      | 0                                | boîte de 3 lignes                         |
| `/fr/un-a-un`               | 0          | 0      | 0                                | boîte de 4 lignes                         |
| `/fr/implementation`        | 0          | 1      | 1                                | boîte de 3 lignes                         |
| `/fr/implementation/agents` | 2          | 1      | 1                                | boîte de 4 lignes                         |
| `/fr/sites-web-augmentes`   | 0          | 0      | 0                                | non                                       |
| `/fr/tarifs`                | 6          | 7      | 7                                | boîte de 4 lignes                         |
| `/fr/a-propos`              | 8          | 8      | 8                                | boîte de 4 lignes                         |
| `/fr/contact`               | 0          | 2      | 2                                | « En bref », dépliée, 4 lignes            |
| `/fr/appel`                 | 1          | 5      | 5                                | non                                       |

Sur `/fr/tarifs` et `/fr/a-propos`, les blocs comptés sont les six cartes de prestations : des piles de texte de 8 à 15 lignes avec un pictogramme pour seul visuel.

### Premier écran, mesuré (1440 × 900 et 390 × 844)

« Bas du bouton » : position du bas du bouton principal ; au-delà de 900 (ordinateur) ou 844 (mobile) il sort du premier écran.

| Page                        | H1 (mots)                                                                            | Bas du bouton PC | Bas du bouton mobile | Visuel du héros entier en mobile |
| --------------------------- | ------------------------------------------------------------------------------------ | ---------------- | -------------------- | -------------------------------- |
| `/fr`                       | « Mettez l'IA au travail chez vous. » (7)                                            | 688              | 515                  | non (commence à 586)             |
| `/fr/journee-ia`            | « Journée IA, chez vous : Au moins 10 000 € HT de gains identifiés par an » (16)     | 656              | 814                  | pas de visuel                    |
| `/fr/audit`                 | « Audit IA en entreprise : où gagner du temps. » (9)                                 | 602              | 447                  | oui                              |
| `/fr/audit/cible`           | « Audit IA d'un service : un plan chiffré en main. » (10)                            | 628              | 531                  | non (commence à 636)             |
| `/fr/formations`            | « Formation IA en entreprise : des équipes plus productives. » (10)                  | 775              | 341                  | oui                              |
| `/fr/formations/metiers`    | « Formation IA par métier : des équipes plus productives » (9)                       | 848              | 559                  | non (commence à 666)             |
| `/fr/un-a-un`               | « Coaching IA : en une journée, vos tâches allégées. » (10)                          | 474              | 289                  | oui                              |
| `/fr/implementation`        | « Mise en place de l'IA : la même équipe produit plus. » (12)                        | 642              | 357                  | oui                              |
| `/fr/implementation/agents` | « Assistants IA qui agissent : vous gardez la main. » (9)                            | 566              | 378                  | oui                              |
| `/fr/sites-web-augmentes`   | « Sites web IA : votre site répond à vos clients, même le soir et le week-end » (16) | 602              | 471                  | en partie (fenêtre coupée)       |
| `/fr/tarifs`                | « Tarifs IA entreprise : des prix clairs, des gains concrets » (10)                  | 601              | 432                  | tuiles de pictogrammes           |
| `/fr/a-propos`              | « Axion-IA.com, start-up française de l'IA en entreprise » (7)                       | 645              | 394                  | oui                              |
| `/fr/contact`               | « Écrivez à l'équipe Axion-IA.com » (4)                                              | 786 (envoi)      | 820 environ (envoi)  | pas de visuel                    |
| `/fr/appel`                 | « Réserver un appel » (3)                                                            | hors mesure      | hors mesure          | pas de visuel en mobile          |

### Couleurs relevées dans le rendu

| Page                        | Couleurs relevées | Hors jeton | Remarque                                                                                                       |
| --------------------------- | ----------------- | ---------- | -------------------------------------------------------------------------------------------------------------- |
| Référence                   | 21                | 0          |                                                                                                                |
| `/fr`                       | 26                | 0          | la plus large palette du lot (vert clair, prune claire, braise, or clair en touches)                           |
| `/fr/journee-ia`            | 17                | 0          |                                                                                                                |
| `/fr/audit`                 | 23                | 0          |                                                                                                                |
| `/fr/audit/cible`           | 22                | 0          |                                                                                                                |
| `/fr/formations`            | 18                | 0          |                                                                                                                |
| `/fr/formations/metiers`    | 10                | 0          | aucun aplat fort : ivoire, sable, ivoire, ivoire                                                               |
| `/fr/un-a-un`               | 17                | 0          |                                                                                                                |
| `/fr/implementation`        | 18                | 0          |                                                                                                                |
| `/fr/implementation/agents` | 18                | 0          |                                                                                                                |
| `/fr/sites-web-augmentes`   | 20                | 0          |                                                                                                                |
| `/fr/tarifs`                | 16                | 0          |                                                                                                                |
| `/fr/a-propos`              | 20                | 0          | emploie `--color-plum` et `--color-sage`, que la charte § 5 dit « à ne plus choisir pour une page neuve »      |
| `/fr/contact`               | 12                | 0          |                                                                                                                |
| `/fr/appel`                 | 13                | 0          | mais 107 codes couleur écrits en dur dans `appel/_v2027/sprite-2027.ts`, dont `#3b2c22` qui n'est pas un jeton |

À part : un noir `#000000` apparaît dans les styles calculés de toutes les pages sauf une. C'est la valeur de remplissage par défaut des balises `<svg>` dont les tracés portent leur propre couleur ; aucune zone noire n'est visible sur les captures. À confirmer par le développeur qui reprendra, non compté comme écart.

Aucune feuille `public/refonte/pages/*.css` du lot ni `socle-2027.css` ne contient de code hexadécimal ni de `rgb()` en dur : les couleurs passent par les jetons. Aucun contraste sous le seuil AA n'a été relevé par la mesure automatique (texte sur aplat uni seulement ; le texte posé sur dégradé ou sur image n'est pas mesuré).

## 3. Classement, de la pire à la meilleure

| Rang | Page                        | Total | Le défaut qui pèse le plus                                                               |
| ---- | --------------------------- | ----- | ---------------------------------------------------------------------------------------- |
| 1    | `/fr/a-propos`              | 38    | mur de texte (six cartes de paragraphes), héros abstrait, teintes hors usage, aucun gain |
| 2    | `/fr/formations/metiers`    | 45    | une liste de liens ; fin de page cassée ; même image que la page mère                    |
| 3    | `/fr/tarifs`                | 46    | le seul prix public n'est pas mis en scène ; « Sur devis » répété cinq fois              |
| 4    | `/fr/audit/cible`           | 50    | même image que `/fr/audit` ; une section vide en mobile ; pastilles en série             |
| 5    | `/fr/appel`                 | 52    | mobile : le premier écran parle d'abord de ceux qui ne sont pas concernés                |
| 6    | `/fr/implementation/agents` | 53    | même image que la page mère ; trois sections de pastilles de liens à la suite ; jargon   |
| 7    | `/fr/contact`               | 54    | propre mais générique, aucune idée visuelle à elle                                       |
| 8    | `/fr/audit`                 | 56    | grandes cartes presque vides, carte de France invisible                                  |
| 9    | `/fr/formations`            | 56    | rien que des pictogrammes après le héros                                                 |
| 10   | `/fr/journee-ia`            | 58    | premier écran surchargé et sans visuel fort                                              |
| 11   | `/fr/un-a-un`               | 61    | frise et section « France » faibles                                                      |
| 12   | `/fr/implementation`        | 61    | H1 de 12 mots sur 4 lignes ; pavé de conditions en mobile                                |
| 13   | `/fr`                       | 62    | titre qui dit le moyen, pas le gain ; deux sections creuses                              |
| 14   | `/fr/sites-web-augmentes`   | 63    | H1 de 16 mots                                                                            |

Le brief demande que la page d'accueil soit la plus aboutie du site. Elle ne l'est pas nettement : elle est à un point de `/fr/sites-web-augmentes`, qui a l'idée visuelle la plus personnelle du lot.

## 4. Défauts communs au lot (à corriger une fois, dans le socle)

Chaque ligne dit où agir. Aucun de ces points ne demande de toucher à `src/lib/refonte/pages.ts`.

| #   | Défaut constaté sur les captures                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Pages                                                           | Correction dans le socle                                                                                                                                                                                                                                                         |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | **Un seul gabarit de héros pour dix pages** : fil d'Ariane, H1 à gauche, illustration dans une carte arrondie à droite, bouton, mention, boîte de texte. Le brief (priorité 2) l'interdit : « la même suite de blocs que la page voisine ».                                                                                                                                                                                                                                                  | toutes sauf `/fr`, `/fr/journee-ia`, `/fr/contact`, `/fr/appel` | Dans `src/components/pages-2027/socle/`, prévoir trois compositions de héros (deux zones, chiffre géant, plein cadre) et en attribuer une par page, jamais la même à deux pages sœurs. Les plans du § 5 disent laquelle.                                                         |
| C2  | **H1 bâti « mot-clé : gain »**, de 9 à 16 mots, le mot-clé d'abord. Le gain arrive à la troisième ligne.                                                                                                                                                                                                                                                                                                                                                                                     | 10 pages                                                        | Généraliser dans `socle/Titre.tsx` ce que fait déjà `/fr/journee-ia` : le mot-clé reste **dans** la balise `h1` mais en surtitre petit, le gain en gros. Le texte du `h1` ne change pas pour les moteurs ; seul l'affichage change. Le `title` et la description ne bougent pas. |
| C3  | **Une boîte de texte de 3 à 5 lignes dans le premier écran** en ordinateur (« En bref », réponse courte). Le brief : « Pas de paragraphe ».                                                                                                                                                                                                                                                                                                                                                  | 11 pages                                                        | La réponse courte reste rendue côté serveur, mais **sous le pli** : première ligne de la section 2, ou `<details>` replié par défaut en ordinateur comme il l'est déjà en mobile. Un seul composant pour tout le lot.                                                            |
| C4  | **La même illustration sur deux pages sœurs** : `audit/carte-audit.svg` (`/fr/audit` et `/fr/audit/cible`), `formations/carte-formations.svg` (hub et métiers), `mise-en-place/carte-mise-en-place.svg` (hub et agents). Interdit par le brief (« jamais le même visuel que la page voisine »).                                                                                                                                                                                              | 6 pages                                                         | Un visuel de héros par URL. Tenir une table « URL → visuel » et un test qui refuse un doublon.                                                                                                                                                                                   |
| C5  | **Le même appel final partout** : la maison de nuit (`nuit-d.svg`, copiée dans quatre dossiers : `accueil`, `audit`, `formations`, `mise-en-place`). Dix pages finissent sur la même image (la Journée IA a sa propre scène de nuit).                                                                                                                                                                                                                                                        | 10 pages                                                        | Garder `socle/BandeauNuit.tsx` pour l'accueil et la Journée IA ; donner aux autres un appel final à leur image (le plan de chaque page le dit). Un seul fichier `nuit-d.svg` au lieu de quatre copies.                                                                           |
| C6  | **Deux largeurs de page** : conteneur de 1 240 px (marge de 100 px) sur six pages, de 1 400 px (marge de 68 px) sur cinq, les deux à la fois sur `/fr/audit/cible` et `/fr/implementation/agents`, colonne de 1 120 px sur `/fr/appel`. Le fil d'Ariane et le H1 sautent de 32 px en passant d'une page à l'autre.                                                                                                                                                                           | toutes                                                          | Une seule valeur, celle de `--container` dans `public/refonte/socle-2027.css`. Retirer les largeurs redéfinies dans les feuilles de page.                                                                                                                                        |
| C7  | **Pas de bouton d'action collant en mobile.** La référence en a un. Seul le coaching a un composant pour cela (`un-a-un/_v2027/BarreAppelPouce.tsx`). Les pages font de 5 à 15 écrans de téléphone.                                                                                                                                                                                                                                                                                          | 13 pages                                                        | Monter `BarreAppelPouce` dans le socle (CSS seul, `position: sticky`, comme `.lap-barre` de la référence), l'afficher après le premier écran, la masquer quand l'appel final est visible.                                                                                        |
| C8  | **Sections « Partout en France » creuses** : un titre et deux liens (`/fr`, 717 px de haut pour 10 mots ; `/fr/a-propos`), une carte de France ton sur ton presque invisible (`/fr/audit`), une liste de treize liens soulignés (`/fr/un-a-un`).                                                                                                                                                                                                                                             | 5 pages                                                         | Un seul bloc carte de France du socle (bloc B11 de la charte : carte à trame de points sur encre, pastilles de régions), repris tel quel par les cinq pages.                                                                                                                     |
| C9  | **Bras droit IA** : le brief demande qu'il soit mis en avant. Il n'est présent que sur 3 pages sur 14, et sous deux formes : trois pavés de texte sans visuel (`/fr`, `/fr/tarifs`), un visuel de tuiles (`/fr/journee-ia`).                                                                                                                                                                                                                                                                 | toutes                                                          | Un seul `socle/BlocBrasDroit.tsx`, avec le visuel de tuiles de la Journée IA et une ligne de texte. Le poser sur chaque page de prestation.                                                                                                                                      |
| C10 | **Grenoble n'apparaît sur aucune des 14 pages** (0 occurrence dans le texte rendu). Le brief : « Grenoble jamais caché, et on dit aussi qu'on intervient partout en France ». « Partout en France » est dit sur 12 pages sur 14.                                                                                                                                                                                                                                                             | toutes                                                          | Dire le siège une fois, sur `/fr/a-propos` (section « Qui dirige ») et dans le pied, avec « partout en France » à côté. Formulation à valider par Will (règle Grenoble, guide § 11, ligne 7).                                                                                    |
| C11 | **Les mots de dirigeant sont rares.** Relevé dans le texte rendu des 14 pages : « charges » 0 fois, « chiffre d'affaires » 0, « trésorerie » 1, « marge » 3, « rentabilité » sur 3 pages, « productivité » ou « productives » sur 5. Les pages disent surtout « heures » et « tâches ».                                                                                                                                                                                                      | toutes                                                          | Voir les titres proposés au § 5. Aucun chiffre ajouté.                                                                                                                                                                                                                           |
| C12 | **Bas de page en nuages de pastilles** : « Pour aller plus loin », « Les autres niveaux », « Les autres briques », « Passer à l'action », jusqu'à trois sections de liens à la suite.                                                                                                                                                                                                                                                                                                        | `/fr/audit/cible`, `/fr/implementation/agents`                  | Un seul bloc de maillage du socle (`src/components/pages-2027/maillage/`), sur une seule bande, les liens étant conservés un par un.                                                                                                                                             |
| C13 | **Peu de « vivant »** : cartes inclinées, chevauchements et débordements n'existent que sur quatre pages (tuiles chiffrées de `/fr/formations`, documents de `/fr/un-a-un`, journal de `/fr/implementation`, fenêtre de `/fr/sites-web-augmentes`). Aucune séparation en courbe ou en biais : toutes les sections sont des rectangles. Presque aucun mouvement : une animation relevée sur 2 pages seulement (`/fr/sites-web-augmentes`, `/fr/un-a-un`), des transitions de survol ailleurs. | toutes                                                          | Deux utilitaires dans `socle-2027.css` : une séparation de section en vague ou en biais, et une apparition au défilement en CSS seul, sous `prefers-reduced-motion: no-preference`, l'état final étant l'état par défaut (charte § 1.3).                                         |
| C14 | **Cartes à moitié vides** : un pictogramme, une étiquette, deux mots, puis 100 à 200 px de blanc.                                                                                                                                                                                                                                                                                                                                                                                            | `/fr/audit`, `/fr/formations`, `/fr/tarifs`, `/fr/audit/cible`  | Hauteur de carte réglée sur le contenu, ou carte remplie par un visuel. Jamais de `min-height` qui laisse du vide.                                                                                                                                                               |
| C15 | **Cibles tactiles sous 44 px** en mobile : liens-titres des cartes de `/fr/audit` (31 à 33 px de haut), appels de note « \* » de `/fr/journee-ia` (22 px de large), case à cocher de `/fr/contact` (24 px), « Plus de questions » de `/fr/formations/metiers` (29 px), liens dans les cartes « Comment choisir » (24 px).                                                                                                                                                                    | 4 pages                                                         | `min-height: 44px` sur les liens de carte dans le socle ; toute la carte cliquable.                                                                                                                                                                                              |
| C16 | **Image du héros sans priorité de chargement** : pas de `fetchpriority="high"` sur le héros de `/fr/formations`, `/fr/un-a-un` et `/fr/a-propos`, alors que `/fr`, `/fr/audit`, `/fr/implementation` l'ont.                                                                                                                                                                                                                                                                                  | 3 pages                                                         | Un seul composant de visuel de héros dans le socle, qui pose toujours `fetchpriority="high"`, `width` et `height`.                                                                                                                                                               |
| C17 | **Deux écritures des polices** : `/fr` calcule « manrope » et « fraunces », les treize autres « Manrope 2027 » et « Fraunces ». Deux piles de polices pour un même site.                                                                                                                                                                                                                                                                                                                     | `/fr`                                                           | Vérifier que l'accueil ne charge pas un second jeu de fichiers de police ; aligner sur `--font-sans` du socle.                                                                                                                                                                   |
| C18 | **Bouton « Plus de questions » non habillé** sur `/fr/formations/metiers` (triangle du navigateur), alors que les autres pages ont un bouton à contour.                                                                                                                                                                                                                                                                                                                                      | 1 page                                                          | Passer par `socle/Faq.tsx` partout.                                                                                                                                                                                                                                              |

Images sans `width` et `height` : aucune sur les 14 pages. Débordement horizontal : aucun, à 1440 comme à 390 px. La largeur de 360 px n'a pas été capturée : à contrôler par la PR de reprise.

### Formules à faire relire par Will (constatées, non corrigées)

| Page                            | Formule affichée                                                                                   | Pourquoi la relire                                                                                                                      |
| ------------------------------- | -------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `/fr/journee-ia`, `/fr`         | « Kit conformité IA », « il vous aide à être en règle »                                            | le guide (§ 11, ligne 13) écarte « conformité » à propos de l'AI Act                                                                    |
| `/fr/journee-ia`                | « attestation par personne, article 4 de l'AI Act » dans le premier écran                          | le guide (§ 7.6) demande que l'article 4 vienne en dernier, comme contexte, jamais en accroche                                          |
| `/fr/a-propos`                  | pastille « Site hébergé en Europe »                                                                | le guide (§ 7.7) dit de ne pas l'écrire tant que le trajet des données n'est pas tranché                                                |
| `/fr/a-propos`                  | « fondateur et CEO »                                                                               | mot de jargon ; « fondateur » suffit                                                                                                    |
| `/fr/formations`                | « 21 formations » (4 + 9 + 8)                                                                      | le guide (§ 2.2) en compte 22 avec le séminaire : chiffre à accorder                                                                    |
| `/fr/implementation/agents`     | pastilles « MCP (Model Context Protocol) », « Humain dans la boucle », « Agent IA »                | jargon technique affiché ; le brief demande « jamais de discours technique »                                                            |
| Pied de page (toutes les pages) | « © 2026 AXION IA SAS, start-up française » et la ligne de déclaration d'activité                  | le brief (point 9) réserve « AXION IA SAS » aux mentions légales et aux CGV ; le guide (§ 2.4) la place aussi dans le pied : à trancher |
| `/fr/audit`                     | un nœud sans type dans les données structurées (liste relevée : `…, HowTo, null, Organization, …`) | à vérifier dans `audit/_v2027/jsonld-2027.ts`                                                                                           |

Interdits du point 9 du brief : hors pied de page (ligne ci-dessus), aucun n'a été trouvé dans le texte rendu du corps des 14 pages (« Diagnostic IA », les mots de la promesse ferme et du cadeau, les mots de certification, le délai du rapport, la date de création, « récente », « animée par Williams »). « Axion-IA » seul n'apparaît dans aucun texte de page ; le rond central de l'illustration de `/fr/a-propos` écrit « Axion-IA » et « .com » sur deux lignes, ce qui se lit correctement.

## 5. Plans de reprise, page par page

Règles communes à tous les plans :

- **Aucun chiffre nouveau.** Seuls sont repris les chiffres déjà affichés par la page ou présents dans le code : 1 490 € HT, 10 000 € HT de gains identifiés par an (avec sa condition et le renvoi CGV art. 47.10, constantes de `src/content/journee-ia-commun.ts`), jusqu'à 15 personnes, 2 à 15 personnes, 90 jours, 60 jours, 5 000 € HT, 50 personnes, 4 / 9 / 8 formations, 40 exemples de tâches, 6 prestations.
- **Les titres proposés sont des propositions**, à valider par Will avant d'entrer dans le code (guide § 2.1 : toute nouvelle accroche lui est soumise). Ils tiennent en 8 à 10 mots et n'emploient aucun interdit du point 9.
- **Rien ne se perd pour les moteurs** : `title`, description, `canonical`, texte du `h1` (le mot-clé passe en surtitre à l'intérieur du `h1`, défaut C2), données structurées, liens internes et questions-réponses restent égaux ou meilleurs. Chaque PR de reprise porte le tableau avant / après demandé par le brief (priorité 3).
- **Mobile écrit à part** : chaque texte long a une version courte pour le téléphone, comme `.lap-m` et `.lap-d` dans la référence.
- La structure de la maquette est respectée : on monte la finition, on ne change pas l'ordre des sections sauf mention.

### 5.1 `/fr/a-propos` (38/80, la plus faible)

Sous 9 : tous les points.

**Parti pris proposé** : « des visages et une carte », la page montre des gens et où ils vont, pas un schéma.

**Titre du premier écran proposé** : surtitre « Axion-IA.com, start-up française de l'IA en entreprise » (le `h1` actuel, gardé en petit) ; en gros : « Une équipe qui vient chez vous rendre votre entreprise plus rentable ». Ligne d'appui : « Partout en France. »

| Section actuelle                                                                                                             | À remplacer par                                                                                                                                                                                                                                                                                  |
| ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Héros : rond « Axion-IA.com » entouré de cinq formes géométriques prune, kaki, olive et ocre ; boîte de 4 lignes             | Visuel plein cadre à droite : **la vraie photo de Williams Jullin** en arche sur soleil safran (recette « Qui dirige » de la charte, bloc B19), avec une pastille inclinée « Fondateur ». Boîte de texte descendue sous le pli (C3). Teintes `--color-plum` et `--color-sage` retirées.          |
| « Des équipes qui se complètent » : cinq formes et deux mots chacune                                                         | Frise de cinq cartes illustrées sur mocha, une scène par rôle dans le style des étapes de la référence (direction, spécialistes, développeurs, collaborateurs, partenaires). Même texte.                                                                                                         |
| « L'équipe sur la carte de France » : un titre et deux liens sur pêche, pas de carte                                         | La **carte de France du socle** (C8) sur encre, avec les deux liens en boutons. C'est ici qu'on dit le siège (C10).                                                                                                                                                                              |
| « Qui dirige » : photo, « fondateur et CEO »                                                                                 | Fusionnée avec le héros. La section devient une citation en grand sur aplat brique (celle de l'accueil existe déjà dans le code). « CEO » retiré.                                                                                                                                                |
| « L'IA prépare, vous validez » : trois cases et trois pastilles                                                              | Schéma avant / après en trois temps avec flèches dessinées (tâche, préparation, validation), la case du milieu inclinée. Pastille « Site hébergé en Europe » à faire relire (voir § 4).                                                                                                          |
| « Ce que nous faisons » : **six cartes de paragraphes** de 3 à 7 lignes, titres en serif                                     | Grille bento de six tuiles : pictogramme grand, nom, une ligne de gain (8 mots au plus), flèche. La Journée IA en tuile double avec « 1 490 € HT » en chiffre géant. Les paragraphes actuels passent dans un `<details>` « En savoir plus » par tuile. Titres en Manrope, comme le reste du lot. |
| « Rejoindre Axion-IA.com » : deux cartes à contour où le titre et le texte sont collés (« Devenir collaborateurPrésentez… ») | Corriger l'espace manquant. Trois disques numérotés pour les trois étapes (recette « Rejoindre » de la charte : carte safran inclinée), lien vers `/fr/devenir-commercial-ia`.                                                                                                                   |
| FAQ : huit questions en liste                                                                                                | Quatre questions visibles, les autres derrière « Plus de questions » (composant du socle).                                                                                                                                                                                                       |
| Appel final : maison de nuit                                                                                                 | Appel final sur aplat brique avec la photo d'équipe ou le portrait, pas la maison (C5).                                                                                                                                                                                                          |

**Mobile** : héros = surtitre, titre, portrait en arche de 280 px visible avec le bouton dans 844 px ; les six tuiles en deux colonnes sans paragraphe (aujourd'hui la section fait 2 026 px de haut) ; frise des rôles en une colonne compacte ; cible : passer de 11,8 écrans à 7 environ.

**Fichiers** : `src/app/[locale]/a-propos/_v2027/Corps.tsx`, `contenu-2027.ts` (versions courtes), `public/refonte/pages/a-propos.css`, `public/refonte/pages/a-propos/visuels/` (remplacer `hero-equipes.svg`, ajouter cinq scènes). Les données structurées (`jsonld-2027.ts`) ne changent pas.

### 5.2 `/fr/formations/metiers` (45/80)

Sous 9 : tous les points.

**Parti pris proposé** : « neuf bureaux », un mur de neuf postes de travail, un par métier, chacun avec sa tâche.

**Titre proposé** : surtitre « Formation IA par métier » ; en gros : « Chaque service gagne du temps sur ses propres tâches ». Appui : « 9 métiers · 2 à 15 personnes · sur devis ».

| Section actuelle                                                                                                      | À remplacer par                                                                                                                                                                                                                                          |
| --------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Héros : même illustration que `/fr/formations` ; pastille, H1, sous-titre, boîte, deux pastilles, bouton à 848 px     | Visuel propre : mosaïque de **neuf tuiles de métier** (pictogrammes de `metiers/_v2027/Pictos.tsx` agrandis, trois couleurs du socle, tailles inégales, une tuile inclinée). Un seul rang de pastilles. Bouton remonté sous le titre. Boîte sous le pli. |
| « Quelle fonction former ? » : neuf cartes-liens identiques (pictogramme et deux mots)                                | Les neuf cartes en **avant / après d'une tâche** : le libellé actuel sert d'« après » (« Des rapports plus vite »), illustré par une mini-scène. Section sur mocha pour donner un aplat sombre à la page.                                                |
| « Comment choisir ? » : trois cartes de texte                                                                         | Un aiguillage dessiné : une question, trois flèches, trois issues (une fonction, plusieurs services, pas sûr). Sur safran.                                                                                                                               |
| « Avant de choisir » : trois questions et un « ▶ Plus de questions » brut                                             | Composant `socle/Faq.tsx` (C18).                                                                                                                                                                                                                         |
| Appel final : **le bouton chevauche le lien « Voir toutes les formations »**, section ivoire collée à l'image de nuit | Défaut de mise en page à corriger d'abord. Appel final sur encre comme les autres pages, bouton et lien secondaire sur deux lignes.                                                                                                                      |

**Mobile** : les neuf métiers en grille de trois par trois (tuiles carrées, cible de 44 px au moins) au lieu de neuf cartes empilées sur 1 391 px ; aiguillage en trois cartes compactes.

**Fichiers** : `src/app/[locale]/formations/metiers/_v2027/ListeFormations.tsx`, `Pictos.tsx`, `contenu-2027.ts`, `public/refonte/pages/formations-listes.css` (cette feuille sert aussi aux autres listes de formations : vérifier `/fr/formations/secteurs` avant de livrer).

### 5.3 `/fr/tarifs` (46/80)

Sous 9 : points 1, 2, 3, 5, 6, 7, 8.

**Parti pris proposé** : « l'étiquette de prix », un prix affiché en grand, comme le « 500 € » de la référence.

**Titre proposé** : surtitre « Tarifs IA entreprise » ; en gros : « Un prix affiché, des devis écrits, des gains chiffrés ». Visuel du héros : **« 1 490 € HT » en chiffre géant orange brique**, sous-ligne « la Journée IA, chez vous », sur une étiquette safran inclinée de 2 degrés.

| Section actuelle                                                                                                       | À remplacer par                                                                                                                                                                                                                                                                                                                 |
| ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Héros : six tuiles de pictogrammes à droite, boîte de 4 lignes                                                         | Le chiffre géant ci-dessus. Les six tuiles descendent dans la section 2. Boîte sous le pli.                                                                                                                                                                                                                                     |
| « Toutes nos prestations » : six cartes identiques, « Sur devis » écrit cinq fois, puis deux paragraphes de conditions | Bento : **une grande tuile Journée IA** (prix, « jusqu'à 15 personnes », bouton) et cinq tuiles « sur devis » regroupées sous une seule étiquette « Sur devis écrit, après un échange gratuit ». Les deux paragraphes de conditions passent en `<details>` « Conditions », avec le renvoi CGV art. 47.10 conservé mot pour mot. |
| Remboursement (aujourd'hui dans un paragraphe en petit)                                                                | Une carte chiffrée : « Moins de 10 000 € HT de gains identifiés par an ? La journée est remboursée. » avec la condition et le lien CGV, texte importé des constantes de `src/content/journee-ia-commun.ts`, jamais retapé.                                                                                                      |
| « Le Bras droit IA » : trois pavés de texte sur encre                                                                  | Le bloc du socle avec le visuel de tuiles (C9).                                                                                                                                                                                                                                                                                 |
| « Du premier échange à la mise en route » : une petite carte de trois coches, la moitié de la section vide             | Frise horizontale de trois temps (échange, devis écrit, signature) sur toute la largeur, disques numérotés et trait dessiné.                                                                                                                                                                                                    |
| Appel final : calendrier et maison de nuit                                                                             | Garder le calendrier, retirer la maison (C5).                                                                                                                                                                                                                                                                                   |

**Mobile** : premier écran = surtitre, titre, chiffre géant, bouton ; la grille deux par trois de cartes presque vides devient une tuile Journée IA pleine largeur et une liste compacte de cinq lignes « sur devis ».

**Fichiers** : `src/app/[locale]/tarifs/_v2027/Corps.tsx`, `contenu-2027.ts`, `public/refonte/pages/tarifs.css`. Le prix se lit par `src/content/pricing.ts`, jamais tapé.

### 5.4 `/fr/audit/cible` (50/80)

Sous 9 : points 1, 2, 3, 5, 6, 7, 8.

**Parti pris proposé** : « la fiche d'opportunité », le document remis au client, déjà dessiné dans la section 3, devient le visuel de la page.

**Titre proposé** : surtitre « Audit IA d'un service » ; en gros : « Un service plus productif, avec un plan chiffré en main ».

| Section actuelle                                                                           | À remplacer par                                                                                                                                                                       |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Héros : même loupe que `/fr/audit` ; trois pastilles noires ; boîte dépliée                | La **fiche d'opportunité inclinée** en grand à droite (gain estimé, complexité, outil, cadre), qui déborde sur la section suivante. Trois pastilles sur une ligne. Boîte sous le pli. |
| « Un service, au choix » : six pastilles seules sur sable                                  | Six tuiles de service avec pictogramme grand, sur une seule bande, la tuile survolée se soulève.                                                                                      |
| « Ce que vous recevez » : fiche inclinée et trois lignes                                   | Garder, c'est le meilleur bloc de la page ; montrer les trois pièces côte à côte, en éventail.                                                                                        |
| « Un niveau d'audit pour chaque enjeu » : trois blocs abstraits                            | Un escalier de trois marches (Solo, Standard, Avancé), chaque marche portant ses deux mots.                                                                                           |
| « Choisir un format » : trois mini-cartes collées à gauche, la moitié de la largeur perdue | Fusionner avec l'escalier : le bouton « Écrire un message » sur chaque marche.                                                                                                        |
| « Les autres niveaux » : **vide en mobile** (un titre, puis rien sur 226 px)               | Défaut à corriger d'abord : les liens ne s'affichent pas à 390 px. Puis fusionner avec « Pour aller plus loin » dans le bloc de maillage du socle (C12).                              |
| Appel final : maison de nuit                                                               | Appel final sur encre avec la fiche d'opportunité en rappel.                                                                                                                          |

**Mobile** : héros = titre, fiche inclinée réduite visible avec le bouton ; escalier vertical ; une seule bande de liens en fin de page.

**Fichiers** : `src/app/[locale]/audit/_v2027/niveau-2027.tsx`, `pieces.tsx`, `Corps.tsx` (`CorpsAuditNiveau2027`), `contenu-2027.ts`, `public/refonte/pages/audit.css`. Les pages `strategique-pme` et `strategique-eti` partagent ce composant : leur donner aussi un visuel propre.

### 5.5 `/fr/appel` (52/80)

Sous 9 : tous les points. Le sélecteur de créneaux n'a pas été vu (limite n° 3) : ce plan ne porte que sur ce qui l'entoure.

**Parti pris** : le calendrier dans l'arche, déjà là et bien dessiné. À garder.

**Titre** : garder « Réserver un appel » (page d'action, 3 mots). La ligne d'appui actuelle porte déjà le gain : « pour voir où votre entreprise peut gagner du temps et de la marge ».

| Section actuelle                                                                                                      | À remplacer par                                                                                                                                                                                  |
| --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Héros mobile : titre, encadré, puis **quatre liens de sortie** (Emploi, Presse, Partenaire, Autre) avant toute action | Les quatre liens passent sous le choix du créneau, dans un `<details>` « Vous cherchez autre chose ? ». Le premier écran mobile montre le titre, la frise des trois étapes et le début du choix. |
| Héros mobile : l'illustration disparaît                                                                               | Version réduite du calendrier (120 px) à droite du titre.                                                                                                                                        |
| Ordinateur : colonne de 1 120 px, deux cartes de choix puis bloc créneau étroit à gauche                              | Largeur du socle (C6). Le bloc créneau à gauche sur sept colonnes, « Ce qui va se passer » à droite sur cinq, collant au défilement.                                                             |
| « Ce qui va se passer » en mobile : trois cartes dont le texte fait 4 lignes                                          | Trois pictogrammes numérotés et deux mots (c'est déjà le dessin en mobile : retirer le texte long doublé).                                                                                       |
| FAQ mobile : carrousel horizontal coupé au bord                                                                       | Liste verticale repliée du socle.                                                                                                                                                                |
| Couleurs : 107 codes écrits en dur dans `sprite-2027.ts`, dont `#3b2c22` hors charte                                  | Remplacer par `currentColor` et les variables de jetons ; `#3b2c22` devient `--color-mocha`.                                                                                                     |

**Fichiers** : `src/app/[locale]/appel/_v2027/Corps.tsx`, `Ecrans.tsx`, `composants.tsx`, `sprite-2027.ts`, `public/refonte/pages/appel.css`. Budget propre à `/appel` (`AGENTS.md`) : INP ≤ 150 ms, premier chargement ≤ 110 KB.

### 5.6 `/fr/implementation/agents` (53/80)

Sous 9 : points 1, 2, 3, 5, 6, 7, 8.

**Parti pris proposé** : « le journal de bord », les trois étiquettes « Il cherche l'information / Il prépare l'action / Vous validez » sont la bonne idée ; elles deviennent le visuel à elles seules.

**Titre proposé** : surtitre « Assistants IA qui agissent » ; en gros : « Des tâches menées jusqu'au bout, et vous gardez la main ». Appui : « Il agit, vous validez. »

| Section actuelle                                                                                                   | À remplacer par                                                                                                                                                                                                          |
| ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Héros : illustration d'engrenages de la page mère, trois étiquettes posées dessus, boîte de 4 lignes               | Retirer l'image partagée. Visuel propre : **les trois étiquettes en grand, en cascade inclinée**, reliées par un trait dessiné, la dernière (« Vous validez ») en mocha avec une coche safran. Boîte sous le pli.        |
| « Ce que change un assistant qui agit » : grande carte brique à moitié vide, carte « 3 bénéfices », exemple fictif | Mettre **l'exemple du fournisseur** au centre, en fil de discussion (question reçue, action préparée, « Rien ne part sans votre accord »), les trois bénéfices en légendes autour. Garder la mention « Exemple fictif ». |
| « Quatre étapes » : quatre cartes de texte                                                                         | Frise en escalier comme celle de `/fr/sites-web-augmentes`, mais avec un curseur d'autonomie qui monte (cadrage, outils, suggestion, autonomie choisie).                                                                 |
| FAQ avec médaillon « ? »                                                                                           | Retirer le médaillon de remplissage ; FAQ pleine largeur.                                                                                                                                                                |
| « Les autres briques », « Passer à l'action », « Pour aller plus loin » : trois sections de pastilles à la suite   | Une seule bande de maillage (C12). Les libellés techniques (« MCP », « Humain dans la boucle ») sont à faire relire (§ 4) : les liens restent, le libellé peut passer en mots de dirigeant.                              |
| Appel final : maison de nuit                                                                                       | Appel final sur encre avec une ligne de journal horodatée, dans le registre du journal de `/fr/implementation`.                                                                                                          |

**Mobile** : les trois étiquettes en colonne tiennent dans le premier écran avec le bouton ; l'exemple en fil vertical ; une seule bande de liens.

**Fichiers** : `src/app/[locale]/implementation/_v2027/CorpsBrique.tsx`, `contenu-briques-2027.ts`, `ui-2027.tsx`, `public/refonte/pages/mise-en-place.css`. Ce composant sert toutes les briques : la PR doit donner un visuel à chacune, pas seulement à `agents`.

### 5.7 `/fr/contact` (54/80)

Sous 9 : tous les points, de peu pour les points 2, 4, 6 et 7.

**Parti pris proposé** : « la lettre », une enveloppe qui part et une personne qui lit.

**Titre proposé** : garder « Écrivez à l'équipe Axion-IA.com » en surtitre ; en gros : « Une question sur votre rentabilité ? Une personne vous répond. »

| Section actuelle                                                                        | À remplacer par                                                                                                                                                                                                                         |
| --------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Héros : titre, « En bref » dépliée de 4 lignes, trois pictogrammes, formulaire à droite | Le formulaire reste à droite, c'est bien. « En bref » repliée (C3). Les trois pictogrammes deviennent une **frise illustrée de trois scènes** reliées par un trait (vous écrivez, une personne lit, réponse par e-mail), sous le titre. |
| Formulaire                                                                              | Inchangé (trois champs et une option : conforme au brief). Case à cocher portée à 44 px de zone tactile (C15).                                                                                                                          |
| « Ou autrement » : deux cartes                                                          | Deux tuiles de couleurs différentes (brique pour l'appel, mocha pour l'e-mail), légèrement décalées.                                                                                                                                    |
| Fin de page : quatre liens soulignés bruts                                              | Bande de maillage du socle.                                                                                                                                                                                                             |

**Mobile** : le formulaire commence à 460 px et son bouton d'envoi arrive vers 820 px : raccourcir le haut (pastille « Nous écrire » et « En bref » retirées du premier écran) pour que le bouton d'envoi soit visible sans défiler ; la frise des trois scènes passe sous le formulaire, en une ligne.

**Fichiers** : `src/app/[locale]/contact/_v2027/Corps.tsx`, `icones.tsx`, `contenu-2027.ts`, `public/refonte/pages/contact-recherche.css` (partagée avec la recherche : vérifier `/fr/recherche`).

### 5.8 `/fr/audit` (56/80)

Sous 9 : points 1, 2, 3, 5, 6, 7, 8.

**Parti pris proposé** : « le classement », des barres de gain triées de la plus rentable à la moins rentable ; le schéma existe en section 3, il mérite le premier écran.

**Titre proposé** : surtitre « Audit IA en entreprise » ; en gros : « Savoir où votre entreprise perd des heures et de la marge ».

| Section actuelle                                                                               | À remplacer par                                                                                                                                                                                              |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Héros : illustration à la loupe (partagée avec `/fr/audit/cible`), « L'audit en bref » dépliée | Garder la loupe ici (c'est la page mère) et la retirer de la page fille. Animer la fiche d'opportunité qui déborde déjà de l'image (apparition douce, coupée si mouvement réduit). Boîte sous le pli.        |
| « Deux façons de commencer à gagner » : deux grandes cartes presque vides sur brique           | Deux cartes pleines : à gauche « 1 490 € HT » en chiffre géant et une mini-scène de la Journée IA (`audit/carte-journee-ia.svg` existe déjà dans le dossier) ; à droite « Sur devis » avec un devis dessiné. |
| « Vos gains, repérés et chiffrés » : trois gestes et le schéma de barres                       | Garder. Agrandir le schéma et le faire déborder sur la section suivante.                                                                                                                                     |
| « Un audit à la mesure de vos enjeux » : trois cartes blanches à moitié vides                  | Trois cartes de hauteur réglée sur le contenu (C14), chacune avec un dessin d'échelle : un service, plusieurs services, toute l'organisation (un, trois, neuf pavés).                                        |
| « Du premier échange à votre plan chiffré » : trois pastilles sur safran                       | Frise de trois disques numérotés reliés.                                                                                                                                                                     |
| « Partout en France » : carte ton sur ton presque invisible, 698 px de haut                    | Carte du socle sur encre (C8).                                                                                                                                                                               |
| Appel final : maison de nuit                                                                   | Appel final avec le classement en rappel (barres safran sur encre).                                                                                                                                          |

**Mobile** : 11,5 écrans pour 242 mots, c'est trop d'air : les deux cartes de la section 2 passent de 775 px à 400 px environ ; les trois cartes d'audit en carrousel ou en liste compacte ; toute la carte cliquable (liens de 31 à 33 px aujourd'hui).

**Fichiers** : `src/app/[locale]/audit/_v2027/Corps.tsx`, `pieces.tsx`, `icones.tsx`, `contenu-2027.ts`, `public/refonte/pages/audit.css`, `public/refonte/pages/audit/`.

### 5.9 `/fr/formations` (56/80)

Sous 9 : points 1, 2, 3, 5, 6, 7, 8.

**Parti pris proposé** : « la salle de formation », déjà dans le héros, avec les trois tuiles chiffrées 4 / 9 / 8 qui débordent de l'image. C'est le bon registre ; il s'arrête après le premier écran.

**Titre proposé** : surtitre « Formation IA en entreprise » ; en gros : « Des équipes plus productives, sur leurs propres dossiers ».

| Section actuelle                                                       | À remplacer par                                                                                                                                                               |
| ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Héros : sous-titre, paragraphe de 3 lignes, bouton à 775 px            | Paragraphe sous le pli (C3) ; le bouton remonte vers 560 px. Image du héros avec `fetchpriority="high"` (C16).                                                                |
| « Par où commencer ? » : deux cartes de texte reliées par une flèche   | Avant / après illustré : à gauche la Journée IA (mini-scène), flèche dessinée à la main, à droite « Votre formation » (mini-scène de groupe).                                 |
| « Quatre formations pour tous » : quatre cartes presque vides          | Quatre cartes pleines, chacune avec une vignette illustrée et une ligne de gain, hauteur réglée sur le contenu (C14).                                                         |
| « Une formation IA par métier » : neuf ronds de pictogrammes sur mocha | Garder le fond. Neuf tuiles carrées de tailles inégales (bento), le « 9 » en chiffre géant safran à gauche.                                                                   |
| « Une formation IA par secteur » : pastilles noires sur safran         | Même logique : le « 8 » en chiffre géant, huit tuiles illustrées. Les deux sections ne doivent pas avoir la même composition (métiers en bento, secteurs en bande défilante). |
| « Séminaire et rendez-vous réguliers » : deux cartes encre sur brique  | Garder « 50 personnes » en chiffre géant ; ajouter une rangée de 50 silhouettes en pictogrammes (registre de la rangée de 15 personnes de la Journée IA).                     |
| Appel final : maison de nuit                                           | Appel final avec la salle de formation vue de nuit, ou les attestations en éventail.                                                                                          |

**Mobile** : déjà correct sur le héros (bouton à 341 px, image entière). Les pastilles de secteurs en colonne de 747 px passent en deux colonnes ; le carrousel des quatre formations garde un indicateur de position.

**Fichiers** : `src/app/[locale]/formations/_v2027/CorpsHub.tsx`, `Icone.tsx`, `contenu-2027.ts`, `public/refonte/pages/formations.css`, `public/refonte/pages/formations/`. Le chiffre « 21 formations » est à accorder avec le catalogue avant toute mise en scène (§ 4).

### 5.10 `/fr/journee-ia` (58/80)

Sous 9 : points 1, 2, 3, 5, 6, 7, 8. C'est l'offre phare : son premier écran est le plus important du lot après l'accueil, et c'est son point le plus faible.

**Parti pris proposé** : « le chiffre et le tampon », le « 10 000 € » géant et le tampon « Sinon remboursée », tout le reste descend.

**Titre** : garder le texte du `h1` actuel (« Journée IA, chez vous : Au moins 10 000 € HT de gains identifiés par an »), il porte déjà un gain chiffré issu du code. Changer la mise en scène : « Journée IA, chez vous » en pastille ; **« 10 000 € »** en chiffre géant orange brique à la taille du « 500 € » de la référence ; « HT de gains identifiés par an, au moins » en ligne d'appui ; le tampon incliné à côté ; « 1 490 € HT la journée » en seconde ligne ; un seul bouton, sous le chiffre et non à 1 000 px à droite.

| Section actuelle                                                                                                                        | À remplacer par                                                                                                                                                                                                                                                                                                                                                  |
| --------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Héros : quatre cartes, prix, tampon, bouton, **paragraphe de 5 lignes**, aucun visuel fort                                              | Deux zones : à gauche le chiffre géant et le bouton ; à droite **une scène « chez vous »** (la scène du matin `journee-ia/scene-matin.svg` existe déjà) comme élément LCP. Les quatre cartes descendent en section 2. Le paragraphe passe sous le pli. La condition du remboursement et le renvoi CGV restent visibles près du chiffre, importés des constantes. |
| « Le Bras droit IA » : visuel de tuiles                                                                                                 | Garder : c'est la bonne forme, à remonter dans le socle (C9).                                                                                                                                                                                                                                                                                                    |
| « Tout ce que vous recevez » : quatre cartes illustrées, six lignes à coche, prix, encadré, bouton, conditions (267 mots en ordinateur) | Garder les quatre cartes illustrées. Les six lignes à coche deviennent six pictogrammes légendés sur deux rangs. Le pavé de conditions passe en `<details>` (il l'est déjà en mobile).                                                                                                                                                                           |
| « Du premier appel au rapport » : frise matin, après-midi, soir, illustrée                                                              | Garder, c'est le meilleur bloc de la page. « 15 » et « 90 » sont déjà en chiffres géants.                                                                                                                                                                                                                                                                        |
| « Avant de signer, vous gardez la main » : scène et frise                                                                               | Garder.                                                                                                                                                                                                                                                                                                                                                          |
| « Qui vient chez vous » : carte mocha presque vide (15 mots)                                                                            | Carte avec le portrait du fondateur ou un visuel d'équipe, lien vers l'équipe.                                                                                                                                                                                                                                                                                   |
| Formules « Kit conformité IA » et article 4 dans le premier écran                                                                       | À faire relire (§ 4). Non modifiées par ce plan.                                                                                                                                                                                                                                                                                                                 |

**Mobile** : aujourd'hui quatre cartes en deux par deux au texte serré et le bouton à 814 px sur 844. Cible : pastille, chiffre géant, tampon, prix, bouton avant 600 px, et le haut de la scène visible. Les quatre cartes passent en carrousel sous le pli. Les appels de note « \* » passent à 44 px de zone tactile (C15). Neuf blocs de plus de 3 lignes à ramener à trois au plus.

**Fichiers** : `src/app/[locale]/journee-ia/_v2027/Corps.tsx`, `contenu-2027.ts`, `public/refonte/pages/journee-ia.css`. Tout texte de la Journée IA part en relecture humaine (guide § 7.1) ; les tests `journee-ia/__tests__/contenu.spec.ts` verrouillent les formules.

### 5.11 `/fr/un-a-un` (61/80)

Sous 9 : points 1, 3, 5 (de peu), 6, 8 ; points 2 et 7 à 8.

**Parti pris** : « l'agenda de la semaine », déjà là (grilles lundi à vendredi, calendrier du mois sur brique, cases à cocher de l'appel final). À garder et à pousser.

**Titre proposé** : surtitre « Coaching IA » ; en gros : « En une journée, vos tâches allégées et du temps rendu ».

| Section actuelle                                                              | À remplacer par                                                                                                                                        |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Héros : boîte de 4 lignes sous le bouton                                      | Boîte sous le pli (C3). `fetchpriority="high"` sur l'image (C16).                                                                                      |
| « Dirigeant ou collaborateur » : deux grilles de semaine sans légende lisible | Garder les grilles. Ajouter une légende à deux pastilles (« fait à la main », « préparé par l'IA ») et un avant / après : la même semaine, deux états. |
| « Quatre temps pour reprendre la main » : quatre numéros et deux mots         | Frise de quatre cartes illustrées (registre des étapes de la référence).                                                                               |
| « Ce que le Coaching IA vous remet » : deux documents inclinés                | Garder, très bon. Les faire se chevaucher.                                                                                                             |
| « Partout en France, ou à distance » : treize liens soulignés                 | Carte de France du socle (C8), régions en pastilles.                                                                                                   |
| Appel final : cases à cocher puis maison de nuit                              | Garder les cases à cocher, retirer la maison (C5).                                                                                                     |

**Mobile** : la frise et « Une personne, ou toute l'équipe ? » sont des carrousels coupés au bord, sans indice qu'ils défilent : ajouter les points de position, ou passer en colonne.

**Fichiers** : `src/app/[locale]/un-a-un/_v2027/Corps.tsx`, `contenu-2027.ts`, `public/refonte/pages/coaching.css`. `BarreAppelPouce.tsx` part dans le socle (C7).

### 5.12 `/fr/implementation` (61/80)

Sous 9 : points 1, 3, 6 ; points 2, 5, 7 et 8 à 8.

**Parti pris** : « l'atelier », engrenages, convoyeur et journal horodaté. À garder.

**Titre proposé** : surtitre « Mise en place de l'IA » ; en gros : « La même équipe produit plus, sans alourdir vos charges ». Appui à remplacer : « Reliée à vos outils. » est une phrase technique ; proposer « Vos tâches répétitives se préparent seules, vous validez. »

| Section actuelle                                                                                 | À remplacer par                                                                                                                                                                                   |
| ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Héros : H1 de 12 mots sur 4 lignes, boîte de 3 lignes                                            | Titre en deux lignes grâce au surtitre (C2). Boîte sous le pli.                                                                                                                                   |
| « Vos 1 490 € HT, déduits » : rond « 60 jours » et, en mobile, un pavé de conditions de 6 lignes | Carte chiffrée : « 1 490 € HT » en grand, flèche, « déduits de votre devis », rond « 60 jours ». Les conditions (5 000 € HT, une seule fois, CGV art. 47.7) passent en `<details>`, mot pour mot. |
| « Quelle fonction allégez-vous ? » : bento de huit tuiles en trois couleurs                      | Garder, très bon.                                                                                                                                                                                 |
| « L'IA branchée là où vous gagnez » : neuf cartes « avant → après »                              | Garder. En mobile, un carrousel n'en montre qu'une : passer en liste de neuf lignes compactes.                                                                                                    |
| « Elle propose. Vous validez. Tout est noté. » : journal incliné sur safran                      | Garder, c'est le meilleur écran du lot hors accueil.                                                                                                                                              |
| Appel final : maison de nuit                                                                     | Appel final avec le journal horodaté.                                                                                                                                                             |

**Mobile** : la frise des quatre étapes et la FAQ (une seule question visible) sont trop repliées : montrer trois questions.

**Fichiers** : `src/app/[locale]/implementation/_v2027/CorpsHub.tsx`, `ui-2027.tsx`, `contenu-2027.ts`, `public/refonte/pages/mise-en-place.css`.

### 5.13 `/fr` (62/80, à juger en premier selon le brief)

Sous 9 : points 1, 2, 3, 5, 6, 7, 8 (de 7 à 8). C'est une bonne page ; il lui manque d'être nettement la meilleure.

**Parti pris** : « la maison en coupe », six pièces, six prestations, reprise de nuit dans l'appel final. À garder : c'est l'image du site.

**Titre proposé** : garder « chez vous », qui est la différence d'Axion-IA.com, et mettre le gain devant le moyen : « Plus de marge, moins de charges : l'IA travaille chez vous. » (10 mots). Le titre actuel, « Mettez l'IA au travail chez vous. », dit le moyen. Le slogan relève de Will (guide § 8.1 bis).

| Section actuelle                                                                                                | À remplacer par                                                                                                                                                                                                 |
| --------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Héros : pastille, titre, encadré « Pour commencer », ligne « Ensuite », bouton, mention : cinq niveaux de texte | Trois niveaux : titre, une ligne d'appui, bouton. L'encadré « Pour commencer : la Journée IA » devient une étiquette safran inclinée posée sur le coin de la maison. La pastille des publics passe sous le pli. |
| « Ce que nous faisons pour vous » : six cartes illustrées                                                       | Garder. Les six cartes ont la même taille : passer en bento, la Journée IA en double.                                                                                                                           |
| « Le Bras droit IA » : **trois pavés de texte sur encre, aucun visuel** (587 px)                                | Bloc du socle avec le visuel de tuiles (C9).                                                                                                                                                                    |
| « Une journée chez vous, du matin au soir » : trois scènes et le cachet « 10 000 € »                            | Garder. Le cachet safran est petit pour le chiffre le plus fort de la page : le doubler de taille et l'incliner.                                                                                                |
| « Ce que vous gagnez, chiffré » : quatre lignes à coche sur safran                                              | Quatre tuiles à gros chiffre ou gros mot (15 personnes, 90 jours, accord écrit, kit), le prix en bandeau.                                                                                                       |
| « 40 exemples de tâches » et « Chaque poste a ses tâches à alléger »                                            | Garder : filtres, bento et organigramme sur encre sont réussis.                                                                                                                                                 |
| « Chez vous, partout en France » : **un titre et deux liens sur 717 px de sable**                               | Carte de France du socle (C8). C'est le trou le plus visible de la page.                                                                                                                                        |
| FAQ, appel final de nuit                                                                                        | Garder.                                                                                                                                                                                                         |

**Mobile** : 15,5 écrans. Le titre et le bouton tiennent (bouton à 515 px) mais la maison commence à 586 px et sort de l'écran : réduire l'encadré et la mention pour que la moitié haute de la maison soit visible. Sections « Bras droit » et « France » à reprendre comme en ordinateur. Cinq blocs de plus de 3 lignes à ramener à deux.

**Fichiers** : `src/app/[locale]/_v2027/Corps.tsx` (1 989 lignes : à découper en sections au passage), `contenu-2027.ts`, `public/refonte/pages/accueil.css`, `public/refonte/pages/accueil/visuels/`. Polices à aligner (C17).

### 5.14 `/fr/sites-web-augmentes` (63/80, la meilleure du lot)

Sous 9 : points 1, 8 ; points 2, 3, 5, 6, 7 à 8.

**Parti pris** : « la fenêtre de discussion », inclinée, avec l'étiquette safran « Sur votre site actuel » et un échange qui s'anime. C'est exactement le registre demandé : à prendre en modèle pour les autres pages.

**Titre proposé** : surtitre « Sites web IA » ; en gros : « Votre site répond à vos clients, même le soir » (9 mots au lieu de 16). Appui tiré du guide (§ 3.1) : « Des demandes qui ne restent plus sans réponse le week-end. »

| Section actuelle                                                                                | À remplacer par                                                                                                                         |
| ----------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Héros : H1 sur 4 lignes                                                                         | Deux lignes grâce au surtitre (C2). Vérifier que l'animation de l'échange ne déplace rien (CLS) et s'arrête si le mouvement est réduit. |
| « Chatbot IA : quelle plateforme ? » : six tuiles avec des initiales dans des ronds (W, Wc, S…) | Six tuiles avec un pictogramme de boutique ou de page par plateforme, dans nos couleurs (pas de logo tiers recoloré).                   |
| « Un assistant qui sait se taire » : trois cartes de texte sur mocha                            | Trois mini-scènes de discussion (il cite sa source, il passe la main, il se présente), dans le style de la fenêtre du héros.            |
| « Partout en France » : pastilles de villes sur brique                                          | Carte du socle (C8).                                                                                                                    |
| Appel final : encre et liens                                                                    | Garder (c'est la seule page sans la maison de nuit) ; y rappeler la fenêtre de discussion.                                              |

**Mobile** : bon. La fenêtre du héros est coupée par le pli : la réduire de 15 % pour montrer la première réponse entière.

**Fichiers** : `src/app/[locale]/sites-web-augmentes/_v2027/Corps.tsx`, `contenu-2027.ts`, `public/refonte/pages/sites-web.css`.

## 6. Ordre de travail conseillé

1. **Le socle d'abord** (§ 4) : C2 (surtitre dans le `h1`), C3 (boîte sous le pli), C6 (une largeur), C7 (barre collante), C8 (carte de France), C9 (Bras droit IA), C16 (priorité de l'image). Ces sept corrections relèvent le point 1 et le point 6 de dix pages d'un coup.
2. **Les deux défauts de mise en page** : chevauchement du bouton sur `/fr/formations/metiers`, section vide en mobile sur `/fr/audit/cible`, espace manquant dans les cartes « Rejoindre » de `/fr/a-propos`.
3. **L'accueil et la Journée IA** (brief : l'accueil se juge en premier ; la Journée IA est l'offre phare).
4. **Les trois pages les plus faibles** : `/fr/a-propos`, `/fr/formations/metiers`, `/fr/tarifs`.
5. **Les visuels en double** (C4) : `/fr/audit/cible`, `/fr/implementation/agents`.
6. Le reste, dans l'ordre du classement.

Chaque PR de reprise apporte la preuve demandée par le brief : parti pris en une phrase, captures 1440 × 900 et 390 × 844 du premier écran, captures page entière, notes sur les huit points, liste des couleurs rattachées aux jetons, tableau avant / après des balises et des données structurées, et la mesure du LCP mobile que cet audit n'a pas pu faire.
