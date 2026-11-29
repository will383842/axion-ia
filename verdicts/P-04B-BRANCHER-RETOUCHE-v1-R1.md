VERDICT OK sha=030045ed (R1) — 3 fichiers (chaine-v4.ts, services/facecam-animee.ts, p04b test), p04b+p04a+p05a 27/27 verts, tsc identique à master (138 lignes d'erreurs, 0 neuve), tests/facecam* sans régression vs master, 3 mutations tuées

Tête vérifiée : 030045ed82115a5ebbc515bd4445fe8e1b079e06 (conforme).

## Diff

- 243 insertions / 3 suppressions, 3 fichiers, cohérent avec le nom de branche. Rien dans `.github/**`, `deploiement/**`, `outils/gardes/**`, `scripts/echecs-connus.json`, aucun secret.
- `chaine-v4.ts` : `outils.ameliorerPrise` déclenche la retouche comme `demande.ameliorerPrise` ; `EnCoursChaineV4` est relancée au lieu d'être avalée.
- `facecam-animee.ts` : paramètre `facecamAnimee.ameliorerPrise` (seul `true` exact, lecture en échec = éteint) ; `ameliorerPrise` et `ameliorer` n'existent dans les outils que réglage allumé.

## Preuves

- `npx vitest run` p04b + p04a + p05a : 3 fichiers, 27 tests verts.
- `tests/facecam-animee` + `tests/facecam` : branche = 16 échecs / 2080 verts ; master = 16 échecs / 2069 verts. Mêmes fichiers en échec (environnement : install `--ignore-scripts`), +11 tests, aucun échec neuf.
- `tsc --noEmit` (tas 8 Go) : liste d'erreurs identique branche / master.
- Mutations (toutes tuées) :
  1. retrait de `if (e instanceof EnCoursChaineV4) throw e` → « retouche en cours : la chaîne attend » échoue ;
  2. retrait de `|| outils.ameliorerPrise === true` → 3 tests échouent ;
  3. `=== true` remplacé par `!!` → « éteint ou autre valeur que `true` exact » échoue.

## Promesses ↔ tests nommés

Réglage éteint/`true` exact/lecture qui lève, soumission route `image` à 30 i/s, terminé, en file/en cours, échec → `null`, chaîne éteinte → brute, réussite → clé retouchée, en cours → attente, échec → brute : tous couverts.

REMARQUES NON BLOQUANTES :

- Le cas `injoignable` (`EnCoursChaineV4(..., "injoignable")`, compté 30 min) n'a aucun test dédié.
- Pas de test que la reprise ne redemande pas la retouche quand `amelioration` est déjà posée (comportement hérité de P-04a, non modifié).
- Le changement de `catch` modifie P-04a (une retouche « en cours » n'est plus avalée en brute) : p04a reste vert, mais aucun test p04a ne nomme explicitement ce cas.
