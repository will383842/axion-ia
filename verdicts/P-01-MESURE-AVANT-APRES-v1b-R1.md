VERDICT A CORRIGER sha=3badbff3 (R1) : outils/mesures-facecam/avant-apres.mjs:664, le nombre d'images « après » est encore estimé en durée × 25 alors que la doc (docs/facecam/MESURE-PRISE-PARFAITE.md:154) promet « null avec une alerte, jamais estimé en durée × 25 » ; mettre imagesApres à null avec l'alerte, et corriger les deux tests de tests/facecam/mesure-avant-apres.test.ts qui figent l'estimation (imagesApres = 600).

Tête vérifiée : 3badbff3178a09063ca7212ed1e04caea7853169 (pas de « TÊTE CHANGÉE »). Aucune fiche fournie : diff jugé seul.

## Périmètre du diff (origin/master...3badbff3)

- 3 fichiers : `docs/facecam/MESURE-PRISE-PARFAITE.md` (+12), `outils/mesures-facecam/avant-apres.mjs` (+33/−11), `tests/facecam/mesure-avant-apres.test.ts` (+232).
- Petit et cohérent avec le nom de la branche. Rien dans `.github/**`, `deploiement/**`, `outils/gardes/**`, `scripts/echecs-connus.json`, aucun secret.

## Ce qui a été lancé

- `npx vitest run tests/facecam/mesure-avant-apres.test.ts` : 28/28 verts.
- `npx tsc --noEmit -p .` (avec `--max-old-space-size=6144`, sinon manque de mémoire) : 188 lignes d'erreurs sur la branche contre 193 sur master. Aucune erreur nouvelle. Les deux erreurs TS2345 du fichier de test présentes sur master sont corrigées (`as NodeJS.ProcessEnv`). Le reste est hérité (`remotion` absent, etc.).
- Installation : `pnpm install --frozen-lockfile --store-dir $TMPDIR/pnpm-store --ignore-scripts`, parce que le magasin pnpm par défaut est en lecture seule.

## Défaut bloquant : l'estimation que la doc dit supprimée est toujours dans le code

`avant-apres.mjs:663-665` :

```js
// Aucune route ne rend le nombre d'images « après » : déduit de la durée rendue (25 i/s), sinon laissé inconnu.
const imagesApres = dureeApres !== null ? Math.round(dureeApres * FPS_REFERENCE) : null;
```

- La doc ajoutée dit le contraire : « Le nombre d'images « après » n'est rendu par aucune route appelée : il reste `null` avec une alerte, jamais estimé en `durée × 25` ». Le message de commit 44a1b819 annonce aussi « plus de valeur inventée en mode réel ».
- **Fausse alerte prouvée à l'exécution.** Prise iPhone à 30 i/s, parfaite : `mesurerAvant` rend 24 s et 720 images (nb_frames réel lu par ffprobe), et `/son` rend `dureeSec: 24`. Résultat obtenu : `{"imagesAvant":720,"imagesApres":600,"img":{"ecart":-120,"conforme":false},"alertes":["Le nombre d'images change après la retouche."]}`. Via `principal`, cette prise rendrait le code 3. Toute prise qui n'est pas à 25 i/s (30, 60, 24) est donc signalée à tort.
- Quand la durée est rendue, la comparaison d'images ne vérifie rien de plus que la comparaison de durée : elle est tautologique.
- Les tests figent ce comportement au lieu de prouver la promesse de la doc. `mesurerAvantFactice` est à 25 i/s (24 s, 600 images), ce qui masque le défaut. « durée rendue : la durée et les images « après » viennent de la route /son » et « code de sortie 0 quand tout est mesuré et conforme » attendent `imagesApres = 600`.
- **Mutation M1.** Appliquer la doc (`const imagesApres = null;`) fait échouer 2 tests. C'est la preuve que les tests verrouillent l'inverse de ce que la doc promet.

À faire :

1. `imagesApres = null`, avec l'alerte « Nombre d'images « après » non mesuré » systématique en réel (tant qu'aucune route ne rend le compte).
2. Décider du code de sortie quand cette alerte est la seule : aujourd'hui, toute alerte donne 3, donc toute mesure réelle rendrait 3. La doc des codes de sortie doit le dire, ou l'alerte « non mesuré » doit être distinguée d'une non-conformité.
3. Remplacer les deux tests qui attendent 600. Ajouter un test nommé avec une prise « avant » à 30 i/s qui prouve qu'aucune alerte « Le nombre d'images change » n'est inventée.

## Mutations (vitest sur le fichier de test, 28 tests)

| Mutation                                            | Effet attendu    | Résultat                                     |
| --------------------------------------------------- | ---------------- | -------------------------------------------- |
| M1 `imagesApres = null` (conforme à la doc)         | doit rester vert | **2 échecs** : les tests contredisent la doc |
| M2 remettre `?? avant.dureeSec`                     | doit casser      | 1 échec ✔                                    |
| M3 retirer `return 3` sur alerte                    | doit casser      | 1 échec ✔                                    |
| M4 `new Set()` au lieu de `new Set(["rapport"])`    | doit casser      | 1 échec ✔                                    |
| M5 retirer l'alerte « Durée « après » non mesurée » | doit casser      | 1 échec ✔                                    |
| M6 ignorer `options.mesurerAvant`                   | doit casser      | 2 échecs ✔                                   |

## Points secondaires (non bloquants seuls)

- Test « retourne un code non nul quand le rapport porte une alerte » : le nom dit « non nul » mais le test attend `3`. Il passe par le vrai client vers `http://studio-aligneur:4200` et par le vrai ffprobe sur un fichier factice, donc il dépend de l'échec réseau/DNS de la machine. Mieux vaut injecter `dependances.client` et nommer la promesse (« code 3 quand une alerte »).
- Le renommage `rapport` → `rapport-2` et son avertissement `console.warn` sont couverts côté fichier (M4), mais l'avertissement n'est vérifié par aucun test.
- Les promesses vérifiées par un test nommé : repli de durée supprimé (M2, M5), code 3 (M3), code 4, codes 5 (URL absente ou invalide, vidéo introuvable), nom `rapport` réservé (M4), seuils d'alerte durée / images / ΔE00 / bruit, crête −1 dBTP incluse.
