# Relecture Opus finale de la PR #4213 (`claude/appel-avant-allumage`, tête `74d173b068` ou suivante)

Tu ne pousses RIEN sur la branche de la PR. Lis `git show origin/verdict/corrections-4213-b:VERDICT.md`, puis `git diff origin/main...origin/claude/appel-avant-allumage`.
Angles : exactitude (règle « appel réel » : `contrat-apporteurs` n'est pas dans ce dépôt ; la règle est décrite dans les docs et tests de la branche), argent/commissions (aucune commission ne doit naître ni disparaître autrement que par la règle), données (verrous, transactions, rien d'effacé), sécurité (contrôles d'accès console), accessibilité des écrans touchés. Vérifie que rien ne change pour un utilisateur tant que les interrupteurs sont éteints.
Joue : tsc, eslint des fichiers changés, tests unitaires et Postgres des dossiers touchés, `pnpm bundle:check` si possible, et les parcours Playwright 27 et 29 (non rejoués par la routine précédente) en plus du 31.
Verdict dans `VERDICT.md` sur la branche neuve `verdict/relecture-4213-finale` : première ligne `BON`, `BON AVEC RÉSERVES` ou `À CORRIGER` + tête relue ; constats « bloque la fusion » / « avant allumage » / « détail ». Dépôt PUBLIC : rien de secret.
