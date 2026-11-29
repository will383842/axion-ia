VERDICT OK sha=972feba6 (R1) — 3 fichiers (+1311, rien hors périmètre), tests/briques/motion/logos-cartes.test.ts 52/52 verts, tsc sans erreur dans les fichiers touchés, mutations non lancées
TÊTE : 972feba659289d36524aa43b425fcb90b49d6b0a (conforme).

Diff (origin/master...branche) : src/briques/motion/logos-marques/cartes-logo.ts (brique pure), studio-rendu/compositions/commune/logos/CartesLogo.tsx (composant non branché), tests/briques/motion/logos-cartes.test.ts. Rien sous .github/**, deploiement/**, outils/gardes/**, scripts/echecs-connus.json ; aucun secret. Aucun test de master modifié ni supprimé : la branche n'ajoute que de nouveaux tests. Interrupteur `CARTES_LOGO_ACTIF = false`, donc aucun effet en production.

Vérifié :

- `npx vitest run tests/briques/motion/logos-cartes.test.ts` : 52 passés (brique + composant).
- `npx tsc --noEmit -p .` : 175 erreurs, toutes hors des fichiers touchés (module `remotion` introuvable dans l'environnement ; `RouteContext` non généré par `next typegen`). Aucune ne cite cartes-logo, CartesLogo ou logos-cartes. Je n'ai pas relancé tsc sur master pour comparer ; le critère retenu est l'absence d'erreur dans les fichiers du diff. `CartesLogo.tsx` n'a donc pas pu être typé sans `remotion`.
- Promesses lues dans le code, avec un test nommé pour chacune : bornes 2-6, entrée par la droite toutes les 4 images, échos horizontaux seulement pendant l'entrée (avec test des bornes exactes), 1 rangée en 16:9 et 3 cartes max en 9:16 puis 2 rangées, zone sûre et non-chevauchement, tour complet en 0,5 s, éventail qui prend le relais à debut+0,5 s, statut des logos (a-valider refusé hors aperçu), instants non finis, pureté de la brique, composant (mode carrousel et mode tournante).

REMARQUES NON BLOQUANTES :

- Avant `debut`, le mode `tournante` du composant affiche déjà la carte à rotation 0 (la condition est `t < debut + DUREE_ROTATION`, sans borne basse). Le comportement n'est pas figé par un test ; à décider avec la fiche.
- En 9:16 avec 5 cartes, la 2e rangée (2 cartes) est alignée à gauche, pas centrée. Le test de grille alignée ne le fige pas.
- Aucune mutation lancée (par exemple `>` en `>=` sur les fenêtres d'échos, ou `RESERVE_ZONE`) ; à faire dans une PR de suivi.
- Le flou CSS du composant (seuil 0,35 px, facteur 0,6) n'a pas de test sur la valeur du filtre.
