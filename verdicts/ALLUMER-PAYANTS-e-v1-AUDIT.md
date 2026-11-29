VERDICT A CORRIGER sha=29725bf0 (AUDIT) : tests/tableau/allumer-payants-e-v1.test.ts:20 et :25, 2 erreurs tsc NEUVES (TS2345, doubles mal typés : utiliser `(async () => false) as never` et caster le `vi.fn(absent)`) ; tests/usine/inventaire/divers.test.ts et facecam-animee.test.ts, hors périmètre et EN CONFLIT avec origin/master (ff930202, #1888, a déjà fait ce recensement) : rebaser sur master et retirer ces deux fichiers du diff.

# Audit ALLUMER-PAYANTS-e-v1 (argent, sécurité, données)

- Dépôt audité : `will383842/studio-axion-ia-public`, branche `video/ALLUMER-PAYANTS-e-v1`.
- Tête constatée : `29725bf05119cb042c2947fa04cff52ede456db9` → conforme (pas de « TÊTE CHANGÉE »).
- Base de fusion : `9682844e` ; `origin/master` est à `ff930202` (P-12A-INTERRUPTEUR-RETOUCHE-v1, #1888).
- Aucune fiche fournie (dépôt des plans privé) : diff jugé seul.
- Code du Studio non modifié (les mutations ont été faites dans un clone jetable, puis annulées : `git status` propre).

## Diff (9 fichiers, +132 / −41)

| Fichier                                                       | Rôle                                                                                       | Jugement                                                   |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ---------------------------------------------------------- |
| `src/services/tableau-remarques.ts`                           | `tableau.preteAvecRemarques` : défaut `true`, `!== false` ; panne de lecture → `false`     | ✅ cohérent avec le nom de la branche                      |
| `src/services/prete-avec-remarques-iv.ts`                     | `imageVideo.preteAvecRemarques` : défaut `true`, `!== false`, `.catch(() => false)`        | ✅                                                         |
| `tests/tableau/allumer-payants-e-v1.test.ts` (neuf)           | promesses : absent = allumé, `false` écrit = éteint, autre valeur = allumé, panne = éteint | ✅ noms qui disent la promesse ; ❌ 2 erreurs de types     |
| `tests/tableau/prete-avec-remarques-reglage-v20j.test.ts`     | réécrit pour le nouveau défaut                                                             | ✅ (garde « un seul lecteur » conservée, motif mis à jour) |
| `tests/image-video/prete-avec-remarques-reglage-v21q.test.ts` | réécrit pour le nouveau défaut, chemin moteur `avancer`                                    | ✅                                                         |
| `tests/usine/inventaire/formats.test.ts`, `tableau.test.ts`   | deux clés passées `eteint` → `allume`, motifs mis à jour                                   | ✅                                                         |
| `tests/usine/inventaire/divers.test.ts`                       | recense `epingles.articlesAuto` (allumé) + 3 exclusions                                    | ❌ hors périmètre, conflit avec master                     |
| `tests/usine/inventaire/facecam-animee.test.ts`               | recense `facecamAnimee.ameliorerPrise`                                                     | ❌ hors périmètre, conflit avec master                     |

Rien sous `.github/**`, `deploiement/**`, `outils/gardes/**`, `scripts/echecs-connus.json`. Aucun secret, aucune donnée de personne, aucune suppression de données.

## Tests lancés

- `npx vitest run tests/tableau/allumer-payants-e-v1.test.ts tests/image-video/prete-avec-remarques-reglage-v21q.test.ts tests/tableau/prete-avec-remarques-reglage-v20j.test.ts tests/usine/interrupteurs-inventaire.test.ts` → **4 fichiers, 44 tests, tous verts**.
- Sur la base `9682844e` (sans la branche), `interrupteurs-inventaire.test.ts` est **rouge** (2 échecs : `epingles.articlesAuto` et `facecamAnimee.ameliorerPrise` non recensés). Sur `origin/master` il est **vert** (24/24) : #1888 a corrigé ce même rouge. Les deux fichiers d'inventaire de la branche réparent donc un rouge préexistant déjà réparé sur master.
- `git merge-tree --write-tree origin/master HEAD` → **CONFLICT (content)** dans `tests/usine/inventaire/divers.test.ts` et `tests/usine/inventaire/facecam-animee.test.ts` (la branche classe `epingles.articlesAuto.compteur` en `memoire`, master en `valeur` ; motifs différents pour `ameliorerPrise`). Branche non fusionnable telle quelle.

## tsc

`NODE_OPTIONS=--max-old-space-size=12000 npx tsc --noEmit -p .` (le tas par défaut de 4 Go casse en OOM, base comme branche).

- Base `9682844e` : 162 erreurs (préexistantes : `remotion` absent, `RouteContext`/`LayoutProps` non générés, etc.).
- Branche `29725bf0` : 164 erreurs. Comparaison triée : les seules différences hors réordonnancement d'unions sont **2 erreurs NEUVES** :
  - `tests/tableau/allumer-payants-e-v1.test.ts(20,43)` TS2345 : `Mock<(<T>(_id, defaut: T) => Promise<T>)>` non assignable au lecteur générique attendu par `preteAvecRemarquesActive`.
  - `tests/tableau/allumer-payants-e-v1.test.ts(25,43)` TS2345 : `() => Promise<boolean>` non assignable à `<T>(id, defaut: T) => Promise<T>`.
  - Correctif : `preteAvecRemarquesActive(lire as never)` (l. 20) et `preteAvecRemarquesActive((async () => false) as never)` (l. 25), comme le fait déjà la l. 30 du même fichier et le test v20j.

## Argent : plafond écrit et refus AVANT l'appel ?

- **Image vers vidéo** (`src/moteurs/montage-image-video/fabrication.ts:1903`) : l'option ne fait que reclasser APRÈS `porteUniqueIV`, dont l'appel porte `budget: caisse.controles()`. Aucune dépense nouvelle : seul change le sort d'une vidéo déjà payée. ✅
- **Tableau** (`src/moteurs/montage-tableau/controles.ts:608`, `fabriquer.ts:890`) : avant la voix, un échec de **variété** devient une remarque au lieu de bloquer l'étape `script`. Allumé par défaut, la fabrication **va donc plus souvent jusqu'à la voix payée et au rendu** (dépense nouvelle par rapport à « éteint »). Ce chemin reste borné : la voix maître est « budget vérifié et réservé juste avant » (`fabriquer.ts`, étape 3), donc plafond écrit et refus avant l'appel, inchangés par la branche. ✅ à noter : le commentaire « même dépense » n'est vrai que pour l'image vers vidéo.
- Panne de lecture du réglage → éteint (défaut sûr) sur les deux clés, y compris dans le moteur (`montage-image-video/index.ts:463`, `.catch(() => false)`). ✅

## Mutations (3, toutes doivent rougir, toutes ont rougi)

| #   | Mutation                                                                                       | Résultat                                                                                 |
| --- | ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| M1  | `tableau-remarques.ts` : défaut transmis `true` → `false` (absent redevient éteint)            | 🔴 5 échecs (allumer-payants ×2, v20j (a) et (c), inventaire « défaut constaté »)        |
| M2  | `prete-avec-remarques-iv.ts` : `.catch(() => false)` → `.catch(() => true)` (panne = allumé)   | 🔴 4 échecs (v21q (a) et (c), allumer-payants « lecture qui lève », inventaire)          |
| M3  | `tableau-remarques.ts` : `!== false` → `=== true` (« true », 1, {}, null redeviennent éteints) | 🔴 5 échecs (allumer-payants « toute autre valeur », v20j (a), (a bis), (c), inventaire) |

## Ce qu'il faut faire

1. Corriger `tests/tableau/allumer-payants-e-v1.test.ts:20` et `:25` (casts `as never`) : 0 erreur tsc neuve.
2. Rebaser sur `origin/master` (`ff930202`) et **retirer** du diff `tests/usine/inventaire/divers.test.ts` et `tests/usine/inventaire/facecam-animee.test.ts` (master les a déjà ; garder la version de master).
3. Relancer les 4 fichiers de test ci-dessus et `tsc` ; le reste du diff peut rester tel quel.
