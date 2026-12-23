BON
Relecture sécurité et exactitude de la PR #4579, commit `440e7c28`, contre `origin/main`. Aucun point bloquant.

- **Ordre** (`src/app/apporteur/dossier/[id]/[jeton]/actions-declaration.ts:109`) : le contrôle vient après la vérification du lien et avant toute écriture de la déclaration. Seul le refus est inscrit au journal.
- **Réponses** : lien inexistant, faux, mal formé ou refusé, même réponse neutre (sonde non commitée avec la vraie lecture du lien, 8 cas sur 8). Le message de refus propre à l'acte ne sort qu'après la vérification du lien.
- **Panne** : rien n'est écrit, que la panne touche le lien, la session ou le contrôle.
- **Parcours légitimes** : lien personnel et dossier d'essai, la déclaration passe.
- **Tests** : sans le correctif, 2 tests sur 6 rougissent, comme annoncé.
- **Voisinage de #4562** (`25cfa2be`) : aucun fichier commun, fusion locale avec `main` sans conflit ; 122 fichiers et 1 615 tests ciblés passés, 0 échec.
- **Contrôles** : vitest apporteur, 1 066 fichiers et 13 719 tests passés, 0 échec ; tsc, eslint, prettier verts. Non joués : intégration Postgres, E2E. La CI complète n'a pas tourné (PR en brouillon).

Non bloquants :

- `actions-declaration.ts:102` : si la base tombe pendant la lecture du lien, l'action lève une erreur au lieu de rendre la réponse neutre ; rien n'est écrit et l'écran affiche un message de connexion. Déjà le cas sur `main`.
- Description de la PR : le chemin de `actions-declaration.ts` est inexact (le fichier est sous `src/app/apporteur/`).
