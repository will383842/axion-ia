CARTE-13 : FAIT. Commit 6bf3963fc1 « style(carte): mise en forme Prettier » poussé sur claude/carte-finitions (1 fichier, mise en forme seule, hooks passés ; typecheck du hook relancé avec NODE_OPTIONS=--max-old-space-size=12288 après un OOM).
prettier --check : vert sur les 4 fichiers. eslint : aucune erreur (4 fichiers).
gitleaks : outil non installé (non joué, ni en local ni dans le hook) ; la CI fait foi.
