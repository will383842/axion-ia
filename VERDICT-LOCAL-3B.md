# Verdict LOCAL-3B

Branche de travail : `claude/local-affichage` (commit de corrections poussé, sans push forcé ni rebase).

## Fait
1. **Code brut** : `lireFicheDepartementAffichee` normalise avec `codeDepartementNormal` avant `codeValide`. La fonction est définie dans `departements-limitrophes.ts` (zone-departement.ts ne fait que l'importer) : import depuis là. Tests : « 1 », « 2a », « " 38" » trouvent la fiche ; « 99 », « ../x », vide et null donnent `null`.
2. **Clés uniques** : chiffres, métiers et villes ont une clé `valeur-rang`. Test : deux chiffres de même id, deux métiers et deux villes identiques, tout est affiché, aucun `console.error`.
3. **Intertitre** : « Les métiers du département ».

## Pas changé
4. **Titres « dans l'Isère »** : le dépôt a déjà `localiserDansDepartement` (`departements.ts`), et les deux titres de la fiche l'utilisent déjà. Rien à modifier.

## Vérifications (résultats réels)
- `npx prisma generate` : fait.
- Vitest ciblé (composant, lecture, `equipe/[slug]`, `implantations`) : 14 fichiers, 86 tests, tous verts.
- Prettier : inchangé. ESLint : aucune erreur.
- `NODE_OPTIONS=--max-old-space-size=13000 npx tsc --noEmit` : code de sortie 0.

## Non fait
Aucune PR. Pas de contrôle visuel Chromium (non demandé dans LOCAL-3B).
