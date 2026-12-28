# Écrans de campagnes de la console : essais de bout en bout

Base **jetable et locale**, données fictives, aucun worker, aucun e-mail, aucune clé de fournisseur.
Jamais contre la production. Hors bac à sable (`CAMPAGNES_BAC_A_SABLE` absent), tout se saute.

## Préparer (PostgreSQL 16 + paquet `postgresql-16-pgvector`, Redis local)

    createdb axion_e2e_campagnes            # le nom doit contenir e2e, test ou bac
    pnpm install --frozen-lockfile && pnpm prisma:generate
    # DATABASE_URL et DIRECT_URL visent cette base
    pnpm exec prisma migrate deploy && pnpm db:seed

Serveur (dans un environnement sans clé de fournisseur), depuis la racine :

    NODE_OPTIONS=--max-old-space-size=12288 SKIP_ENV_VALIDATION=true \
    DATABASE_URL=… DIRECT_URL=… REDIS_URL=redis://127.0.0.1:6379 \
    AUTH_SECRET=local-essai-secret-32-caracteres-minimum-xx AUTH_URL=http://localhost:3000 AUTH_TRUST_HOST=true \
    PII_ENCRYPTION_KEY=local-essai-pii-key-32-caracteres-xxxxxxxx \
    ADMIN_URL_PREFIX=admin-dev-x7k2n9 pnpm dev

## Lancer (depuis la racine)

    CAPTURES_DIR=/tmp/campagnes-captures sh tests/e2e/console-campagnes/lancer.sh
    sh tests/e2e/console-campagnes/lancer.sh 03- --project=390

Deux projets : `1440` et `390`. Captures, `observations.jsonl`, `incidents.jsonl` (console, 5xx) et
`resultats.json` vont dans `CAPTURES_DIR`, hors du dépôt. **Chaque essai vide les campagnes, les travaux,
les plafonds et la base Redis entière** : n'utiliser qu'une base et un Redis dédiés.

`03-lancer` (budgets), `05-cycle` (archivage), `09-roles` (rôles de lecture) et `10-clavier` (390 px)
expriment le comportement attendu : un échec y désigne un défaut de l'application, pas de l'essai.
