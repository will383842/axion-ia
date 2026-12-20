# PR #4213 (branche `claude/appel-avant-allumage`, tu es autorisé à y pousser, sans force) : lever `verdict/relecture-4213-finale`

Lis `git show origin/verdict/relecture-4213-finale:VERDICT.md`. Corrige :
1. Parcours 29 (`tests/e2e/apporteurs-ui/29-parcours-appel-complets.spec.ts:43`) : `garde_demandes: true` + en-tête du fichier aligné sur la règle « réception en service = deux interrupteurs ».
2. `offreDejaPosee` (`reception-en-service.ts`) : ne retenir que les traces d'une VRAIE offre (`gardeJusquAt`, ou états nés d'une offre : `option`, `essai`, `contact`, `echue`, `close_autre`), pour que la doc « aucune offre posée : rien ne part » soit vraie. Test Postgres du cas décrit (reprise sans offre, réception éteinte, attribution par l'équipe : aucun e-mail « attribuée »).
3. Courrier `apporteur-examen-appel-non-retenu` : laisse tel quel (choix écrit), mais ajoute au runbook `allumer-la-reception-appel.md` la vérification du worker par le contenu avant d'allumer `equipe.console_appels`, si elle n'y est pas déjà.
5. `acceptation-appel.ts` : relire l'éligibilité avec `tx` et écrire `maintenantTx`.
6 et 7. `FormulaireGesteAppel.tsx` : deux zones fixes (`status` et `alert`) toujours présentes ; `try/catch` autour de l'action, message « panne » de `retour-geste-appel.ts`.
Point 4 : rien à changer, seulement le noter dans la description de la PR.
Joue tsc, eslint, les tests unitaires et Postgres des dossiers touchés, et le parcours 29 si Playwright est jouable. Ne touche pas aux workflows. Verdict sur la branche neuve `verdict/corr-4213-finale` : `FAIT — tête X` + joué.
