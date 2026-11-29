VERDICT OK sha=0d6fb06c (R1) — 5 fichiers (+280/−2), 11 tests verts (choix-lut, luts-habillage), tsc identique à master (139 lignes d'erreurs préexistantes, aucune neuve), 2 mutations tuées (=== true, garde « déjà présent »), aucun fichier interdit touché
REMARQUES NON BLOQUANTES :

Tête vérifiée : 0d6fb06cf58cd248be0d749a6e78d5c2164b0b57 (pas de « TÊTE CHANGÉE »).

## Périmètre

`git diff --stat origin/master...` : page bibliotheque/[type], `choix-lut.ts` (nouveau, pur), `luts-habillage.ts` (nouveau service), 2 fichiers de tests. Rien dans `.github/**`, `deploiement/**`, `outils/gardes/**`, `scripts/echecs-connus.json`, aucun secret. Cohérent avec C6-H9-LUT-v1 ; ajout pur (`LUTS_AXION`, migration inchangés). Les 3 `.cube` référencés existent dans `public/luts/`.

## Vérifications

- `npx vitest run` sur les 2 fichiers de tests : 11/11 verts.
- `tsc --noEmit` : liste d'erreurs par fichier identique entre origin/master et la branche ; aucun des 3 fichiers de src touchés n'y figure.
- Mutations : `=== true` → vrai/faux (2 tests échouent) ; retrait de `if (await d.elements.obtenir(...)) continue` (2 tests échouent). Survivante : `validees.length > 1` → `true` dans `choisirLut` (mutant équivalent : le repli sur `validees` donne le même résultat).
- Comportements ↔ tests : réglage éteint par défaut / seul `true` allume / lecture en échec = éteint ; aucune écriture éteint ; 3 LUT inscrites avec `formatsParDefaut: []` ; rejouable sans effet ; élément/fichier existant jamais écrasé ; `choisirLut` null si vide, déterministe, écarte la dernière, une seule LUT revient, pas de `@/` ni `Math.random`.
- Installation : `pnpm install --frozen-lockfile` a dû utiliser un `--store-dir` temporaire (magasin par défaut en lecture seule) ; sans effet sur le résultat.
- Aucune fiche fournie : « tests de master à élargir » non évaluable ; le diff n'en modifie aucun, il n'ajoute que de nouveaux fichiers de test.

## REMARQUES NON BLOQUANTES (PR de suivi)

1. Aucun test sur la page `bibliotheque/[type]/page.tsx` : bouton absent quand éteint / présent quand allumé, et server action (`exigerSession` + `revalidatePath`) non couverts.
2. `idImage` est dupliquée de `luts-axion.ts`, `PROPRIETE` et `taille: 7_414_981` copiés : risque de dérive ; un test d'égalité avec `elementsLutsAxion` ou l'export de `idImage` l'éviterait. La taille n'est pas vérifiée pour les 3 nouveaux `.cube`.
3. Les images d'aperçu (`avantFichierId`/`apresFichierId`) ne sont pas inscrites par ce service : elles dépendent de `fichiersLutsAxion` déjà posé ; non testé.
4. Le test de `choisirLut` n'asserte pas que tous les choix possibles sont atteints (distribution).
