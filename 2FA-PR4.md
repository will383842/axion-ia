# 2FA administrateurs · PR 4 : table des codes de secours (migration seule)

Branche neuve `claude/2fa-codes-secours-table`, partie de `origin/main`. PR en BROUILLON, titre « Codes de secours : table (migration seule) », description « Migration additive. » (rien de plus : dépôt public).

À faire, et rien d'autre :
- `prisma/schema.prisma` : modèle `AdminCodeSecours` mappé sur la table `admin_codes_secours` : `id`, `adminUserId` (→ `admin_user_id`, clé étrangère vers le modèle des comptes d'administration, `onDelete: Cascade`), `codeHash` (`code_hash`), `createdAt` (`created_at`, défaut maintenant), `usedAt` (`used_at`, nullable) ; unique (`admin_user_id`, `code_hash`). Relation inverse sur le modèle des comptes.
- Dossier de migration daté APRÈS la dernière migration présente sur main, avec `migration.sql` purement additif (CREATE TABLE, index, contrainte) et `rollback.sql` (DROP TABLE seulement de cette table), sur le modèle des migrations récentes du dépôt.
- Le test « migration additive » que le dépôt applique aux migrations (cherche les gardes existantes dans `tests/unit/ci` et `tests/integration` : elles doivent passer) ; si une garde recense les tables pour l'effacement RGPD, ajoute la table comme elle le demande.
- Aucun code applicatif ne lit ni n'écrit cette table dans cette PR.
Lis la section « DEUX conteneurs » de `AGENTS.md` avant de commencer.

Tests : `prisma validate`, `prisma generate`, types, ESLint et Prettier des fichiers changés, `tests/unit/ci`, puis la migration appliquée sur une vraie base Postgres locale (montée et rollback).

Rendu : `VERDICT.md` sur la branche `verdict/2fa-pr4` (neuve, partie de `origin/main`, ce seul fichier) : première ligne BON / BON AVEC RÉSERVES / À CORRIGER, numéro de PR et tête ; ce qui a été joué et les résultats.
