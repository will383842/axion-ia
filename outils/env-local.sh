# Variables du bac à sable, à charger avec `source`. Aucun secret ici : tout est tiré au hasard et gardé hors du dépôt.
# Avant : export RECETTE_DB_URL=<adresse d'une base PostgreSQL LOCALE et vide>
export DATABASE_URL="${RECETTE_DB_URL:?adresse de la base locale manquante}"
export DIRECT_URL="$DATABASE_URL"
export REDIS_URL="redis://localhost:6379"
RECETTE_SEL="${RECETTE_SEL:-${TMPDIR:-/tmp}/recette-portail.sel}"
[ -s "$RECETTE_SEL" ] || (umask 077 && openssl rand -hex 32 > "$RECETTE_SEL")
SEL="$(cat "$RECETTE_SEL")" # le même pour le semis et le serveur, sinon les liens semés sont refusés
export SKIP_ENV_VALIDATION=true BULLMQ_DISABLED=true AUTH_TRUST_HOST=true ADMIN_URL_PREFIX="admin-recette"
export AUTH_SECRET="$SEL" BACKUP_ENCRYPTION_PASSPHRASE="$SEL" IP_HASH_SALT="$SEL" PII_ENCRYPTION_KEY="$SEL"
export STRIPE_SECRET_KEY="sk_test_$SEL" STRIPE_PUBLISHABLE_KEY="pk_test_$SEL" STRIPE_WEBHOOK_SECRET="whsec_$SEL"
export CALENDLY_API_TOKEN="$SEL"
export NEXT_PUBLIC_SITE_URL="http://localhost:3000" NEXT_PUBLIC_APP_ENV="development"
export BUILD_SSG_VILLES_INDEXABLE_ONLY=true SKIP_NEXT_TYPECHECK=true
export NEXT_TELEMETRY_DISABLED=1 SENTRY_DSN="" NEXT_PUBLIC_SENTRY_DSN=""
