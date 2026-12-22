# LOCAL-1G

## Fait
- `appel-recherche.ts` : un « crédit épuisé » rendu sur une reprise (après une première réponse réussie) marque la clé gardée comme épuisée dans l'état partagé (comme au premier appel, seulement s'il y a plusieurs clés). Aucun changement de clé, erreur et usage déjà consommé rendus tels quels.
- Test ajouté : première réponse OK, reprise en crédit épuisé → état marqué, usage rendu, appel suivant parti sur la clé suivante.

## Tests réels
- `vitest run src/server/equipe/fiche-departement` : 5 fichiers, 186 tests verts.

## Incertain
- Sans état injecté, le marquage passe par Redis (même chemin que la rotation commune) ; non testé contre un vrai Redis.
