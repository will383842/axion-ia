# Conflit seo/l7 ↔ main (PR 3933) — fusion NON faite, décision requise

`git merge origin/main` dans `seo/l7` : un seul fichier en conflit, `.github/workflows/seo-equipe-api.yml` (8 zones). Aucune collision de migration (main : `20261216230000_demandes_garde` ; branche : `20261216120000_seo_equipe_depenses`). `ci.yml` et `prisma/schema.prisma` fusionnent seuls.

## Le fond du conflit (pas mécanique)
- **seo/l7** : l'étape « Passage » réserve la dépense côté serveur (`depense.sh reserver`/`solder`, plafonds tenus par le serveur) et reçoit pour cela `SEO_EQUIPE_JETON`, `RUN_ID`, `MODE`… dans son `env:`.
- **main (PR 3802, confinement)** : le CLI tourne sous l'utilisateur `agent-seo` et un test impose que l'étape Passage ne reçoive NI `SEO_EQUIPE_JETON` NI `GH_TOKEN` NI `GITHUB_TOKEN` (`seo-equipe-api.spec.ts`, « l'étape Passage ne reçoit ni SEO_EQUIPE_JETON… »). Le coût est lu par le runner via un tube ; le coût est écrit dans `cout-passage` et posté par le « Bilan ».

Les deux invariants se contredisent : réserver/solder dans l'étape Passage réintroduit le jeton là où main l'interdit. Une résolution textuelle essayée (réservation dans la boucle de comptes + solde via la lecture du tube) fait échouer ~32 tests (confinement, isolement, plafond mensuel, `seo-equipe-api-depense-l7`).

## Pistes
1. Étape « Réserver » (avec jeton) AVANT le Passage : une réservation par compte autorisé, budgets écrits dans un fichier du runner ; le Passage les lit sans jeton ; étape « Solder » (avec jeton) APRÈS, lisant des fichiers de coût par compte laissés dans `RUNNER_TEMP` (le dossier `SORTIE_COUT` est aujourd'hui supprimé par `fin_passage`).
2. Ou lever l'invariant « pas de jeton dans Passage » pour le seul jeton de dépense (décision de Will + mise à jour du test de main).

Contenu tributaire de : `tests/unit/ci/seo-equipe-api.spec.ts` (main) et `tests/unit/ci/seo-equipe-api-depense-l7.spec.ts` (branche, assertions « aucun `claude -p` sans réservation juste avant, dans la même boucle »).
