# Variables du bac à sable (fictives, base locale). À charger avec `source`.
export DATABASE_URL="postgresql://recette:recette@localhost:5432/recette"
export DIRECT_URL="$DATABASE_URL"
export REDIS_URL="redis://localhost:6379"
export SKIP_ENV_VALIDATION=true BULLMQ_DISABLED=true
export AUTH_SECRET="recette-locale-secret-fictif-de-plus-de-32-caracteres"
export AUTH_TRUST_HOST=true ADMIN_URL_PREFIX="admin-recette"
export STRIPE_SECRET_KEY="sk_test_fictif" STRIPE_PUBLISHABLE_KEY="pk_test_fictif" STRIPE_WEBHOOK_SECRET="whsec_fictif"
export BACKUP_ENCRYPTION_PASSPHRASE="recette-locale-fictif"
export IP_HASH_SALT="recette-locale-sel-fictif-de-plus-de-32-caracteres"
export PII_ENCRYPTION_KEY="0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef" # factice
export NEXT_PUBLIC_SITE_URL="http://localhost:3000" NEXT_PUBLIC_APP_ENV="development"
export NEXT_PUBLIC_CALENDLY_APPEL_URL="https://calendly.com/recette-fictive/appel"
export NEXT_PUBLIC_CALENDLY_DIAGNOSTIC_URL="https://calendly.com/recette-fictive/diagnostic"
export CALENDLY_API_TOKEN="jeton-fictif-local"
export BUILD_SSG_VILLES_INDEXABLE_ONLY=true SKIP_NEXT_TYPECHECK=true
export NEXT_TELEMETRY_DISABLED=1 SENTRY_DSN="" NEXT_PUBLIC_SENTRY_DSN=""
