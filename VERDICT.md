BON AVEC RÉSERVES — tête relue : 001dbad53b5f922ecc9e8bcff947efd555e7ee2a (branche `claude/appel-avant-allumage`, comparée à `claude/appel-assemblage` = 67786bf22a). Angle A (exactitude) seulement.

## Constats

### Bloquant avant fusion

Aucun.

### Avant allumage

Aucun défaut de la PR trouvé. Deux limites de la relecture :

- Le parcours Playwright 30 n'a **pas été joué** (voir plus bas) : le texte du refus affiché dans la fiche et l'état « interrupteur éteint » ne sont vérifiés que par les tests unitaires et par la lecture du code. À jouer avant l'allumage.
- `tests/integration/apporteurs/appel-emetteurs-postgres.spec.ts:409` (« coordonnées, rappeler…, attribuée, délai fini ») échoue dans mon bac à sable : `emettreAttribuee` rend « ignore » au lieu de « mis-en-file ». Il échoue **à l'identique sur l'assemblage 67786bf22a**, donc ce n'est pas introduit par la PR. Cause non cherchée : je n'ai pas lancé `pnpm db:seed` (réglages absents ou non amorcés ?). Ce test n'est pas touché par la PR à cet endroit. À confirmer sur la CI.

### Mineur

- `src/server/equipe/cli/interrupteur.ts:205` : avertissement ESLint `no-console` (warning, 0 erreur). La ligne n'est pas dans le diff de la PR : elle existait déjà.
- Marge du plafond admin : 2,92 kB sous 683 kB (voir mesure). Le plafond n'a pas été relevé.

## 1. Rien de l'assemblage n'est perdu

- `claude/appel-assemblage` est un ancêtre de la tête ; 5 commits en plus.
- `git diff --diff-filter=D` entre les deux états : aucun fichier supprimé. 41 fichiers changés, 1024 ajouts, 123 retraits ; les retraits sont des remplacements dans des fichiers existants (relu : `BlocAvenantAppel.tsx`, `garde.ts`, `interrupteurs.ts`, `30-avenant-option-appel.spec.ts`, `monde-demandes.ts`).
- Réunion manuelle relue : `BlocAvenantAppel.tsx` (les formulaires passent par `FormulaireGesteAppel`, la zone d'annonce `ZoneGestesAppel` garde `role=alert/status`, « Proposer » et « Retirer » sont masqués interrupteur éteint, « fin demandée » et « renvoi » restent) et le parcours 30 (nouveau test (e), test (d) adapté ; `sansEmpreinte` bien lu dans `monde-demandes.ts`). Cohérents entre eux. Le message de refus passe par `messagePourEcran`, qui remplace tout texte contenant « empreinte » ou « sha256 ».
- Aucun `.delete(` ni `DELETE FROM` ajouté dans `src/` hors tests (non relu ligne à ligne pour `Set.delete`, relu sur les fichiers de la liste).

## 2. Types, ESLint, Prettier (fichiers changés)

- `tsc --noEmit -p .` : propre, aucune erreur.
- Prettier `--check` sur les 41 fichiers : tous conformes.
- ESLint sur les fichiers .ts/.tsx : 0 erreur, 1 avertissement (voir mineur).

## 3. Tests joués (résultats réels)

- Les 12 fichiers de tests unitaires touchés par la PR : 11 fichiers passés, 295 tests réussis, 25 ignorés. Les 25 ignorés sont `alertes-appel.spec.ts`, qui exige un Redis sur le port 6390.
- `tests/unit/ci`, `tests/unit/e2e-harness`, `src/lib/email/templates/__tests__` (dont les cliquets), `tests/unit/a11y/structure-document.spec.ts`, `src/lib/rate-limit.spec.ts`, `src/lib/limites-connexion-admin.spec.ts` : 346 fichiers réussis, 1 ignoré, 4889 tests réussis, 11 ignorés, 0 échec.
- Intégration Postgres (base jetable `axion_test`, migrations appliquées, Redis local sur 6390), 9 fichiers `appel-*`, `avenant-appel`, `alertes-appel`, `option-appel`, `commande-reception-appel` : 155 tests réussis, 1 échec (celui décrit plus haut, identique sur l'assemblage). `alertes-appel-postgres` a passé ; des messages `ECONNREFUSED 127.0.0.1:6381` (Redis de la file) sont affichés sans faire échouer.
- Non joués : `vitest related` sur tout le diff (dépassement de délai, remplacé par les fichiers ci-dessus), les autres fichiers d'intégration du dossier `apporteurs`, la suite entière.
- Gardes « retirer une fois pour voir rougir » : non faites (relecture, pas écriture).

## 4. Poids de la console

- Build `next build --webpack --experimental-build-mode compile` (types sautés, valeurs de bac à sable pour la base et Redis), puis `pnpm bundle:check` : sortie 0, partition des `page-*.js` exacte et exhaustive.
- Console admin : **680,08 kB** pour un plafond de **683 kB** (marge 2,92 kB). Public : 259,67 kB pour 302 kB. Les autres seaux sont très en dessous. Plafond non relevé par la PR (`package.json` absent du diff).

## 5. Parcours Playwright 30

**Non joué.** Il demande un serveur construit en entier (le build fait ici est en mode « compile » sans pages générées), une base amorcée et la connexion admin. Hors de portée de cette relecture. À jouer en CI ou sur une machine préparée.

## Hors périmètre

Angle B (contrat, données, sécurité) non fait ici, comme demandé.
