# Mise à jour PR 4045 depuis main

- Sha poussé sur claude/harmonie-a-interrupteurs : 215c443ca2182262cd1d8e4af83ce6dcda5c0431 (merge de origin/main, pas de rebase).
- Conflits (2) :
  - reglages-lecture.ts : gardé la version de la PR (libellés et effets pris dans le registre), qui remplace la liste écrite à la main de main.
  - interrupteurs.ts : gardé l'entrée « console_appels » ajoutée par main et le nouveau nom « Ancien régime : fenêtre de rappel » ; gardé la formulation sans code d'e-mail de la PR.
- Contrôles : tsc propre ; prettier propre ; eslint 0 erreur (1 avertissement console déjà présent) ; 5 specs touchées par la PR passent (76 tests) ; tests/unit/ci en entier : 250 fichiers passés, 1 ignoré. interrompu (trop long, sans sortie), remplacé par les specs touchées.
- E2E : aucun spec e2e ne vise l'écran console des interrupteurs de l'équipe ; rien joué avec Playwright.
- Pas lancés : a11y/structure-document, rate-limit, limites-connexion-admin, delai-interne (la PR ne touche pas ces zones).
- Reste à faire : rien, prête (reste en brouillon).
