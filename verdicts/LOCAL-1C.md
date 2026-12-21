# LOCAL-1C : BLOQUÉ, rien de poussé sur `claude/local-socle`

## Fait
- Code écrit en local, NON poussé : rotation commune (`appelerAnthropicAvecCles`), clé verrouillée après la première
  réponse réussie, erreur `cles_indisponibles`, suppression de `cle-compte-a.ts`, de son test, de `compte_inattendu` et de
  l'en-tête d'organisation ; tests réécrits (1re épuisée, 2 épuisées, 3 indisponibles, 429, épuisement en reprise, réservation unique).
- `tsc` : seule erreur restante = le fichier résiduel ci-dessous. Prettier et ESLint propres sur le dossier.
- Tests Vitest : NON lancés (rien n'a pu être commité).

## Blocage exact
- `git commit` sur `claude/local-socle` échoue au hook pre-commit (`pnpm typecheck`) :
  `scripts/content-gen/reparer-forme-en-attente.ts(15,30): TS2307 Cannot find module '@/server/content-gen/quality/reparer-forme'`.
- Ce fichier est NON SUIVI sur la branche : il est resté dans l'arbre après mon passage par `main` (créer `verdict/local-1c`
  depuis `origin/main` impose d'y basculer). Il est suivi sur `main` ; `claude/local-socle` est en retard sur `main` et n'a pas le module.
- `rm` refusé : « Read-only file system » (bac à sable). Je n'ai contourné ni le bac à sable ni le hook (ni --no-verify).
- Modifs mises de côté dans un `git stash` local : perdues à la fin de la session, le code n'est PAS sur le dépôt.

## Pour débloquer
Autoriser la suppression de ce fichier résiduel hors bac à sable (ou repartir d'un clone propre), puis relancer la consigne.
Conseil : créer `verdict/local-1c` EN DERNIER, ou depuis un clone séparé.

## Incertain
- Une seule clé configurée + 401/402/403 : mappé sur `cles_indisponibles` avant la 1re réponse ; à confirmer.
- Le pre-commit rejoue `tsc` (> 2 min) ; commitlint refuse le type `verdict(...)`.
