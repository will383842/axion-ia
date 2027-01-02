# Grande vérification de l'espace apporteur

2 janvier 2027. Branche `v10/audit-espace` (lot 7 + écran des flyers + `main`), jamais fusionnée. Aucun code de l'application n'a été modifié.
Tout a été allumé dans un bac à sable local, avec des personnes, des entreprises et des challenges inventés. Images dans `images/`, liste dans `index.json`.

L'équipe : un chef, quatre inspecteurs (charte, ordinateur, téléphone, harmonie et mots), quatre utilisateurs qui ont manipulé l'espace (Nadia, Karim, Sophie, Paul).

## A. Verdict

1. L'espace est beau, chaleureux et cohérent. Personne n'a eu l'impression de changer de site, sauf sur la page « adresse inconnue ».
2. **Il n'est pas prêt à être allumé pour tous : il y a un bug bloquant sur le geste le plus important.**
3. Ce bug : « Déclarer cette entreprise », touché depuis « Trouver », ramène à la liste **sans montrer le formulaire**. Je l'ai reproduit sur ordinateur et sur téléphone.
4. Deuxième défaut grave : l'accueil sur ordinateur a un trou vide d'environ 1 000 px quand deux challenges sont en cours.
5. Troisième défaut grave : une page fermée dit « votre accès a pris fin » à quelqu'un dont l'accès marche très bien.
6. Les quatre utilisateurs retrouvent vite leur contrat, l'aide et l'accueil. Tous comprennent « Disponible / Non disponible ».
7. Ce qui les freine : trouver « Trouver », retaper une personne déjà notée, savoir combien rapporte une Journée IA, comprendre les deux challenges ensemble.
8. Charte : couleurs, polices et logo sont justes. Trois écarts : boutons jaunes, menu de gauche en 14 à 16 px, contours de champs trop pâles.
9. Téléphone : rien ne déborde, sauf « Retrouver mon espace » à 320 px. Mais les onglets prennent 3 à 4 lignes et plusieurs pages font 8 à 9 écrans.
10. Le propriétaire a raison : **« Trouver une entreprise » mérite sa place dans le menu et en bas du téléphone.**

**Mon conseil : corriger G1, G2 et G3 avant tout allumage, puis le nouveau menu (I1) et la reprise du carnet (I2).**

## B. Toutes les pages

Bon = rien d'utile à changer. Les renvois sont ceux de la partie D. « Ordinateur » et « Téléphone » jugent la mise en page, « Simple » les mots et le parcours. Deux défauts communs à toutes les pages ne sont pas répétés : le menu de gauche trop petit (I6) et la ligne « CRM » en bas (C1).

| Page                                                   | Images (`images/…`)                                    | Ordinateur             | Téléphone                     | Charte                  | Simple           |
| ------------------------------------------------------ | ------------------------------------------------------ | ---------------------- | ----------------------------- | ----------------------- | ---------------- |
| Accueil, actif et ancien contrat                       | `01-accueil-actif`, `-ancien-contrat`                  | **grave** (G2)         | à corriger (I10)              | à corriger (très jaune) | à corriger (I5)  |
| Accueil, premier jour et trois mois                    | `01-accueil-premier-jour`, `-trois-mois`               | bon                    | à corriger (long)             | bon                     | à corriger (I8)  |
| Feuille « Plus »                                       | `02-plus-ouvert`                                       | sans objet             | bon                           | bon                     | bon              |
| Se déconnecter                                         | `02-deconnexion-question`                              | à corriger (C2)        | bon                           | bon                     | bon              |
| Mes entreprises (vide, actif, filtres, ancien contrat) | `03-entreprises-*`                                     | à corriger (I7)        | à corriger (I9)               | à corriger (I6)         | à corriger (I3)  |
| Déclarer, depuis « Trouver »                           | `04-declarer-depuis-trouver-sans-formulaire`           | **grave** (G1)         | **grave** (G1)                | bon                     | **grave** (G1)   |
| Déclarer, depuis le menu, le carnet ou la page         | `04-declarer-par-le-menu`, `-ouvert`                   | à corriger (I7)        | bon                           | à corriger (I6)         | à corriger (I2)  |
| Déclarer, erreur et confirmation                       | `04-declarer-erreur-siret`, `-envoyee`                 | bon                    | bon                           | bon                     | à corriger (C5)  |
| Vérifier une entreprise                                | `04-verifier-disponible`                               | bon                    | bon                           | bon                     | à corriger (I3)  |
| Trouver (départ, résultats, rien, trop court, panne)   | `05-trouver-*`                                         | à corriger (I7)        | à corriger (I9)               | à corriger (I6)         | à corriger (I1)  |
| Trouver, fiche                                         | `05-trouver-fiche`                                     | bon                    | bon                           | bon                     | à corriger (C6)  |
| Trouver, Carnet, Demandes ou Avenant fermés            | `05-trouver-ancien-contrat-refuse`                     | **grave** (G3)         | **grave** (G3)                | bon                     | **grave** (G3)   |
| Mon carnet                                             | `06-carnet-*`                                          | bon                    | à corriger (I9)               | à corriger (I6, C3)     | à corriger (I2)  |
| Mes échanges                                           | `07-echanges-*`                                        | bon                    | à corriger (I9)               | bon                     | à corriger (C7)  |
| Mes commissions                                        | `08-commissions-*`                                     | bon                    | à corriger (I9)               | bon                     | à corriger (I4)  |
| La grille (chiffres masqués)                           | `09-grille-commissions-actif`                          | bon                    | à corriger (I9)               | bon                     | à corriger (I4)  |
| Factures et relevés                                    | `10-factures-*`                                        | bon                    | à corriger (I9)               | bon                     | à corriger (C8)  |
| Mon activité                                           | `11-mon-annee-*`                                       | bon                    | à corriger (I9)               | bon                     | bon              |
| Challenge                                              | `12-challenge-*`                                       | à corriger (trop long) | à corriger (I5)               | bon                     | à corriger (I5)  |
| Règlement ouvert                                       | `13-reglement-ouvert`                                  | bon                    | à corriger (C9)               | bon                     | à corriger (C9)  |
| Règlements passés (vide)                               | `13-reglements-liste`                                  | à corriger (C9)        | bon                           | bon                     | bon              |
| Mes supports, accueil                                  | `14-supports-accueil`, `-association`, `-premier-jour` | à corriger (I11)       | à corriger (I11)              | bon                     | à corriger (I11) |
| Les tiroirs                                            | `14-supports-tiroir-*`                                 | bon                    | bon                           | bon                     | bon              |
| Un flyer, la carte de visite                           | `14-supports-flyer-marges`, `-carte-de-visite`         | à corriger (I11)       | à corriger (I11)              | bon                     | à corriger (I11) |
| Les six guides                                         | `14-supports-guide-*`                                  | bon                    | bon, sauf dossier médias (C4) | à corriger (C10)        | bon              |
| La Journée IA                                          | `15-journee-ia-actif`                                  | bon                    | bon                           | bon                     | bon              |
| Kit réseaux                                            | `16-kit-reseaux-*`                                     | à corriger (C11)       | bon                           | bon                     | à corriger (C11) |
| Mes réseaux et outils                                  | `17-outils-*`                                          | à corriger (C11)       | bon                           | à corriger (I6)         | à corriger (C11) |
| Ma page web, nouvelle version                          | `18-ma-page-v2-*`                                      | à corriger (C12)       | bon                           | bon                     | à corriger (C12) |
| Ma page web, ancienne version                          | `18-ma-page-premier-jour`, `-publiee`                  | à corriger             | à corriger (long)             | bon                     | à corriger (C12) |
| Retirer ma page                                        | `18-ma-page-retirer-actif`, `18-ma-page-v2-retirer`    | à corriger (C3)        | bon                           | bon                     | bon              |
| Demandes de contact, demandes reçues                   | `18-ma-page-demandes-actif`, `19-demandes-*`           | bon                    | à corriger (I9)               | bon                     | bon              |
| Mes documents                                          | `20-mon-compte-*`                                      | à corriger (C13)       | bon                           | à corriger (I6)         | à corriger (C13) |
| Ma photo                                               | `21-photo-*`                                           | bon                    | bon                           | bon                     | bon              |
| Aide                                                   | `22-aide-*`                                            | bon                    | bon                           | à corriger (I6)         | bon              |
| Avenants                                               | `23-avenant-ancien-contrat`, `23-avenant-page-actif`   | bon                    | bon                           | bon                     | bon              |
| Lien mort                                              | `24-lien-mort-erreur`                                  | bon                    | bon                           | bon                     | bon              |
| Adresse inconnue                                       | `24-page-inconnue-erreur`                              | à corriger (I12)       | à corriger (I12)              | à corriger (I12)        | à corriger (I12) |
| Retrouver mon espace                                   | `25-retrouver-formulaire`                              | bon                    | à corriger (I13)              | à corriger (I13)        | bon              |

## C. Les missions des quatre utilisateurs

Les utilisateurs sont joués par des agents, chacun avec son compte inventé. Ils ne voyaient que l'écran. Chaque case : résultat, touchers, secondes. Un champ rempli compte pour un toucher, et certains touchers viennent de l'outil : les nombres sont des **maximums**. Les secondes viennent d'un serveur d'essai lent.
Les missions 3 et 8 (et 5 au téléphone) ont été rejouées : au premier passage, c'est mon outil qui les bloquait. Seul le second passage est noté.

| Mission                                | Nadia, 58 ans, téléphone, premier jour | Karim, pressé, téléphone             | Sophie, comptable, ordinateur           | Paul, trois mois sans rien, ordinateur     |
| -------------------------------------- | -------------------------------------- | ------------------------------------ | --------------------------------------- | ------------------------------------------ |
| 1. Trouver, vérifier qu'elle est libre | oui, 8, 64 s                           | oui, 9, 45 s                         | oui, 7, 45 s                            | oui, 10, 62 s                              |
| 2. La noter au carnet                  | oui, **en double**, 8, 32 s            | oui, **en double**, 32, 107 s        | en partie (outil), 16, 43 s             | oui, **en double**, 18, 83 s               |
| 3. La déclarer                         | oui, **avec détour** (G1), 25, 269 s   | oui, **avec détour** (G1), 16, 134 s | oui, **avec détour** (G1), 14, 99 s     | oui, par le carnet, en retapant, 19, 100 s |
| 4. Combien et quand                    | en partie : pas le montant, 3, 33 s    | en partie : pas de date, 4, 26 s     | oui, avec des doutes, 10, 80 s          | en partie : pas le montant, 4, 43 s        |
| 5. Envoyer un flyer                    | oui, 6, 67 s                           | oui, 5, 33 s                         | en partie : à joindre soi-même, 5, 38 s | en partie : à joindre soi-même, 5, 50 s    |
| 6. Premiers pas et challenge           | en partie, 3, 37 s                     | oui, avec un doute, 3, 30 s          | en partie, 5, 42 s                      | en partie, 3, 32 s                         |
| 7. Retrouver son contrat               | oui, 3, 28 s                           | oui, 3, 19 s                         | oui, 2, 15 s                            | oui, 3, 23 s                               |
| 8. Changer son RIB (jusqu'à l'e-mail)  | oui, 6, 51 s                           | oui, 6, 33 s                         | oui, 5, 29 s                            | oui, 5, 32 s                               |
| 9. Obtenir de l'aide                   | oui, 6, 50 s                           | oui, 7, 38 s                         | oui, 6, 36 s                            | oui, 5, 29 s                               |
| 10. Revenir à l'accueil                | oui, 1, 12 s                           | oui, 2, 15 s                         | oui, 1, 8 s                             | oui, 1, 10 s                               |

### Mots et boutons non compris

- **Par plusieurs** : « article 3.5 », « Code NAF », « SIRET de l'établissement visité », « annexe 1, article A1.1 », « si la réservation vous revient », « Mes supports » (ils cherchaient « flyer »).
- **Nadia** : « Une recherche n'est pas une vérification », « CRM », « HT », « RIB ou IBAN ? », « Transmettre ».
- **Sophie** : « € TTC » dans les seuils d'attestation alors que ses montants sont « HT, TVA non applicable ».

### Ce qu'ils racontent

- **Nadia** a eu peur du formulaire qui commence par le SIRET. Quand le carnet l'a rempli pour elle : « quel soulagement ». Après sa question à l'aide, elle a cru que rien n'était parti : la confirmation était plus haut que l'écran.
- **Karim** veut ses chiffres tout de suite, et les a : les 500 € de l'essai sont sur l'accueil. Mais aucune date. Il découvre par hasard deux pièces « pas encore déposées » et se demande si c'est cela qui bloque.
- **Sophie** a comparé toutes les pages : les montants versés et à venir **concordent** entre Accueil, Commissions et Activité. Elle n'a pas compris l'exemple de la part de 10 %. Après « Changer de compte », elle aimerait relire la fin du nouveau numéro.
- **Paul** est soulagé : « personne ne me reproche rien ». Mais l'accueil le traite comme un nouveau. Après sa première déclaration, l'accueil change et lui parle enfin de son activité.

### Ce qu'ils ont aimé

« Disponible / Non disponible » ; « Rien n'est réservé » ; le contrat en deux ou trois touchers ; « Ce qui va se passer » pour le RIB ; « Voici exactement ce qui part » ; « À votre rythme » et « Rien n'est attendu de vous » ; les phrases toutes prêtes à dire au client.

## D. Corrections classées

Chemins à partir de `src/app/apporteur/dossier/[id]/[jeton]/`, sauf mention contraire. Taille : petite (quelques lignes), moyenne (un écran), grande (plusieurs écrans et essais).

### Grave : avant d'allumer

**G1. « Déclarer cette entreprise » n'affiche pas le formulaire.** Image `04-declarer-depuis-trouver-sans-formulaire-pc` et `-tel`. Taille : petite à moyenne.

- Ce qui se passe : l'adresse devient `…/entreprises?declarer=depuis#declarer`, le SIRET est bien prêt, mais le formulaire reste caché. Il apparaît si l'on recharge la page, ou si l'on touche « Déclarer une entreprise ». Nadia, Karim et Sophie sont tombés dessus sans être prévenus. Nadia a réessayé trois fois et cru avoir tout perdu.
- Cause : le formulaire ne s'ouvre que par le style `:target` (`_v10/entreprises/FeuilleDeclaration.tsx`). Or le bouton est une action du serveur : Next change alors l'adresse sans recharger (`history.pushState`), et le navigateur n'applique pas `:target` dans ce cas.
- Où : `_v10/declarer/actions.ts` (les deux `redirect`), qui servent aussi à « Vérifier une entreprise » (rejoué sur ordinateur : même bug) et à « Demandes reçues » (lu dans le code, non rejoué).
- Ce qui marche : le bouton du menu, la tuile de l'accueil et « Déclarer » dans le carnet, qui sont de vrais liens.
- Correction : quand `?declarer=` est présent, le serveur rend la feuille déjà ouverte, sans attendre `:target`. Ajouter un essai qui **clique** dans « Trouver » et vérifie que le champ est visible.

**G2. Accueil : un trou d'environ 1 000 px sur ordinateur.** Images `01-accueil-actif-pc`, `01-accueil-ancien-contrat-pc`. Taille : moyenne.

- Dès que deux challenges sont en cours (un mensuel et « Premiers pas »), la colonne de droite s'allonge et la gauche reste vide.
- Où : `_v10/VueAccueilV10.tsx`, autour de la ligne 612 (`self-start`).
- Correction : à gauche, empiler « Mes entreprises », « Versé sur 12 mois » et « Mes supports ». À droite, réduire chaque challenge à son titre, ses dates, son montant et « Lire le règlement ».

**G3. « Ce lien ne fonctionne pas, ou votre accès a pris fin », alors que l'accès marche.** Images `05-trouver-ancien-contrat-refuse-*`, `23-avenant-appel-ancien-contrat-*`. Taille : moyenne.

- Cela arrive par un ancien lien, un favori ou un lien envoyé par un collègue. Je n'ai trouvé aucun lien visible qui y mène.
- Où : `not-found.tsx` et `_v10/acces/EcranAcces.tsx`.
- Correction : si le lien personnel est bon, garder le menu et écrire « Cette page n'est pas ouverte dans votre espace. Votre accès fonctionne. », avec « Retour à l'accueil ». Si le lien est mauvais, ne rien changer.

### Importante

| N°  | Problème et image                                                                                                                                                                                                                                                                                                                              | Correction précise                                                                                                                                                                                                                                                                    | Fichier                                                                                                                                                                | Taille  |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| I1  | « Trouver » est caché dans un onglet de « Mes entreprises » (`03-entreprises-actif`)                                                                                                                                                                                                                                                           | Entrée « Trouver une entreprise » dans le menu, « Trouver » en bas du téléphone : voir E, question 1                                                                                                                                                                                  | `_v10/CadreV10.tsx`, `EspaceCadre.tsx`, `textes-espace.ts`                                                                                                             | moyenne |
| I2  | La personne notée au carnet doit être retapée pour déclarer. Nadia, Karim et Paul ont aussi créé un **doublon** de la même entreprise (`06-carnet-contact-ajoute`)                                                                                                                                                                             | Reprendre prénom, nom, poste, e-mail et téléphone, avec un choix s'il y a plusieurs personnes. À l'ajout, proposer « Cette entreprise est déjà dans votre carnet : ajouter la personne ? »                                                                                            | `_v10/carnet/depuis-carnet.ts`, `DeclarationEntreprise.tsx`, `src/features/apporteurs-reseau/carnet/service.ts`                                                        | moyenne |
| I3  | Les gestes Trouver, Noter, Transmettre, Déclarer, Vérifier ne sont jamais expliqués ensemble (`06-carnet-transmettre`)                                                                                                                                                                                                                         | Bloc de quatre lignes : voir E, question 2. Dans « Vérifier », ajouter « Pas de numéro ? Trouvez-la par son nom. »                                                                                                                                                                    | `_v10/VueEntreprisesV10.tsx`, `_v10/textes-v10/carnet.ts`, `_v10/entreprises/textes-verifier.ts`                                                                       | petite  |
| I4  | La grille dit « chaque type de prestation », puis « la Journée IA n'est pas dans cette grille », avec un renvoi à l'article A1.1 (`09-grille-commissions-actif`). C'est pourtant l'offre mise en avant : Nadia et Paul n'ont pas trouvé combien elle rapporte. Et « Facture en préparation » ne donne **aucune date** (`08-commissions-actif`) | Carte « La Journée IA » en premier, avec le montant du contrat de la personne. Afficher « au plus tard le 10 … » dès que le client a payé, ou dire ce qui manque                                                                                                                      | `_v10/VueGrilleV10.tsx`, `_v10/textes-v10/commissions.ts`, `_v10/VueMesCommissionsV10.tsx`                                                                             | moyenne |
| I5  | Challenge : deux primes côte à côte, l'une s'additionne, l'autre non. Les quatre demandent si une même Journée compte deux fois. « Votre prochain challenge s'ouvre le 1ᵉʳ février » semble contredire « En cours » (`12-challenge-actif`, `01-accueil-actif`). « 1 Journée payée : 50 €, part de 10 % : 50 € » est incompréhensible           | Phrase en tête : « Une même Journée peut compter pour les deux », **après contrôle du règlement publié**. « Le challenge suivant commence le 1ᵉʳ février. » Exemple en deux temps : « sa commission … , votre part … ». « Présenter un contact » sur sa propre page, messages repliés | `_v10/VueChallengeV10.tsx`, `_v10/challenge/CeQueVousTouchez.tsx`, `PresenterUnContact.tsx`, `_v10/accueil/ChallengeCourt.tsx`                                         | moyenne |
| I6  | Trois écarts à la charte. Boutons **jaunes** (toutes les pages). Menu de gauche en **14, 15 et 16 px**. Contours de champs à **1,9 pour 1** au lieu de 3 pour 1 (`06-carnet-rempli-pc`)                                                                                                                                                        | Boutons brique sur fond clair, ivoire à texte brique sur fond foncé (§ 6, 9 et 13.8). Ou, si le propriétaire tient au jaune, changer d'abord la charte. Menu à 18 px. Champs : 2 px avec `border-border-field`                                                                        | `_v10/blocs/BoutonPrincipal.tsx`, `_v10/CadreV10.tsx`, `_v10/carnet/VueCarnet.tsx`, `_v10/annuaire/VueTrouver.tsx`, `DeclarationEntreprise.tsx`, `MonAdresseEmail.tsx` | moyenne |
| I7  | Champs et boutons étirés comme sur un téléphone (`04-declarer-par-le-menu-pc`, `05-trouver-resultats-pc`). Le même formulaire s'ouvre en volet ou en pleine page selon le bouton. La barre d'onglets change de hauteur d'une page à l'autre                                                                                                    | Dès 900 px : deux colonnes, champs courts limités, boutons à la largeur du texte. Une seule façon d'ouvrir. Ordre fixe : bandeau court, onglets, contenu                                                                                                                              | `_v10/entreprises/FeuilleDeclaration.tsx`, `DeclarationEntreprise.tsx`, `_v10/annuaire/VueTrouver.tsx`                                                                 | grande  |
| I8  | Premier jour : quatre blocs disent « commencez », et trois « premières choses » différentes. Paul, signé depuis trois mois, lit encore « Votre premier jour » (`01-accueil-trois-mois`). « Faites d'abord votre page web » fait croire que tout est bloqué                                                                                     | Un seul bloc « Pour démarrer », trois étapes : trouver, déclarer, faire sa page. Pour qui a signé depuis plus de 15 jours : « Reprendre ». Dire « conseillé », pas « d'abord »                                                                                                        | `_v10/accueil/AccueilPremierJour.tsx`, `_v10/VueAccueilV10.tsx`                                                                                                        | moyenne |
| I9  | Onglets sur 3 lignes à 390 px, 4 à 320 px (`05-trouver-resultats-tel`)                                                                                                                                                                                                                                                                         | Une seule ligne qui glisse, le dernier onglet entamé. Sortir « Trouver » de ces onglets aide déjà                                                                                                                                                                                     | `_v10/blocs/OngletsSoulignes.tsx`                                                                                                                                      | petite  |
| I10 | « 500,00 » puis « € HT » à la ligne sur le premier chiffre de l'accueil (`01-accueil-actif-tel`)                                                                                                                                                                                                                                               | Montant insécable, la phrase dessous                                                                                                                                                                                                                                                  | `espace-apporteur.css`, règle `max-width: 399px` de `[data-activite]`                                                                                                  | petite  |
| I11 | « Mes supports » fait 8 écrans ; sur un flyer, « Télécharger » vient après 1,9 écran et après « Support suivant » (`14-supports-flyer-marges-tel`). Sur ordinateur, rien ne dit comment envoyer le fichier                                                                                                                                     | Actions juste sous le titre, recto et verso côte à côte, mode d'emploi de l'imprimeur replié. Sur ordinateur : « 1. Téléchargez. 2. Joignez-le à votre e-mail. »                                                                                                                      | `_v10/supports/PageSupport.tsx`, `_v10/VuePourMesClientsV10.tsx`                                                                                                       | moyenne |
| I12 | Page « adresse inconnue » : autre police, pas de logo, « URL », retour vers le site public (`24-page-inconnue-erreur`)                                                                                                                                                                                                                         | Reprendre le dessin de « lien mort » et écrire « Cette page n'existe pas »                                                                                                                                                                                                            | `src/app/not-found.tsx` (sert à tout le site), ou une page attrape-tout dans le dossier de l'espace                                                                    | moyenne |
| I13 | « Retrouver mon espace » déborde de 11 px à 320 px, textes à 16 et 17 px (`25-retrouver-formulaire-320`)                                                                                                                                                                                                                                       | Largeur souple, 18 px, lien de 48 px, bouton en pilule                                                                                                                                                                                                                                | `src/app/apporteur/dossier/retrouver/`, `src/components/dossier-en-ligne/FormulaireRetrouver.tsx`                                                                      | petite  |
| I14 | « Reçue, en vérification · si la réservation vous revient, il reste 59 jours » inquiète Sophie et Paul (`04-declarer-envoyee`)                                                                                                                                                                                                                 | « Reçue. Nous vérifions. Si elle est libre, elle vous est réservée jusqu'au 2 mars 2027. » Dire aussi quand et comment la réponse arrive                                                                                                                                              | `_v10/textes-v10/etats.ts`                                                                                                                                             | petite  |

### Confort

| N°  | Problème et image                                                                                                                                                                            | Correction                                                                                                                                            | Fichier                                                          | Taille  |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | ------- |
| C1  | La ligne « logiciel (CRM) » semble collée sous chaque page ; les quatre utilisateurs l'ont remarquée                                                                                         | La mettre dans « Mes documents », dans « Mes données personnelles », **si l'obligation d'information le permet** ; sinon l'aligner et retirer « CRM » | `_communs/InformationCrm.tsx`, `layout.tsx`                      | petite  |
| C2  | Se déconnecter recouvre le menu et n'a pas d'« Annuler » (`02-deconnexion-question-pc`)                                                                                                      | Petite fenêtre, avec « Annuler »                                                                                                                      | `_v10/CadreV10.tsx`                                              | petite  |
| C3  | « Effacer » et « Retirer » ressemblent à « Enregistrer » (`06-carnet-tout-deplie`)                                                                                                           | Contour seul pour ce qui efface                                                                                                                       | `_v10/carnet/VueCarnet.tsx`                                      | petite  |
| C4  | Case à cocher écrasée à 13 px (`14-supports-guide-dossier-media-actif-tel`)                                                                                                                  | Ajouter `shrink-0`                                                                                                                                    | `_v10/supports/Guides.tsx`, vers la ligne 310                    | petite  |
| C5  | « Déclaration reçue » ne dit pas la suite                                                                                                                                                    | « Nous vérifions, puis nous vous écrivons », bouton « Voir mes entreprises »                                                                          | `textes-declaration.ts`                                          | petite  |
| C6  | Fiche : « article 3.5 », « Code NAF »                                                                                                                                                        | « comme le prévoit votre contrat » ; retirer le code                                                                                                  | `_v10/annuaire/textes.ts`                                        | petite  |
| C7  | « Mes échanges » sont en fait ses envois ; les contacts transmis n'y sont pas                                                                                                                | « Mes envois », avec les contacts transmis                                                                                                            | `_v10/annuaire/echanges.ts`, `textes-echanges.ts`                | moyenne |
| C8  | Factures sans montant ni état « payée / à payer » (Sophie)                                                                                                                                   | Ajouter les deux                                                                                                                                      | `_v10/VueFacturesV10.tsx`                                        | petite  |
| C9  | Règlement de 7 écrans sans intertitre ; lien vers une liste vide                                                                                                                             | Débuts de paragraphes en gras, résumé de trois lignes ; cacher le lien s'il n'y a rien                                                                | `challenge/reglement/`, `challenge/reglements/`                  | petite  |
| C10 | « Axion- / IA.com » coupé en fin de ligne                                                                                                                                                    | Classe insécable                                                                                                                                      | textes des guides et de la déclaration                           | petite  |
| C11 | « Mes réseaux et outils » ouvre « Mes outils de communication » ; la couleur choisie n'est pas marquée                                                                                       | Le même nom partout ; une coche sur la couleur active                                                                                                 | `_v10/VueOutilsUnifiesV10.tsx`, `_v10/VueKitReseauxV10.tsx`      | petite  |
| C12 | Ma page web : « 4 étapes » en haut, « Étape 1 sur 10 » dessous ; bloc moins large que le cadre. Ancienne version : « Demander le retrait » mène à l'aide alors qu'une page de retrait existe | Un seul décompte ; pleine largeur ; lien direct vers le retrait                                                                                       | `_v10/ma-page/VueMaPageV10.tsx`, `ma-page/page.tsx`              | petite  |
| C13 | « Mes documents » contient aussi la banque, la photo et l'e-mail ; cadenas sur « Pas encore déposée »                                                                                        | « Mon compte » ; icône de dépôt ; signaler sur l'accueil une pièce qui manque                                                                         | `_v10/textes-v10/cadre.ts`, `_v10/blocs/EtiquetteEtat.tsx`       | petite  |
| C14 | Une lueur **bleue** reste dans `.bg-halo-warm`, encore utilisé par des écrans d'avant signature et d'avenant                                                                                 | La remplacer par une lueur safran                                                                                                                     | `src/app/globals.css`, vers la ligne 690 (jeton de tout le site) | petite  |
| C15 | « Mes » et « Vos » mélangés : « Vos déclarations » à côté de « Mon carnet »                                                                                                                  | « Mes » dans les menus et les titres, « vous » dans les phrases                                                                                       | `_v10/textes-v10/entreprises.ts`                                 | petite  |
| C16 | Après « Changer de compte », la carte montre toujours l'ancien numéro : Nadia a cru à une erreur, Sophie voulait vérifier                                                                    | « Nouveau compte demandé : se termine par … », et l'adresse e-mail où le message est parti                                                            | `_v10/compte/CartesCompte.tsx`, `MonCompteBancaireB.tsx`         | petite  |

### Un mot par idée

| Idée                    | Mots vus                                                  | À garder                        |
| ----------------------- | --------------------------------------------------------- | ------------------------------- |
| Signaler une entreprise | déclarée, présentée, apportée, signalée                   | **déclarée**                    |
| L'entreprise est à moi  | réservée, protégée, gardée, attribuée, « déjà à vous »    | **réservée**, puis **protégée** |
| L'argent est arrivé     | versé, réglé, viré                                        | **versé**                       |
| Images pour les réseaux | images, visuels, bannières                                | **images**                      |
| Demander de l'aide      | Aide, « Besoin d'aide ? », Écrire à l'équipe, Nous écrire | **Aide**                        |
| Revenir                 | Retour à mon espace, Retour à l'accueil, Revenir à        | **Retour à l'accueil**          |

## E. Réponses aux quatre questions

### 1. « Trouver des entreprises » mérite-t-il sa propre entrée ?

**Oui.** Le menu n'en parle pas : les quatre ont dû deviner qu'il fallait ouvrir « Mes entreprises ». Sur l'accueil, le raccourci est tout en bas, et il manque le premier jour. Trouver une entreprise est pourtant le début du travail.

- **Nom** : « Trouver une entreprise » dans le menu, « Trouver » en bas du téléphone. Nadia comprend « Trouver » tout de suite, et Paul attend « Trouver une entreprise » dans le menu. Éviter « Annuaire » et « Prospection ».
- **Icône** : la **loupe**. Elle existe déjà (`recherche` dans `_v10/icones.ts`) et la page a son dessin de loupe.
- **Place sur ordinateur** : « Mon travail », juste après « Accueil ».

| Menu de gauche aujourd'hui (9 + 2) | Menu proposé (7 + 2)                                            |
| ---------------------------------- | --------------------------------------------------------------- |
| Accueil                            | Accueil                                                         |
| La Journée IA                      | **Trouver une entreprise**                                      |
| Ma page web                        | Mes entreprises (déclarations, demandes reçues, envois)         |
| Mes entreprises                    | Mon carnet                                                      |
| Mes commissions                    | Mes commissions                                                 |
| Mes supports                       | Mes supports (avec La Journée IA, et « Mes réseaux et outils ») |
| Mes réseaux et outils              | Ma page web                                                     |
| Mes documents, Aide                | Mon compte, Aide                                                |

- **À enlever du menu** : « La Journée IA » et « Mes réseaux et outils » passent dans « Mes supports ». Rien ne disparaît.
- **En bas du téléphone** : Accueil, **Trouver**, Entreprises, Commissions, Plus. Attention : à 18 px, cinq mots ne tiennent pas sur 390 px (le code l'a mesuré, « Commissions » prend environ 118 px). Deux solutions : (a) « Gains » à la place de « Commissions », à mesurer à 360 px ; (b) quatre cases, Accueil, **Trouver**, Entreprises, Plus, avec les commissions en tête de l'accueil et de « Plus ». **Je conseille (a)**, et (b) si la mesure échoue.
- **Pour qui n'y a pas droit** : ne pas afficher l'entrée, ou l'afficher avec l'explication de la question 3.

### 2. Trouver, Mon carnet, Transmettre, Déclarer : est-ce compris ?

**Trois sur quatre.** Trouver, Mon carnet et Déclarer sont compris par tous, grâce à la phrase « Rien n'est réservé : seule votre déclaration réserve l'entreprise ». **Transmettre ne l'est pas** : Nadia le confond avec Déclarer, Sophie ne l'a jamais vu, Karim et Paul comprennent le geste après l'avoir ouvert, mais pas à quoi il sert ni ce qui se passe ensuite.

Bloc à mettre en haut de « Mes entreprises » et de « Mon carnet » :

> **Trouver** : je cherche une entreprise et je vois si elle est libre.
> **Mon carnet** : je note pour moi. Personne d'autre ne le voit.
> **Transmettre** : je vous donne un contact. Rien ne m'est réservé.
> **Déclarer** : je la présente, pour qu'elle me soit réservée.

Il faut aussi que la direction écrive une phrase sur la suite d'une transmission : qui appelle, et ce que la personne y gagne ou non.

### 3. Que voit quelqu'un qui n'y a pas encore droit ?

**Rien du tout**, et c'est le problème. Avec un ancien contrat (image `03-entreprises-ancien-contrat`), les onglets « Trouver », « Mes échanges » et « Mon carnet » sont absents, sans un mot. S'il ouvre un lien envoyé par un collègue, il lit que son accès a pris fin (G3). L'adresse du carnet, elle, le ramène à « Mes entreprises ».

Je conseille une carte sobre dans « Mes entreprises » : « Trouver une entreprise et Mon carnet s'ouvrent avec la nouvelle version de votre contrat. », avec « Lire la mise à jour » si l'avenant est proposé, sinon « Nous écrire ». Sans pression. Texte à valider par la direction.

### 4. Une page semble-t-elle d'un autre site ?

- **Une seule, franchement** : l'adresse inconnue (I12).
- **Un peu** : « Retrouver mon espace » (I13) et l'ancienne version de « Ma page web ».
- **Un morceau** : la ligne « CRM » sous chaque page (C1).

## F. Ce qui n'a pas pu être vérifié

- **Construction de production.** Elle a manqué de mémoire ; tout a tourné sur le serveur de développement. Les **temps** des missions sont donc indicatifs, et la vitesse n'est pas jugée. G1 vient du fonctionnement de Next, identique en production, mais **à confirmer sur une construction de production**.
- **Vrais téléphones et autres navigateurs.** Seul Chromium a servi, en taille de téléphone. Safari est à essayer. Le partage du téléphone (« Envoyer un flyer ») a été **simulé**, et le bouton « Envoyer » n'apparaît pas sur les photos.
- **Contenu des PDF** (contrat, factures, flyers, catalogue) : fonds et documents fabriqués, non jugés. Le vrai dessin des 18 flyers n'est pas dans ces images.
- **E-mails** : aucun n'est parti. Le clic de confirmation du RIB, la réponse à une déclaration et la réponse de l'aide n'ont pas été vus.
- **Transmettre, jusqu'au CRM** : Karim a envoyé un contact, qui reste « en attente » puisque rien ne part d'ici. Pour montrer ce bouton, le serveur local a reçu un secret tiré au hasard, que la garde du bac à sable refuse d'ordinaire ; aucune adresse de CRM n'était réglée.
- **États non vus** : dossier avant signature, contrat résilié ou refusé, espace fermé, avoir, litige, prime gagnée, challenge fini ou suspendu, avenant n° 4 proposé, demande reçue d'un client, vue depuis la console.
- **Adresse « option d'appel »** (`/avenant-appel`) : restée fermée, son réglage propre n'a pas été allumé. Quelques réglages d'équipe (photo automatique, page provisoire, garde des demandes) non plus.
- **320 px** : pages principales seulement. Les inspecteurs n'ont pas tous relu chaque image à cette taille.
- **Lecteur d'écran et clavier seul** : non essayés.
- **Constats écartés après contrôle** : « pas de bouton Envoyer » sur téléphone et « l'écran ne bouge pas après Chercher » (il descend aux résultats) ; « il reste 25 jours » au lieu de 60, relevé de décembre en double, numéro en « +262 », logo de signature cassé, dates en anglais (données ou navigateur d'essai).
- **Confidentialité.** La grille réelle des commissions est apparue sur les deux premières photos de `09-grille-commissions-actif`, poussées sur la branche. Elles sont remplacées par des photos aux chiffres masqués, mais **restent dans l'historique de la branche**. Ces chiffres figurent déjà dans le code public du dépôt.

## Refaire cette vérification

Les outils sont dans `outillage/` : faux services, données inventées, photographe, navigateur des utilisateurs. Base PostgreSQL locale au nom contenant `e2e`, jamais ailleurs.
