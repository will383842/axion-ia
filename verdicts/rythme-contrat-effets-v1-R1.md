VERDICT OK sha=2d892e18 (R1) — 3 fichiers (+533, 0 suppression : correspondances.ts, effets/contrat.ts, contrat-effets.test.ts), vitest contrat-effets 40/40 et dossier rythme-video vert, tsc : aucune erreur neuve (175 sur la branche contre 180 sur master, toutes hors rythme-video), aucune mutation lancée

Tête vérifiée : 2d892e185efe49d7af42592ef478e49963677944 (un seul commit au-dessus de origin/master).

## Périmètre

- Aucun fichier sous .github/**, deploiement/**, outils/gardes/**, ni scripts/echecs-connus.json ; aucun secret.
- Deux fichiers nouveaux, purs : `src/briques/rythme-video/correspondances.ts` et `src/briques/rythme-video/effets/contrat.ts` (types seulement). Cohérent avec le nom de la branche. Aucun fichier existant modifié.

## Exactitude

- `niveauDepuisDosage` : table aucun/sobre/equilibre/dynamique → aucun/sobre/standard/dynamique ; `Object.hasOwn` écarte `toString`, `__proto__`, etc. ; repli sur le défaut explicite valide, sinon `NIVEAU_PAR_DEFAUT` (= « standard », vérifié dans constantes.ts). Totale.
- `versRythmeRealisation` : standard→equilibre, aucun/inconnu→sobre. `versNiveauIntensite` : dynamique→tres-dynamique, standard→equilibre, aucun/inconnu→sobre. Totales.
- Les types importés existent (`Rythme`, `DosageMotion`, `NiveauIntensite`, `NiveauRythme`).

## Promesses ↔ tests

- Table 4 crans × 3 échelles : 12 tests nommés « cran → échelle = valeur ».
- Valeur inconnue / undefined / null : describe « valeur inconnue » et « undefined ».
- Totalité : describe « fonctions totales : jamais d'exception » (16 valeurs hostiles, dont Symbol, NaN, {}).
- Défaut invalide, table prioritaire, clés héritées d'Object.prototype : tests nommés.
- Contrat : unions et formes exactes (`expectTypeOf`), 9:16 et 16:9, durées courte et longue, bornes.

## REMARQUES NON BLOQUANTES :

- Aucune fiche fournie : je n'ai pas pu confirmer que les tests de master que la fiche dit « figer » sont élargis comme écrit. Le diff ne modifie aucun test existant ; à vérifier contre la fiche dans le suivi.
- Le paramètre `generateur` de `niveauDepuisDosage` est volontairement inerte (documenté, testé) : un test de non-régression sur le profil générateur de `constantes.ts` serait utile si la fiche change.
- Les tests de forme du contrat (`expectTypeOf`) ne sont vérifiés que par `tsc` : vitest seul ne les fait pas échouer (pas de `typecheck` activé).
- Les tests « 1080×1920 / 1920×1080 » portent sur des descripteurs construits dans le test lui-même (tautologiques) ; ils ne prouvent que la forme du contrat, pas un comportement.
- `tsc` exige `--max-old-space-size` élevé (OOM par défaut) : non lié à ce diff.
