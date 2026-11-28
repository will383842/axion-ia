VERDICT A CORRIGER sha=8da4390e (R2) : tests/tableau/raccords-2/recette-voix.test.ts:96 — la mutation « ancre ^ retirée » de studio-rendu/src/operations/nettoyage-audio.ts:88 (FILTRE_PERMIS réécrit en new RegExp par la branche) laisse passer `amovie=/etc/passwd:atempo=1` sans faire rougir aucun test ; ajouter à la liste d'injections des formes à préfixe (`amovie=/etc/passwd:atempo=1`, `amovie=x:loudnorm=I=-14`, `xloudnorm=I=-14`) qui doivent lever /non permis/.

## Relecteur R2 (indépendant) — studio-axion-ia-public, branche video/P-02-NIVEAU-SONORE-UNIQUE-v1

Tête vérifiée : `8da4390ecb1e16b0fa78295a786abcaeb1bd8842` (tête inchangée). Aucune fiche fournie : diff jugé seul. Code du Studio non modifié.

### Diff (8 fichiers, +263 / −30)

- `studio-rendu/src/operations/niveau-sonore.ts` (nouveau) : `CIBLE_LUFS=-14`, `CRETE_DBTP=-1.5`, `PLAGE_LRA=11`, `MARGES_PIC_AAC_DB`, `PREFIXE_FILTRE_LOUDNORM`, `cibleLoudnorm`, `filtreLoudnormMesure`, `filtreLoudnormFinal`.
- `facecam-v4.ts` : ré-exporte sous les anciens noms (`CIBLE_LUFS_V4`, `PIC_VRAI_MAX_V4`…), API publique inchangée.
- `mixage.ts`, `son/chaine.ts`, `nettoyage-audio.ts` : lisent les constantes du module (le `LRA=20` de `preparerSon` reste écrit en dur, à juste titre).
- Tests : `tests/rendu/niveau-sonore.test.ts` (nouveau), + 1 cas dans `sans-voix-son.test.ts`, + 1 cas dans `recette-voix.test.ts`.
- Petit et cohérent avec le nom de la branche. Aucun chemin interdit touché (`.github/**`, `deploiement/**`, `outils/gardes/**`, `scripts/echecs-connus.json`), aucun secret.

### Tests lancés

- Fichiers touchés : `npx vitest run tests/rendu/niveau-sonore.test.ts tests/cas-concret/rendu/sans-voix-son.test.ts tests/tableau/raccords-2/recette-voix.test.ts` → **27/27 verts**.
- Suite élargie (76 fichiers qui importent facecam-v4 / mixage / nettoyage-audio / son/chaine / preparerSon…) : 816 verts, 6 rouges, 57 sautés. **Les 6 rouges sont identiques sur `origin/master`** (r0-connexions ×3, r45-relecture, lot-e/compresseur-fins, voix-maitre/mesure-v3) : dette préexistante, rien de neuf.
- `npx tsc --noEmit -p .` (racine, avec `--max-old-space-size=7000`, sinon manque de mémoire) : 43 erreurs sur la branche contre 46 sur `origin/master` ; les 43 existent toutes sur master (la branche part d'un master plus ancien) → **aucune erreur neuve**. `studio-rendu` : `tsc --noEmit` → 0 erreur.
- Environnement : `pnpm install --frozen-lockfile` à la racine (magasin pnpm déplacé dans $TMPDIR, celui par défaut est en lecture seule) + `npm ci` dans `studio-rendu/` (sinon `remotion` est introuvable pour son-v4.test.ts).

### Mutations (toutes remises ensuite, rien poussé côté Studio)

| #   | Mutation                                                           | Résultat                                                                   |
| --- | ------------------------------------------------------------------ | -------------------------------------------------------------------------- |
| 1   | `niveau-sonore.ts` `CRETE_DBTP` -1.5 → -1                          | 🔴 14 tests rouges — tuée                                                  |
| 2   | `cibleLoudnorm` `toFixed(2)` → `toFixed(1)`                        | 🔴 3 rouges (marges 0.25 / 0.14 / 0.333) — tuée                            |
| 3   | `nettoyage-audio.ts:88` ancre `^` retirée de `FILTRE_PERMIS`       | 🟢 **0 rouge — SURVIT**                                                    |
| 4   | `nettoyage-audio.ts:88` ancre `$` retirée                          | 🔴 1 rouge (« un filtre loudnorm= porteur d'injection est refusé ») — tuée |
| 5   | `son/chaine.ts` `LRA=20` → `LRA=11`                                | 🔴 1 rouge (sans-voix-son) — tuée                                          |
| 6   | `mixage.ts` défaut `lufs` CIBLE_LUFS → -13                         | 🔴 1 rouge (r5-operations) — tuée                                          |
| 7   | `nettoyage-audio.ts` `findIndex(PREFIXE_FILTRE_LOUDNORM)` → `"zz"` | 🔴 2 rouges (recette-voix, souffle-voix) — tuée                            |
| 8   | `filtreLoudnormFinal` sans `,aresample=48000`                      | 🔴 10 rouges — tuée                                                        |

### Le trou (mutation 3), prouvé

Sonde jetable (supprimée après) sur `argumentsRecette`, avec `filtres` =

| entrée                        | code de la branche | mutant sans `^` |
| ----------------------------- | ------------------ | --------------- |
| `amovie=/etc/passwd:atempo=1` | refusé             | **accepté**     |
| `amovie=x:loudnorm=I=-14`     | refusé             | **accepté**     |
| `xloudnorm=I=-14`             | refusé             | **accepté**     |

Le code de la branche est **correct** (l'ancre est bien là). Mais la branche réécrit justement cette ligne de liste blanche (littéral → `new RegExp` avec interpolation), et le test ajouté pour la garder (« un filtre loudnorm= porteur d'injection est refusé ») ne contrôle que des injections en **suffixe** (`;rm`, `,amovie=x`, `$(x)`). Une régression qui ferait sauter le `^` (faute classique quand on édite un gabarit de `RegExp`) ouvrirait l'injection d'un filtre FFmpeg arbitraire (`amovie=` lit un fichier du disque) sans aucun rouge.

**À faire** : dans `tests/tableau/raccords-2/recette-voix.test.ts:96`, ajouter à la liste au moins `"amovie=/etc/passwd:atempo=1"`, `"amovie=x:loudnorm=I=-14"` et `"xloudnorm=I=-14"` (chacun doit lever `/non permis/`). Vérifier ensuite que la mutation 3 fait rougir le test.

### Remarques (non bloquantes)

- `son/chaine.ts` importe désormais depuis `../operations/niveau-sonore.js` (couche son → couche opérations). Le module n'a aucune dépendance, donc pas de cycle, mais `son/` ou un dossier commun serait plus naturel.
- Le test « une seule source » exempte `controle-ffmpeg.ts`, qui garde -14 / -1.5 en dur : dette annoncée dans le commentaire du test, à reprendre dans une fiche suivante.
- Chaque comportement ajouté a un test dont le nom dit la promesse (constantes, deux passes octet pour octet, ré-export v4, cohérence avec `son.py`, unicité de la source, LRA=20 de `preparerSon`, injection loudnorm), sauf le trou ci-dessus.
