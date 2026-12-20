# Correctifs des croisements, lot 1 (points indépendants de #4213)

Sources : `git show origin/verdict/croise-interrupteurs:VERDICT.md` (constats 4 et 5) et `git show origin/verdict/croise-decisions:VERDICT.md` (constat 1). Lis-les en entier.

Branche neuve `claude/corr-croisements-lot1` partie de `origin/main`. PR en brouillon. Avant de coder : `gh pr list --state open` puis `gh pr diff N --name-only` sur #4213, #4223, #4215, #4229 ; si un fichier ci-dessous y est déjà modifié, code le point quand même mais écris le recouvrement dans la PR.

1. Affectation forcée sur la propre entreprise du collaborateur (même SIREN) : refus net, sans confirmation possible, comme « déjà suivie ». Message neutre. Décision de Will : propre entreprise = aucune commission, refus neutre. Test : aucune présentation créée, aucune commission.
2. `APPORTEURS_PURGE_RGPD` : neutraliser. Décision de Will : aucune purge de données de personnes. La lecture renvoie toujours « éteint », le mode « appliquer » ne peut plus s'exécuter (garder le code d'essai en lecture seule si utile), test d'architecture qui échoue si un `deleteMany`/`delete` redevient atteignable par cette purge. Ne supprime aucune donnée, n'écris aucune migration.
3. E-mail A6 (`src/lib/email/templates/demande-appel.tsx`, « délai fini ») : retirer « dans les 7 jours » pour coller à l'avenant (« Vous aviez parlé au client à temps ? Répondez à cet e-mail. »). Mettre à jour le test. Ne touche pas `_layout.tsx`.
Ne touche pas : `informer.ts`, `garde.ts`, `reception-en-service.ts`, `src/components/equipe/**` (PC 1), v2027, refonte, workflows, Dockerfile, aucun interrupteur. tsc, eslint, tests ciblés. Verdict sur `verdict/corr-croisements-lot1` : `FAIT — PR #N, tête X`.
