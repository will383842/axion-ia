VERDICT OK sha=8da4390e (R1) — 8 fichiers (+263/−30), refactor octet pour octet prouvé par littéraux ; vitest fichiers touchés 27/27 verts, 44 fichiers liés 434 verts (2 rouges préexistants identiques sur master) ; tsc aucune erreur neuve, studio-rendu 0 ; 18 mutations toutes tuées (dont les 2 survivantes du R1 a0baa233)

Relecteur R1 : exactitude, régressions, cas limites. Aucune fiche fournie (le dépôt des plans est privé) : j'ai jugé le diff seul.

## Tête

`origin/video/P-02-NIVEAU-SONORE-UNIQUE-v1` = `8da4390ecb1e16b0fa78295a786abcaeb1bd8842`. Tête conforme.
La base de fusion est `5f43dbf5d8`, et `origin/master` a avancé jusqu'à `70abc44c2f`. `git merge-tree origin/master HEAD` : la fusion est propre.

## Périmètre (`git diff --stat origin/master...`)

- `studio-rendu/src/operations/niveau-sonore.ts` (nouveau, 44 l.) : CIBLE_LUFS (-14), CRETE_DBTP (-1.5), PLAGE_LRA (11), MARGES_PIC_AAC_DB, PREFIXE_FILTRE_LOUDNORM, cibleLoudnorm, filtreLoudnormMesure/Final, MesureLoudnorm. Le module n'a aucune dépendance, donc aucun cycle (son/chaine → operations/niveau-sonore).
- `facecam-v4.ts` : les définitions sont retirées et réexportées sous les noms v4 (CIBLE_LUFS_V4, PIC_VRAI_MAX_V4, MARGES_PIC_AAC_DB, filtreLoudnorm*, type MesureLoudnorm). L'API publique est inchangée.
- `mixage.ts` : les valeurs par défaut de `reglagesMixage` lisent les constantes.
- `nettoyage-audio.ts` : FILTRE_PERMIS et `findIndex` utilisent le préfixe partagé. La regex produite est identique (le préfixe ne contient aucun métacaractère).
- `son/chaine.ts` : la passe de mesure de `preparerSon` lit la cible et la crête. LRA=20 reste littéral, et c'est voulu : un commentaire l'explique et un test le fige.
- 3 fichiers de test (1 nouveau, 2 élargis par ajout de cas, sans retrait).

Le diff est petit et cohérent avec le nom de la branche. Il ne touche ni `.github/**`, ni `deploiement/**`, ni `outils/gardes/**`, ni `scripts/echecs-connus.json`, et ne contient aucun secret.

## Tests lancés

- Fichiers touchés : `npx vitest run tests/rendu/niveau-sonore.test.ts tests/cas-concret/rendu/sans-voix-son.test.ts tests/tableau/raccords-2/recette-voix.test.ts` → 3 fichiers, **27/27 verts**.
- Les 44 fichiers de test qui importent un module touché (facecam-v4, mixage, nettoyage-audio, son/chaine, niveau-sonore) : **434 verts, 2 rouges, 56 sautés**. Les 2 rouges (`r45-relecture` « couleurs de la miniature », `briques/voix-maitre/mesure-v3` « EMPREINTE de prise ») **échouent à l'identique sur origin/master** (worktree séparé). Ils sont préexistants et étrangers au diff.
- `tests/facecam-animee/son-v4.test.ts` : 2 verts, 1 sauté. Le bloc ffmpeg réel est sauté parce que ffmpeg est absent du runner (il a fallu installer `studio-rendu/node_modules` pour remotion). Ce bloc mesure le vrai son ; il n'a pas tourné ici.
- `tsc --noEmit -p .` (`--max-old-space-size=12000`, sinon OOM des deux côtés) : 77 lignes de sortie sur la branche contre 82 sur origin/master. La sortie de la branche est un sous-ensemble strict de celle de master : les lignes en plus côté master viennent de commits de master postérieurs à la base (`tests/facecam/mesure-avant-apres`, `tests/pinterest/s2s3-…`). **Aucune erreur neuve**, et aucune ne porte sur un fichier touché. `studio-rendu` (`tsc -p studio-rendu`) : **0 erreur**.

## Chaque comportement a un test qui le nomme

| Promesse                                                                                          | Test                                                                                                 |
| ------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Valeurs -14 / -1,5 / 11                                                                           | `niveau sonore · constantes › cible -14 LUFS, crête -1,5 dBTP, plage de sonie 11 LU`                 |
| Marges AAC 1..5 dans l'ordre                                                                      | `› marges AAC figées : 1, 2, 3, 4 et 5 dB, dans cet ordre`                                           |
| Marge par défaut = première de la liste                                                           | `› sans marge explicite, la première marge de la liste s'applique`                                   |
| Passes 1 et 2 identiques à l'ancien code (7 marges, dont 0.14 et 0.333 pour l'arrondi toFixed(2)) | `› marge $marge dB : passe 1 (mesure) et passe 2 (gain), octet pour octet`                           |
| Réexports v4 inchangés                                                                            | `facecam-v4 · le site v4 garde exactement les mêmes passes`                                          |
| Cohérence avec l'aligneur Python (son.py)                                                         | `› son.py vise la même cible et la même crête que le module`                                         |
| Une seule source (aucun -14 / -14.0 / -1.5 / -1.50 en dur dans studio-rendu/src)                  | `› la cible sonore n'est écrite en dur nulle part ailleurs dans studio-rendu/src`                    |
| preparerSon garde `LRA=20` octet pour octet                                                       | `la passe de mesure de preparerSon garde exactement loudnorm=I=-14:TP=-1.5:LRA=20:print_format=json` |
| Liste blanche loudnorm fermée                                                                     | `un filtre loudnorm= porteur d'injection est refusé`                                                 |
| Défauts de mixage                                                                                 | test existant `tests/r5-operations.test.ts:35` (non modifié, vert)                                   |

## Mutations (une à la fois, sources restaurées, `git status` propre ensuite)

Toutes ont été **tuées** :

1. `CIBLE_LUFS = -16` → 14 rouges
2. `CRETE_DBTP = -2` → 14 rouges
3. `PLAGE_LRA = 12` → 11 rouges
4. `toFixed(2)` → `toFixed(1)` → 3 rouges (survivante au R1 a0baa233, **corrigée**)
5. marges `[2,3,4,5]` → 4 rouges
6. `print_format=json` → `summary` → 10 rouges
7. `aresample=48000` retiré de la passe 2 → 10 rouges
8. préfixe `"loudnorm="` → `"loudnorm"` → 10 rouges
9. chaine.ts `LRA=20` → `LRA=11` → 1 rouge
10. chaine.ts `TP=${CRETE_DBTP}` → `TP=-2` → 1 rouge
11. chaine.ts `TP=${CRETE_DBTP}` → littéral `-1.5` → garde « une seule source » rouge
12. mixage.ts défaut `-15` → r5-operations rouge
13. mixage.ts défaut littéral `-14` → garde « une seule source » rouge
14. nettoyage-audio regex élargie à `;$()` → test d'injection rouge
15. nettoyage-audio `startsWith("zzz")` (porte de bruit mal placée) → 1 rouge
16. facecam-v4 `PIC_VRAI_MAX_V4` aliasé sur CIBLE_LUFS → 1 rouge
17. `const X = -14.0` ajouté dans facecam-v4.ts → garde rouge (survivante au R1 a0baa233, **corrigée**)
18. `const Y = -1.50` ajouté dans facecam-v4.ts → garde rouge
19. (bonus) son.py `CIBLE_LUFS = -16.0` → test de cohérence Python rouge

## Remarques non bloquantes

- `studio-rendu/src/controle-ffmpeg.ts:289` transmet encore `lufs: -14, creteVraieMaxDbtp: -1.5` en dur. Le test l'exempte nommément, avec une justification (le harnais de diagnostic transmet la cible, il ne la définit pas). C'est une dette assumée et tracée dans le test. À reprendre dans une fiche ultérieure (importer CIBLE_LUFS / CRETE_DBTP).
- La garde « une seule source » ne couvre que `studio-rendu/src`. `studio-rendu/compositions` et `src/` (Next) ne sont pas balayés : c'est hors du périmètre annoncé par le diff.
- Le vrai test sonore (ffmpeg, -27 → -14 LUFS après AAC) n'a pas tourné faute de ffmpeg sur le runner. L'équivalence octet pour octet des chaînes de filtre rend une régression audio improbable, mais elle n'est pas mesurée ici.
