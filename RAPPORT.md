# Portail : erreurs reliées aux champs (R4, R5, R10), avant et après

Site compilé en local, base locale, personnes inventées, aucun envoi. Largeurs 320, 390 et 1440 px (360 en plus pour « Mon compte » et l'enquête).

- `avant/` : commit 03fffb2a (PR 5296).
- `apres-pr-5378/` : commit 952558e0, tête de la PR 5378.
- `variante/` : commit 54fe739d, branche `fix/recette-portail-erreurs-variante`.

## Résultats

| Point | PR 5378 | Variante |
| --- | --- | --- |
| R4, boutons et exemple entiers à 320 et 360 px | oui | oui |
| R5, champ marqué, relié et focalisé | oui (positionnement, question oui/non : bulle du navigateur, notre message ne s'affiche pas) | oui |
| R5, message visible après l'erreur (avis à chaud, note absente) | **non** : le focus remonte, le message reste en bas, hors écran | oui, à côté du champ |
| R10, deux cas du rapport | oui | oui, plus deux autres (« accès ? », « matériel : ») |
| Coupure réseau pendant l'envoi d'un avis | page « Une erreur est survenue », saisie perdue (le code d'avant ne l'intercepte pas non plus) | couvert par les tests, non joué dans le navigateur : message, saisie gardée |

R6 a disparu sur la base 5296 et sur la PR 5378 : le second clic parle d'une demande, plus d'un envoi.

## Poids (somme des page chunks publics, plafond 305 kB)

Construction en mode « compile », mesure `bundle:check` en local : 305,06 kB avant, 301,41 kB sur la PR 5378 (allègement de la page audit venu de main compris). Les cinq pages de formulaires du portail prennent environ 1,7 kB. Variante : 306,65 kB sur l'ancienne base, dont 1,6 kB pour ces cinq pages.

Non testés : vrai téléphone, lecteur d'écran.
