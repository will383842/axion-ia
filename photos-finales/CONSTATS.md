# Photos des vrais écrans de l'espace apporteur, après corrections

2 janvier 2027. Code photographié : `101ca2b2`, sans aucun changement enregistré. Personnes, entreprises et challenges **inventés**, base locale jetable. La grille est masquée ; les montants de commission et de challenge visibles sont inventés exprès (123,45 €, 21 €, 31 €…).

Noms : `NN-nom-pc.webp` (1440 px), `NN-nom-tel.webp` (390 px), `27-…-360.webp` (360 px). 22 n'existe qu'au téléphone, 23 qu'à l'ordinateur. 24 est la nouvelle « Ma page web » (réglage `equipe.ma_page_v2` allumé) ; 24b est l'ancienne, montrée tant qu'il est éteint (les autres images ont été prises réglage éteint).

## Les trois défauts graves de la grande vérification

Rejoués avec de vrais clics (touchers au téléphone), à 1440 et 390 px, sur une construction de production.

| Défaut                                               | Résultat                                                                                                                                                                               |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **G1** « Déclarer cette entreprise » sans formulaire | **Disparu.** Depuis « Trouver » et depuis « Vérifier une entreprise », le formulaire s'ouvre, entreprise déjà remplie (08). « Demandes reçues » non rejoué.                            |
| **G2** trou sous l'accueil à deux challenges         | **Disparu.** Les deux challenges sont côte à côte, plus grand vide à l'ordinateur : 60 px (02).                                                                                        |
| **G3** « votre accès a pris fin » à tort             | **Disparu.** « Cette page n'est pas ouverte dans votre espace. Votre accès fonctionne. », le retour mène à l'accueil (20). Un mauvais lien dit toujours « Ce lien ne fonctionne pas ». |

## Ce qui va

- Logo présent partout ; même habillage (menu mocha, bandeaux, cartes) sur presque toutes les pages.
- Texte à 18 px. Seul l'aperçu de la signature d'e-mail est plus petit (13 et 15 px), ce qui est voulu d'un e-mail.
- « Trouver » est dans le menu et dans la barre du bas, sur une rangée à 390 et 360 px.
- Ville, métier et taille : le service simulé reçoit bien les communes, les codes d'activité et les tranches choisis ; « Laquelle ? » propose quatre Saint-Martin avec leur département (05, 06). Les filtres ne sont **pas** allumés dans le code : ils l'ont été pour ces photos seulement.
- « Comment ça marche ? », le carnet, la Journée IA en tête de la grille, les intertitres en gras du règlement, « Annuler » à côté de « Se déconnecter », la page « Cette page n'existe pas » (09, 10, 12, 18, 23, 21).

## Défauts restants (non corrigés)

### Grave

| Image                                                     | Ce qu'on voit                                                                                                                                                                                                                                                                                                                                                      | Fichier probable                                                                                                                                                                                                                                                                      |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `17-challenge-tel`, `19-mes-documents-tel`, `26-aide-tel` | **Au téléphone, la page est plus large que l'écran.** Challenge : 747 px au lieu de 390, tout est rapetissé, un grand vide à droite de la moitié basse. Mes documents et Aide : 422 px, la page glisse de côté. Même chose à 360 px. La cause est la rangée d'onglets : en la masquant, les trois pages reviennent à 390 px. Les autres pages à onglets vont bien. | La grille qui entoure les onglets dans `_v10/VueChallengeV10.tsx`, `_v10/VueMonCompteV10.tsx`, `_v10/VueAideV10.tsx` (colonne sans largeur minimale nulle) ; ou `_v10/blocs/OngletsSoulignes.tsx`. Vraisemblablement apparu avec la ligne unique d'onglets (`d681ea79`), non vérifié. |

Sur la page Challenge au téléphone, mon outil n'a pas réussi à toucher « Règlement » (délai dépassé) ; la page a été ouverte par son adresse (18). À essayer sur un vrai téléphone.

### Important

| Image                       | Ce qu'on voit                                                                                                                                                                                                                  | Fichier probable                                                |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------- |
| `02`, `04`, `25-…-pc`       | À 1440 × 900, « Mes réseaux et outils » est **caché sous le bloc du bas du menu** : il faut faire défiler le menu. Sur sa propre page (25), on ne voit pas où l'on est. À 1366 × 768, le menu se resserre et tout tient.       | `_v10/CadreV10.tsx` (seuil de hauteur du menu resserré)         |
| `03-accueil-un-challenge-*` | Une personne arrivée depuis trois mois, avec une entreprise, lit « Publiez votre page », « Après la page · Faites d'abord votre page web » (deux fois), puis un second bloc « L'état de ma page web » qui redit la même chose. | `_v10/accueil/AccueilPremierJour.tsx`, `_v10/VueAccueilV10.tsx` |

### Confort

| Image                        | Ce qu'on voit                                                                                                                                         | Fichier probable                                          |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| `17-challenge-*`             | Pas de titre de page, onglets sous la première carte (ailleurs : sous le titre) ; les deux challenges ne sont pas dessinés pareil.                    | `_v10/VueChallengeV10.tsx`                                |
| `18-reglement-*`             | Titre « Challenge de janvier ( inventé) », une espace après la parenthèse (dernier mot mis en accent). « Retour à l'accueil » plutôt qu'au challenge. | `challenge/reglement/`, composant du titre                |
| `23-deconnexion-question-pc` | Quand la question s'ouvre, le haut du logo du menu est coupé.                                                                                         | `_v10/CadreV10.tsx`                                       |
| `27-barre-du-bas-360`        | Les cinq mots tiennent, mais se touchent presque.                                                                                                     | `_v10/CadreV10.tsx`                                       |
| `20-page-non-ouverte-tel`    | Avec un ancien contrat, la barre dit « Commissions », ailleurs « Gains ».                                                                             | `_v10/CadreV10.tsx`                                       |
| `25-reseaux-et-outils-*`     | Aucune couleur d'images n'est marquée comme choisie. À l'ordinateur, « Story » laisse un trou au-dessus de ses voisines.                              | `_v10/VueOutilsUnifiesV10.tsx`                            |
| `13-factures-*`              | La facture dit « Payée » mais pas son montant.                                                                                                        | `_v10/VueFacturesV10.tsx`                                 |
| `14`, `15`                   | « Lire », « Imprimer » : pilules blanches, différentes des autres boutons.                                                                            | `_v10/VuePourMesClientsV10.tsx`                           |
| `16-supports-flyer-*`        | Seule page de « Mes supports » sans son bandeau de titre.                                                                                             | `_v10/supports/PageSupport.tsx`                           |
| `04-trouver-ouverture-tel`   | 20 résultats d'un coup : environ 8 000 px de haut.                                                                                                    | `_v10/annuaire/VueTrouver.tsx`                            |
| `12-grille-masquee-*`        | « Abonnements » dans la liste « Sans commission », mot que le guide de conviction écarte.                                                             | texte de la grille (`_v10/VueGrilleV10.tsx` ou sa source) |
| `24b-…-ancienne-*`           | Ancienne version : sans bandeau, « pour booster votre visibilité », un bloc bancaire sur la page web.                                                 | `ma-page/page.tsx`                                        |
| Bas de toutes les pages      | La ligne « logiciel (CRM) » est toujours là, isolée sur 20 et 21.                                                                                     | `_communs/InformationCrm.tsx`                             |

## Non vérifié

- « Transmettre » n'apparaît pas : il demande un secret de CRM que le bac à sable n'a pas.
- Vrais téléphones, Safari, lecteur d'écran, vitesse.
- Les flyers, le catalogue et les PDF sont des documents fabriqués ; leur dessin réel n'est pas jugé.
- La construction de production a été faite sans la vérification des types (mémoire insuffisante).
- Le logo de la signature d'e-mail est servi par le dépôt pour la photo (en local, l'adresse du vrai site est bloquée).
