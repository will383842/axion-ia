BON AVEC RÉSERVES — PR #4217, tête relue `f017ad47e10a84337e2ccda50460fc58d2a4b5d5`

Audit sécurité et données de la PR « Codes de secours : table (migration seule) ». Branche de la PR non modifiée.

## Ce que contient la PR

4 fichiers : `prisma/migrations/20261220100000_admin_codes_secours/{migration.sql,rollback.sql}`, `prisma/schema.prisma` (modèle `AdminCodeSecours` + relation inverse sur `AdminUser`), `tests/unit/ci/admin-codes-secours-migration-additive.spec.ts`. Une seule migration, datée après la dernière de `main` (`20261219230000_…`). La branche part de la tête actuelle de `main` (`85ed8d2a`).

## Points vérifiés (conformes)

- Migration **purement additive** : un `CREATE TABLE IF NOT EXISTS`, un `CREATE UNIQUE INDEX IF NOT EXISTS`, une clé étrangère. Aucun `DROP`, `ALTER`, `DELETE`, aucune table existante touchée.
- `rollback.sql` : uniquement `DROP TABLE IF EXISTS "admin_codes_secours"` dans une transaction. Exact.
- Schéma Prisma aligné sur le SQL : noms de colonnes, `UUID`, `VARCHAR(255)`, `TIMESTAMP(3)`, défaut `CURRENT_TIMESTAMP`, `used_at` nullable, unique (`admin_user_id`, `code_hash`), clé étrangère vers `admin_users(id)` `ON DELETE CASCADE ON UPDATE CASCADE` (défaut Prisma pour `onUpdate`). `prisma migrate diff` base migrée → schéma : **aucune ligne** sur cette table (l'écart rendu, 209 lignes, est antérieur à la PR et ne concerne aucune table touchée ici).
- Compatibilité ancienne / nouvelle image : aucun code de `src/` ni `scripts/` ne lit ni n'écrit la table (recherche `codesSecours`, `adminCodeSecours`, `admin_codes_secours` : 0 résultat). Une ancienne image ignore la table ; une nouvelle image tourne sans elle tant qu'aucune requête ne la vise. Aucun contrat app ↔ worker modifié.
- Aucune donnée secrète en clair dans le schéma : seule une colonne d'empreinte (`code_hash`) est prévue. L'annotation `/// rgpd: technique` est présente.
- Rien n'impose la 2FA : aucun code, aucun interrupteur, aucune valeur par défaut modifiée.
- Description de PR neutre, PR en brouillon.

## Constats

### Bloque la fusion

Aucun.

### Avant l'activation (PR qui écrira et lira la table)

1. **Nature de l'empreinte.** L'index unique (`admin_user_id`, `code_hash`) n'a d'intérêt (recherche directe et refus des doublons) que si l'empreinte est **déterministe et à clé secrète côté serveur** (type HMAC). Avec une empreinte salée par code (type bcrypt/argon2), l'index ne sert plus à rien et la vérification devient une comparaison ligne par ligne. Choisir l'algorithme dans la PR suivante et le documenter ; ne jamais stocker le code lui-même.
2. **Usage unique atomique.** La consommation d'un code doit se faire en une seule écriture conditionnelle (mise à jour de `used_at` seulement si elle est encore vide, puis contrôle du nombre de lignes touchées), pas en « lire puis écrire » : sans cela, deux soumissions simultanées du même code peuvent réussir toutes les deux.
3. **Renouvellement des codes.** Le schéma n'a pas de moyen de rendre caducs les anciens codes non utilisés autrement qu'en supprimant des lignes, ce que les règles du dépôt interdisent dans `src/`. Prévoir, dans une migration additive séparée, une colonne nullable (ex. « révoqué le ») ou une autre méthode, avant d'offrir la régénération. Marquer les anciens codes par `used_at` mélangerait « utilisé » et « retiré » dans le journal.
4. **Limitation des essais.** Le contrôle des codes de secours devra passer par les mêmes limites de tentatives que la connexion administrateur (`src/lib/limites-connexion-admin.ts`).

### Détail

5. `rollback.sql` ne retire pas la ligne de `_prisma_migrations` : après un retour arrière, `prisma migrate deploy` ne recréera pas la table. C'est la pratique de 10 rollbacks récents sur 11 ; à garder en tête si le retour arrière est un jour joué.
6. Pas d'index sur `used_at` : inutile tant que les lectures passent par `admin_user_id` (préfixe de l'index unique).

## Ce qui a été joué (résultats réels)

- `pnpm install --frozen-lockfile`, `pnpm prisma generate` : OK.
- `pnpm prisma validate` : schéma valide.
- Postgres 16 local : `prisma migrate deploy` de toutes les migrations : OK. `\d admin_codes_secours` conforme (colonnes, clé primaire, index unique, clé étrangère `ON UPDATE CASCADE ON DELETE CASCADE`).
- Essais sur la base locale (données d'essai inventées) : second insert du même couple compte + empreinte → refusé par l'index unique ; suppression du compte d'essai → ses lignes partent en cascade (1 → 0).
- `rollback.sql` : table retirée ; rejoué une seconde fois sans erreur. `migration.sql` réappliqué, puis rejoué une seconde fois sans erreur (idempotent).
- `prisma migrate diff --from-url … --to-schema-datamodel` : rien sur la nouvelle table.
- `tsc --noEmit` (projet entier) : 0 erreur.
- Prettier et ESLint du fichier de test : OK.
- `vitest run tests/unit/ci` en entier : 249 fichiers passés, 1 ignoré ; 2 275 tests passés, 11 ignorés.
- `tests/unit/a11y/structure-document.spec.ts`, `src/lib/rate-limit.spec.ts`, `src/lib/limites-connexion-admin.spec.ts`, `tests/unit/e2e-harness/delai-interne-sous-le-budget.spec.ts` : 4 fichiers, 31 tests passés.
- Garde de la PR mise à l'épreuve : clé étrangère passée localement en `ON DELETE RESTRICT` → le test de la PR rougit (2 échecs sur 5) ; fichier restauré, aucun changement poussé sur la branche de la PR.
