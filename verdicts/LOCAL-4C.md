# Verdict LOCAL-4C

## Fait

- `construireHubEquipe` (`src/lib/equipe/hub.ts`) reçoit un 6e paramètre `generiquesIndexables` (défaut : éteint). Les pages génériques restent dans les sections ; elles n'entrent dans `indexables` (donc l'ItemList JSON-LD) que si l'interrupteur est allumé.
- `src/app/[locale]/equipe/page.tsx` lit `generiquesIndexables()` (panne = éteint) et le passe au hub. La liste visible ne change pas.
- `generiques-departement-coherence.spec.ts` corrigé : la page lit désormais l'interrupteur, mais seulement pour l'ItemList ; la liste reste fondée sur `listFichesProvisoires`.
- Tests ajoutés dans `hub-pages-generiques.spec.ts` : éteint (dans les sections, absente de l'ItemList, défaut = éteint), allumé (dans les deux).
- Commit `ffa19a6bb` poussé sur `claude/local-google`.

## Tests réels

Vitest, fichiers touchés : hub, hub-pages-generiques, coherence, tests de `src/app/[locale]/equipe/__tests__`, logo-photo-etat-listes, carte-publication, `src/lib/seo` : tout vert. Hooks pré-commit passés (typecheck inclus). Aucun dossier entier lancé.

## Incertain

- Point 4 (`libelle-role.ts`) : NON modifié. Le message du commit 75d31ce64 dit « libellé neutre « Collaborateur d'Axion-IA.com » aligné partout » ; son diff ne change que l'accord neutre dans `roleCollaborateur` (les accords f et m avaient déjà « d' » à cet endroit). Il ne dit pas clairement que « Collaborateur/Collaboratrice Axion-IA.com » sans « d' » doit changer pour f et m dans `libelleRole`, et de nombreux tests actuels attendent la forme sans « d' ». À trancher par décision.
- Les tests de la page /equipe ayant des mocks de `construireHubEquipe` ne vérifient pas le câblage de l'interrupteur ; celui-ci est couvert par le test de cohérence (lecture du source) et le test du hub.
