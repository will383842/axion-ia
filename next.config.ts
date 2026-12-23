import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs";
import withBundleAnalyzer from "@next/bundle-analyzer";
import createNextIntlPlugin from "next-intl/plugin";
import { readdirSync } from "node:fs";
import { etendreRedirections } from "./src/lib/redirections/etendre";
import { redirectionsAnciensVisuels } from "./src/lib/redirections/anciens-visuels";
import { REDIRECTION_SECTEURS_PRESTATIONS_VIDES } from "./src/lib/redirections/secteurs-prestations-vides";
import { CAS_CONCRETS_AFFICHES } from "./src/content/preuves-sociales";
import { redirectionsAnciensCasConcrets } from "./src/lib/redirections/anciens-cas-concrets";
import { REFONTE } from "./src/lib/refonte/pages";

// next-intl plugin wires `src/i18n/request.ts` so Server Components can
// call `getMessages()` / `getTranslations()` without explicit context.
const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

// Headers de sécurité OWASP — Sprint 21 (M10) + Sprint 24 (B1/B2 durcissement).
//
// Sprint 24 :
//  - Content-Security-Policy n'est PLUS posée ici. Elle est calculée par
//    `src/proxy.ts` per-request avec un nonce (mode strict pour /admin/*,
//    mode soft pour le SSG public). Voir `src/lib/csp.ts`.
//  - Cross-Origin-Embedder-Policy `require-corp` est posée par proxy.ts pour
//    pouvoir varier (`credentialless` fallback si Plausible CORP bug).
// Note : `X-Frame-Options: DENY` n'est PAS dans cette liste universelle — il est
// posé via une source à exclusion (cf. `headers()` plus bas) pour laisser la
// route d'embed widget `/[locale]/carrieres/widget` framable. proxy.ts applique
// la même exclusion côté Edge (cf. `isEmbedPath`).
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value:
      "camera=(), microphone=(), geolocation=(), interest-cohort=(), accelerometer=(), gyroscope=(), magnetometer=(), payment=(), usb=()",
  },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-DNS-Prefetch-Control", value: "on" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
];

// P-310 — Vary header pour CDN (Cloudflare). Permet aux POPs de servir la
// bonne variante (HTML vs RSC payload, prefetch vs full nav, encoding).
// Sans ce header, CF peut servir un payload RSC à un browser qui veut HTML.
const cdnHeaders = [
  {
    key: "Vary",
    value: "RSC, Next-Router-State-Tree, Next-Router-Prefetch, Accept-Encoding",
  },
  // Phase 8.bis bonus — runbook deploy recovery 2026-05-17 §15.3.
  // Header `x-axion-build-sha` exposé sur toutes les routes pour permettre
  // l'assertion `prod SHA === HEAD main` post-deploy (smoke 30+ routes).
  // BUILD_SHA est injecté via build-arg dans le Dockerfile depuis github.sha
  // dans deploy-coolify.yml. Fallback `dev` en local sans build prod.
  {
    key: "x-axion-build-sha",
    value: process.env["BUILD_SHA"] ?? "dev",
  },
];

// Sprint SEO 2026-05-14 — BUILD_TIME stable pour `lastModified` sitemap.
//
// Sans cette injection, `new Date()` dans `app/sitemap.ts` produit un timestamp
// différent à chaque appel (= à chaque page sitemap rendue), ce que Google
// détecte vite (« le site signale tous ses pages comme modifiées alors
// qu'aucun contenu ne change ») → Google arrête de faire confiance au
// `<lastmod>` et le crawl budget se dégrade.
//
// Solution : un seul timestamp ISO figé au build, propagé via `next.config.ts`
// `env`. Webpack DefinePlugin remplace `process.env.BUILD_TIME` partout dans
// le code par la valeur littérale au build (non préfixé `NEXT_PUBLIC_` → reste
// strictement côté serveur Node.js, pas inliné dans les bundles client).
//
// Ordre de fallback :
//   1. `process.env.BUILD_TIME` set par le CI/CD (Coolify/GHActions injecte
//      `BUILD_TIME=$(date -u +%Y-%m-%dT%H:%M:%SZ)` ou hash commit timestamp)
//   2. À défaut → `new Date().toISOString()` évalué une fois au chargement de
//      `next.config.ts` (= une fois par build, partagé par toutes les pages
//      sitemap du même build). Fallback safe en dev local.
const BUILD_TIME_ISO = process.env.BUILD_TIME ?? new Date().toISOString();

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Fix workspace-root mis-detection (2026-06-02). Le home dir `C:\Users\willi`
  // est lui-même un projet pnpm (package.json + pnpm-lock.yaml + pnpm-workspace
  // .yaml). Sans `turbopack.root`, Next/Turbopack remonte les lockfiles et
  // choisit ce home dir comme racine workspace → lit/écrit un cache `.next`
  // corrompu à la mauvaise racine (SyntaxError `JSON.parse` → 500 sur TOUTES
  // les routes en dev). On épingle la racine sur le dossier projet.
  // Dev-only (Turbopack) — le build prod utilise `next build --webpack` et
  // ignore cette clé.
  turbopack: {
    root: import.meta.dirname,
  },
  // Expose BUILD_TIME au runtime serveur via DefinePlugin. Non `NEXT_PUBLIC_`,
  // donc accessible UNIQUEMENT dans les Server Components / route handlers
  // (sitemap.ts). N'est PAS inliné dans les bundles client.
  env: {
    BUILD_TIME: BUILD_TIME_ISO,
    // P-obs-5 : release Sentry du navigateur = SHA du build (même valeur que
    // `SENTRY_RELEASE` du runtime). NEXT_PUBLIC_ : inlinée dans le bundle client
    // (un SHA de commit public, pas un secret). `dev` hors build d'image.
    NEXT_PUBLIC_SENTRY_RELEASE: process.env["SENTRY_RELEASE"] ?? process.env["BUILD_SHA"] ?? "dev",
  },
  // P1-22 (audit re-run 2026-05-15 AGENT 7) — compress: false.
  // Caddy 2 compresse avec brotli 9 + zstd + gzip 6 en amont (Caddyfile
  // `encode { zstd ; br 9 ; gzip 6 ; minimum_length 4096 }`). Garder Next
  // compress: true = double compression CPU-coûteuse (Next re-gzip → Caddy
  // décompresse + re-compresse en brotli). Le passage à false économise
  // ~5-8 % CPU avg 24h selon AGENT 7 §7.11 P1-3.
  compress: false,
  // 2026-10-08 — vérification des types SORTIE de `next build` au déploiement seulement
  // (`SKIP_NEXT_TYPECHECK=true`, posé par deploy-coolify.yml) : elle y coûtait 2 min sur le
  // chemin critique. Elle n'est PAS supprimée : le job `typecheck` du même workflow la refait EN
  // PARALLÈLE (`pnpm typecheck`, même tsc strict) et la mise en ligne l'attend (`deploy` a
  // `needs: [build, typecheck]`), donc une erreur de types bloque toujours la mise en ligne.
  // 2026-11-08 (CI-LOT1) : Gate B (ci.yml, étape Build) pose aussi `SKIP_NEXT_TYPECHECK=true` ;
  // « Gate A · per-commit », contexte EXIGÉ, y refait `pnpm typecheck` sur le même commit.
  // Partout ailleurs (dev, Gate C), le build garde sa vérification.
  typescript: { ignoreBuildErrors: process.env.SKIP_NEXT_TYPECHECK === "true" },
  // P-508 — explicite (déjà default false en Next 16, mais clarté config).
  productionBrowserSourceMaps: false,
  // P-302 — build artifact léger pour Docker Hetzner standalone.
  output: "standalone",
  // Recovery build OOM 2026-06-08 — désactive le cache webpack en build de
  // PROD. Le cache (mémoire + disque) retient tous les modules compilés pour
  // accélérer les builds incrémentaux ; en CI on repart TOUJOURS d'un cache
  // vide (build Docker propre), donc on ne perd aucune vitesse, mais on évite
  // de garder ~17,6k routes de modules en mémoire pendant la compilation →
  // réduit le pic heap. Recommandé par le guide mémoire Next (« Disable
  // Webpack cache »). Build only (`!dev`), dev inchangé.
  webpack: (config, { dev }) => {
    if (!dev && config.cache) {
      config.cache = false;
    }
    return config;
  },
  // P-400 — verrouille les deps Server-only contre tout leak vers le client.
  // Si un import client utilise par erreur l'un de ces paquets, le build fail
  // explicitement au lieu d'embarquer ~200-500 KB de code Node.js dans le
  // bundle browser.
  serverExternalPackages: [
    "@prisma/client",
    "prisma",
    "argon2",
    "bullmq",
    "ioredis",
    "otplib",
    "sharp",
    "heic-convert",
    "libheif-js",
    "pino",
    "@react-email/render",
    "nodemailer",
    // isomorphic-dompurify dépend de jsdom qui charge des assets statiques
    // (browser/default-stylesheet.css). Si bundlé par webpack, ces assets
    // ne sont pas copiés dans `.next/standalone` → ENOENT au build SSG.
    // Externaliser → Node loader natif depuis node_modules → assets résolus.
    "isomorphic-dompurify",
    "jsdom",
  ],
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: [
      // Unsplash : portraits clients testimonials home (libres de droits Unsplash License)
      { protocol: "https", hostname: "images.unsplash.com" },
    ],
    // D4 cert 2026-05-08 — anti-pattern Next 16 self-hosted : default
    // minimumCacheTTL = 60 sec → invalidation transforms AVIF/WebP toutes
    // les minutes côté disk cache, pression I/O CX/CPX32 inutile. Cible
    // doctrine = 1 an immutable (les hashes URL `next/image` garantissent
    // invalidation sur changement de source).
    minimumCacheTTL: 31536000,
    // Adresses locales versionnées (?v=<empreinte>, withImageVersion, #2639) :
    // sans localPatterns, Next 16 n'accepte que `search: ""` et répond 400 sur
    // /_next/image. `search` est omis exprès sur la banque d'images : l'empreinte
    // varie par image (comparaison exacte côté Next).
    localPatterns: [
      { pathname: "**", search: "" }, // défaut conservé : chemins nus
      { pathname: "/image-bank/**" },
      { pathname: "/images/**" },
      // Photos de ville : même nom de fichier, contenu refait. Version exacte
      // (VERSION_PHOTOS_VILLES, src/content/villes/hero-images-map.ts).
      { pathname: "/villes-hero/**", search: "?v=4" },
      // ?v=3 et ?v=2 gardées le temps que les pages déjà en cache disparaissent (sinon 400).
      { pathname: "/villes-hero/**", search: "?v=3" },
      { pathname: "/villes-hero/**", search: "?v=2" },
    ],
    // ?v= est libre sur la banque d'images : on plafonne le cache disque de
    // /_next/image (sinon 50 % du disque libre, gardé 1 an) pour qu'on ne puisse
    // pas le remplir avec des adresses inventées. Recommandation Opus, PR #2684.
    maximumDiskCacheSize: 2_000_000_000,
  },
  experimental: {
    // Recovery build OOM 2026-06-08 — la compilation webpack (`next build
    // --webpack`) de ~17,6k routes SSG plafonnait le heap JS (6144 Mo) et
    // OOM'ait AVANT même la génération des pages (phase « Creating an optimized
    // production build »). Flag officiel Next ≥15 (low-risk) : réduit le pic
    // mémoire webpack au prix d'un build légèrement plus long. Cf. guide
    // node_modules/next/dist/docs/01-app/02-guides/memory-usage.md.
    webpackMemoryOptimizations: true,
    // 🔴 Recovery build OOM 2026-08-12 — MÊME symptôme qu'en juin (heap 6144 Mo
    // saturé en phase « Creating an optimized production build », deux builds
    // consécutifs en échec), alors que TOUTES les parades de juin étaient déjà
    // en place. Cause trouvée dans le guide mémoire officiel :
    //
    //   « [Le webpack build worker] est activé PAR DÉFAUT si votre application
    //     n'a PAS de configuration webpack personnalisée [...]. Si vous avez une
    //     configuration webpack personnalisée, activez-le explicitement via
    //     `experimental.webpackBuildWorker: true`. »
    //
    // Or le correctif de juin a précisément AJOUTÉ une fonction `webpack()` (pour
    // désactiver le cache) — ce qui a, du même geste, désactivé silencieusement
    // le build worker. Le correctif anti-OOM avait donc désarmé la protection
    // anti-OOM native de Next, et le gain net s'est effacé dès que la base de
    // code a regrossi.
    //
    // Le worker isole la compilation dans un processus Node séparé : le pic de
    // la compilation ne partage plus le heap du processus principal. C'est le
    // levier qui manquait, et il ne touche PAS au plafond de tas (Dockerfile).
    // Ce plafond a été relevé de 8192 à 9728 Mo le 17/12/2026 (contenu villes/copy, #3943 :
    // pic 7602/8233 Mo ; runner 12,2/15,6 Go). Il avait été relevé de 6144 à 8192 Mo le 29/10/2026 : le compile
    // webpack plantait (OOM à 5,73 Go / 6 Go, runs 40855519281 et 40865229540),
    // le pic runner mesuré à 6 Go était de 9,5 Go sur 15,6 Go, et le site n'a
    // plus que 2829 pages SSG (contre 17,6k). L'ancienne mise en garde « ~15-16
    // Go de RSS » datait de l'époque des 17,6k pages.
    //
    // ⚠️ La doc note une incompatibilité possible avec certains plugins webpack
    // personnalisés. Ici la config custom se borne à `config.cache = false` :
    // aucun plugin, donc risque faible.
    // ⚠️ Incompatible avec `next build --experimental-debug-memory-usage` : si
    // un jour il faut profiler la mémoire du build, désactiver ce flag le temps
    // de la mesure.
    webpackBuildWorker: true,
    // ViewTransition disabled until we actually wrap route transitions in
    // <ViewTransition>. The flag alone changes Next's navigation behavior
    // (waits for render before swap) and adds perceived latency without
    // any visual benefit. Re-enable when we adopt the API explicitly.
    // viewTransition: true,
    // PPR (Partial Prerendering) deferred — needs per-route Suspense
    // boundaries before flipping. Re-evaluate Sprint 17 after server
    // actions land.
    // ppr: "incremental",
    //
    // Sprint 24bis (2026-05-14) — fix render-blocking-resources LHCI gate.
    // Next 16 app-router prod : inline les CSS imports directement dans
    // <style> dans le <head> au lieu de générer des <link rel="stylesheet">
    // synchrones (render-blocking par défaut). Élimine la cause unique des
    // 1-2 ressources render-blocking détectées par Lighthouse sur toutes les
    // pages stratégiques (audit Web Vitals 2026-05-08 + run LHCI 25856318570).
    //
    // Trade-off : le HTML grossit (~5-10 KB de CSS inline par route SSG)
    // mais Cloudflare Brotli compresse bien le CSS répété, et on évite 1
    // round-trip critique (FCP/LCP gain ~50-150 ms p75 selon URL).
    //
    // Natif Next 16 — pas de dep externe (vs `optimizeCss` qui nécessite
    // critters/beasties peer). App-router prod only (no-op en dev).
    inlineCss: true,
    optimizePackageImports: [
      "lucide-react",
      "@radix-ui/react-accordion",
      "@radix-ui/react-checkbox",
      "@radix-ui/react-dialog",
      "@radix-ui/react-dropdown-menu",
      "@radix-ui/react-label",
      "@radix-ui/react-popover",
      "@radix-ui/react-radio-group",
      "@radix-ui/react-select",
      "@radix-ui/react-separator",
      "@radix-ui/react-slider",
      "@radix-ui/react-slot",
      "@radix-ui/react-switch",
      "@radix-ui/react-tabs",
      "@radix-ui/react-tooltip",
    ],
    // Sprint X.2 (Booking V1) — Server Actions cross-origin guard (Agent 8 P0-4).
    // Liste blanche stricte des origins autorisées à invoquer une Server Action.
    // En dev, Next ajoute automatiquement `localhost:PORT` — pas besoin de l'ajouter ici.
    serverActions: {
      allowedOrigins: ["axion-ia.com", "www.axion-ia.com"],
      // Candidature emploi : upload CV (≤ 8 Mo) en multipart Server Action.
      // Défaut Next = 1 Mo → relevé à 10 Mo (marge headers/champs au-delà du fichier).
      // Lot 39 (pièces d'apporteur depuis un téléphone) : 28 Mo — 25 Mo de fichier + enveloppe.
      // ADR 0063 (documents du projet, 2026-10-01) : 16 Mo — un fichier de 15 Mo
      // au plus + l'enveloppe multipart. Réglage GLOBAL de Next (inévitable sans
      // route dédiée) : TOUTE action serveur accepte désormais 16 Mo de corps.
      // ⚠️ `allowedOrigins` ne protège PAS de cela : il compare l'en-tête `Origin`
      // à `Host`, ce qui arrête une requête croisée d'un NAVIGATEUR, pas un client
      // hors navigateur (curl, script), qui pose l'`Origin` qu'il veut. Le seul
      // rempart d'une action reste sa propre garde (session, rôle, validation).
      bodySizeLimit: "28mb",
    },
    // ADR 0063 — la page du projet passe par `src/proxy.ts`, qui met le corps
    // en mémoire et le TRONQUE au-delà de 10 Mo par défaut (Next 16.3,
    // `proxyClientMaxBodySize.md`) : un fichier de 12 Mo arriverait coupé. Même
    // valeur que `bodySizeLimit`. Test :
    // `src/features/dossier-client/documents/__tests__/la-limite-de-corps-laisse-passer-quinze-mo.spec.ts`.
    proxyClientMaxBodySize: "28mb",
  },
  // React Compiler deferred (PERF-004) — requires `babel-plugin-react-compiler`
  // devDep + Babel takeover that slows Turbopack builds. Re-evaluate Sprint 17
  // when we measure RUM baseline. Until then, Next 16's SWC optimizer + manual
  // memoization in hot paths are sufficient.
  // reactCompiler: true,
  // Sprint 14.10.8 (Will 2026-05-12) — Redirects 301.
  // `/audit/process` (ancien slug refactoré en `/audit/cible`) → 301 propre
  // au niveau edge, sans frapper le rendu Next. Évite que `routing.pathnames`
  // expose l'URL legacy au sitemap auto + au crawler.
  async redirects() {
    return etendreRedirections(
      [
        // Anciennes images de partage → cartes `/api/og` (301, fichiers conservés).
        ...redirectionsAnciensVisuels(),
        // Ancienne fiche PDF d'apporteur retirée du dépôt public (PR #2399) : les e-mails déjà
        // envoyés pointaient dessus. 302 (temporaire, pas mis en mémoire) vers la page publique
        // des apporteurs, plutôt qu'un 404 sec ; la fiche actuelle s'ouvre par le lien personnel.
        {
          source: "/documents/apporteurs/comment-ca-marche.pdf",
          destination: "/fr/apporteur-affaires",
          statusCode: 302,
        },
        // V2-10 PR-4 (2026-11-20) : l'ancien formulaire de l'Observatoire est fermé, le Score IA
        // TPE-PME (servi à /fr/diagnostic) devient le seul canal. 301 explicite (pas `permanent`,
        // qui donne un 308). Ni la page, ni le formulaire, ni aucune donnée ne sont supprimés.
        // L'EN (désactivé) atterrit sur la cible FR, comme le fait déjà le proxy pour tout /en/*.
        // Garde : tests/unit/redirects/observatoire-participer.spec.ts.
        {
          source: "/:locale(fr|en)/observatoire-ia/participer",
          destination: "/fr/diagnostic#observatoire",
          statusCode: 301,
        },
        {
          source: "/observatoire-ia/participer",
          destination: "/fr/diagnostic#observatoire",
          statusCode: 301,
        },
        // Auteur des articles (décision de Williams, 02/12/2026) : l'ancienne URL d'auteur du
        // personnage « Manon » (404 jusqu'ici) renvoie en 301 vers la fiche de Williams Jullin.
        // Aucune page n'est supprimée (`/fr/equipe/manon` reste servie). L'EN (désactivé)
        // atterrit sur la cible FR, comme le fait le proxy pour tout /en/*.
        // Garde : tests/unit/seo/auteur-articles-williams.spec.ts.
        {
          source: "/:locale(fr|en)/blog/auteur/manon",
          destination: "/fr/equipe/williams",
          statusCode: 301,
        },
        {
          source: "/:locale(fr|en)/blog/author/manon",
          destination: "/fr/equipe/williams",
          statusCode: 301,
        },
        // Cas concrets éteints (2026-11-08, retrait juridique) : URLs déjà indexées → 301 vers la
        // page la plus proche (/fr/methodologie), plutôt qu'un 404 sec. Les notFound() des pages
        // restent en filet. Les redirections ne sont posées que tant que l'interrupteur
        // `CAS_CONCRETS_AFFICHES` est à false. ⚠️ Une 301 est mise en mémoire par les navigateurs
        // et par Google : même si l'interrupteur repasse à true et que ces règles disparaissent
        // de la config, ceux qui l'ont déjà vue continueront d'être renvoyés vers /fr/methodologie
        // (purge du cache navigateur / réexploration Google nécessaires pour revenir en arrière).
        // Refonte 2027, clé « cas-concrets » allumée : le nouveau hub et ses pages sont joignables, seules les
        // adresses des ANCIENS cas restent en 301 (`src/lib/redirections/anciens-cas-concrets.ts`).
        // Garde : src/content/__tests__/cas-concrets-eteints.spec.ts.
        ...(CAS_CONCRETS_AFFICHES
          ? []
          : redirectionsAnciensCasConcrets(
              (REFONTE.pages["cas-concrets"] as string) === "nouvelle",
            )),
        // ⛔ R7 (08/11/2026, ordre de Williams : plus aucun prix public hors Journée IA à
        // 1 490 € HT). Fichiers STATIQUES de `public/` porteurs de prix : servis hors du
        // middleware et des pages, l'interrupteur `PRIX_PUBLICS_AFFICHES` ne les atteint pas.
        // Une redirection TEMPORAIRE passe AVANT le système de fichiers : elle les masque sans les
        // supprimer (un QR imprimé, un e-mail déjà envoyé y pointent).
        //   · `/catalogue/*` — le feuilletoir : un prix par offre, p. 36 « Tous nos tarifs ».
        //     `:path+` exige un segment : `/catalogue` nu reste au middleware (→ /fr/catalogue,
        //     qui redirige elle-même tant que les prix sont masqués).
        //   · le PDF « Devenir apporteur d'affaires » : commissions et prix de vente.
        // Garde : `src/content/__tests__/fichiers-publics-a-prix-masques.spec.ts`.
        // Les fichiers vivent désormais sous docs/pdf-hors-ligne-certification/ (ils ne sont plus
        // dans public/) : la redirection est donc un filet pour les anciennes adresses, pas un
        // masque. Pour rétablir : retirer ces entrées, REMETTRE les fichiers dans public/ depuis
        // l'archive, ET repasser l'interrupteur (décision Williams).
        // Entrée explicite `/catalogue/index.html` conservée : exigée par
        // tests/unit/ci/public-sans-certification-ni-opco.spec.ts (le motif `:path+` la couvre aussi).
        {
          source: "/catalogue/index.html",
          destination: "/fr/formations",
          permanent: false,
        },
        {
          source: "/catalogue/:path+",
          destination: "/fr/formations",
          // 307 et non 308 : masquage réversible (R7) ; une 308 se met en cache pour
          // toujours et survivrait au rétablissement.
          permanent: false,
        },
        {
          source: "/imprimes/devenir-apporteur-d-affaires-axion-ia.pdf",
          destination: "/fr/apporteur-affaires",
          // 307 et non 308 : masquage réversible (R7) ; une 308 se met en cache pour
          // toujours et survivrait au rétablissement.
          permanent: false,
        },
        // Alias de vocabulaire pour les apporteurs d'affaires (LinkedIn, 09/2026).
        // Les publications disent « apporteur d'affaires » ; l'ecart avec une URL
        // qui dit « commercial » se voit, et c'est le vocabulaire que Will a
        // demande d'aligner (plan-recrutement-apporteurs-daffaires.md §3.2).
        //
        // 🔴 CE QU'ON NE FAIT PAS : renommer `/devenir-commercial-ia`. Cette URL
        // n'est pas une page, c'est un module : elle porte le JobPosting Google
        // for Jobs, 40 pages de villes et les 301 des villes T3/T4 vers leur hub,
        // trois fichiers de sitemap, et le referencement de « devenir commercial
        // IA » — la requete reellement tapee. La renommer produirait une cascade
        // de 404 sur des URLs indexees.
        //
        // On AJOUTE donc une entree courte qui redirige vers l'existant. Les deux
        // vivent, aucune ne casse. Le formulaire de candidature reste unique :
        // meme `/apporteur-affaires-independant-formation-ia-entreprise` y envoie.
        //
        // ⚠️ Ne pas ajouter ces deux chemins a un sitemap : une URL qui repond 301
        // n'a rien a y faire, seule la destination s'indexe.
        // 2026-10-19 : deux offres d'emploi dont l'adresse citait la certification
        // qualité changent de slug (retrait des mentions Qualiopi) : 301 pour les
        // liens et les index existants.
        {
          source: "/:locale(fr|en)/carrieres/responsable-qualite-qualiopi",
          destination: "/:locale/carrieres/responsable-qualite",
          permanent: true,
        },
        // 2026-11-18 : les 3 offres consacrées au financement sont archivées (poste qu'Axion-IA
        // ne propose pas) : 301 permanent vers le hub carrières, anciens slugs compris (un seul
        // saut, pas de chaîne). La page renvoie aussi 404 pour toute offre `archived`.
        {
          source:
            "/:locale(fr|en)/carrieres/:slug(assistant-financements-qualiopi|assistant-financements|assistant-dossiers-financement-clients|charge-subventions)",
          destination: "/fr/carrieres",
          permanent: true,
        },
        {
          source:
            "/:locale(fr|en)/carrieres/:slug(assistant-financements|assistant-dossiers-financement-clients|charge-subventions)/postuler",
          destination: "/fr/carrieres",
          permanent: true,
        },
        // 2026-11-29 (décision de Will) : l'offre « Commercial·e terrain B2B » est retirée
        // (elle fait doublon avec le parcours apporteur d'affaires). 301 direct vers la page
        // apporteur, FR comme EN (EN désactivé) et sans préfixe de langue. La ligne en base
        // n'est pas supprimée : elle passe en statut `archived` (candidatures conservées).
        // La destination contient « apporteur » : `etendreRedirections` la laisse telle
        // quelle (règles apporteur intouchables), d'où les formes sans langue explicites.
        {
          source: "/:locale(fr|en)/carrieres/business-developer-ia",
          destination: "/fr/apporteur-affaires",
          statusCode: 301,
        },
        {
          source: "/carrieres/business-developer-ia",
          destination: "/fr/apporteur-affaires",
          statusCode: 301,
        },
        {
          source: "/:locale(fr|en)/carrieres/business-developer-ia/postuler",
          destination: "/fr/apporteur-affaires",
          statusCode: 301,
        },
        {
          source: "/carrieres/business-developer-ia/postuler",
          destination: "/fr/apporteur-affaires",
          statusCode: 301,
        },
        // 2026-12-03 (fiche L5) : le formulaire court des apporteurs est supprimé, donc sa page
        // « merci » aussi. 301 permanent vers la réservation de l'échange en visio ; la
        // destination contient « apporteur » (forme explicite sans langue, comme ci-dessus).
        {
          source: "/:locale(fr|en)/apporteur-affaires/merci",
          destination: "/fr/appel/apporteur?depuis=ancien-merci",
          permanent: true,
        },
        {
          source: "/apporteur-affaires/merci",
          destination: "/fr/appel/apporteur?depuis=ancien-merci",
          permanent: true,
        },
        // 2026-11-18 : la page « financement OPCO / France Travail » est retirée du site
        // (décision du dirigeant). 301 permanent vers le catalogue des formations ; ne pas
        // recréer la page ni ses liens (garde : tests/unit/ci/page-financement-retiree.spec.ts).
        {
          source: "/:locale(fr|en)/financement-opco-france-travail",
          destination: "/fr/formations",
          permanent: true,
        },
        {
          source: "/:locale(fr|en)/apporteur/candidature",
          destination: "/:locale/devenir-commercial-ia/candidature",
          permanent: true,
        },
        {
          source: "/:locale(fr|en)/apporteur",
          destination: "/:locale/apporteur-affaires-independant-formation-ia-entreprise",
          permanent: true,
        },
        // Taxonomies blog SUPPRIMÉES (tag/secteur/service/taille/auteur) — leurs
        // routes n'existent plus, toute URL résiduelle connue de Google servait un
        // 404 sec (vérifié en prod le 2026-08-01, audit indexation GSC). 301 de
        // consolidation vers le hub /blog : convertit le budget de crawl gaspillé
        // en signal permanent. `:rest*` couvre aussi les hubs nus (/blog/tag).
        // La taxonomie VIVANTE (/blog/categorie) n'est PAS dans le motif.
        {
          source: "/:locale(fr|en)/blog/:taxo(tag|secteur|service|taille|auteur)/:rest*",
          destination: "/:locale/blog",
          permanent: true,
        },
        // Pagination blog `?page=N` → `/blog/page/N` : déplacée dans `src/proxy.ts`
        // (`lib/blog/redirection-pagination.ts`). Une règle de configuration recopiait
        // `?page=N` vers la destination (doublon d'adresse) et ratait N = 10 à 19.
        // Adresses inventées par la génération de texte (article « ateliers-ia-nimes-pme ») :
        // `/fr/cadrage` et `/fr/devis` n'ont jamais été des pages → 404 sur deux liens du plan.
        // Elles pointent désormais vers les vraies pages (réservation d'appel, demande de devis).
        {
          source: "/fr/cadrage",
          destination: "/fr/appel",
          permanent: true,
        },
        {
          source: "/fr/devis",
          destination: "/fr/demande-devis",
          permanent: true,
        },
        // Boilerplate presse : le TXT statique de `public/press/` est retiré au
        // profit d'une génération depuis les SSOT (`/api/presse/boilerplate`).
        // Le fichier figé avait divergé du site — il annonçait « fondé en 2024 »
        // quand le JSON-LD publie `foundingDate: 2026`. Redirection permanente
        // plutôt que 404 : des journalistes ont pu enregistrer le lien depuis la
        // salle de presse. `permanent: true` ⇒ 308 (vérifié en recette), pas 301.
        {
          source: "/press/axion-ia-boilerplate-fr-en.txt",
          destination: "/api/presse/boilerplate",
          permanent: true,
        },
        // Suppression page /reserver (Will 2026-06-26) — le calendrier de booking
        // est retiré ; toute prise de contact passe désormais par /appel
        // (réservation d'un appel) ou /contact. 301 vers /appel pour préserver les
        // liens entrants (favoris, chatbot historique, backlinks). Le pathname
        // `/reserver` a été retiré de routing.ts → cette règle edge porte le SEO.
        {
          source: "/fr/reserver",
          destination: "/fr/appel",
          permanent: true,
        },
        // Tour France IA (2026-10-27) : la landing quitte `/tourdefrance-ia` pour
        // `/tour-france-ia`, et sa page de visio `/fr/appel/tour-de-france-ia` pour
        // `/fr/appel/tour-france-ia`. Les anciennes adresses ont été publiées du 26 au
        // 27/10 : ne JAMAIS retirer ces 308. Les redirections de `next.config`
        // passent AVANT le proxy : la règle 0bis ne les localise pas en
        // `/fr/tourdefrance-ia`. Gardées par `src/app/tour-france-ia/__tests__/`.
        // Tour France IA éteint (2026-12-13) : variantes de langue vers la Journée IA.
        {
          source: "/:locale(fr|en)/tour-france-ia/:path*",
          destination: "/fr/journee-ia",
          permanent: true,
        },
        {
          source: "/:locale(fr|en)/tour-france-ia",
          destination: "/fr/journee-ia",
          permanent: true,
        },
        {
          source: "/tourdefrance-ia",
          destination: "/tour-france-ia",
          permanent: true,
        },
        {
          source: "/tourdefrance-ia/:path*",
          destination: "/tour-france-ia/:path*",
          permanent: true,
        },
        {
          source: "/fr/appel/tour-de-france-ia",
          destination: "/fr/appel/tour-france-ia",
          permanent: true,
        },
        {
          source: "/sitemap-tourdefrance-ia.xml",
          destination: "/sitemap-tour-france-ia.xml",
          permanent: true,
        },
        // Tunnel apporteurs : `/facebook` → `/apporteur-affaires` (Will 2026-09-04).
        // L'URL partait dans les publicités Meta ; le mot « facebook » n'y disait
        // rien au prospect et ne qualifiait pas le sujet. La redirection est
        // PERMANENTE et couvre `/facebook/merci` (`:rest*`) : des liens ont pu
        // circuler entre la mise en ligne du 2026-09-03 et ce renommage.
        // ⚠️ Le canal d'attribution reste `facebook` (`LEAD_APPORTEUR_SOURCE`) —
        // seul le slug public change.
        // `/facebook/merci` : page merci supprimée (L5) → réservation de la visio,
        // en UN saut, donc AVANT la règle générique `:rest*`.
        {
          source: "/:locale(fr|en)/facebook/merci",
          destination: "/fr/appel/apporteur?depuis=ancien-merci",
          permanent: true,
        },
        {
          source: "/:locale(fr|en)/facebook/:rest*",
          destination: "/:locale/apporteur-affaires/:rest*",
          permanent: true,
        },
        {
          source: "/:locale(fr|en)/facebook",
          destination: "/:locale/apporteur-affaires",
          permanent: true,
        },
        // Slug EN legacy de l'ancien /reserver (`/book`) → /appel EN (`/book-a-call`).
        // Pendant que EN est désactivé, proxy.ts (mapEnToFr) 301 déjà /en/book →
        // /fr/appel ; cette règle couvre le cas EN réactivé.
        {
          source: "/en/book",
          destination: "/en/book-a-call",
          permanent: true,
        },
        // Refonte offre AXION (2026-07, PR #327) PUIS refonte catalogue
        // 2026-07-19 (générales / métiers / secteurs). Les destinations des
        // anciens slugs (pré-#327) sont REMAPPÉES directement vers le catalogue
        // actuel pour éviter les 301 chaînés (ancien → AXION → actuel).
        ...[
          ["ia-express", "ia-pour-bien-commencer"],
          ["art-du-prompt", "ia-pour-les-equipes"],
          ["ia-securite", "ia-pour-bien-commencer"],
          ["ia-conformite", ""],
          ["ia-fondamentaux", "ia-pour-bien-commencer-journee"],
          ["ia-commercial", "ia-pour-les-commerciaux"],
          ["ia-au-bureau", "ia-pour-les-equipes"],
          ["ia-integration-metier", "ia-pour-les-equipes"],
          ["ia-commercial-avance", "ia-pour-les-commerciaux"],
          ["claude-decouverte", "ia-pour-bien-commencer"],
          ["claude-createur", "ia-pour-les-equipes"],
          ["claude-architecte", "ia-pour-l-automatisation"],
          // Sans équivalent direct → hub /formations
          ["ia-sur-le-terrain", ""],
          ["automatisations-decouverte", "ia-pour-l-automatisation"],
          ["ia-transformation-equipe", "seminaire-ia-toute-l-entreprise-1j"],
          ["agents-automatisations", "ia-pour-l-automatisation"],
          ["agents-automatisations-avance", "ia-pour-l-automatisation"],
        ].map(([from, to]) => ({
          source: `/fr/formations/${from}`,
          destination: to ? `/fr/formations/${to}` : "/fr/formations",
          permanent: true,
        })),
        // Refonte catalogue 2026-07-19 (Will) — les 17 formations AXIONs (hors
        // séminaire, conservé) sont remplacées par les 21 nouvelles (4 générales,
        // 9 métiers, 8 secteurs). 301 de chaque ancien slug vers la formation la
        // plus proche, ou vers le hub.
        ...[
          ["bien-demarrer-avec-l-ia-4h", "ia-pour-bien-commencer"],
          ["bien-demarrer-avec-l-ia-journee-7h", "ia-pour-bien-commencer-journee"],
          ["prompts-avances-et-assistants-ia-4h", "ia-pour-les-equipes"],
          ["gagner-du-temps-au-quotidien-avec-l-ia-7h", "ia-pour-les-equipes"],
          ["claude-prise-en-main-complete-7h", "ia-pour-bien-commencer-journee"],
          ["claude-maitrise-avancee-et-autonomie-2j", "ia-pour-les-equipes"],
          ["claude-code-creer-un-projet-3j", "ia-pour-l-it"],
          ["ia-act-conformite-et-securite-7h", ""],
          ["referent-ia-piloter-gouvernance-ia-7h", ""],
          ["ia-rh-recrutement-talents-7h", "ia-pour-les-rh"],
          ["ia-assistanat-mails-comptes-rendus-documents-7h", "ia-pour-les-equipes"],
          ["ia-marketing-contenus-seo-image-de-marque-7h", "ia-pour-le-marketing"],
          ["ia-vente-prospection-developpement-commercial-7h", "ia-pour-les-commerciaux"],
          ["ia-finance-reporting-analyses-pilotage-7h", "ia-pour-la-finance"],
          ["ia-supply-chain-achats-stocks-7h", "ia-pour-les-achats"],
          ["conduite-du-changement-ia-7h", ""],
          ["deployer-l-ia-en-entreprise-2j", "ia-pour-l-automatisation"],
        ].map(([from, to]) => ({
          source: `/:locale(fr|en)/formations/${from}`,
          destination: to ? `/:locale/formations/${to}` : "/:locale/formations",
          permanent: true,
        })),
        // Refonte 2026-07-19 — l'axe durée disparaît : les 4 listings
        // /formations/duree/<slug> 301 vers le hub (les 2 listings par catégorie
        // /formations/metiers et /formations/secteurs les remplacent).
        {
          source: "/:locale(fr|en)/formations/duree/:path*",
          destination: "/:locale/formations",
          permanent: true,
        },
        // FAQ — slugs legacy faibles → slugs keyword-rich (perfection FAQ 2026-05-31).
        // 301 pour préserver toute URL déjà connue de Google. Cf. FAQ_GLOBAL ids.
        {
          source: "/:locale(fr|en)/faq/definition",
          destination: "/:locale/faq/definition-axion-ia",
          permanent: true,
        },
        {
          source: "/:locale(fr|en)/faq/modules",
          destination: "/:locale/faq/les-3-modules-axion-ia",
          permanent: true,
        },
        {
          source: "/:locale(fr|en)/faq/tools",
          destination: "/:locale/faq/outils-ia",
          permanent: true,
        },
        {
          source: "/:locale(fr|en)/faq/billing",
          destination: "/:locale/faq/facturation",
          permanent: true,
        },
        // 2026-12-02 (SEO) — pages croisées /secteurs/<secteur>/<prestation> (50 URLs) quasi
        // vides en production (~1 400 caractères) alors que des épingles Pinterest y envoient du
        // public : 301 vers le pilier /secteurs/<secteur> (complet). Les croisées sont aussi
        // retirées du sitemap et des liens internes. Retour : cf. PR « seo/secteurs-prestations-vides ».
        // `etendreRedirections` génère les formes /fr, /en et sans langue en un seul saut.
        REDIRECTION_SECTEURS_PRESTATIONS_VIDES,
        {
          source: "/:locale(fr|en)/faq/secteurs",
          destination: "/:locale/faq/secteurs-ia",
          permanent: true,
        },
        {
          source: "/:locale(fr|en)/faq/data-security",
          destination: "/:locale/faq/securite-donnees-ia",
          permanent: true,
        },
        {
          source: "/:locale(fr|en)/audit/flash",
          destination: "/:locale/audit/tpe-1-jour",
          permanent: true,
        },
        {
          source: "/:locale(fr|en)/audit/process",
          destination: "/:locale/audit/cible",
          permanent: true,
        },
        // 2026-11 (décision de Will) — doublons de contenu que Google hésitait à départager :
        //   · /formations/entreprise (landing « toutes nos formations ») → le hub /formations ;
        //   · /formations/tarifs (grille) → la page /tarifs, seule page tarifs.
        // 301 permanent. La source `/en/...` pointe DIRECTEMENT vers `/fr/...` (EN désactivé) :
        // un seul saut, jamais EN → FR → destination. Les formes sans préfixe locale sont
        // aplaties par `src/lib/legacy-redirects.ts` (proxy). Les fichiers de page restent dans
        // le dépôt (gardes qui les lisent) mais ne sont plus servis : la redirection passe avant.
        // Garde : src/lib/legacy-redirects.test.ts.
        {
          source: "/:locale(fr|en)/formations/entreprise",
          destination: "/fr/formations",
          permanent: true,
        },
        {
          source: "/:locale(fr|en)/formations/tarifs",
          destination: "/fr/tarifs",
          permanent: true,
        },
        {
          source: "/en/training/pricing",
          destination: "/fr/tarifs",
          permanent: true,
        },
        // /sitemap.xml → /sitemap-index.xml (Sprint X bugs SEO 2026-05-14).
        // Next 16 réserve `/sitemap.xml` à la convention metadata `app/sitemap.ts`
        // qui ne génère que `/sitemap/<id>.xml` (pas d'index racine). On expose
        // l'index à `/sitemap-index.xml` et on redirige 301 le chemin canonique
        // pour les outils qui sondent encore /sitemap.xml par habitude
        // (Bing, vieux crawlers, scripts externes).
        {
          source: "/sitemap.xml",
          destination: "/sitemap-index.xml",
          permanent: true,
        },
        {
          source: "/:locale(fr|en)/audit/cibl%C3%A9",
          destination: "/:locale/audit/cible",
          permanent: true,
        },
        {
          source: "/:locale(fr|en)/audit/ciblé",
          destination: "/:locale/audit/cible",
          permanent: true,
        },
        // Nettoyage doublons/cannibalisation blog Grenoble 2026-07-03 (audit contenu).
        // Le moteur avait généré, sur les mêmes mots-clés « X IA Grenoble », d'anciens
        // brouillons courts (2–5 k car., juin) PUIS des versions longues (12–18 k, fin
        // juin-juillet). Les deux restaient publiés → cannibalisation. On archive les
        // courts (retirés du sitemap + IndexNow URL_DELETED en base) et on 301 chaque
        // ancien slug vers la version canonique longue. Aucune chaîne : tout le cluster
        // audit pointe directement vers `cabinet-audit-ia-grenoble-faq`.
        {
          source: "/:locale(fr|en)/blog/cours-ia-grenoble-entreprise",
          destination: "/:locale/blog/cours-ia-grenoble-entreprise-faq",
          permanent: true,
        },
        {
          source: "/:locale(fr|en)/blog/chatbot-ia-grenoble-entreprise",
          destination: "/:locale/blog/chatbot-ia-grenoble-entreprise-guide",
          permanent: true,
        },
        {
          source: "/:locale(fr|en)/blog/coaching-ia-dirigeants-grenoble",
          destination: "/:locale/blog/coaching-ia-dirigeant-grenoble",
          permanent: true,
        },
        {
          source: "/:locale(fr|en)/blog/formation-intelligence-artificielle-grenoble-pme",
          destination: "/:locale/blog/formation-intelligence-artificielle-entreprise-grenoble",
          permanent: true,
        },
        {
          source: "/:locale(fr|en)/blog/formation-prompt-engineering-grenoble",
          destination: "/:locale/blog/formation-intelligence-artificielle-entreprise-grenoble",
          permanent: true,
        },
        {
          source: "/:locale(fr|en)/blog/audit-ia-grenoble-guide",
          destination: "/:locale/blog/cabinet-audit-ia-grenoble-faq",
          permanent: true,
        },
        {
          source: "/:locale(fr|en)/blog/audit-intelligence-artificielle-grenoble-entreprise",
          destination: "/:locale/blog/cabinet-audit-ia-grenoble-faq",
          permanent: true,
        },
        {
          source: "/:locale(fr|en)/blog/audit-intelligence-artificielle-grenoble-entreprise-faq",
          destination: "/:locale/blog/cabinet-audit-ia-grenoble-faq",
          permanent: true,
        },
        {
          source: "/:locale(fr|en)/blog/mentor-ia-dirigeant-grenoble",
          destination: "/:locale/blog/mentor-ia-dirigeant-auvergne-rhone-alpes-grenoble",
          permanent: true,
        },
        {
          source: "/:locale(fr|en)/blog/mentor-ia-dirigeant-auvergne-rhone-alpes",
          destination: "/:locale/blog/mentor-ia-dirigeant-auvergne-rhone-alpes-grenoble",
          permanent: true,
        },
        // Slug cassé `glossaire/formation-ia-colombes` (contenait un `/` → 2 segments,
        // ne matchait pas la route `/blog/[slug]` mono-segment → 404). Le slug est
        // renommé en base vers `formation-ia-colombes` ; ce 301 couvre l'ancien chemin
        // au cas où il aurait été lié/soumis quelque part.
        {
          source: "/:locale(fr|en)/blog/glossaire/formation-ia-colombes",
          destination: "/:locale/blog/formation-ia-colombes",
          permanent: true,
        },
        // Refonte villes 2026-05-26 — les 10 750 pages `/implantations/[region]/[ville]/[verticale]`
        // ont été supprimées (risque doorway HCU 2024 + cannibalisation des pages services).
        // 5 redirects 301 par verticale vers la page service canonique correspondante.
        // L'autorité crawl Google est ainsi transférée vers les pages commerciales principales.
        // Note : `audits` (pluriel ville) → `/audit` (singulier service). `implementations` → `/implementation`.
        // `sites-web-ia` → `/sites-web-augmentes`.
        {
          source: "/:locale(fr|en)/implantations/:region/:ville/audits",
          destination: "/:locale/audit",
          permanent: true,
        },
        {
          source: "/:locale(fr|en)/implantations/:region/:ville/interventions",
          destination: "/:locale/formations",
          permanent: true,
        },
        {
          source: "/:locale(fr|en)/implantations/:region/:ville/implementations",
          destination: "/:locale/implementation",
          permanent: true,
        },
        {
          source: "/:locale(fr|en)/implantations/:region/:ville/un-a-un",
          destination: "/:locale/un-a-un",
          permanent: true,
        },
        {
          source: "/:locale(fr|en)/implantations/:region/:ville/sites-web-ia",
          destination: "/:locale/sites-web-augmentes",
          permanent: true,
        },
        // Audit GEO/AEO 2026-08-14 (GEO-012) — `/implementations` (pluriel) est codé
        // en dur dans les prompts générateurs et dans les citations KB, mais la seule
        // route réelle est `/implementation` (singulier) : ~la moitié du corpus blog
        // envoyait ses liens in-body sur un 404. Filet de redirect top-level.
        // ⚠️ Ne matche QUE `implementations` : les 2 157 pages villes `/implantations/*`
        // (« implAntations », sans `e`) ne sont pas capturées — segment littéral distinct.
        {
          source: "/:locale(fr|en)/implementations",
          destination: "/:locale/implementation",
          permanent: true,
        },
        // EN miroir (path `/locations` au lieu de `/implantations`)
        {
          source: "/:locale(fr|en)/locations/:region/:ville/audits",
          destination: "/:locale/audit",
          permanent: true,
        },
        {
          source: "/:locale(fr|en)/locations/:region/:ville/interventions",
          destination: "/:locale/formations",
          permanent: true,
        },
        {
          source: "/:locale(fr|en)/locations/:region/:ville/implementations",
          destination: "/:locale/implementation",
          permanent: true,
        },
        {
          source: "/:locale(fr|en)/locations/:region/:ville/un-a-un",
          destination: "/:locale/un-a-un",
          permanent: true,
        },
        {
          source: "/:locale(fr|en)/locations/:region/:ville/sites-web-ia",
          destination: "/:locale/sites-web-augmentes",
          permanent: true,
        },
        // Fusion 2026-06-01 (Will) — `/codage-developpement` (+ sa sous-page
        // `/web-digital`) fusionnés dans `/sites-web-augmentes` (page hub unique
        // anti-cannibalisation keyword). 301 plus spécifique d'abord. L'autorité
        // crawl est transférée vers la page service canonique.
        {
          source: "/:locale(fr|en)/codage-developpement/web-digital",
          destination: "/:locale/sites-web-augmentes",
          permanent: true,
        },
        {
          source: "/:locale(fr|en)/codage-developpement",
          destination: "/:locale/sites-web-augmentes",
          permanent: true,
        },
        // Formats Claude 1-to-1 retirés (Will 2026-06-13, centrés outil) → 301 vers
        // la prestation 1-to-1 équivalente (zéro lien mort, autorité SEO transférée).
        {
          source: "/:locale(fr|en)/interventions/claude-dirigeant",
          destination: "/:locale/interventions/dirigeant-vision-strategique",
          permanent: true,
        },
        {
          source: "/:locale(fr|en)/interventions/claude-implementation-individuel",
          destination: "/:locale/interventions/coaching-decouverte",
          permanent: true,
        },
        // Refonte /formations 2026-06-11 (Will) — l'offre de formations COLLECTIVES
        // de /interventions/* est remplacée par /formations (public/live). 301 des
        // anciennes URLs collectives → /formations (zéro lien mort, autorité SEO
        // transférée). Le 1-to-1 (/interventions/{dirigeants,individuel,coaching*,
        // dirigeant-vision-strategique,demande}) RESTE intact (chemins exacts).
        {
          source: "/:locale(fr|en)/interventions",
          destination: "/:locale/formations",
          permanent: true,
        },
        {
          source: "/:locale(fr|en)/interventions/collectives",
          destination: "/:locale/formations",
          permanent: true,
        },
        {
          source: "/:locale(fr|en)/interventions/collectives/4h",
          destination: "/:locale/formations",
          permanent: true,
        },
        {
          source: "/:locale(fr|en)/interventions/collectives/1-jour",
          destination: "/:locale/formations",
          permanent: true,
        },
        {
          source: "/:locale(fr|en)/interventions/collectives/2-jours",
          destination: "/:locale/formations",
          permanent: true,
        },
        {
          source: "/:locale(fr|en)/interventions/collectives/3-jours-plus",
          destination: "/:locale/formations",
          permanent: true,
        },
        {
          source: "/:locale(fr|en)/interventions/essentielle",
          destination: "/:locale/formations",
          permanent: true,
        },
        {
          source: "/:locale(fr|en)/interventions/approfondie",
          destination: "/:locale/formations",
          permanent: true,
        },
        {
          source: "/:locale(fr|en)/interventions/gagner-du-temps",
          destination: "/:locale/formations",
          permanent: true,
        },
        {
          source: "/:locale(fr|en)/interventions/intervention-claude",
          destination: "/:locale/formations",
          permanent: true,
        },
        {
          source: "/:locale(fr|en)/interventions/demarrage-ia-express",
          destination: "/:locale/formations",
          permanent: true,
        },
        // Formats 1-to-1 supprimés (Will 2026-06-11) → hubs famille survivants.
        // Slugs EN (executive-productivity / advanced-coaching) gérés par le proxy
        // en-to-fr (→ slug FR) puis ces règles (convention identique aux collectives).
        {
          source: "/:locale(fr|en)/interventions/dirigeant-productivite",
          destination: "/:locale/interventions/dirigeants",
          permanent: true,
        },
        {
          source: "/:locale(fr|en)/interventions/coaching-avance",
          destination: "/:locale/interventions/individuel",
          permanent: true,
        },
        // Pages formation par ville (verticale per-ville migrée /interventions → /formations).
        {
          source: "/:locale(fr|en)/interventions/par-ville/:ville",
          destination: "/:locale/formations/par-ville/:ville",
          permanent: true,
        },
        {
          source: "/en/interventions/by-city/:ville",
          destination: "/en/formations/by-city/:ville",
          permanent: true,
        },
        // Anciens slugs déjà redirigés (conférence, atelier) → repointés /formations.
        {
          source: "/:locale(fr|en)/interventions/conference",
          destination: "/:locale/formations",
          permanent: true,
        },
        {
          source: "/:locale(fr|en)/interventions/conference-pleniere",
          destination: "/:locale/formations",
          permanent: true,
        },
        {
          source: "/:locale(fr|en)/interventions/conference-keynote",
          destination: "/:locale/formations",
          permanent: true,
        },
        {
          source: "/:locale(fr|en)/interventions/atelier-ia-cible",
          destination: "/:locale/formations",
          permanent: true,
        },
        {
          source: "/en/interventions/targeted-ai-workshop",
          destination: "/fr/formations",
          permanent: true,
        },
      ],
      {
        // Dossiers racine de `src/app` (hors `[locale]`) : une règle sans langue ne doit jamais
        // les recouvrir (tour-france-ia, qr, document, videos…).
        racinesApp: readdirSync("./src/app", { withFileTypes: true })
          .filter((d) => d.isDirectory() && !/^[[(_]/.test(d.name))
          .map((d) => d.name),
      },
    );
  },
  // Aperçu signé : la page publique reste en ISR ; seule l'adresse portant `?apercu=` est servie par la route
  // dynamique `[slug]/apercu` (le jeton est vérifié là, jamais ici).
  async rewrites() {
    return {
      beforeFiles: [
        {
          source: "/fr/equipe/:slug",
          has: [{ type: "query", key: "apercu" }],
          destination: "/fr/equipe/:slug/apercu",
        },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
  async headers() {
    return [
      { source: "/:path*", headers: [...securityHeaders, ...cdnHeaders] },
      // X-Frame-Options: DENY partout SAUF la route d'embed widget
      // `/[locale]/carrieres/widget` (qui doit être framable sur sites tiers).
      // Le lookahead négatif `(?:/|$)` après `widget` n'exclut PAS
      // `/carrieres/widget-builder` (suivi de `-builder`). Aligné avec
      // `isEmbedPath` (src/lib/csp.ts) + proxy.ts.
      //
      // 🔴 2026-09-02 — audit UI de la console : `/api/content-gen/preview/*`
      // est l'aperçu de l'article dans l'écran de relecture, rendu dans une
      // `<iframe>` same-origin (`ReviewDetailV2.tsx`). La route pose elle-même
      // `X-Frame-Options: SAMEORIGIN`, mais cet en-tête global la recouvrait en
      // DENY : le relecteur approuvait un cadre gris de 600 px sans jamais voir
      // le texte. La route reste protégée par son jeton HMAC (10 min), `no-store`
      // et `noindex`.
      {
        // 2026-12-11 : l'aperçu « Mobile » de Ma page web charge `…/ma-page/apercu/cadre` dans une iframe
        // same-origin (390 px) : ce chemin reçoit `SAMEORIGIN` (règle plus bas), jamais `DENY`.
        source:
          "/((?!api\\/content-gen\\/preview\\/|.*\\/carrieres\\/widget(?:\\/|$)|apporteur\\/dossier\\/[^/]+\\/[^/]+\\/ma-page\\/apercu\\/cadre\\/?$).*)",
        headers: [{ key: "X-Frame-Options", value: "DENY" }],
      },
      // ADR 0063 (2026-10-01) — lien public d'une page envoyée au client,
      // `/document/<id>/<jeton>`, servie en bac à sable (origine opaque). Placée
      // APRÈS `/:path*` : même clé, la dernière règle gagne — `no-referrer`
      // remplace `strict-origin-when-cross-origin`, sinon le jeton fuirait dans
      // le Referer des CDN qu'appelle la page. La route pose les mêmes valeurs
      // (`ENTETES_PAGE_PARTAGEE`) ; Next ignorerait les siennes si celles-ci
      // différaient. Test : `src/app/document/__tests__/la-page-partagee-n-atteint-jamais-le-site.spec.ts`.
      {
        source: "/document/:path*",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
          {
            key: "Content-Security-Policy",
            value: [
              "sandbox allow-scripts",
              "default-src 'none'",
              "script-src 'unsafe-inline' https:",
              "style-src 'unsafe-inline' https:",
              "img-src data: blob: https:",
              "font-src data: https:",
              "media-src data: blob: https:",
              "connect-src 'none'",
              "form-action 'none'",
              "base-uri 'none'",
              "frame-src 'none'",
              "frame-ancestors 'none'",
            ].join("; "),
          },
        ],
      },
      // Aperçu signé d'une fiche collaborateur (`?apercu=<jeton>`, contrôle du rendu avant publication) : jamais
      // mis en cache, jamais indexé, quoi que dise la page. Placée APRÈS `/:path*` : la dernière règle gagne.
      {
        source: "/fr/equipe/:slug",
        has: [{ type: "query", key: "apercu" }],
        headers: [
          { key: "Cache-Control", value: "private, no-store, max-age=0" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
      // Logos et images des e-mails (`public/email/`) : publics, non sensibles. L'aperçu d'e-mail
      // de la console les charge depuis une iframe `sandbox=""` (origine opaque), que la règle
      // globale `same-origin` bloquerait (logo cassé). Placée APRÈS `/:path*` : la dernière gagne.
      {
        source: "/email/:path*",
        headers: [{ key: "Cross-Origin-Resource-Policy", value: "cross-origin" }],
      },
      // Logos rectangles officiels (JSON-LD, en-tête des e-mails, cartes) : fichiers publics de marque.
      // L'aperçu d'e-mail de la console (iframe `sandbox=""`) et les sites tiers qui affichent le logo
      // les chargent en cross-origin : sans cette règle, la règle globale `same-origin` les bloque.
      {
        source: "/logo-axion-ia-rectangle-:variante.png",
        headers: [{ key: "Cross-Origin-Resource-Policy", value: "cross-origin" }],
      },
      // IMG-03 — images de la banque (`/image-bank/<id>/<fichier>`) : chargées par d'autres sites
      // (moteurs d'images, intégrations CC BY), que la règle globale `same-origin` bloquerait.
      // PAS de `Cache-Control` ici : la route le pose elle-même, et long seulement sur `?v=`.
      {
        source: "/image-bank/:id/:fichier([^/]+\\.(?:webp|avif|jpg|jpeg|png))",
        headers: [{ key: "Cross-Origin-Resource-Policy", value: "cross-origin" }],
      },
      // Images publiques du site (`public/images/…`, sous licence CC BY) : un site tiers doit pouvoir
      // les afficher. Seuls les fichiers image (extension) sont concernés, comme `/image-bank/…`.
      // PAS de `Cache-Control` ici : voir la règle suivante, réservée aux adresses à empreinte.
      {
        source: "/images/:path*/:fichier([^/]+\\.(?:webp|avif|png|jpg|jpeg|svg))",
        headers: [{ key: "Cross-Origin-Resource-Policy", value: "cross-origin" }],
      },
      // Même décision D3 que la route `/image-bank` : cache d'un an seulement si l'adresse porte
      // l'empreinte du CONTENU. `?v=` est celle du WebP PRINCIPAL ; l'AVIF et la vignette
      // (`-thumb.webp`) portent la même, qui ne bouge donc pas quand on les remplace seuls :
      // ils gardent le cache par défaut. `?v=` vaut soit les 12 premiers signes hexadécimaux du SHA-256
      // du fichier (`fileHash`), soit, à défaut, une date en base 36 (`updatedAt`), qui ne bouge
      // pas quand on remplace le fichier : celle-là, et l'adresse nue, gardent le cache par défaut.
      // ⚠️ Remplacer un fichier de `public/images` oblige à lancer `corriger-dimensions` : c'est
      // elle qui met à jour `fileHash`, donc l'adresse.
      // Un seul segment, avec extension (SEC-1a, cf. la règle `/videos/` ci-dessous).
      {
        source: "/images/:fichier((?!.*-thumb\\.webp$)[^/]+\\.webp)",
        has: [{ type: "query", key: "v", value: "[0-9a-f]{12}" }],
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      // Films des pages d'atterrissage (`public/videos/`, ex. VSL apporteurs) : nom de
      // fichier VERSIONNÉ (`…-v1.mp4`), donc cache long et immuable (1 an). Un film refait
      // prend un nouveau nom. Sans cette règle, Cloudflare revalide chaque lecture.
      //
      // 🔒 SEC-1a — la règle ne couvre qu'UN segment portant une extension de fichier
      // média. Avec `/videos/:path*`, un chemin comme `/videos/x/<console>/export` (qui retombe
      // sur une route dynamique `[locale]/(admin)/[adminPrefix]/…`, hors proxy) recevait
      // `public, immutable` : les en-têtes de `next.config` passent avant ceux du gestionnaire.
      // Verrouillé par `tests/unit/ci/cache-public-fichiers-seulement.spec.ts`.
      {
        source: "/videos/:fichier([^/]+\\.(?:mp4|webm|vtt|avif|webp|jpg|jpeg|png))",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      // P1 fix audit Web Vitals — Cache-Control explicites sinon Cloudflare
      // revalide à chaque hit (sitemap-index 9 fichiers + OG images statiques).
      //
      // Audit indexation 2026-05-18 P1-13 — `s-maxage=600` (10 min) au lieu de
      // 86400 (24h) pour refresh CDN rapide après publish. Sub-sitemaps (Next 16
      // metadata) gardent ce header car ils sont SSG (changent au build).
      {
        source: "/sitemap.xml",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=300, s-maxage=600, stale-while-revalidate=3600",
          },
        ],
      },
      // 🔒 SEC-1a — un seul segment `<id>.xml` (les sous-plans de `generateSitemaps`), jamais
      // une route dynamique de plusieurs segments (cf. règle `/videos/` plus haut).
      {
        source: "/sitemap/:id([^/]+\\.xml)",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=300, s-maxage=600, stale-while-revalidate=3600",
          },
        ],
      },
      // 🔴 Recensement OG 2026-08-17 — les deux entrées `/opengraph-image` et
      // `/twitter-image` ont été RETIRÉES d'ici, et elles ne sont pas perdues :
      //
      //   · `/opengraph-image` pose désormais son `Cache-Control` dans sa propre
      //     réponse (`src/app/opengraph-image.tsx`), comme `/api/og`. Ici, la
      //     règle ne remplaçait pas le `max-age=0, must-revalidate` que la route
      //     émet : elle s'y AJOUTAIT. Deux en-têtes contradictoires étaient
      //     servis, et les caches retenaient le plus restrictif — donc aucun
      //     cache du tout, l'inverse exact de l'intention.
      //   · `/twitter-image` ne correspond à AUCUNE route : aucun fichier de ce
      //     nom n'existe sous `src/app`. La règle décorait une URL en 404.
      //
      // 🔑 Une règle d'en-tête posée sur une route qui pose déjà le sien ne
      // gagne pas : elle double. Vérifier la réponse, pas la configuration.
      //
      // Page « Recevoir le guide » (lot S2, 2026-11-08) — `/guide-reseau?j=<jeton>` et
      // `/guide-reseau/envoyer|merci`. Page racine EXCLUE du proxy (comme le questionnaire) : il ne lui
      // pose donc ni CSP ni Referrer-Policy. Le jeton est dans l'adresse, donc `no-referrer` (l'adresse
      // ne part vers aucun site) — la page n'a AUCUNE action serveur, son formulaire est un POST natif
      // vers une route qui ne contrôle pas `Origin` (que `no-referrer` rend `null`) : c'est la raison
      // pour laquelle elle n'utilise PAS de Server Action. `noindex`. CSP stricte : aucun hôte tiers, aucun script (`script-src 'none'`).
      // Placée APRÈS `/:path*` : la dernière règle gagne. Garde : `src/app/guide-reseau/__tests__/`.
      {
        source: "/guide-reseau/:path*",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
          {
            key: "Content-Security-Policy",
            value: [
              "default-src 'self'",
              // Aucune page (formulaire, merci, redirections) n'a de script : routes HTML sans JS.
              "script-src 'none'",
              "style-src 'self' 'unsafe-inline'",
              "img-src 'self' data:",
              "font-src 'self'",
              "connect-src 'self'",
              "form-action 'self'",
              "frame-ancestors 'none'",
              "base-uri 'none'",
              "object-src 'none'",
            ].join("; "),
          },
        ],
      },
      // Questionnaire de cadrage EN LIGNE (2026-10-01) — `/questionnaire/<id>/<jeton>`.
      // Page racine EXCLUE du proxy (sinon 301 vers `/fr/…`) : le proxy ne lui
      // pose donc pas de CSP. Elle a la sienne, plus stricte que la CSP souple du
      // site public : aucun hôte tiers (la page n'a ni mesure d'audience ni
      // widget), formulaire vers elle-même seulement. `'unsafe-inline'` reste
      // nécessaire aux scripts en ligne de Next (charge RSC) ; `'unsafe-eval'`
      // hors production seulement (`next dev`), comme `src/lib/csp.ts`.
      // `Referrer-Policy: same-origin` remplace celui de la règle globale (la
      // dernière règle gagne, même clé) : le jeton est dans l'adresse, il ne
      // part vers aucun autre site. ⛔ PAS `no-referrer` : le navigateur enverrait
      // alors `Origin: null` sur le POST du formulaire, et Next refuserait l'action
      // serveur (« Invalid Server Actions request » — mesuré en local le 2026-10-01).
      // ⚠️ PAS de `Cache-Control` ici : la page est `force-dynamic`, Next pose
      // déjà `no-store` — une seconde valeur doublerait l'en-tête (voir plus haut).
      {
        source: "/questionnaire/:path*",
        headers: [
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
          {
            key: "Content-Security-Policy",
            value: [
              "default-src 'self'",
              `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "production" ? "" : " 'unsafe-eval'"}`,
              "style-src 'self' 'unsafe-inline'",
              "img-src 'self' data:",
              "font-src 'self'",
              "connect-src 'self'",
              "form-action 'self'",
              "frame-ancestors 'none'",
              "base-uri 'none'",
              "object-src 'none'",
            ].join("; "),
          },
        ],
      },
      // Questionnaire de pré-audit (2026-10-24) — `/questionnaire/preaudit/<id>/<jeton>`.
      // Le HTML déposé par Will porte du JavaScript : servi en BAC À SABLE (origine opaque, sans
      // cookie ni stockage du site). Placé APRÈS `/questionnaire/:path*` : même clé, la dernière
      // règle gagne. Mêmes valeurs que `features/questionnaire-preaudit/entetes.ts` (un test les
      // compare).
      {
        source: "/questionnaire/preaudit/:path*",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
          {
            key: "Content-Security-Policy",
            value: [
              "sandbox allow-scripts allow-forms",
              "default-src 'none'",
              "script-src 'unsafe-inline'",
              "style-src 'unsafe-inline'",
              "img-src data:",
              "font-src data:",
              "connect-src 'self'",
              "form-action 'none'",
              "base-uri 'none'",
              "frame-ancestors 'none'",
            ].join("; "),
          },
        ],
      },
      // Dossier en ligne d'un apporteur du réseau (2026-10-05) —
      // `/apporteur/dossier/<id>/<jeton>`. Page racine EXCLUE du proxy, comme le
      // questionnaire : même CSP stricte (aucun hôte tiers, formulaire vers
      // elle-même), `same-origin` (pas de politique plus stricte : elle casserait
      // les actions serveur, voir plus haut) et `noindex`. Le jeton est dans l'adresse.
      {
        source: "/apporteur/dossier/:path*",
        headers: [
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
          {
            key: "Content-Security-Policy",
            value: [
              "default-src 'self'",
              `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "production" ? "" : " 'unsafe-eval'"}`,
              "style-src 'self' 'unsafe-inline'",
              "img-src 'self' data: blob:",
              "font-src 'self'",
              "connect-src 'self'",
              "form-action 'self'",
              "frame-ancestors 'none'",
              "base-uri 'none'",
              "object-src 'none'",
            ].join("; "),
          },
        ],
      },
      // Aperçu « Mobile » de Ma page web (2026-12-11) : la fiche seule, chargée dans une iframe de 390 px par
      // la page d'aperçu. Seul chemin de l'espace apporteur autorisé en cadre, et par le site LUI-MÊME seulement
      // (`frame-ancestors 'self'` + `SAMEORIGIN`). Placée APRÈS la règle de l'espace : la dernière gagne.
      {
        source: "/apporteur/dossier/:id/:jeton/ma-page/apercu/cadre",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          {
            key: "Content-Security-Policy",
            value: [
              "default-src 'self'",
              `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "production" ? "" : " 'unsafe-eval'"}`,
              "style-src 'self' 'unsafe-inline'",
              "img-src 'self' data: blob:",
              "font-src 'self'",
              "connect-src 'self'",
              "form-action 'self'",
              "frame-ancestors 'self'",
              "base-uri 'none'",
              "object-src 'none'",
            ].join("; "),
          },
        ],
      },
      // Liens d'avis à jeton (chantier « Avis », M19) — `/fr/avis/donner/<id>/<jeton>` et
      // `/fr/avis/collaborateur/<id>/<jeton>`. Le jeton est dans l'adresse : `same-origin` (le
      // Referer ne sort pas du site) et JAMAIS `no-referrer` (le navigateur enverrait `Origin: null`
      // sur le POST et Next refuserait l'action serveur), plus `noindex`. La CSP reste celle du proxy.
      {
        source: "/:locale/avis/donner/:path*",
        headers: [
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
        ],
      },
      {
        source: "/:locale/avis/collaborateur/:path*",
        headers: [
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
        ],
      },
      // Dossier en ligne d'un formateur indépendant (lot L5) —
      // `/formateur/dossier/<id>/<jeton>`. Mêmes en-têtes que le dossier des
      // apporteurs : CSP stricte, `same-origin` (jamais `no-referrer`, qui casse les
      // actions serveur) et `noindex`. Placé après `/:path*` pour l'emporter.
      {
        source: "/formateur/dossier/:path*",
        headers: [
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
          {
            key: "Content-Security-Policy",
            value: [
              "default-src 'self'",
              `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "production" ? "" : " 'unsafe-eval'"}`,
              "style-src 'self' 'unsafe-inline'",
              "img-src 'self' data: blob:",
              "font-src 'self'",
              "connect-src 'self'",
              "form-action 'self'",
              "frame-ancestors 'none'",
              "base-uri 'none'",
              "object-src 'none'",
            ].join("; "),
          },
        ],
      },
      // Lot OPCO A8 (2026-10-04) — réponse en un clic de l'entreprise,
      // `/api/qualiopi/suivi-opco/<jeton>` : le jeton est dans l'adresse. Même
      // valeurs que `ENTETES_PAGE_SUIVI` (la route les pose aussi) ; placée
      // APRÈS `/:path*` pour que `same-origin` l'emporte. Page sans script :
      // seul le style en ligne et le formulaire vers elle-même sont permis.
      {
        source: "/api/qualiopi/suivi-opco/:path*",
        headers: [
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
          {
            key: "Content-Security-Policy",
            value: [
              "default-src 'none'",
              "style-src 'unsafe-inline'",
              "img-src 'self' data:",
              "form-action 'self'",
              "frame-ancestors 'none'",
              "base-uri 'none'",
            ].join("; "),
          },
        ],
      },
    ];
  },
};

const bundleAnalyzer = withBundleAnalyzer({
  enabled: process.env["ANALYZE"] === "true",
});

// Audit E2E 2026-05-11 P0-CONF-05 — réintégration `withSentryConfig`.
// Sans ce wrapper, `SENTRY_AUTH_TOKEN` n'est jamais consommé au build et les
// sourcemaps ne sont pas uploadées → stacks prod minifiées illisibles.
//
// Toggle d'opt-out pour les builds d'audit / dev / CI :
//   SENTRY_DISABLE_AUTO_UPLOAD=true npx next build
// désactive l'upload + le release-creation mais garde le SDK runtime.
const sentryDisableAutoUpload =
  process.env["SENTRY_DISABLE_AUTO_UPLOAD"] === "true" ||
  process.env["NEXT_PUBLIC_SENTRY_RELEASE_DISABLE"] === "true";

const sentryOrg = process.env["SENTRY_ORG"];
const sentryProject = process.env["SENTRY_PROJECT"];
const sentryBuildOptions = {
  ...(sentryOrg ? { org: sentryOrg } : {}),
  ...(sentryProject ? { project: sentryProject } : {}),
  // Non silencieux : un échec d'envoi des cartes de source doit se lire dans le
  // journal du build.
  silent: false,
  // Pas d'envoi si toggle d'audit OU si AUTH_TOKEN absent (CI sans secrets).
  // @sentry/nextjs 10.70 : `disableServerWebpackPlugin`, `disableClientWebpackPlugin`
  // et `hideSourceMaps` n'existent plus (sans effet) ; l'interrupteur est
  // `sourcemaps.disable` (vérifié dans types.d.ts du paquet).
  // Tunnel optionnel — bypass adblockers (ajouter une route /monitoring si désiré
  // Sprint 16). Pour l'instant on n'active pas pour éviter d'augmenter la
  // surface d'attaque sans monitoring tunnelé en place.
  // tunnelRoute: "/monitoring",
  // P-obs-5 : `sourcemaps.disable` coupe tout (génération, envoi, suppression)
  // sans jeton ; avec jeton, `deleteSourcemapsAfterUpload` supprime les .map une
  // fois envoyés. Filet : le Dockerfile supprime tout `.map` restant de `.next`
  // après le build, côté serveur comme côté client.
  sourcemaps: {
    disable: sentryDisableAutoUpload || !process.env["SENTRY_AUTH_TOKEN"],
    deleteSourcemapsAfterUpload: true,
  },
  widenClientFileUpload: true,
  reactComponentAnnotation: { enabled: false },
  // Perf (lot 1 socle [locale]) : pas d'injection du manifeste de routes côté
  // client (~89 Ko brut, injecté 2 fois dans le First Load). Seul effet : les
  // transactions navigateur Sentry ne sont plus paramétrées (/fr/a-propos au
  // lieu de /:locale/a-propos).
  routeManifestInjection: false as const,
};

const composedConfig = withNextIntl(bundleAnalyzer(nextConfig));

// Audit E2E 2026-05-11 fix dev — `withSentryConfig` n'est appliqué qu'en
// build prod. En dev (Turbopack), le wrapper casse la résolution des routes
// (toutes les routes hors /[locale] root retournent 404). Le SDK Sentry
// runtime reste actif via `instrumentation.ts` même sans wrapper de build —
// seul l'upload des sourcemaps + le release tracking dépend du wrapper.
//
// Toggle pour forcer en dev (debug) : `FORCE_SENTRY_BUILD_PLUGIN=true pnpm dev`.
const enableSentryBuildPlugin =
  process.env["NODE_ENV"] === "production" || process.env["FORCE_SENTRY_BUILD_PLUGIN"] === "true";

export default enableSentryBuildPlugin
  ? withSentryConfig(composedConfig, sentryBuildOptions)
  : composedConfig;
