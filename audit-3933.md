# Audit après fusion — PR #3933 (commit de fusion `888077fa`, branche `seo/l7`)

Réservation et solde de dépense de l'équipe SEO. Audit en lecture seule, le 2026-12-17.
Les fichiers audités sont identiques sur `888077fa` et sur `main` au moment de l'audit.
Aucun montant, secret ni chiffre de trafic n'est reproduit ici.

## Verdict : À CORRIGER (un point : n° 4). Les points 1, 2, 3, 5 et 6 sont BONS.

| #   | Contrôle                                                                                                | Verdict                                  |
| --- | ------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| 1   | Passage sans `SEO_EQUIPE_JETON`, `GH_TOKEN` ni `GITHUB_TOKEN` ; Réserver et Solder seules à le recevoir | BON (voir la remarque)                   |
| 2   | Aucun `claude -p` sans réservation juste avant, dans la même boucle                                     | BON                                      |
| 3   | Solde toujours fait (`if: always()`), jamais au-delà de la réservation                                  | BON, avec une limite connue              |
| 4   | Plafonds jamais écrits dans le dépôt ni dans les journaux                                               | **À CORRIGER**                           |
| 5   | Fichier des budgets du runner illisible et non modifiable par l'agent                                   | BON                                      |
| 6   | Tests `tests/unit/ci/seo-equipe-api*.spec.ts` cohérents avec le workflow                                | BON (171/171 verts) ; deux trous mineurs |

## 1. Jeton hors du Passage — BON

- `.github/workflows/seo-equipe-api.yml:302-313` : l'`env:` du Passage ne contient ni `SEO_EQUIPE_JETON`, ni `GH_TOKEN`, ni `GITHUB_TOKEN`.
- `.github/workflows/seo-equipe-api.yml:399` : en plus, le CLI est lancé sous `env -u … -u SEO_EQUIPE_JETON … -u GH_TOKEN -u GITHUB_TOKEN`, puis `sudo -u agent-seo` avec `--preserve-env=ANTHROPIC_API_KEY` seulement.
- `.github/workflows/seo-equipe-api.yml:87` : `persist-credentials: false` ; le job est en `contents: read` (l. 62-63).
- Réserver (l. 264) et Solder (l. 491) reçoivent le jeton ; le Passage ne lance jamais `depense.sh`.
- Remarque (hors L7, rien à corriger) : « Réserver/Solder seules » n'est vrai que pour les étapes de dépense. Le jeton est aussi dans les étapes déjà existantes du verrou (l. 68, 104), du dossier, de « Toutes les clés vides » (l. 211), de « Poster le rapport » (l. 458) et du « Bilan » (l. 565). Aucune n'exécute le code de l'agent ; celles qui viennent après lui forcent `BASH_ENV` vide et un `PATH` fixe, et l'agent ne peut pas écrire dans le dossier de travail (`agent-confine.sh:167-170`).

## 2. Réservation avant chaque `claude -p` — BON

- Seul `claude -p` de l'équipe SEO : `.github/workflows/seo-equipe-api.yml:400`, dans la boucle `for i in "${!liste[@]}"` (l. 376).
- Dans la même itération, juste avant : lecture de la réservation du compte (l. 380), puis `continue` si elle est absente, non numérique ou nulle (l. 381-384).
- Le Passage ne tourne que si Réserver a réussi (`steps.reserver.outcome == 'success'`, l. 301) et refuse un fichier des budgets absent, vide ou en lien symbolique (l. 327).

## 3. Solde toujours fait, borné par la réservation — BON, avec une limite connue

- `.github/workflows/seo-equipe-api.yml:487` : `if: always() && steps.verrou.outputs.pris == 'true'` ; l'étape tourne aussi après un échec ou une annulation du Passage.
- Chaque ligne de `reservations-ouvertes` est soldée (l. 519-540). Compte lancé : la marque `solde-X.json` est posée **avant** le lancement (l. 393-394) ; si la sortie est vide ou illisible, le serveur compte la réservation entière (`depense.sh:68-78`, `decider.ts:181`). Compte jamais lancé : coût zéro (l. 527-528). Solde en échec : la réservation reste comptée au maximum, avec une alerte (l. 536-546).
- Scripts d'argent réécrits pendant le passage : vérifiés par empreinte (l. 500-513) ; rien ne part avec le jeton et l'étape échoue de façon visible (l. 553-556).
- Borne : `--max-budget-usd` = min(reste du passage, budget réservé) (l. 386, 401), et le budget réservé est déjà « accordé moins la marge d'un tour », calculé côté serveur (`routes.ts:179-182`).
- Limite connue (pas un défaut) : `--max-budget-usd` n'est vérifié qu'entre les tours, donc le coût réel peut dépasser le budget du CLI. La marge l'absorbe. Si le réel dépasse quand même la réservation, `solder.ts:43-46` enregistre le coût **réel** (jamais réduit), pose `depassement`, l'alerte part (l. 550-552) et les cumuls bloquent les passages suivants. Ce comportement est voulu : il vaut mieux bloquer le suivant que sous-compter.

## 4. Plafonds absents du dépôt et des journaux — À CORRIGER

Journaux : BON. Aucun `echo` n'affiche un montant ; `depense.sh` écrit `budget=` / `cout=` dans des fichiers de `RUNNER_TEMP`, jamais au journal ; le plafond vient d'un secret, masqué automatiquement (l. 265, 312, 570).

Dépôt : **À CORRIGER.**

1. **Message du commit de fusion `888077fa` (sur `main`, public)** : il donne en clair les quatre plafonds (passage, jour, semaine, mois), ainsi que la marge et le minimum (puce « L6 : réservation des dépenses… »). On ne peut pas réécrire l'historique de `main`. **Le seul correctif : changer les vraies valeurs** des variables `SEO_EQUIPE_PLAFOND_*_USD` (secret GitHub et variables d'environnement de l'application dans Coolify), puis les tenir pour publiques tant qu'elles ne sont pas changées. Décision de Will.
2. **Les « plafonds de TEST » sont exactement ces valeurs**, ce qui confirme publiquement les vraies :
   - `src/server/seo-pilotage/equipe/depense/__tests__/decider.spec.ts:6` (ainsi que les titres l. 41, 70 et 88)
   - `src/server/seo-pilotage/equipe/depense/__tests__/routes.spec.ts:40`, `:309` (titres l. 85, 125)
   - `tests/integration/seo-equipe-depenses/concurrence.spec.ts:60` (titres l. 45, 57, 65)
   - `tests/integration/seo-equipe-depenses/idempotence.spec.ts:27`

   Correctif : des valeurs de test sans rapport avec les vraies, comme le fait déjà `decider.spec.ts:22-28`.

3. `src/server/seo-pilotage/equipe/plafonds.ts:28-30` : la marge d'un tour et le minimum utile sont écrits en clair, alors que l'en-tête (l. 3) annonce « AUCUN montant ici ». Ce ne sont pas des plafonds, mais l'en-tête est faux. Deux correctifs possibles : corriger l'en-tête, ou passer ces deux valeurs en variables d'environnement, avec le test `decider.spec.ts:18` à suivre.

## 5. Fichier des budgets du runner — BON

- `$RUNNER_TEMP/budgets` et `$RUNNER_TEMP/reservations-ouvertes` sont créés par le runner en `chmod 600` (`.github/workflows/seo-equipe-api.yml:274`), **avant** que le compte `agent-seo` n'existe (créé par `preparer`, l. 362).
- `scripts/seo-equipe/agent-confine.sh:110` : `RUNNER_TEMP` passe en 700. `verifier` échoue si l'agent peut lire, traverser ou lister `RUNNER_TEMP` (l. 193-196) ou y écrire (l. 167-170), et aucun lancement n'a lieu sans `verifier` (workflow l. 363).
- Le Passage refuse un fichier des budgets en lien symbolique (l. 327) ; Solder remplace toute marque qui n'est pas un fichier régulier par une sortie vide, donc compte la réservation entière (l. 525-526). Le budget du CLI est aussi borné par le plafond lu à part (l. 386).

## 6. Tests — BON

- Lancés le 2026-12-17 : `seo-equipe-api.spec.ts` (127), `seo-equipe-api-depense-l7.spec.ts` (39), `seo-equipe-depense-l6-garde-fous.spec.ts` (5) : **171/171 verts**.
- Ils couvrent les points 1 à 4 côté workflow : ordre Réserver → Passage → Solder → Bilan, jeton absent du Passage, réservation lue dans la boucle, `--max-budget-usd` borné, Solder en `always()`, empreintes des scripts d'argent, aucun montant au journal.
- Deux trous mineurs, sans défaut actuel :
  - `tests/unit/ci/seo-equipe-api-depense-l7.spec.ts:612` : la liste des variables interdites dans un `echo` ne contient ni `reste`, ni `plafond`, ni `demande`, ni `budget_resa`. Ce sont des montants du Passage et de Réserver ; aucun n'est affiché aujourd'hui, mais rien ne l'empêcherait.
  - `tests/unit/ci/seo-equipe-api-depense-l7.spec.ts:43-48` : le test vérifie l'`env:` du Passage, pas la liste `env -u` de la ligne 399. Le retrait du jeton devant le CLI n'est donc protégé qu'à un seul niveau.
