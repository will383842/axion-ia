# Relecture indépendante de #4213

Branche `claude/appel-avant-allumage`, tête `001dbad53b`. Comparer DEUX ÉTATS : `git diff origin/claude/appel-assemblage origin/claude/appel-avant-allumage` (si `claude/appel-assemblage` n'existe plus, comparer à `67786bf22a`). 41 fichiers attendus.
Tu ne modifies AUCUN fichier du produit, tu n'ouvres aucune PR. Lis et cherche avec Read/Grep/Glob ; commandes Bash simples, une à la fois.

Cette tête réunit deux travaux : les corrections à faire avant l'allumage (préavis, « réception en service » liée à deux interrupteurs, fin demandée interrupteur éteint, alertes, e-mail d'examen non retenu, version du contrat relue dans la transaction, note d'allumage) et l'affichage des refus dans la fiche console.
Points dont la réunion a été faite à la main, à vérifier en premier : `src/components/admin/apporteurs/fiche/BlocAvenantAppel.tsx` et `tests/e2e/apporteurs-ui/30-avenant-option-appel.spec.ts`.

## Angle A (exactitude, Sonnet)
1. Rien de l'assemblage n'est perdu (aucune suppression non voulue). 2. Types, ESLint et Prettier des fichiers changés. 3. Tests unitaires des dossiers touchés, plus `tests/unit/ci`, `tests/unit/e2e-harness` et les cliquets d'e-mails. 4. Poids de la console : `pnpm bundle:check` après un build si la machine le permet, plafond 683 kB, jamais relevé. 5. Parcours Playwright 30 si l'environnement le permet, sinon dire « non joué ».

## Angle B (contrat, données, sécurité, Opus)
1. Interrupteurs tous éteints : comportement strictement identique à l'assemblage, sauf la fin d'avenant demandée, qui doit rester possible. 2. Combinaisons partielles d'interrupteurs : aucune offre, perte de client ou alerte fausse. 3. Transactions : version du contrat et avenant relus avec `tx`, effets externes après validation, double clic, reprise après erreur. 4. Droits : chaque action de la console vérifie session et rôle ; aucun message de refus n'expose un identifiant, une empreinte ou une donnée d'un autre dossier. 5. E-mail nouveau : textes conformes (jamais dire à l'entreprise présentée qu'on vérifie l'apporteur), application et tâche de fond de versions différentes. 6. La note d'allumage correspond au code.

## Rendu
Fichier `VERDICT.md` sur la branche indiquée dans ta tâche (branche neuve partie de `origin/main`, ce seul fichier ajouté). Première ligne : BON, BON AVEC RÉSERVES ou À CORRIGER, avec la tête relue. Puis les défauts classés (bloquant avant fusion / avant allumage / mineur), chacun avec fichier:ligne, scénario concret et correctif. Dire exactement ce qui a été joué et ce qui ne l'a pas été. Dépôt public : aucune donnée privée, aucun secret ; un défaut de sécurité se décrit en termes neutres.
