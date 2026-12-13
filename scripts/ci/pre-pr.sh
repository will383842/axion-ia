#!/usr/bin/env bash
# Pré-contrôle « pré-PR » (lot L7) : rejoue en local, sur les seuls fichiers touchés,
# l'essentiel de Gate A et du build de Gate B, AVANT `gh pr ready`.
# INDICATIF : ne remplace aucune gate, la CI fait foi. Prévu pour une routine CLOUD
# (pnpm install + build lourds : ne pas lancer sur un PC à court de mémoire).
#
# Variables : PRE_PR_BASE (défaut origin/main), PRE_PR_BUNDLE (auto|oui|non, défaut auto).
set -uo pipefail

BASE="${PRE_PR_BASE:-origin/main}"
BUNDLE_MODE="${PRE_PR_BUNDLE:-auto}"
ROOT="$(git rev-parse --show-toplevel)" || exit 2
cd "$ROOT" || exit 2

OK=()
ROUGE=()
NONJOUE=()

ok() { OK+=("$1"); }
rouge() { ROUGE+=("$1"); }
nonjoue() { NONJOUE+=("$1"); }

# Joue une commande ; ok/rouge selon son code de sortie.
etape() {
  local nom="$1"
  shift
  echo "=== ${nom}"
  if "$@"; then ok "$nom"; else rouge "$nom"; fi
}

mem_go() {
  awk '/^MemAvailable:/ {printf "%d", $2/1048576}' /proc/meminfo 2>/dev/null || echo 0
}
MEM="$(mem_go)"
MEM="${MEM:-0}"

if ! git rev-parse --verify --quiet "$BASE" >/dev/null; then
  echo "ROUGE : base ${BASE} introuvable (git fetch origin main, ou PRE_PR_BASE)."
  exit 1
fi

LISTE="$(mktemp)"
trap 'rm -f "$LISTE" "${F1:-}" "${F2:-}" "${F5:-}" "${F5B:-}" "${F5B:-}.tout"' EXIT
git diff --name-only --diff-filter=ACMR "${BASE}...HEAD" > "$LISTE"
echo "Fichiers modifiés depuis ${BASE} : $(wc -l < "$LISTE" | tr -d ' ') ; mémoire disponible : ${MEM} Go"

# Sélectionne dans la liste les fichiers dont le nom correspond à l'expression $1.
filtre() { grep -E "$1" "$LISTE" || true; }

# Lance « commande... » sur la liste NUL-séparée lue dans le fichier $1, par lots bornés en taille.
par_lots() {
  local fichier="$1"
  shift
  tr '\n' '\0' < "$fichier" | xargs -0 -r -s 6000 "$@"
}

# 0. Installation
echo "=== 0. install + prisma generate"
if pnpm install --frozen-lockfile && pnpm prisma:generate; then
  ok "0. install + prisma generate"
else
  rouge "0. install + prisma generate"
  echo "Installation en échec : contrôles suivants non fiables, arrêt."
  printf '\nROUGE :\n  - %s\n' "${ROUGE[@]}"
  echo "indicatif : ne remplace aucune gate, la CI fait foi"
  exit 1
fi

# 1. Prettier
F1="$(mktemp)"
filtre '\.(ts|tsx|js|jsx|mjs|json|md|css)$' > "$F1"
if [ -s "$F1" ]; then
  etape "1. Prettier (fichiers touchés)" par_lots "$F1" pnpm exec prettier --check --ignore-unknown
else
  nonjoue "1. Prettier (aucun fichier concerné)"
fi

# 2. ESLint (la config n'a pas de règle typée : lint par fichier = lint global)
F2="$(mktemp)"
filtre '\.(ts|tsx|js|jsx|mjs)$' > "$F2"
if grep -qE "recommendedTypeChecked|strictTypeChecked|stylisticTypeChecked|projectService|parserOptions" eslint.config.mjs; then
  nonjoue "2. ESLint (règle typée détectée dans la config : l'équivalence avec la CI n'est plus garantie)"
elif [ -s "$F2" ]; then
  etape "2. ESLint (fichiers touchés)" par_lots "$F2" pnpm exec eslint --no-warn-ignored
else
  nonjoue "2. ESLint (aucun fichier concerné)"
fi

# 3. Types
if [ "$MEM" -ge 13 ]; then
  echo "=== 3. Types"
  if SKIP_ENV_VALIDATION=true pnpm exec next typegen && NODE_OPTIONS=--max-old-space-size=12288 pnpm typecheck; then
    ok "3. Types (next typegen + typecheck)"
  else
    rouge "3. Types (next typegen + typecheck)"
  fi
else
  nonjoue "3. Types : NON JOUÉ (mémoire : ${MEM} Go < 13 Go)"
fi

# 4. Gardes statiques de Gate A, liste lue dans ci.yml
GARDES="$(sed -n '/^  gate-a:/,/^  coupe-circuit:/p' .github/workflows/ci.yml \
  | grep -oE '^\s+run: pnpm [a-z0-9:-]+$' | awk '{print $3}' | grep -vx 'typecheck\|prisma:generate')"
if [ -z "$GARDES" ]; then
  rouge "4. Gardes Gate A : liste vide (analyse de ci.yml cassée)"
else
  for g in $GARDES; do
    etape "4. pnpm $g" pnpm "$g"
  done
fi

# 5. Vitest
F5="$(mktemp)"
filtre '\.(ts|tsx)$' > "$F5"
N5="$(wc -l < "$F5" | tr -d ' ')"
if [ "$N5" -eq 0 ]; then
  nonjoue "5a. Vitest related (aucun .ts/.tsx touché)"
elif [ "$N5" -gt 200 ]; then
  nonjoue "5a. Vitest related (${N5} fichiers > 200)"
else
  etape "5a. Vitest related (${N5} fichiers)" par_lots "$F5" pnpm exec vitest related --run
fi

if grep -qE '^\.github/|^package\.json$|\.md$|^docs/|^prisma/|^scripts/|^messages/|^Dockerfile|\.css$|\.json$' "$LISTE"; then
  if ! command -v pdftoppm >/dev/null || ! command -v zbarimg >/dev/null; then
    sudo -n apt-get install -y --no-install-recommends poppler-utils zbar-tools >/dev/null 2>&1 \
      || echo "tests PDF sautés (skipIf)"
  fi
  F5B="$(mktemp)"
  grep -rlE 'readFileSync|readdirSync|lire-un-workflow' --include='*.spec.ts' --include='*.spec.tsx' --include='*.test.ts' tests src 2>/dev/null > "$F5B.tout" || true
  if [ "$(wc -l < "$F5B.tout" | tr -d ' ')" -gt 400 ]; then
    echo "ATTENTION : plus de 400 gardes de lecture de fichiers, seules les 400 premières sont jouées"
  fi
  head -400 "$F5B.tout" > "$F5B"
  if [ -s "$F5B" ]; then
    etape "5b. Vitest des gardes de lecture de fichiers ($(wc -l < "$F5B" | tr -d ' ') fichiers)" \
      par_lots "$F5B" pnpm exec vitest run
  else
    nonjoue "5b. Vitest gardes de lecture (aucun fichier trouvé)"
  fi
else
  nonjoue "5b. Vitest gardes de lecture (aucun fichier non TS sensible touché)"
fi

# 6. Bundle
LANCER=non
case "$BUNDLE_MODE" in
  oui) LANCER=oui ;;
  non) LANCER=non ;;
  *)
    if grep -qE '^src/|^messages/|^package\.json$|^pnpm-lock\.yaml$|^next\.config' "$LISTE" && [ "$MEM" -ge 14 ]; then
      LANCER=oui
    fi
    ;;
esac
if [ "$LANCER" = oui ]; then
  echo "=== 6. Build + bundle"
  if env \
    SKIP_ENV_VALIDATION=true BULLMQ_DISABLED=true \
    TEAM_PHOTO_PUBLIC_PATH=/tmp/e2e-equipe-photos/public TEAM_PHOTO_PRIVATE_PATH=/tmp/e2e-equipe-photos/prive \
    DATABASE_URL="postgresql://stub:stub@stub.invalid:5432/stub" REDIS_URL="redis://stub.invalid:6379" \
    AUTH_SECRET="ci-dummy-auth-secret-not-used-in-build-32chars-min" AUTH_TRUST_HOST=true \
    ADMIN_URL_PREFIX=admin-ci-build \
    STRIPE_SECRET_KEY=sk_test_ci_dummy_not_used_in_build STRIPE_PUBLISHABLE_KEY=pk_test_ci_dummy_not_used_in_build \
    STRIPE_WEBHOOK_SECRET=whsec_ci_dummy_not_used_in_build \
    BACKUP_ENCRYPTION_PASSPHRASE=ci-dummy-backup-pass-not-used-in-build \
    IP_HASH_SALT=ci-dummy-ip-hash-salt-not-used-in-build-32chars \
    PII_ENCRYPTION_KEY=ci-dummy-pii-encryption-key-not-used-in-build-32 \
    NEXT_PUBLIC_SITE_URL=https://axion-ia.com NEXT_PUBLIC_APP_ENV=production \
    NODE_OPTIONS=--max-old-space-size=8192 NEXT_PRIVATE_WORKER_THREADS=1 \
    BUILD_SSG_VILLES_INDEXABLE_ONLY=true SKIP_NEXT_TYPECHECK=true \
    pnpm exec next build --webpack; then
    ok "6a. next build --webpack"
    etape "6b. pnpm bundle:check" pnpm bundle:check
    etape "6c. pnpm bundle:apporteur" pnpm bundle:apporteur
  else
    rouge "6a. next build --webpack"
    nonjoue "6b/6c. bundle:check et bundle:apporteur (build en échec)"
  fi
else
  nonjoue "6. Bundle : NON JOUÉ (mode ${BUNDLE_MODE}, diff hors périmètre ou mémoire ${MEM} Go < 14 Go)"
fi

# 7. Résumé
affiche() {
  local titre="$1"
  shift
  echo "${titre} ($#) :"
  local l
  for l in "$@"; do echo "  - ${l}"; done
}
echo
echo "================ RÉSUMÉ PRÉ-PR ================"
affiche "OK" "${OK[@]+"${OK[@]}"}"
affiche "ROUGE" "${ROUGE[@]+"${ROUGE[@]}"}"
affiche "NON JOUÉ" "${NONJOUE[@]+"${NONJOUE[@]}"}"
echo "indicatif : ne remplace aucune gate, la CI fait foi"
[ "${#ROUGE[@]}" -eq 0 ]
