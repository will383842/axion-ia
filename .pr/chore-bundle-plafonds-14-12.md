# chore(ci): relèvement groupé des plafonds de bundle (public +1 Ko, console admin +1 Ko)

## Cause

`main` est à la limite des deux cliquets `size-limit` : une dérive de quelques octets suffit à rougir « Poids du bundle » sur toute PR, même minuscule. Décision de Will (14/12/2026, « fais selon tes recommandations ») : relever chaque plafond d'1 Ko, dans une seule PR.

## Valeurs

| Bucket                                    | Avant  | Après      |
| ----------------------------------------- | ------ | ---------- |
| SOMME des page chunks PUBLICS             | 298 KB | **299 KB** |
| SOMME des page chunks de la CONSOLE ADMIN | 651 KB | **652 KB** |

Chaque `name` porte une ligne datée « 14/12/2026 : +1 KB, dérive de quelques octets (main à la limite), relèvement groupé », selon la convention de l'ADR 0083. Seul `package.json` change (ni `.github`, ni `pnpm-lock.yaml`).

## PR débloquées

- #3723 : bucket admin, +11 o
- #3724 : bucket public, +80 o

## Vérification

- JSON valide, Prettier vert.
- Vitest vert : `size-limit-buckets`, `budget-public-et-admin-sont-separes`, `poids-du-bundle-garde-vraiment`.
- `pnpm bundle:check` NON joué : il exige un build (`.next` absent dans le robot). La CI fait foi.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
