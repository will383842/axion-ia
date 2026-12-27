# Pages région et ville 2027 : rien de perdu (27/12/2026)

Clés `region`, `ville`, `prestation-ville` : toujours éteintes. Code : branche `feat/region-ville-2027-parite`.
`avant/` = page actuelle, `apres/` = présentation 2027 ; 7 pages à 320, 390, 768 et 1440 px (56 vues).

**Les articles, avis, vidéo, infographies et collaborateurs des captures sont des données d'essai locales** (« ESSAI LOCAL »), créées pour voir les blocs. Elles ne sont ni dans le code, ni en ligne. Les captures de plus de 16 383 px de haut sont légèrement réduites. Les images d'infographie d'essai n'ont pas de fichier : leur cadre est vide.

## Avis

Les points 1 et 2 qui bloquaient l'allumage sont levés. Avant d'allumer : trancher les « À décider », puis voir les vrais contenus en aperçu.

## Liens, ancienne page → nouvelle (1440 px, adresses distinctes du contenu)

| Page | Avant | Après | Perdus |
| --- | --- | --- | --- |
| grenoble | 43 | 63 | 0 |
| lyon | 44 | 64 | 0 |
| paris | 32 | 52 | 0 |
| luzarches | 19 | 42 | 0 |
| ara | 302 | 322 | 0 |
| corse | 17 | 37 | 0 |
| reunion | 9 | 29 | 0 |

## Ce qui a été fait

- Région : un lien par département ; « Votre ville » par la même fonction que l'ancienne page (`villesPrincipalesIndexees`), section absente s'il n'y a aucune ville indexée (Corse, outre-mer) ; collaborateurs proches, même interrupteur.
- Ville : articles, vidéo, infographies, avis, collaborateurs, image de la ville, lien galerie. Composants et lectures de l'ancienne page ; seuls les articles ont une nouvelle mise en page.
- Carte commune sur les deux : ville = point nommé, région = épingle, outre-mer = territoire allumé dans son encart. L'interdiction du test venait du choix « la carte unique est celle du hub, aucun JavaScript client » ; rien de plus grave trouvé. Aucun nouveau composant client : le chargeur de zoom existant entre dans ces deux pages.
- Mots d'accent, titres de section à 56 px, fonds alternés comptés sur les sections réellement affichées.
- Illustration : numéros des départements (région), image existante ou numéro et contour du département (ville). Sur grand écran seulement.
- Grenoble (commit séparé, effet dès la mise en ligne) : « Notre siège est à Grenoble : nos équipes viennent dans votre entreprise ». Deux phrases ; la seconde est aussi dans le balisage FAQPage actuel, qui suit le texte affiché.

## Défauts trouvés à l'œil, corrigés

- 320 px : cartes d'avis coupées à droite.
- Carte : le nom de la région cachait l'épingle de Grenoble (ordinateur) ; des points recouvraient l'étiquette (téléphone).
- Tablette : quatre temps en 3 + 1 ; lien de galerie décalé.

## À décider

- Les images de villes (`villes-hero`) sont des montages avec texte et logo, pas des photos. La charte (§ 10) les déconseille ; elles sont reprises car l'ancienne page les affiche.
- Grenoble revient dans « Votre ville » d'Auvergne-Rhône-Alpes, comme sur l'ancienne page.

## Laissés

- Bouton d'appel fixe au téléphone (ancienne page région) : composant client, non repris.
- « Sources » de la fiche locale : 24 px, c'est une annexe.
- Titres des composants partagés (fiche locale, communes proches, vidéo, avis...) : sans mot d'accent.
- Un titre h1 peut commencer une ligne par « : » (Lyon, Paris, Grenoble au téléphone) : h1 non touché.
- Noms des régions et de la ville sur la carte : 12 px, composant commun, minimum admis par la charte (§ B11 bis). C'est le seul texte sous 13 px.

## Contrôles

- 28 vues de la nouvelle page : code 200, un seul h1, aucun débordement ni élément coupé, cibles de 44 px au moins, contrastes AA (axe-core ; détecteur vérifié avec un défaut introduit exprès). Les textes posés sur un dégradé (premier écran, carte) ne sont pas mesurés par l'outil : jugés à l'œil.
- Texte des h1 identique au caractère près (18 régions, 40 villes et plus).
- Tests liés : voir la PR. Poids : 299,88 kB pour un plafond de 305 kB (construction locale complète) ; dernière CI relevée sans ce lot : 299,61 kB.

## Ce qui n'a pas été vu

- Vrais contenus de production.
- Safari, vrai téléphone, lecteur d'écran, vitesse.
- Les autres régions et villes, à l'écran.
