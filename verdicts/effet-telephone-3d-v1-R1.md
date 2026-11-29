VERDICT OK sha=cff3bdea (R1) — 4 fichiers (+978, tous nouveaux : telephone-3d.ts, TelephoneTroisD.tsx, CadreVerticalSombre.tsx, telephone-3d.test.ts), vitest 43/43 verts, tsc sans erreur neuve sur les fichiers touchés, aucune mutation lancée

Tête vérifiée : cff3bdead3d14cd3a4a86a00c550137f95cb27d6 (conforme, pas de « TÊTE CHANGÉE »).

## Périmètre

- `git diff --stat origin/master...` : 4 fichiers ajoutés, 0 modifié, 0 supprimé. Rien dans `.github/**`, `deploiement/**`, `outils/gardes/**`, `scripts/echecs-connus.json`, aucun secret.
- Cohérent avec la branche : pièce pure `telephone-3d.ts` (interrupteur `TELEPHONE_3D_ACTIF = false`), deux compositions NON BRANCHÉES, un fichier de tests.
- Aucun test existant de master n'est modifié par le diff : « figer / élargir » ne s'applique qu'au nouveau fichier (fiche non fournie, non jugeable davantage).

## Exécution

- `pnpm install --frozen-lockfile --ignore-scripts` (magasin redirigé vers un dossier temporaire, le magasin par défaut étant en lecture seule).
- `npx vitest run tests/briques/motion/telephone-3d.test.ts` : 43 passés / 43.
- `tsc --noEmit -p .` (avec `--max-old-space-size=6000`, OOM sinon) : des erreurs existent dans des tests non touchés (`tests/zernio/*`) ; aucune ne cite `telephone-3d`, `TelephoneTroisD` ni `CadreVerticalSombre`.

## Promesses du code et tests nommés

- Interrupteur éteint, plafonds 20° / 35° / 6 % / 1 à 3 : « interrupteur et bornes de la fiche ».
- Durée 1,2 s, angles exactement à 0° à la fin, état stable ensuite : « avant le début et fin de l'effet ».
- n hors bornes, mode inconnu, options invalides → `null` : « n hors bornes ».
- Angles bornés, pics ±35°, amplitudes par rang : « angles bornés ».
- Suite (le suivant chasse le précédent, y compris le 2e avec n = 3) : « suite ».
- Pile (6 % sur les deux axes, tous visibles) : « pile ».
- Zone sûre 9:16 / 16:9, durées courte et longue : « zone sûre en 9:16 et 16:9 ».
- Déterminisme, `t` / `debut` non finis : « déterminisme ».
- Vidéo muette, perspective CSS, ratio du cadre, fond `PALETTE.noir` : « compositions rendues » et « gardes statiques ».

## REMARQUES NON BLOQUANTES :

- Mode « incline » : `rotateZ` plafonné à 3°, « bascule » : `rotateY` à 8° — les plafonds de 20°/35° sont donc très larges devant les valeurs réelles ; un test fixant ces amplitudes exactes en `bascule` pour n = 1 et 3 serait un plus (pic ±35° n'est vérifié que pour n = 2).
- Mode « suite » : le dernier téléphone reste en place (`pousse = 0`), ce comportement n'est pas figé par un test dédié sur n = 1.
- La fiche n'étant pas fournie, la conformité des chiffres (0,94 d'échelle, 0,36 s d'écart, 3°/4°/2° de rotateZ) à la fiche n'a pas pu être vérifiée.
- Aucune mutation lancée (vérification par lecture et exécution seulement).
