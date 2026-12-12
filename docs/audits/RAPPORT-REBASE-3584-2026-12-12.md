# Rapport — rebase de la PR #3584 (« voir en tant que ») sur main — 12/12/2026

## Étape 0 — départ

- Branche : `feat/voir-en-tant-que-v2` (f6a95fd36 puis 16d5fe753, correctif B1), basée sur 5ec6290c9 (#3576).
- Cible : `origin/main` = 58440c0e2 (#3585).
- Commande : `git rebase --onto origin/main f6a95fd3~1 feat/voir-en-tant-que-v2`.

(en cours…)

## Étape 1 — rebase (fait)

- ⚠️ Environnement : la copie de travail du dépôt (`/home/runner/work/axion-ia/axion-ia`) a des chemins montés en lecture seule (`package.json`, `scripts/ci/…`, `.github/workflows/claude-credit-api.yml`…) : le `git checkout` y a échoué à mi-course et l'index de cette copie est resté entre `main` et la branche. Rien n'y était en cours (seuls les fichiers-écrans du bac à sable). Travail refait dans un clone séparé (`--shared`), d'où partent les poussées.
- Rebase `--onto origin/main 5ec6290c9` : 1 conflit (commit f6a95fd), 3 fichiers « modifié dans main / supprimé par #3584 » : `OngletConsole.tsx`, `VueKitReseauxConsole.tsx`, `__tests__/kit-console.spec.ts`. **Résolu par la suppression** (la fonction de #3584 remplace la copie console lecture seule par le vrai espace ; les apports de #3585 — visuels directs, kit 4 réseaux, Ma page guidée — vivent dans le vrai espace, donc l'admin les voit par « voir en tant que »).
- Laissés en place (de main, désormais sans appelant en production) : `VueMaPageConsole.tsx` (son helper `etatConsoleVersAffiche` est testé par `tests/unit/apporteurs/ma-page-etapes-et-menu-apporteur-affaires.spec.tsx`) et la route `…/apporteurs/[id]/kit-apercu/[reseau]/[visuel]` (référencée par `_vues/contexte.ts` en mode console). À retirer dans un lot de nettoyage, pas ici.
- Second commit (B1) : appliqué sans conflit. Nouveaux SHA : c796d9344, c12122127.
- `pnpm-lock.yaml` : identique à main.
