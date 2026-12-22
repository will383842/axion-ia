BON
Relecture sécurité et exactitude de la PR #4562, commit `25cfa2be`, contre `origin/main`. Aucun point bloquant.

- **Contrôles ajoutés** (`demandes/actions.ts:65,136,193`, `_v10/photo/actions-photo.ts:53`) : placés après la vérification du lien (jeton lié au dossier, temps constant) et avant toute écriture. Garde en panne : rien n'est écrit (sonde non commitée, 6 actions sur 6).
- **Parcours légitimes** : depuis son lien personnel, l'apporteur garde ses 6 actions (sonde, 6 sur 6). Ce cas n'est pas couvert par les tests de la PR pour ces 6 actions : à ajouter.
- **Messages** : refus neutre si le lien n'ouvre rien ; le nouveau message ne sort qu'après la vérification du lien. Aucune existence de dossier révélée.
- **Tests** : avec les sources de `main`, 7 tests rougissent (AU12 en annonçait 6).
- **Inexact, non bloquant** : la PR annonce un message clair à l'écran ; vrai pour la photo, pas pour les demandes (`demandes/BoutonRappel.tsx:31,62` : le résultat n'est pas affiché, déjà le cas sur `main`).
- **Hors diff, à traiter à part** : `actions-declaration.ts:99`, contrôle d'accès insuffisant. À trancher par Will : `ma-page/actions-corriger.ts:32`, `ma-page/actions-amelioration.ts:32`, `demandes/garde-actions.ts:117`. Routes de l'espace et routes photo relues : rien d'autre d'évident.
- **Contrôles** : vitest apporteur et equipe, 1 486 fichiers et 19 308 tests passés, 0 échec ; tsc, eslint, prettier verts. Non joués : intégration Postgres, E2E.
