# PR #4230 : deux tests e2e rouges (Gate B, tranche 3, run 50633835791)

Branche : `claude/repli-axion-sans-apporteur`. Travaille sur cette MÊME branche. Avant tout, fusionne `origin/main` (merge normal, pas de force).

Décision de Will (20/12) : une page générique, ou celle d'un apporteur parti, résilié, bloqué, suspendu ou en pause, redirige DIRECTEMENT vers Axion-IA.com (307). Jamais de 404, et aucune trace du parcours de l'apporteur. C'est le but de la PR : les tests suivent la décision, on ne revient pas en arrière sur le code.

1. `tests/e2e/equipe-examen.spec.ts:324`, « scénario 1 » : le test attend 404 et reçoit 200 parce que `request.get` suit la redirection.
   - Vérifie d'abord ce que la PR fait d'une page non publiée ou en examen. Doit-elle rediriger ? Lis la PR et `AGENTS.md`.
   - Si oui, demande avec `maxRedirects: 0`. Attends 307 et une `location` vers le formulaire d'Axion-IA.com.
   - Si une page en examen doit rester en 404 (aucune décision ne vise ce cas), corrige le CODE pour que seuls les cas prévus redirigent. Explique ton choix dans le rapport.
2. `tests/e2e/apporteurs-ui/27-demandes-depuis-page.spec.ts:250`, « (h) apporteur en pause ou désactivé » : `#ecrire-message` est absent.
   - Avec la décision ci-dessus, le visiteur est renvoyé vers Axion-IA.com. Adapte le test : redirection, puis demande reçue par Axion-IA.com, et RIEN de transmis à l'apporteur. C'est le but du test et il doit rester.
3. Cherche dans `tests/` les autres attentes 404 sur `/equipe/<slug>` qui contredisent la décision. Corrige-les dans le même commit.

Ce que tu ne touches pas : aucun interrupteur, aucune migration, aucun workflow, `_layout.tsx`, `src/components/equipe/HeroCollaborateur.tsx` ni `FicheWilliams.tsx`.

Contrôles : tsc, eslint sur les fichiers touchés, tests unitaires ciblés. Joue Playwright sur les 2 specs si tu peux construire. Sinon, dis-le.

Pousse normalement, sans `--no-verify`, sans `HUSKY=0` et sans force.

Rapport : `RAPPORT.md` sur une branche orpheline `verdict/corr-4230-e2e` qui ne contient QUE ce fichier. Si cette branche est refusée, mets le rapport dans ta réponse finale.
