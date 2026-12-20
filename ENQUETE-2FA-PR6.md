# PR #4216 (2FA PR 6, parcours e2e) : lever la réserve

Lis `git show origin/verdict/2fa-pr6:VERDICT.md` (§ Réserves). Des parcours `apporteurs-ui` échouent sur des pages du bac à sable avec « Unsupported state or unable to authenticate data ».
1. Rejoue ces parcours (3.1, 14.1, 06, 07, 18, 16.1) sur `origin/main` puis sur la branche `claude/2fa-e2e-connexion`. S'ils échouent pareil sur main, c'est un défaut préexistant : note-le sans corriger. S'ils n'échouent que sur la branche, trouve la cause (clé de chiffrement du bac à sable, état de session, ordre du globalSetup…) et corrige-la sur la branche `claude/2fa-e2e-connexion` (tu es autorisé à y pousser), test à l'appui.
2. Vérifie la marge du plafond de connexion (10 par compte et par quart d'heure) : la suite complète ne doit jamais l'atteindre.
Verdict dans `VERDICT.md` sur la branche neuve `verdict/enquete-2fa-pr6` : `BON`, `BON AVEC RÉSERVES` ou `À CORRIGER` + tête + résultats comparés main / branche.
