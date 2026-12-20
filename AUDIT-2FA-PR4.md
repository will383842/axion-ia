# Audit Opus (sécurité + données) de la PR #4217 (2FA PR 4, table des codes de secours)

Branche `claude/2fa-codes-secours-table`, tête attendue `f017ad47e1` ou suivante. Tu ne MODIFIES PAS la branche de la PR.

1. `gh pr diff 4217` (ou `git diff origin/main...origin/claude/2fa-codes-secours-table`). Lis la consigne d'origine `git show origin/consignes/s3:2FA-PR4.md`.
2. Vérifie : migration ADDITIVE seulement (aucun DROP, ALTER destructif, ni changement de table existante) ; `rollback.sql` présent et exact ; schéma Prisma cohérent avec le SQL (noms, types, index, clé étrangère et son ON DELETE) ; le code applicatif tourne pareil avant et après la migration (le site et le worker peuvent servir l'ancienne image pendant que la base a la nouvelle table) ; aucune donnée secrète en clair (le code de secours ne doit être stocké que haché ; index unique adapté au contrôle d'usage unique) ; rien n'impose la 2FA ; aucune autre migration dans la PR.
3. Joue ce que tu peux : `pnpm prisma validate`, `pnpm prisma migrate diff` si possible, tests unitaires touchés, et applique la migration puis le rollback sur une base Postgres locale si l'environnement en a une.
4. Écris ton verdict dans `VERDICT.md` sur une branche neuve `verdict/audit-2fa-pr4` (poussée) : première ligne `BON`, `BON AVEC RÉSERVES` ou `À CORRIGER` + la tête relue ; puis constats classés « bloque la fusion » / « avant l'activation » / « détail ». Dépôt PUBLIC : aucun secret, montant ni détail exploitable de faille ; décris les failles en termes neutres.
