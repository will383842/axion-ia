BON — PR n° 4217 (brouillon), tête f017ad47e1

# 2FA administrateurs · PR 4 : table des codes de secours

## Contenu

- Modèle `AdminCodeSecours` (table `admin_codes_secours`), relation inverse sur `AdminUser`, annotation RGPD « technique ».
- Migration `20261220100000_admin_codes_secours` : `migration.sql` additif (table, index unique, clé étrangère en cascade) et `rollback.sql` (retire seulement cette table).
- Garde `tests/unit/ci/admin-codes-secours-migration-additive.spec.ts`.
- Aucun code applicatif ne lit ni n'écrit la table.

## Joué

- `prisma validate` : valide. `prisma generate` : réussi.
- `tsc --noEmit` : sans erreur.
- ESLint et Prettier sur le fichier de test : propres.
- `tests/unit/ci` en entier : tout passe, sauf la garde « les tables du dossier client suivent la personne », qui exigeait une annotation RGPD sur le nouveau modèle. Annotation ajoutée ; la garde (28 tests) et la nouvelle (5 tests) repassent. Sur `main` seul, la garde passait.
- Base Postgres 16 locale : `migrate deploy` applique toutes les migrations, nouvelle comprise. `migrate diff` ne montre aucune dérive pour la table. Rollback joué (table disparue), migration rejouée (table revenue).

## Réserves

- Le crochet de pré-commit a d'abord planté faute de mémoire (code 134) ; relancé avec plus de mémoire, il est passé, sans contournement.
- Les autres tests demandés par les consignes (a11y, rate-limit, etc.) n'ont pas été rejoués : aucun code applicatif touché.
