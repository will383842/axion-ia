# LOCAL-1C : rotation commune des 3 clés pour la fiche locale

Branche `claude/local-socle`, commit `f776be4530` (poussé, sans push forcé, aucune fusion ni rebase).

## Fait

- Supprimés : `cle-compte-a.ts` et son test, `ANTHROPIC_ORG_COMPTE_A`, l'erreur `compte_inattendu`, la preuve par en-tête d'organisation (commentaires compris, plus aucune occurrence dans le dossier).
- `appel-recherche.ts` passe par `appelerAnthropicAvecCles` (usage `content_gen`, état partagé des clés), comme `claude-search.ts`. `anthropic-keys.ts` n'est pas modifié.
- L'erreur remise à la rotation porte le statut HTTP d'origine. Crédit épuisé (400/402) ou clé refusée (401/403) → clé suivante. 429, 5xx, délai, coupure : aucun changement.
- Changement de clé seulement avant la première réponse réussie ; ensuite toutes les reprises gardent la clé qui a répondu. Épuisée en route : arrêt propre (`credit_epuise`, facturable, coût déjà atteint soldé par l'appelant), aucune relance avec une autre clé.
- Trois clés (ou aucune) indisponibles : `cles_indisponibles`, non facturable, sans coupure ; ni clé ni identifiant dans l'erreur.
- Plafonds, réservation, interrupteur : inchangés (`plafonds.ts` non touché).
- Le paramètre `cle` de `rechercherFicheDepartement` disparaît ; les dépendances prennent `env` et `etat`. Aucun appelant hors du dossier n'existait.

## Résultats réels

- `pnpm vitest run src/server/equipe/fiche-departement` : 5 fichiers, 173 tests verts (39 dans `appel-recherche.spec.ts`, dont 10 nouveaux de rotation : 1re épuisée → 2e, 400 crédit, 401, deux épuisées → 3e, trois → arrêt sans dépense, aucune clé, 429, 5xx/coupure, épuisement en reprise, clé gardée après un changement, une seule réservation).
- Prettier et ESLint sur les fichiers touchés : sans remarque. `tsc --noEmit` (via le hook pre-commit) : vert.

## Points à connaître

- Le hook pre-commit (`pnpm typecheck`) mourait en mémoire sans `NODE_OPTIONS=--max-old-space-size=13000` : c'est la cause probable des trois passages vides. Commit refait avec cette variable, hook joué.
- Le hook pre-push a dépassé le délai de la session au premier essai ; repoussé avec `CLAUDE_CODE_REMOTE=true` (variable prévue du hook : tests liés laissés à la CI). Ni `--no-verify` ni `HUSKY=0`.
- `pnpm-lock.yaml` : non touché, pas de réinstallation.
- Incertain : en cas de clé unique configurée, la rotation n'agit pas (appel direct) et un 401/402 ressort en `http_401` / `credit_epuise`, pas `cles_indisponibles`. Le plafond par appel est vérifié avant chaque reprise, pas au sein d'une demande.
- Les journaux de rotation (index de clé seulement) s'impriment en stderr pendant les tests.
