# Pages région et ville 2027 : contrôle à l'écran du 27/12/2026

Clés `region` et `ville` : toujours éteintes. Corrections : branche `fix/region-ville-2027-ecrans`.
Captures : `apres/` (48 vues : 10 pages, plus le hub et le département 38 en référence, à 320, 390, 768 et 1440 px) et `avant/` (5 vues avant correction).

## Avis

**Affichage : prêt. Allumage : pas encore, à cause des points 1 et 2 ci-dessous.**

1. **Page région : les liens vers les pages département disparaissent** (12 en Auvergne-Rhône-Alpes, 8 en Île-de-France, 2 en Corse, 1 à La Réunion ; même code pour toutes les régions).
2. **Page ville : plusieurs blocs ne sont pas repris** (liste plus bas).
3. À décider : la page Grenoble dit « Nous n'avons pas de bureau à Grenoble », alors que le hub indique le siège social à Grenoble. Déjà vrai de la page actuelle. Texte non touché.

## Défauts vus et corrigés

- Ville, 320 px : colonne « Salariés » du tableau coupée.
- Ville : titres de la fiche locale à 33,6 px et de « Communes proches » à 26 px, passés à 56 px sur ordinateur.
- Ville : textes à 11 px dans « Communes proches », passés à 16 px.
- Ville et région : liens de source et liens de fiche sous 44 px de haut.
- Ville : fiche locale dans un cadre blanc décalé, réalignée sur la colonne.
- Ville et région : signature collée au bord gauche de l'écran.
- Ville et région : deux encadrés d'appel à la suite (page, puis pied) ; il n'en reste qu'un.
- Région : départements dépliables sans signe d'ouverture.
- Grenoble : sa fiche locale et ses 3 questions étaient masquées par un filtre sur son propre nom.
- Textes : « pME » et « tPE », « de Ajaccio », « de Le Havre », « La vôtre est la vôtre », deux-points seul en début de ligne dans le titre d'appel. Les sigles et les « de + ville » changent aussi sur les pages actuelles (code commun).

## Contenus et liens perdus à l'allumage (non corrigés)

Région :
- liens vers les pages département ;
- bloc « Collaborateurs proches » (éteint par défaut) ; bouton d'appel fixe au téléphone ;
- « Votre ville » : l'ancienne page ne cite que des villes indexées. La nouvelle prend les plus peuplées, donc des pages non indexées (Vénissieux, Valence, Chambéry...), et ne met plus en avant Romans-sur-Isère, Saint-Chamond, Montélimar ni Grenoble. Ces villes restent dans la liste des communes. En Corse, 9 villes non indexées sont mises en avant.

Ville :
- articles de blog de la ville, encart vidéo, infographies, avis, collaborateurs proches ;
- photo de la ville quand elle existe ; lien vers sa fiche dans la galerie.

Les liens vers les pages « formation, audit... par ville » et les communes proches sont conservés. Sur les 4 villes comparées (Grenoble, Paris, Lyon, Luzarches), aucun lien présent en local ne manque après correction.

## Laissés

- Pas de carte de France commune sur région ni ville : choix écrit dans le code et verrouillé par un test. Le hub et le département l'ont. À décider.
- Présentation nettement plus sobre que hub et département (ni mot d'accent, ni illustration).
- « Au moins 10 000 € HT de gains » (24 px) et « Sources » (24 px) restent des sous-titres, pas 56 px.
- La Réunion : deux sections sable se suivent.
- À 320 px, le titre de Lyon peut commencer une ligne par « : » (titre h1, non touché).
- « Les 58 communes de Métropole de Lyon », « de CA Valence Romans Agglo » : noms bruts de la source.
- La Réunion : deux liens de source dans une phrase, contrôlés à 44 px après correction.

## Constats SEO (rien modifié)

- Titres, descriptions, adresses, canoniques et règles d'indexation : mêmes fonctions que l'ancienne page (lecture du code).
- Ville : l'ancienne page émet une `FAQPage`, la nouvelle non (choix D7 du code).

## Contrôles

- 40 vues région et ville : code 200, aucun débordement, un seul h1, aucun texte sous 13 px, aucune image cassée, aucun bouton bleu, contrastes AA mesurés sur les fonds unis, cibles de 44 px, pas de vide en bas.
- Textes communs et fiches des 2 155 villes passés à la recherche des formules interdites : rien à corriger. Aucun texte de fiche identique entre deux des 53 fiches. Grenoble n'est citée par aucune autre ville.
- La Réunion : aucun prix affiché.

## Ce qui n'a pas été vu

- **Aucune ville d'outre-mer n'existe dans le catalogue** : vue remplacée par la région La Réunion.
- Contrôle en local, sans données de production : articles, avis, vidéos, infographies et collaborateurs n'ont pas pu être vus. La liste des blocs perdus vient aussi de la lecture du code.
- Site en ligne non accessible depuis cette session : comparaison faite avec l'ancienne présentation rendue en local.
- Chromium seulement ; ni Safari, ni vrai téléphone, ni mesure de vitesse, ni lecteur d'écran.
- 14 régions et la plupart des villes : non vues à l'écran.
