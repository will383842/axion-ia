# Rapport de correction de la PR #4230

Fait : 307 partout (RETRAITS_DEFINITIFS, natureRepli, lireNatureRepli retirés) ; ligne discrète de /contact supprimée (CLS = 0) ; revalidation de /fr/equipe/<slug> et /fr/equipe après la résiliation (le retrait le faisait déjà) ; rattachement par ?depuis=equipe-<slug> refusé si l'apporteur n'est plus sollicitable (échec fermé).
Non fait : listes et plans du site pendant la fenêtre de retrait (hors lot) ; E2E Playwright non joués.
Tests : vitest ciblés 189 fichiers verts, tests/unit/ci + structure-document verts, tsc, eslint, prettier verts ; garde de revalidation vérifiée en la retirant une fois.
