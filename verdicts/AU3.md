# AU3 — durcissement de l'espace apporteur

Verdict : FAIT (PR n° 4525, en brouillon, branche `claude/au3-durcissement-espace`).

Tests joués : 56 fichiers, 421 tests verts (dossier `ma-page`, avenants, nouveaux tests, actions voisines). Les 6 nouveaux tests échouent sans les corrections. ESLint, Prettier et `tsc --noEmit` verts (hook de commit).

Fait : limites en refus sur panne (signature, pièces, 3 avenants) ; lien vérifié avant lecture de la photo ; journal unique si le sel d'IP est absent.

Reste : CI de la PR, passage en « prête » par une personne. Le journal du sel est posé dans `actions.ts` seulement (les actions d'avenant ont leur propre clé, non traitée).
