# Contrôle final du lot « appel » (PR #4186, branche `claude/appel-assemblage`)

Relecture : aucun changement de code poussé. Verdict dans `verdict/controle-final-4186`, fichier `VERDICT.md`, avec la tête relue et une conclusion nette : BON, BON AVEC RÉSERVES ou À CORRIGER (pour la FUSION, interrupteurs dans leur état décrit plus bas).

La branche vient de recevoir l'avenant « option d'appel » et ses corrections. Les lots précédents ont déjà été relus : ne refais pas tout. Lis les verdicts `verdict/relecture-4203`, `verdict/appel-avenant-corrections`, `verdict/appel-avenant-finitions`, `verdict/appel-recette-finale`.

État à supposer pour la fusion : `equipe.affectation_forcee`, `equipe.contact_page`, `equipe.fenetre_rappel`, `equipe.relances_entreprise` ALLUMÉS ; `equipe.console_appels`, `equipe.acces_demandes_contact`, `equipe.appel_reception`, `equipe.garde_demandes`, `equipe.avenant_appel` ÉTEINTS.

1. Les six points importants de `verdict/relecture-4203` sont-ils réellement corrigés ? Preuve par lecture et par test.
2. Avec l'état ci-dessus, la fusion change-t-elle un écran, un e-mail, une attribution, une commission ou une tâche de fond en production ? Liste chaque différence avec `main` (fichier, ligne, effet). C'est le point le plus important, en particulier l'attribution forcée et les relances, déjà allumées.
3. Combinaisons : deux personnes cliquent en même temps ; contrat ou avenant qui finit pendant une offre ; interrupteur éteint en cours de route ; worker encore à l'ancienne version pendant la mise en ligne (deux conteneurs, voir AGENTS.md).
4. Joue pour de vrai `tests/e2e/apporteurs-ui/30-avenant-option-appel.spec.ts` (Postgres et Redis locaux), jamais encore joué, et les parcours 27 à 29. Si un échec vient du test, dis-le avec le correctif exact.
5. `next build` et poids des pages : sous les plafonds ?
6. Avant de conclure : `git fetch`. Si `claude/appel-retouches-finales` a été réunie entre-temps, relis aussi ce diff et dis-le ; sinon relis son diff depuis sa branche.

Outils : Read/Grep/Glob pour lire et chercher ; commandes Bash simples, une à la fois. Ne pose jamais de question. Dépôt public : décris un défaut sans en donner le mode d'emploi. Écris un premier verdict partiel tôt, complète ensuite.
