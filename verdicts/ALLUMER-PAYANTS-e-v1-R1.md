VERDICT OK sha=743562fa (R1) — 9 fichiers (2 src, 7 tests), 21 fichiers/383 tests vitest verts (tests/usine + 3 fichiers réglages) + 2 voisins (32 tests) verts, tsc : 162 erreurs identiques à master (aucune neuve), 1 mutation (=== true) tuée par 2 tests
Tête vérifiée : 743562fa3f48 (pas de « TÊTE CHANGÉE »).

Périmètre : aucun fichier dans .github/**, deploiement/**, outils/gardes/**, scripts/echecs-connus.json ; aucun secret. Diff : 132 ajouts / 41 suppressions.

Comportement : `tableau.preteAvecRemarques` et `imageVideo.preteAvecRemarques` passent d'éteint-par-défaut à allumé-par-défaut (défaut lu `true`, `!== false`). Seul un `false` écrit éteint ; une lecture qui lève reste éteinte (défaut sûr). Les consommateurs (tableau-creation, tableau-branchements, montage-image-video/index) n'ont pas changé et n'ont pas d'autre lecteur de la clé.

Preuves :

- tests/tableau/allumer-payants-e-v1.test.ts (nouveau, 9 tests) : absent → allumé et défaut transmis `true` ; false → éteint ; "false", "true", 0, 1, {}, null, undefined → allumé ; lecture qui lève → éteint ; lecteur par défaut `_commun`.
- v20j (a, a bis, c) et v21q (a, b, c) réécrits dans le sens voulu ; garde de source (c) élargie au nouveau motif.
- Inventaire tests/usine : « tableau.preteAvecRemarques » et « imageVideo.preteAvecRemarques » passent à `allume`. Sur master, 13 tests d'inventaire échouaient déjà (recensement) ; la branche les remet au vert en ajoutant `epingles.articlesAuto` (allumé, + 3 exclusions mémoire) et `facecamAnimee.ameliorerPrise` (éteint) à l'inventaire. Aucun changement de src pour ceux-là : simple rattrapage de recensement, un peu hors nom de branche mais sans effet à l'exécution.
- Mutation : `!== false` → `=== true` dans les deux services : 2 tests échouent (« toute autre valeur écrite allume »).

REMARQUES NON BLOQUANTES :

- La mutation `=== true` n'est pas tuée par les tests « absent » de allumer-payants-e-v1 (le double `absent` rend le défaut passé, donc `true === true`) ; seuls les tests « autres valeurs » la tuent. Ajouter un test où le lecteur rend `undefined`/`null` pour une clé absente, ou muter le défaut passé `true` → `false`.
- Le rattrapage d'inventaire (epingles.articlesAuto, facecamAnimee.ameliorerPrise) mériterait une PR séparée ou une mention explicite dans le corps de PR.
- tsc du Studio compte 162 erreurs déjà présentes sur master (tests surtout) : dette hors périmètre.
