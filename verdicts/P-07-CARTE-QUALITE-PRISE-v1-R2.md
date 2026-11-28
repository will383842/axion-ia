VERDICT A CORRIGER sha=6e5adaec (R2) : src/briques/qualite-prise/evaluer.ts:69,72,80,81,84,139,145 — 8 mutations sur 14 survivent ; ajouter dans tests/briques/qualite-prise/evaluer.test.ts les valeurs EXACTES des bornes (couleur 3 et 4 ; sonie -20, -16, -13, -11) et un test par phrase de résumé (« aucune mesure », « à peaufiner », « bonne qualité »)

## Relecteur R2 (indépendant) — branche `video/P-07-CARTE-QUALITE-PRISE-v1`

Tête vérifiée : `6e5adaec677d82dacf35ae818a00a2e1ee3208bd` (pas de changement de tête).

### Diff

`git diff --stat origin/master...origin/video/P-07-CARTE-QUALITE-PRISE-v1` : 5 fichiers, +471, rien de supprimé.

- `src/briques/qualite-prise/{evaluer,index,seuils,types}.ts` (nouveaux)
- `tests/briques/qualite-prise/evaluer.test.ts` (nouveau)

Taille et périmètre cohérents avec le nom de la branche (brique pure « carte qualité de la prise »).
Aucun fichier dans `.github/**`, `deploiement/**`, `outils/gardes/**`, ni `scripts/echecs-connus.json` ; aucun secret.

### Vérifications lancées

- `npx vitest run tests/briques/qualite-prise/evaluer.test.ts` : 14/14 passent.
- `npx tsc --noEmit -p .` (avec `NODE_OPTIONS=--max-old-space-size=6144`, sinon tsc plante par manque de mémoire) :
  155 erreurs sur la branche, 155 sur `origin/master`, listes **identiques** (`remotion` introuvable dans
  `docs/formats/.../prototypes`, déjà présentes). **Aucune erreur neuve.**
- Dépendances installées par `pnpm install --frozen-lockfile` avec un magasin séparé dans /tmp, car le magasin
  partagé est en lecture seule.

### Mutations (une à la fois, code remis après chaque essai, `git status` propre à la fin)

| #   | Mutation (`evaluer.ts`)                                                    | Résultat            |
| --- | -------------------------------------------------------------------------- | ------------------- |
| M1  | l.69 `valeur >= ECART_COULEUR_A_AMELIORER` → `>`                           | **SURVIT** ❌       |
| M2  | l.72 `valeur >= ECART_COULEUR_MOYEN` → `>`                                 | **SURVIT** ❌       |
| M3  | l.80 `valeur >= SONIE_BONNE_MIN` → `>`                                     | **SURVIT** ❌       |
| M4  | l.80 `valeur <= SONIE_BONNE_MAX` → `<`                                     | **SURVIT** ❌       |
| M5  | l.81 `valeur >= SONIE_MOYENNE_MIN` → `>`                                   | **SURVIT** ❌       |
| M6  | l.84 `valeur <= SONIE_MOYENNE_MAX` → `<`                                   | **SURVIT** ❌       |
| M7  | l.145 `aPeaufiner > 0` → `aPeaufiner > 99` (branche « à peaufiner » morte) | **SURVIT** ❌       |
| M8  | l.139 `mesures === 0` → `mesures < 0` (phrase « aucune mesure » morte)     | **SURVIT** ❌       |
| M9  | HDR `valeur === true` neutralisé                                           | tuée (2 tests)      |
| M10 | `valeur < LUMINOSITE_MIN` → `<=`                                           | tuée                |
| M11 | cadrage : retrait de `+ MARGE_ERREUR_CALCUL`                               | tuée                |
| M12 | `valeur > CRETE_MAX_DBTP` → `>=`                                           | tuée                |
| M13 | `nombreFini` sans `Number.isFinite`                                        | tuée                |
| M14 | texte du conseil « sonie un peu faible » remplacé par « x »                | **SURVIT** (mineur) |

### Ce qu'il faut corriger (tests seulement, le code paraît juste)

1. **Bornes exactes de couleur de peau** (`evaluer.ts:69,72`) : `seuils.ts` annonce « moyen à partir de 3 »,
   « à améliorer à partir de 4 », mais le test ne passe que 2,9 / 3,1 / 3,9 / 4,1. Ajouter
   `ecartCouleurPeau: 3` → `moyen` et `ecartCouleurPeau: 4` → `a-ameliorer`.
2. **Bornes exactes de sonie** (`evaluer.ts:80,81,84`) : `seuils.ts` dit « bornes incluses », le test ne passe que
   ±0,1. Ajouter `-16` → `bon`, `-13` → `bon`, `-20` → `moyen`, `-11` → `moyen`. Le nom du test
   (« place la sonie entre -16 et -13 LUFS… ») promet des bornes qui ne sont pas vérifiées.
3. **Résumé** (`evaluer.ts:139,145` et la phrase finale) : seule la phrase « reste utilisable » (cas
   `a-ameliorer`) est vérifiée. Ajouter un test par phrase : entrée vide → « Aucune mesure disponible… » ;
   seulement des `moyen` (ex. `ecartCouleurPeau: 3.5`) → « … à peaufiner… » ; tout bon → « bonne qualité ».
   Vérifier aussi l'accord (« 1 point » / « 2 points »).
4. **Entrée nulle ou d'un autre type** (`evaluer.test.ts:183`) : le test ne vérifie que l'absence d'exception.
   Vérifier aussi que le résultat contient neuf critères `non-mesure` (promesse de la doc de `evaluerQualitePrise`).
5. Mineur : le conseil « sonie moyen » (trop faible / un peu fort) n'est vérifié par aucun texte ; ajouter un
   `toBeTypeOf("string")` ou un `toMatch` sur ces deux conseils.

Remarque sans blocage : le `catch` de `evaluerQualitePrise` (`evaluer.ts:171`) n'est atteignable que par un
accesseur qui lève (ex. un `Proxy`) ; aucun test ne le couvre. Un test avec un objet dont un getter lève
prouverait la promesse « ne lève jamais ».
