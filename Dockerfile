# Dockerfile production Axion-IA — patch D2 cert 2026-05-08.
#
# Multi-stage : deps (resolved pnpm install) → builder (next build standalone)
# → runner (slim runtime). Cible image < 250 MB. Aligné ADR 0009 (Hetzner CPX32 +
# Coolify + Caddy 2 + Cloudflare Free).
#
# Pré-requis : `next.config.ts` `output: "standalone"` actif (déjà OK depuis
# commit ed674cf). Le runtime ne pull pas node_modules complet — uniquement
# les deps server-only nécessaires (`.next/standalone/node_modules` slim).
#
# Build local pour smoke test :
#   docker build -t axion-ia:latest .
#   docker run --rm -p 3000:3000 --env-file .env.production axion-ia:latest
#
# Sur Hetzner CPX32 : Coolify déploie via Nixpacks par défaut, mais ce
# Dockerfile versionné garantit reproductibilité + override possible
# (Settings → "Use Dockerfile").

# -----------------------------------------------------------------------------
# Stage 1 : deps — résoud les deps via pnpm cached layer
# -----------------------------------------------------------------------------
FROM node:22-alpine AS deps
# `openssl` requis aussi côté deps stage car `prisma generate` peut se déclencher
# pendant `pnpm install` via postinstall hook.
RUN apk add --no-cache libc6-compat openssl
WORKDIR /app

# Copy lockfile + package.json pour cache Docker layer
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY .npmrc* ./

# Active corepack (pnpm sans install global) + fetch deps.
# COREPACK_INTEGRITY_KEYS=0 contourne le bug de signature pnpm@10.x avec
# les clés embarquées dans Node 20.18 (corepack ne reconnaît pas la nouvelle
# clé pnpm). Voir https://github.com/nodejs/corepack/issues/612.
ENV COREPACK_INTEGRITY_KEYS=0
RUN corepack enable && corepack prepare pnpm@10.33.4 --activate
# Sprint recovery 2026-05-16 build #5 : cache mount pnpm retiré pour
# limiter le peak disque GH Actions (no space left on device sur runner
# ubuntu-latest même avec cleanup). Coût : +1-2 min sur builds successifs
# (pas de cache pnpm), gain : ~3-5 GB de peak BuildKit.
RUN pnpm install --frozen-lockfile --prefer-offline

# -----------------------------------------------------------------------------
# Stage 2 : builder — compile Next 16 standalone
# -----------------------------------------------------------------------------
FROM node:22-alpine AS builder
# `openssl` CLI requis pour que Prisma 5.x détecte la version OpenSSL et choisisse
# le bon binaire query-engine (`linux-musl-openssl-3.0.x.so.node` au lieu du
# legacy `linux-musl.so.node` qui dépend de libssl 1.1, absente d'Alpine 3.x).
# Sans ça : `prisma:warn Prisma failed to detect libssl/openssl, Defaulting to
# "openssl-1.1.x"` puis crash au SSG (Failed to collect page data /sitemap/...).
RUN apk add --no-cache libc6-compat openssl
WORKDIR /app

# Build env vars publiques (clientside) — fournies via --build-arg
ARG NEXT_PUBLIC_SITE_URL
ARG NEXT_PUBLIC_APP_ENV
ARG NEXT_PUBLIC_CALENDLY_APPEL_URL
ARG NEXT_PUBLIC_CALENDLY_DIAGNOSTIC_URL
# Turnstile site key (publique) — DOIT être inlinée au build (NEXT_PUBLIC_* =
# bake-time). C'est un composant "use client" : l'env runtime Coolify ne l'atteint
# pas côté navigateur. Si absente, le widget Turnstile ne se rend pas → aucun token
# → verifyTurnstile fail-closed en prod → « Captcha échoué. » sur tous les forms
# publics (contact/audit/presse/…). Cf. build externalisé ADR 0026.
ARG NEXT_PUBLIC_TURNSTILE_SITE_KEY
# Plausible (analytics self-hosted) — MÊME PIÈGE que Turnstile ci-dessus.
# AUDIT 2026-07-21 : ces deux vars étaient posées au RUNTIME dans Coolify mais
# absentes du build → `env.NEXT_PUBLIC_PLAUSIBLE_DOMAIN` valait `undefined` au
# bake, `<Plausible />` rendait `null`, et le script était totalement absent du
# HTML de prod (`curl … | grep -c plausible` → 0). Résultat : 0 event analytics
# depuis la mise en ligne. Les poser au runtime ne sert à RIEN pour un NEXT_PUBLIC_*.
ARG NEXT_PUBLIC_PLAUSIBLE_DOMAIN
ARG NEXT_PUBLIC_PLAUSIBLE_API_URL
# Pixel Meta du tunnel Facebook apporteurs (2026-09-03) — MÊME PIÈGE que les
# deux blocs ci-dessus, et c'est la raison d'être de cette ligne. `MetaPixel`
# est un composant « use client » : la valeur est INLINÉE AU BUILD dans le
# bundle du navigateur. Posée uniquement au runtime dans Coolify, elle serait
# `undefined` au bake, `<MetaPixel />` rendrait `null`, et la campagne
# publicitaire optimiserait sur les clics au lieu des candidatures — sans
# qu'aucune erreur ne le signale. C'est exactement l'incident Plausible du
# 2026-07-21, rejoué sur un budget publicitaire.
ARG NEXT_PUBLIC_META_PIXEL_ID
ENV NEXT_PUBLIC_SITE_URL=${NEXT_PUBLIC_SITE_URL}
ENV NEXT_PUBLIC_APP_ENV=${NEXT_PUBLIC_APP_ENV:-production}
ENV NEXT_PUBLIC_CALENDLY_APPEL_URL=${NEXT_PUBLIC_CALENDLY_APPEL_URL}
ENV NEXT_PUBLIC_CALENDLY_DIAGNOSTIC_URL=${NEXT_PUBLIC_CALENDLY_DIAGNOSTIC_URL}
ENV NEXT_PUBLIC_TURNSTILE_SITE_KEY=${NEXT_PUBLIC_TURNSTILE_SITE_KEY}
ENV NEXT_PUBLIC_PLAUSIBLE_DOMAIN=${NEXT_PUBLIC_PLAUSIBLE_DOMAIN}
ENV NEXT_PUBLIC_PLAUSIBLE_API_URL=${NEXT_PUBLIC_PLAUSIBLE_API_URL}
ENV NEXT_PUBLIC_META_PIXEL_ID=${NEXT_PUBLIC_META_PIXEL_ID}
ENV NEXT_TELEMETRY_DISABLED=1

# Bypass Zod env.ts validation au build (option F.1 recovery 2026-05-16).
# @t3-oss/env-nextjs supporte SKIP_ENV_VALIDATION=true pour permettre le build
# sans les secrets prod (AUTH_SECRET, STRIPE_*, PII_ENCRYPTION_KEY, etc.).
# Les vraies valeurs sont injectées au RUNTIME par Coolify (66 env vars de
# l'app sont [RUN] mode, donc absentes du build GH Actions). La validation
# Zod s'exécute normalement au démarrage du container (server.js boot) avec
# les vraies valeurs Coolify. Si une valeur manque → crash startup, pas un
# faux positif au build.
ARG SKIP_ENV_VALIDATION
ENV SKIP_ENV_VALIDATION=${SKIP_ENV_VALIDATION:-false}

# DATABASE_URL + REDIS_URL stubs au build (option F.1 recovery 2026-05-16).
# Prisma 5 SCHEMA validation exige que DATABASE_URL existe au build pour
# instancier `new PrismaClient()`. Sans URL → error P1012 "Environment
# variable not found: DATABASE_URL" même si on n'exécute aucune query.
# Stub vers un host invalide : init OK, queries fail à la connexion →
# catch dans sitemap.ts + knowledge-sitemap.ts → fallback gracieux
# (sitemap.xml généré sans chunks knowledge-*). DB réelle injectée par
# Coolify au runtime via env vars [RUN].
#
# Idem REDIS_URL : modules importés au SSG peuvent essayer d'instancier
# ioredis. Stub évite le ECONNREFUSED localhost:6381 inutile.
ARG DATABASE_URL
ARG REDIS_URL
ENV DATABASE_URL=${DATABASE_URL:-postgresql://stub:stub@stub.invalid:5432/stub}
ENV REDIS_URL=${REDIS_URL:-redis://stub.invalid:6379}

# BullMQ : pas de queue/worker au build. Le worker permanent tourne dans
# un container séparé sur le VPS (Dockerfile.worker). Au runtime du
# container web, BullMQ s'active normalement (env [RUN] Coolify).
ENV BULLMQ_DISABLED=true

# Audit deploy-unstuck 2026-05-18 (D4-QW1) — réduction SSG villes au build.
# Quand =true, generateStaticParams villes/services retourne uniquement les
# villes indexables (copy.services présent, ~1 ville = Paris). Les autres
# sont servies via ISR runtime (dynamicParams=true + revalidate=86400).
# Permet build OK sur runner ubuntu-latest 16 GB (au lieu de OOM ~38 min).
# Cohérent SEO : villes sans copy sont déjà `noindex` côté metadata.
ARG BUILD_SSG_VILLES_INDEXABLE_ONLY
ENV BUILD_SSG_VILLES_INDEXABLE_ONLY=${BUILD_SSG_VILLES_INDEXABLE_ONLY:-false}

# 2026-10-08 — `next build` sans sa vérification des types, au DÉPLOIEMENT seulement : le job
# `typecheck` de deploy-coolify.yml la refait en parallèle et bloque la mise en ligne en cas
# d'erreur (voir next.config.ts). Défaut `false` : tout autre build garde la vérification.
ARG SKIP_NEXT_TYPECHECK
ENV SKIP_NEXT_TYPECHECK=${SKIP_NEXT_TYPECHECK:-false}
# Cartes de source Sentry : `true` coupe leur génération ET leur envoi (next.config.ts). La release
# (SENTRY_RELEASE, NEXT_PUBLIC_SENTRY_RELEASE) ne change pas. Piloté par la variable de dépôt
# SENTRY_ENVOI_CARTES (deploy-coolify.yml).
ARG SENTRY_DISABLE_AUTO_UPLOAD
ENV SENTRY_DISABLE_AUTO_UPLOAD=${SENTRY_DISABLE_AUTO_UPLOAD:-false}

# 🔴 Audit certification 2026-07-26 (F32) — drapeaux de visibilité OF.
#
# Ces deux drapeaux sont lus par des pages en SSG (`revalidate = 3600`), donc
# ÉVALUÉS AU BUILD. Absents ici, `notFound()` était figé dans l'image : la page
# /certification-qualiopi renvoyait 404 en production alors que
# OF_PUBLIC_DISCLOSURE_ENABLED=true était bien posé côté Coolify. Le régler au
# runtime ne pouvait rien y faire — le 404 était déjà compilé.
#
# Conséquence directe pour QUALIOPI_CERTIFICATION_OBTENUE : le jour où le
# certificat arrive, le passer à "true" dans Coolify ne suffira PAS. Il faut un
# nouveau build, c'est-à-dire un `git push` — trivial, mais il faut le savoir.
ARG OF_PUBLIC_DISCLOSURE_ENABLED
ENV OF_PUBLIC_DISCLOSURE_ENABLED=${OF_PUBLIC_DISCLOSURE_ENABLED:-false}
ARG QUALIOPI_CERTIFICATION_OBTENUE
ENV QUALIOPI_CERTIFICATION_OBTENUE=${QUALIOPI_CERTIFICATION_OBTENUE:-false}

COPY --from=deps /app/node_modules ./node_modules
COPY . .

ENV COREPACK_INTEGRITY_KEYS=0
# Audit 2026-05-15 incident OOM swap pendant export layers Docker.
# Constat : heap 8 GB + 4 workers + Postgres + Redis + Coolify (~3-4 GB
# baseline) + BuildKit overlay2 = ~15+ GB peak demand sur 16 GB total.
# Le swap se déclenche, le build ralentit, l'export layers timeout
# à 14 min avec exit 255 (container killed par buildkit).
#
# Heap 8 GB + workers 1 (was 10/2) — 2026-05-16 v2 recovery : heap 10 GB
# a permis SSG + collect traces mais BuildKit `exporting layers` (17629
# routes Next standalone) OOM kill exit 255 silencieux. Réduction de
# pression mémoire pour donner du headroom à BuildKit qui ré-encode
# tous les layers. CPX42 16 GB : 8 heap + 2 worker + 2 pg + 0.5 redis
# + 1 system + 2 BuildKit = 15.5 GB, marge 0.5 GB. Build ~50 min (mesuré ; 17 629 routes SSG).
#
# Audit verif-fix-deploy 2026-05-18 : streak 8+ deploys ratés depuis PR 7
# (2026-05-17 soir), pattern OOM-kill silencieux à ~38 min sur ubuntu-latest
# 16 GB. Post-refonte admin V2 (~24k LOC), pression mémoire dépasse seuil.
# Heap réduit 8192 → 6144 (libère 2 GB pour BuildKit + OS). Trade-off :
# si webpack compile peak > 6 GB, fail clean "JavaScript heap out of memory"
# au lieu d'OOM silencieux → diagnostic facilité. À ajuster (ou switch
# ubuntu-latest-large) selon résultat run #4.
# 2026-10-29 : OOM du compile webpack à 5,73 Go / 6 Go (runs 40855519281,
# 40865229540) ; pic runner mesuré 9,5 Go sur 15,6 Go à 6 Go de tas ; 2829 pages
# SSG (et non plus 17,6k) ; surveiller la durée « Compiled in » (inquiétant au-delà
# de 6 min) ; si le pic runner dépasse ~14 Go, repasser à 7168 et réduire le compile.
# 2026-12-17 : 8192 → 9728 Mo. Le contenu src/content/villes/copy (1 779 fichiers, #3943)
# a fait dépasser le tas au compile (Mark-Compact 7602/8233 Mo à ~6 min) ; runner à
# 12,2 Go sur 15,6 Go, donc marge restante pour 9728.
ENV NODE_OPTIONS=--max-old-space-size=9728
ENV NEXT_PRIVATE_WORKER_THREADS=1
RUN corepack enable && corepack prepare pnpm@10.33.4 --activate
# Generate Prisma client + build
RUN pnpm prisma:generate
# BUILD_TIME injecté au build (ISO 8601 UTC) — utilisé par `next.config.ts`
# pour figer `dateModified` + sitemap `lastModified`. Avant ce patch, fallback
# `new Date().toISOString()` au runtime worker → mensonge fraîcheur à chaque
# cold start. Audit 2026-05-15 — wire défini par seo.ts + sitemap.ts existant.
ARG BUILD_TIME
ENV BUILD_TIME=${BUILD_TIME}
# Phase 8.bis bonus — runbook deploy recovery 2026-05-17 §15.3.
# BUILD_SHA = github.sha propagé via deploy-coolify.yml build-args.
# Utilisé par next.config.ts headers pour exposer `x-axion-build-sha`
# (assertion prod SHA === HEAD main au smoke 30+ routes).
ARG BUILD_SHA
ENV BUILD_SHA=${BUILD_SHA:-dev}
# Sprint recovery 2026-05-16 build #5 : cache mount .next/cache retiré
# pour limiter le peak disque GH Actions. Coût : +2-3 min sur builds
# successifs (webpack rebuild from scratch), gain : ~10-15 GB de peak
# BuildKit. Le BUILD_TIME reste injecté via ARG, BUILD_TIME stable dans
# next.config.ts pour figer lastModified sitemap/dateModified.
# NEXT_SERVER_ACTIONS_ENCRYPTION_KEY (audit 2026-07-01) : clé AES stable pour
# figer les IDs de Server Actions entre les builds → évite « Server Action not
# found » (deploy-skew) sur les onglets ouverts pendant un déploiement. Passée
# en SECRET BuildKit (ni ARG ni ENV) via `--mount=type=secret`. ⚠️ Le secret ne
# suffit pas : Next RECOPIE la clé dans son résultat (`.next`, copie standalone
# comprise). `scripts/ci/retirer-cle-actions.mjs` l'en retire dans le MÊME `RUN`
# que la construction, pour qu'elle ne reste dans aucune couche de l'image.
# Au démarrage, la clé vient alors de la variable d'env RUN Coolify, qui doit
# exister AVANT la mise en ligne (sinon l'entrypoint refuse de démarrer).
# INERTE si le secret est absent : `|| true` laisse la clé vide → Next génère une
# clé par build, gardée dans l'image, le build ne casse pas. ⚠️ Même base64 dans
# le secret GH Actions (build) ET dans l'env RUN Coolify (runtime). Si la clé a
# changé depuis la construction, une page prérendue qui porte une valeur liée à
# une action échoue ; une page dynamique marche.
# P-obs-5 — cartes de source Sentry. Jeton, organisation et projet arrivent UNIQUEMENT
# en secrets BuildKit (`sentry_auth_token`, `sentry_org`, `sentry_project`), lus pour
# la seule commande `pnpm build` : jamais en ARG, ENV ni build-arg (image GHCR
# PUBLIQUE, `docker history` le montrerait).
# INERTE si le secret est absent : variable vide → `next.config.ts` coupe
# l'envoi et le build passe. La release envoyée = BUILD_SHA, la même que celle
# que le runtime déclare (ENV SENTRY_RELEASE de l'étage runner). Les .map sont
# supprimés après envoi par le plugin (`deleteSourcemapsAfterUpload`), puis tout `.map`
# restant de `.next` (serveur compris) est supprimé avant la copie vers l'image.
RUN --mount=type=secret,id=server_actions_key \
    --mount=type=secret,id=sentry_auth_token \
    --mount=type=secret,id=sentry_org \
    --mount=type=secret,id=sentry_project \
    BUILD_TIME="${BUILD_TIME:-$(date -u +%Y-%m-%dT%H:%M:%SZ)}" \
    NEXT_SERVER_ACTIONS_ENCRYPTION_KEY="$(cat /run/secrets/server_actions_key 2>/dev/null || true)" \
    SENTRY_AUTH_TOKEN="$(cat /run/secrets/sentry_auth_token 2>/dev/null || true)" \
    SENTRY_RELEASE="${BUILD_SHA:-dev}" \
    NEXT_PUBLIC_SENTRY_RELEASE="${BUILD_SHA:-dev}" \
    SENTRY_ORG="$(cat /run/secrets/sentry_org 2>/dev/null || true)" \
    SENTRY_PROJECT="$(cat /run/secrets/sentry_project 2>/dev/null || true)" \
    pnpm build && find .next -name '*.map' -delete && \
    NEXT_SERVER_ACTIONS_ENCRYPTION_KEY="$(cat /run/secrets/server_actions_key 2>/dev/null || true)" \
    node scripts/ci/retirer-cle-actions.mjs .next

# -----------------------------------------------------------------------------
# Audit deploy-unstuck 2026-05-18 — fresh Prisma CLI standalone install.
#
# Problème historique : pnpm content-addressed store (.pnpm/) crée des
# symlinks dans node_modules/@prisma/. Quand le Dockerfile copie
# node_modules/@prisma au runner stage, les symlinks pointent vers .pnpm/
# qui n'a PAS été copié → @prisma/engines introuvable au runtime →
# `prisma migrate deploy` au boot fail silencieusement (entrypoint catch).
# Conséquence : drift DB schema invisible jusqu'au crash admin (queries
# Prisma sur nouvelles tables/colonnes manquantes).
#
# Solution chirurgicale : installer prisma + engines via npm dans un dossier
# dédié /tmp/prisma-cli/, totalement séparé de pnpm node_modules.
# npm install crée des dossiers réels (pas de symlinks), donc le COPY vers
# runner stage préserve un binaire fonctionnel.
#
# Coût : ~200 MB image, ~30s build. Réversible : supprimer ces 2 blocs +
# revert l'entrypoint check /app/prisma-cli/.
# -----------------------------------------------------------------------------
RUN mkdir -p /tmp/prisma-cli && \
    cd /tmp/prisma-cli && \
    npm init -y > /dev/null 2>&1 && \
    npm install --no-save --no-audit --no-fund --prefer-offline \
      prisma@5.22.0 @prisma/engines@5.22.0 2>&1 | tail -5 && \
    /tmp/prisma-cli/node_modules/.bin/prisma --version 2>&1 | head -5

# -----------------------------------------------------------------------------
# Stage 3 : runner — runtime slim avec sharp + .next/standalone
# -----------------------------------------------------------------------------
FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

# ── Qualiopi — divulgation publique + affirmation de la certification ────────
# Décision Will 2026-08-10 : ces deux drapeaux sont pilotés DEPUIS LE DÉPÔT
# plutôt que par des variables Coolify, pour qu'un `git push` suffise.
#
# ⚠️ Ce sont des valeurs par DÉFAUT de l'image. Une variable d'environnement
# posée côté Coolify (scope RUN) prime toujours sur un `ENV` de Dockerfile —
# donc pour changer l'état sans redéployer (~50 min de build), poser
# `QUALIOPI_CERTIFICATION_OBTENUE` dans Coolify + Restart : effet en 30 s.
# 2026-10-16 : défaut de l'image = `false` — aucune mention de certification tant
# que le certificat n'est pas obtenu. Le passage à `true` se fait au certificat.
#
# `OF_PUBLIC_DISCLOSURE_ENABLED` : rend visibles les pages de l'organisme de
# formation (catalogue, fiches). Déjà à true côté Coolify — inscrit ici pour
# que l'image soit autonome.
# `QUALIOPI_CERTIFICATION_OBTENUE` : autorise à AFFIRMER la certification.
# Elle se diffuse sur toutes les routes (pastille de pied de page + nœud
# JSON-LD `#qualiopi` lu par Google) et débloque les mentions OPCO /
# France Travail. Les valeurs de certificat (numéro, organisme, dates) restent
# en base, saisies en console admin ; les champs vides ne sont plus rendus
# (garde posée dans `certifications-section.ts` le 2026-08-10).
ENV OF_PUBLIC_DISCLOSURE_ENABLED=true
ENV QUALIOPI_CERTIFICATION_OBTENUE=false

# curl pour healthchecks orchestrator + libc6-compat + openssl REQUIS pour
# Prisma runtime. Sans openssl au runner stage, Prisma détecte "no openssl"
# au boot → cherche binary "linux-musl" alors que pnpm prisma:generate
# (builder stage avec openssl) a produit "linux-musl-openssl-3.0.x" →
# `Prisma Client could not locate the Query Engine for runtime "linux-musl"`
# → tout call DB crash 500 (admin login, sitemap, queries SSG, etc.).
# Bug confirmé sur prod 2026-05-16 sur admin POST /login. Pattern aligné
# Dockerfile.worker qui a déjà ce fix depuis audit 2026-05-15 AGENT 9.
RUN apk add --no-cache curl libc6-compat openssl

# User non-root pour sécurité
RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 nextjs

# Copy standalone output + assets statiques + public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/public ./public
# Imprimés INTERNES (2026-09-28) : lus par `src/app/api/admin/imprimes/[id]/[fichier]`
# via `readFile(process.cwd()/private/imprimes/…)`. Un fichier lu à l'exécution n'est
# PAS tracé par le standalone : sans cette ligne la route rend 404 en prod.
# Hors de `public/` exprès — Next ne sert `private/` par aucun chemin, seule la
# route console (session + rôle + liste blanche) le lit.
# Verrouillé par src/content/__tests__/imprimes-internes.spec.ts.
COPY --from=builder --chown=nextjs:nodejs /app/private ./private

# Prisma migration runtime — schema + migrations + prisma CLI binary.
# Le standalone output exclut prisma/ par défaut, donc on copie explicitement.
#
# Historique 2026-05-17 : tentative `npm install prisma@X` au runner stage
# (commit 82d094b) → fail disque GHA → revert. pnpm symlinks broken empêchait
# `prisma migrate deploy` au boot ; entrypoint catch l'erreur silencieusement
# → drift DB invisible jusqu'au crash admin (incident 2026-05-18).
# Fix 2026-05-18 (audit deploy-unstuck) : install fresh prisma + engines via
# npm dans /tmp/prisma-cli au BUILDER stage (toolchain dispo), puis COPY
# au runner stage. Entrypoint priorise /app/prisma-cli/node_modules/.bin/prisma.
# Les 3 COPY ci-dessous gardés en fallback (Prisma Client runtime via NEXT_…).
COPY --from=builder --chown=nextjs:nodejs /app/prisma ./prisma
COPY --from=builder --chown=nextjs:nodejs /app/node_modules/.bin/prisma ./node_modules/.bin/prisma
COPY --from=builder --chown=nextjs:nodejs /app/node_modules/prisma ./node_modules/prisma
COPY --from=builder --chown=nextjs:nodejs /app/node_modules/@prisma ./node_modules/@prisma

# Audit deploy-unstuck 2026-05-18 — Fresh Prisma CLI standalone copy.
# Permet à l'entrypoint d'exécuter `prisma migrate deploy` au boot avec un
# binaire fonctionnel (vs node_modules/.bin/prisma qui a des symlinks pnpm
# brisés). Cf. block builder stage qui installe via npm dans /tmp/prisma-cli/.
COPY --from=builder --chown=nextjs:nodejs /tmp/prisma-cli /app/prisma-cli

# Entrypoint script : prisma migrate deploy puis node server.js
COPY --chown=nextjs:nodejs scripts/docker-entrypoint.sh ./docker-entrypoint.sh
RUN chmod +x ./docker-entrypoint.sh

# Sharp preinstalled dans builder, copié via standalone deps
# Dossier des PDF de guides (stockage « volume »). L'utilisateur 1001 ne peut pas
# créer /var/data ; un volume nommé neuf reprend le propriétaire du dossier de l'image.
RUN mkdir -p /var/data/guides-reseau && chown nextjs:nodejs /var/data/guides-reseau

# Banque d'images : racine de stockage de la production (getStorageBasePath). Un volume
# nommé commun à l'app et au worker (tous deux uid 1001) reprend ce propriétaire à sa
# première création ; sans ce chown, l'écriture échouerait en EACCES.
RUN mkdir -p /var/data/image-bank && chown nextjs:nodejs /var/data/image-bank

# P-obs-5 — release Sentry = SHA déployé. Une variable Coolify (RUN) prime.
# BUILD_SHA est redéclaré ici : un ARG ne traverse pas les étages. Placé après
# les COPY --from=builder pour que le SHA, qui change à chaque commit, n'invalide
# pas le cache des couches précédentes.
ARG BUILD_SHA
ENV SENTRY_RELEASE=${BUILD_SHA}

USER nextjs

EXPOSE 3000

# Native Docker HEALTHCHECK — does not depend on orchestrator config.
# Pure Node so it always works regardless of which CLI tools are installed.
# start-period 120s lets Next 16 boot + warm Prisma + lazy queues without
# false negatives on first deploy of large bundles.
HEALTHCHECK --interval=30s --timeout=5s --start-period=120s --retries=3 \
  CMD node -e "require('http').get('http://localhost:3000/api/healthz',r=>process.exit(r.statusCode===200?0:1)).on('error',()=>process.exit(1))"

# Entrypoint runs migrate deploy + starts Next standalone server.
ENTRYPOINT ["./docker-entrypoint.sh"]
