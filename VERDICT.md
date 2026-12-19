76cbc8f4 (#4114 `claude/console-appels-c1`, delta dad96346..76cbc8f4, tête relue) : BON

Relecture seule, rien poussé sur la PR. Delta : 2 fichiers (`src/server/equipe/interrupteurs.ts`, `src/server/equipe/__tests__/interrupteurs.spec.ts`).

## Constats du verdict 4114
- **Constat 2 (seul à corriger) : corrigé.** `interrupteurs.ts:569-571` : le nom devient « … (pas encore branché) » et le libellé « allumé » dit « pas encore branché : rien ne lit cet interrupteur dans cette version, l'allumer ne change rien à l'écran ; la rubrique « Demandes reçues » garde l'écran actuel ». Il n'affirme plus un effet qui n'existe pas. Le libellé « éteint » reste vrai.
- **Test manquant demandé : ajouté.** `interrupteurs.spec.ts` (« libellé d'une clé sans lecteur ») : (a) `equipe.console_appels` n'a aucun lecteur dans `src` (hors définition, registre, tests) ET son nom et son libellé « allumé » disent « pas encore branché » ; (b) pour toute clé du registre, un libellé « pas encore branché » n'est permis que s'il n'y a aucun lecteur. Il fait donc rougir dans les deux sens : lecteur ajouté sans retirer la mention, mention retirée sans lecteur.
- Constats 1, 3, 4, 5, 6 : sans changement dans le delta (le delta ne touche ni `console.ts`, ni `garde.ts`, ni le registre).

## Nouveau défaut ?
Aucun. Remarques mineures, non bloquantes :
- Le test lit tout `src` à chaque clé (parcours de fichiers répété) : 34 tests en environ 1 s ici, acceptable ; à surveiller si l'arbre grossit.
- Un lecteur « pas encore branché » est détecté par le texte `CLES_EQUIPE.<nom>` ou la chaîne de la clé : un lecteur qui construit la clé dynamiquement passerait inaperçu. Peu probable.
- Au branchement (PR #4129), le libellé doit redevenir normal : c'est exactement ce que son test inverse vérifie (voir `verdict/4129-delta`).

## Preuves
- Vitest `interrupteurs.spec.ts` : 34/34 verts à la tête relue.
- Mutations (annulées, toutes tuées) :
  1. mention « pas encore branché » retirée du nom : le test (a) rougit.
  2. fichier `src/server/zz/lecteur.ts` qui lit `CLES_EQUIPE.consoleAppels` ajouté : les tests (a) et (b) rougissent.
- Types : l'import `type CleEquipe` du test est le même que dans la version de #4129, qui passe `tsc --noEmit` ; pas de `tsc` séparé sur cette tête.
