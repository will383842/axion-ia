#!/usr/bin/env tsx
/**
 * Content Generator — Isolation check CI (§ 4.1bis master prompt).
 *
 * Vérifie que tous les fichiers content-gen vivent EXCLUSIVEMENT dans les
 * 9 dossiers dédiés :
 *
 *  - src/server/content-gen/**
 *  - src/app/[locale]/(admin)/[adminPrefix]/content-gen/**
 *  - src/components/admin/content-gen/**
 *  - src/server/queue/workers/content-*-worker.ts
 *  - prisma/seeds/content-gen/**
 *  - prisma/migrations/*_content_gen_*  + *_add_content_gen_*
 *  - scripts/content-gen/**
 *  - tests/content-gen/**
 *  - docs/content-gen/**
 *  - public/illustrations/generated/content-gen/**
 *  - src/lib/seo-content-gen-factories.ts (exception explicite — extension seo.ts)
 *
 * Exit code 1 si violation détectée (CI fail).
 *
 * Usage : `pnpm content-gen:isolation-check` (script à ajouter package.json Day 6).
 */

import { execSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import path from "node:path";

const ALLOWED_PATTERNS: ReadonlyArray<RegExp> = [
  /^src\/server\/content-gen\//,
  /^src\/server\/actions\/content-gen\//,
  /^src\/app\/\[locale\]\/\(admin\)\/\[adminPrefix\]\/content-gen\//,
  /^src\/app\/api\/content-gen\//,
  /^src\/components\/admin\/content-gen\//,
  /^src\/server\/queue\/workers\/content-.*-worker\.ts$/,
  /^prisma\/seeds\/content-gen\//,
  /^prisma\/migrations\/\d+_(add_)?content_gen_/,
  /^scripts\/content-gen\//,
  /^tests\/content-gen\//,
  /^tests\/e2e\/content-gen\//,
  /^docs\/content-gen\//,
  /^public\/illustrations\/generated\/content-gen\//,
  // Exceptions explicites (extensions de fichiers SSOT existants)
  /^src\/lib\/seo-content-gen-factories(\.ts|\.spec\.ts|\.test\.ts)$/,
  /^src\/lib\/__tests__\/seo-content-gen-factories\.spec\.ts$/,
  // Admin layout — nav admin doit pouvoir référencer /content-gen.
  /^src\/app\/\[locale\]\/\(admin\)\/\[adminPrefix\]\/layout\.tsx$/,
  // next.config.ts (audit UI console 2026-09-02, PR #928) — l'en-tête global
  // `X-Frame-Options: DENY` exclut la route `/api/content-gen/preview/` pour
  // que l'aperçu de relecture (iframe same-origin) redevienne visible. Le
  // marqueur est un CHEMIN cité dans une expression régulière d'en-tête, pas du
  // code du pipeline. Même nature d'exception que `layout.tsx` ci-dessus.
  /^next\.config\.ts$/,
  // Routes publiques générées/consommées par content-gen (Pass B P0-2 + V1.0.1 + Sprint 8).
  // - /fr/actualites/[slug]   : NewsArticle RSS (§ 28)
  // - /fr/blog/[slug]         : Article DB-driven (Sprint 8 V2)
  // - /fr/equipe/[slug]       : Person Manon canonical (audit V1.0.1)
  // - /fr/faq/[slug]          : Q/R post-process auto (§ 29 Pass B P0-7)
  /^src\/app\/\[locale\]\/actualites\//,
  /^src\/app\/\[locale\]\/blog\//,
  /^src\/app\/\[locale\]\/equipe\//,
  /^src\/app\/\[locale\]\/faq\//,
  // Sitemap principal + exporter KB — référencent content-gen comme consommateur
  // dans des commentaires explicatifs (pré-existant Sprint S0bis).
  /^src\/app\/sitemap\.ts$/,
  /^src\/server\/exporters\/knowledge-sitemap\.ts$/,
  // sitemap-index runtime (PR #109) — émet les sub-sitemaps dont le KB DB-aware
  // (content-gen) au runtime ; commentaire explicatif uniquement, même cas que
  // sitemap.ts. Débloque l'isolation-check rouge sur main introduite par #109.
  /^src\/app\/sitemap-index\.xml\/route\.ts$/,
  // sitemap-blog runtime (2026-07-06) — Route Handler qui émet le sub-sitemap
  // blog DB-aware (articles content-gen tier-1) au runtime, en remplacement du
  // prérendu build-time baké vide. Même cas que sitemap.ts / sitemap-index.xml
  // ci-dessus : consommateur, marqueur "content-gen" dans des commentaires
  // explicatifs uniquement (aucun code pipeline).
  /^src\/app\/sitemap-blog\.xml\/route\.ts$/,
  // Retrait des mentions de financement (2026-11) : le workflow manuel et le seed d'offres
  // nomment le script `scripts/content-gen/retrait-mentions-financement.ts` et le plan dans
  // `src/server/content-gen/retrait-financement/` — chemins cités, aucun code de pipeline.
  /^\.github\/workflows\/retrait-mentions-financement\.yml$/,
  /^scripts\/seed-careers-offers\.ts$/,
  /^tests\/unit\/ci\/offres-financement-archivees\.spec\.ts$/,
  // Script anti-siren : exclut content-gen (doctrine code détecte SIREN patterns)
  /^scripts\/check-anti-siren\.sh$/,
  // Queue manager + worker entry — orchestrent les queues content-gen
  // (Sprint 6 audit correctif : content-orchestrator + content-publish wirés).
  /^src\/server\/queue\/queues\.ts$/,
  /^src\/server\/queue\/worker\.ts$/,
  // package.json — npm scripts content-gen:seed / content-gen:isolation-check
  /^package\.json$/,
  // Les deux fichiers qui PARLENT des gardes d'isolation elles-mêmes (2026-08-24).
  // Ils citent `content-gen:isolation-check` parce que c'est la seule des trois
  // gardes qui était câblée en CI — et donc la seule à 0 violation, quand les
  // deux autres en cumulaient 88. C'est exactement l'argument qui a justifié de
  // câbler celle de qualiopi ; l'effacer viderait la démonstration.
  // Aucun code de pipeline : uniquement le nom du script, en commentaire et dans
  // une liste de gardes attendues. Même nature d'exception que `admin-nav.ts`
  // et `AdminBreadcrumbs.tsx` ci-dessous — le marqueur est cité, pas importé.
  /^scripts\/qualiopi\/isolation-check\.ts$/,
  /^tests\/unit\/ci\/gardes-isolation-sont-appelees\.spec\.ts$/,
  // Exception ajoutée 2026-09-16 — la garde « aucun module du worker n'importe
  // `server-only` » marche sur la fermeture d'imports de `src/server/queue/**`.
  // Cette fermeture traverse le pipeline éditorial, et l'un de ses TÉMOINS+ doit
  // nommer `content-gen-deadline-checker` et son chemin de journal : sans nom, le
  // témoin ne distingue plus « aucun fautif » de « ma marche ne parcourt rien ».
  // C'est exactement ce qui vient d'arriver — une racine mal comptée rendait une
  // fermeture VIDE, et les trois assertions passaient en vert sur du néant.
  //
  // Lecture de fichier en assertion, aucun `import`, aucune dépendance à
  // l'exécution : le couplage que le § 4.1bis interdit n'existe pas ici. Même
  // nature d'exception que les gardes a11y / sitemap plus bas, et même règle —
  // une garde qui surveille une frontière doit pouvoir NOMMER LES DEUX CÔTÉS.
  /^tests\/unit\/ci\/aucun-module-du-worker-nimporte-server-only\.spec\.ts$/,
  // AdminCommandPalette ⌘K — référence des routes /content-gen pour navigation
  // rapide admin (Audit final P0-4, commit `24e050e`).
  /^src\/app\/\[locale\]\/\(admin\)\/\[adminPrefix\]\/AdminCommandPalette\.tsx$/,
  // Refonte UX nav content-gen (2026-06-16, commits 150dfe75/24655e04) — SSOT
  // nav admin + sidebar + breadcrumbs + styles globaux référencent les routes
  // /content-gen pour la navigation (légitime, pas de couplage code pipeline).
  /^src\/lib\/admin-nav\.ts$/,
  /^src\/components\/admin\/ui\/AdminBreadcrumbs\.tsx$/,
  /^src\/app\/globals\.css$/,
  // Garde-fou du système de design de la console (refonte UI 2026-08-01) — il
  // scanne TOUT l'arbre admin, y compris les pages content-gen, pour vérifier
  // que chaque jeton et chaque classe `.admin-*` référencés sont bien définis
  // dans admin.css. Le marqueur apparaît uniquement dans sa liste de chaînes
  // `admin-*` qui ne sont PAS des classes CSS : la clé de stockage local
  // `admin-content-gen-poles-collapsed-v1`. Aucun code de pipeline.
  // Même nature d'exception que admin-nav.ts et AdminBreadcrumbs.tsx ci-dessus.
  /^src\/components\/admin\/ui\/__tests__\/admin-design-tokens\.test\.ts$/,
  // KB readers — content-gen consomme la KB via getKnowledgeReadersForContentGen()
  // (lecture seule, Sprint 11.5 KB ingest URLs externes).
  /^src\/lib\/knowledge\/readers\.ts$/,
  // vitest.config — include/exclude patterns pour les tests content-gen
  // (séparation suites unit vs integration content-gen).
  /^vitest\.config\.ts$/,
  // Essai « une campagne arrêtée ne repart pas » contre un vrai Postgres et un vrai Redis
  // (rangé avec les essais des campagnes, pour être joué avec eux).
  /^tests\/integration\/arret-campagnes\/arret-durable\.spec\.ts$/,
  // RGPD / retention transverses (audit B5 commit `3b326a9`) — content-gen
  // est consommé en aval (purge + export DSAR + sous-processeurs IA). Sprint
  // S6.3 P1-4 (2026-05-15) : ces fichiers référencent explicitement les
  // tables content-gen dans un contexte conformité, pas violation isolation.
  /^src\/content\/subprocessors\.ts$/,
  /^src\/app\/api\/gdpr-export\/route\.ts$/,
  /^src\/server\/queue\/workers\/retention-purge-worker\.ts$/,
  /^scripts\/restore-postgres-test-r2\.sh$/,
  // seo.ts contient un garde-fou anti-fuite Manon (doctrine v2.1 — persona IA
  // n'a aucun réseau social). Le commentaire mentionne "content-gen" comme
  // contexte d'origine. Pas violation : c'est une exception explicite de
  // l'extension SSOT seo.ts (cf. seo-content-gen-factories.ts déjà whitelist).
  /^src\/lib\/seo\.ts$/,
  // speakable-universal.ts : le commentaire mentionne "content-gen" comme contexte
  // (un sélecteur réservé au content-gen), pas du code du pipeline de génération.
  // Même exception explicite que seo.ts ci-dessus (pré-existant, débloque Gate A).
  /^src\/lib\/seo\/speakable-universal\.ts$/,
  // Internal revalidate API (P1-E fix audit 2026-05-15) — endpoint appelé par
  // workers content-gen pour revalidatePath en contexte Next 16 valide.
  /^src\/app\/api\/internal\/revalidate\/route\.ts$/,
  // Exceptions ajoutées 2026-05-16 (audit V1 image-bank + S+1 securite-rgpd PRs #14/#15).
  // Ces fichiers mentionnent "content-gen" dans des commentaires/références
  // cross-module légitimes (consommation, sitemap, workflows CI, sister
  // isolation-check, KB transitions, etc.). Pas de violation isolation —
  // exceptions explicites doctrine §4.1bis.
  /^\.github\/workflows\/ci\.yml$/,
  /^\.github\/workflows\/gsc-search-analytics-weekly\.yml$/,
  /^\.github\/workflows\/content-gen-seed\.yml$/,
  /^\.github\/workflows\/enable-openai-embeddings\.yml$/,
  // Workflow de seed KB manuel — référence content-gen (seeding KB) en CI.
  /^\.github\/workflows\/seed-kb-manual\.yml$/,
  // Surveillance de l'interrupteur d'arrêt (2026-09-23). Le workflow LIT le
  // drapeau `kill_switch` de `content_gen_config` pour prévenir sur Telegram
  // quand la génération s'arrête toute seule — elle l'a fait le 16/09 et
  // personne ne l'a su pendant six jours. C'est une SURVEILLANCE, pas du code
  // de pipeline : elle ne fait que lire, en session PostgreSQL forcée en
  // lecture seule. Même nature que les cinq workflows ci-dessus.
  /^\.github\/workflows\/kill-switch-vers-telegram\.yml$/,
  // Sprint Pricing SSOT 2026-05-29 : le garde-fou anti-prix-en-dur SCANNE
  // `src/server/content-gen/**` comme surface d'enforcement → référence
  // légitime à content-gen hors zone (test transverse, pas du code content-gen).
  /^src\/content\/__tests__\/no-hardcoded-prices\.spec\.ts$/,
  /^prisma\/migrations\/\d+_add_service_sector\/migration\.sql$/,
  /^prisma\/seed\.ts$/,
  /^prisma\/seeds\/blog-fs-bootstrap\.ts$/,
  /^scripts\/image-bank\/isolation-check\.ts$/,
  /^scripts\/perf\/export-gsc-search-analytics\.mjs$/,
  /^src\/app\/\[locale\]\/\(admin\)\/\[adminPrefix\]\/web-vitals\/page\.tsx$/,
  /^src\/app\/\[locale\]\/centre-aide\/\[slug\]\/page\.tsx$/,
  /^src\/app\/\[locale\]\/guides\/\[slug\]\/page\.tsx$/,
  /^src\/components\/content-gen\/Tombstone(?:2027)?\.tsx$/,
  // Aperçu de relecture (iframe de la console) : page sous `[locale]` pour avoir la mise en page
  // publique. Elle lit le job par son jeton signé ; le rendu vit dans `components/admin/content-gen/`.
  /^src\/app\/\[locale\]\/apercu-contenu\/\[jobId\]\/page\.tsx$/,
  // ArticleFaq — composant de rendu public (FAQPage) qui importe
  // `sanitizeFaqAnswer` depuis src/server/content-gen/shared : le marqueur
  // "content-gen" vient du seul chemin d'import, pas d'un couplage métier.
  /^src\/components\/content-gen\/ArticleFaq\.tsx$/,
  // Refonte templates 2026-06-22 (#134) — composants de rendu public qui
  // CONSOMMENT des briques content-gen partagées (le marqueur vient du seul
  // chemin d'import, pas d'un couplage métier du pipeline) :
  // - ArticleExpertQuote importe `expertKeyFromName` (content-gen/brand/expert-bank)
  // - ArticleSources importe le trust-tier (content-gen/links/trust-tier)
  // Même exception explicite que ArticleFaq ci-dessus.
  /^src\/components\/content-gen\/ArticleExpertQuote\.tsx$/,
  /^src\/components\/content-gen\/ArticleSources\.tsx$/,
  // /comparaisons : page de rendu public qui importe ArticleFaq + getManonPersonJsonLd
  // (consommateur, pas producteur). Même cas que /blog, /guides, /actualites.
  /^src\/app\/\[locale\]\/comparaisons\//,
  // Test de validation JSON-LD CI — exerce les factories seo-content-gen
  // (référence le marqueur en commentaire/contexte, pas du code pipeline).
  /^src\/lib\/__tests__\/jsonld-validation\.spec\.ts$/,
  // Observatoire IA dashboard (#149) — analysis.ts CONSOMME le router LLM
  // partagé de content-gen (`provider-router` + `parse-llm-json`) pour la
  // synthèse « Décryptage IA ». Le marqueur vient du seul chemin d'import
  // (consommateur, pas du pipeline de génération). Même cas qu'ArticleFaq.
  /^src\/server\/observatoire\/analysis\.ts$/,
  // Son essai « compte sans crédit » : simule le routeur, aucun appel réel.
  /^src\/server\/observatoire\/__tests__\/analysis-sans-credit\.spec\.ts$/,
  /^src\/features\/admin-blog\/actions\.ts$/,
  // admin-job-offers/actions.ts (PR #201) — CONSOMME `enqueueGoogleIndexingForUrls`
  // depuis src/server/content-gen/indexing pour pinger l'Indexing API sur les URLs
  // d'offres d'emploi publiées. Le marqueur "content-gen" vient du seul chemin
  // d'import (consommateur, pas du pipeline de génération). Même cas qu'admin-blog.
  /^src\/features\/admin-job-offers\/actions\.ts$/,
  // calendly-poll-worker (2026-08-26) — CONSOMME `revalidateContent` depuis
  // src/server/content-gen/shared pour invalider le cache des créneaux de
  // `/appel` toutes les 2 min. Le marqueur "content-gen" vient du SEUL chemin
  // d'import : ce worker ne touche ni un article, ni un template, ni une
  // campagne — il invalide une étiquette de cache Calendly.
  //
  // ⚠️ DETTE ASSUMÉE, NOMMÉE ICI POUR NE PAS ÊTRE OUBLIÉE. `revalidateContent`
  // n'a rien d'éditorial : c'est un POST HTTP vers `api/internal/revalidate`,
  // le seul moyen pour un worker BullMQ de faire aboutir une revalidation (hors
  // contexte de requête, `revalidateTag` est un no-op silencieux). Sa place est
  // à côté de `src/server/cache/revalidate-and-purge.ts`, pas sous le pipeline
  // éditorial. Le déplacer touche 5 workers et leurs mocks de test : hors
  // périmètre d'un correctif Calendly, mais à faire — sinon chaque futur
  // consommateur non-éditorial devra rouvrir cette liste, et une liste qui
  // s'allonge à chaque usage légitime ne mesure plus rien.
  /^src\/server\/queue\/workers\/calendly-poll-worker\.ts$/,
  // journee-ia-garantie-textes-publics.spec.ts (garantie Journée IA) : test qui
  // LIT des textes publics pour vérifier la garantie. Le marqueur "content-gen"
  // vient de chemins de fichiers cités en chaîne, pas d'un import du pipeline.
  /^src\/app\/__tests__\/journee-ia-garantie-textes-publics\.spec\.ts$/,
  // prospection (feat/prospection 2026-07-04) — module autonome qui CONSOMME la
  // brique partagée `content-gen/_auth` (requireAdmin) via un import, et mentionne
  // "content-gen" dans un commentaire de contexte (robots.ts : « on ne réutilise
  // pas la brique content-gen »). Consommateur / commentaire, PAS du pipeline de
  // génération. Même cas légitime qu'admin-blog / admin-job-offers.
  /^src\/server\/actions\/prospection\/_auth\.ts$/,
  /^src\/server\/prospection\/enrichment\/robots\.ts$/,
  /^src\/i18n\/routing\.ts$/,
  /^src\/lib\/image-utils\.ts$/,
  /^src\/server\/actions\/knowledge\/_transition\.ts$/,
  /^src\/server\/actions\/knowledge\/delete-entry\.ts$/,
  /^src\/server\/actions\/knowledge\/update-entry\.ts$/,
  // Tests co-located workers content-* (__tests__/) — .spec.ts et .test.ts
  /^src\/server\/queue\/workers\/__tests__\/content-.*\.(spec|test)\.ts$/,
  // Tests co-located workers non-content (orchestrator, scheduler, deadline, etc.)
  // qui mockent ContentGenConfig/ContentGenJob pour tester l'infrastructure queue.
  /^src\/server\/queue\/workers\/__tests__\/.*\.(spec|test)\.ts$/,
  // seed-cities.ts — mentionne "content-gen" dans un commentaire de contexte seulement.
  /^prisma\/seeds\/cities\/seed-cities\.ts$/,
  // scripts/og/rapatrier-heros-blog.ts (recensement OG 2026-08-17) — rapatrie
  // les `og:image` Unsplash des articles vers notre domaine. Le marqueur
  // "content-gen" vient de DEUX références au CHEMIN d'une documentation
  // (`docs/content-gen/UNSPLASH-COMPLIANCE.md`) : une en commentaire, une dans
  // un `console.log` qui rappelle l'obligation CGU §6 à l'opérateur. Aucun
  // import, aucun couplage d'exécution avec le pipeline de génération. Même cas
  // que seed-cities.ts — mention de contexte, pas du code content-gen.
  /^scripts\/og\/rapatrier-heros-blog\.ts$/,
  // AdminSidebarNav — navigation admin légitime vers /content-gen routes.
  /^src\/components\/admin\/ui\/AdminSidebarNav\.tsx$/,
  // Workers transverses qui lisent ContentGenConfig de façon légitime (lecture seule).
  /^src\/server\/queue\/workers\/embeddings-backfill-worker\.ts$/,
  /^src\/server\/queue\/workers\/brand-voice-drift-monitor\.ts$/,
  // content-gen-deadline-checker.ts — worker content-gen non matché par pattern -worker.ts
  /^src\/server\/queue\/workers\/content-gen-deadline-checker\.ts$/,
  // Exceptions ajoutées 2026-05-18 (audit verif-fix-deploy refonte admin V2).
  // Ces fichiers mentionnent "content-gen" uniquement comme group/label dans
  // la nav SSOT v2 (`src/lib/admin-nav.ts` PR 9) ou comme placeholder loading
  // skeleton générique. Pas de couplage code réel — refs UI/screenshot/test
  // baseline uniquement.
  /^src\/lib\/admin-nav\.ts$/,
  /^src\/app\/\[locale\]\/\(admin\)\/\[adminPrefix\]\/loading\.tsx$/,
  /^src\/app\/\[locale\]\/\(admin\)\/\[adminPrefix\]\/web-vitals\/_v2\/WebVitalsV2\.tsx$/,
  /^src\/components\/admin\/ui\/AdminPageShell\.tsx$/,
  /^src\/components\/admin\/ui\/AdminSessionExpiryWarning\.tsx$/,
  /^src\/components\/admin\/ui\/AdminStatCard\.tsx$/,
  /^src\/components\/admin\/ui\/AdminSubmitButton\.tsx$/,
  /^tests\/e2e\/admin-baseline-screenshots\.spec\.ts$/,
  // Exception ajoutée 2026-07-27 (gate a11y, constat X5).
  //
  // Ce test LIT deux fiches KB content-gen pour vérifier qu'elles ne revendiquent
  // pas la conformité WCAG tant que la déclaration légale dit « non audité à ce
  // jour ». Lecture de fichier en assertion, aucun `import`, aucune dépendance à
  // l'exécution : le couplage que § 4.1bis interdit n'existe pas ici.
  //
  // L'inverse serait pire — les fiches KB alimentent la RAG et ressortent en
  // pages publiques. S'interdire de les contrôler au nom de l'isolation
  // laisserait précisément passer l'écart déclaratif que ce gate existe pour
  // empêcher, et sur les SUPPORTS DE FORMATION, terrain direct de l'audit
  // Qualiopi.
  /^tests\/unit\/ci\/gate-a11y-cablage\.spec\.ts$/,
  // Exception ajoutée 2026-08-16 (audit GEO/AEO, GEO-145) — MÊME RAISONNEMENT
  // que l'exception a11y ci-dessus.
  //
  // Cette garde de sitemap lit `prisma/seeds/content-gen/author-profile.ts`
  // pour vérifier que le profil `manon` y est déclaré ACTIF. C'est la
  // PRÉCONDITION de la déclaration de `/fr/equipe/manon` dans `pages.xml` : la
  // page est DB-dépendante et répond 404 si le profil est absent ou inactif.
  // Déclarer dans un sitemap une URL qui peut 404 est pire que ne pas la
  // déclarer — la garde lie donc la déclaration à ce qui la rend légitime.
  //
  // Lecture de fichier en assertion, aucun `import`, aucune dépendance à
  // l'exécution : le couplage que § 4.1bis interdit n'existe pas ici.
  /^tests\/unit\/seo\/sitemap-hygiene\.spec\.ts$/,
  // Exception ajoutée 2026-08-16 (audit GEO/AEO, GEO-010 et GEO-071) — MÊME
  // RAISONNEMENT que les exceptions ci-dessus.
  //
  // Cette garde vérifie que les pages éditoriales cessent d'afficher une date de
  // « dernière vérification » fabriquée à partir de la date de l'article. Elle
  // doit donc citer le chargeur (`content-gen/blog/loader.ts`) et le composant
  // (`components/content-gen/ArticleSources`) : c'est précisément le couplage
  // qu'elle surveille. Lui interdire de les nommer reviendrait à lui interdire
  // de faire son travail.
  //
  // Lecture de fichier en assertion, aucun `import` d'exécution : le couplage
  // que le § 4.1bis interdit n'existe pas ici.
  //
  // 🔑 C'est la TROISIÈME garde de ce chantier à trébucher ici. La règle
  // implicite mérite d'être dite : une garde qui surveille une frontière doit
  // pouvoir nommer les deux côtés. Ajouter l'exception fait partie du travail,
  // ce n'est pas un contournement.
  /^tests\/unit\/seo\/sources-eeat\.spec\.ts$/,
  // Exception ajoutée 2026-08-16 (audit GEO/AEO E2E, GEO-028) — MÊME RAISONNEMENT
  // que l'exception a11y ci-dessus.
  //
  // Ce test LIT `prisma/seeds/content-gen/author-profile.ts` pour en extraire le
  // chemin du portrait de byline, puis vérifie que ce fichier, s'il est local et
  // hors budget de poids, est bien servi par `next/image`. Lecture de fichier en
  // assertion, aucun `import`, aucune dépendance à l'exécution : le couplage que
  // § 4.1bis interdit n'existe pas ici.
  //
  // Coder le chemin en dur dans le test serait la fausse simplification : le
  // portrait changerait dans le seed et la garde continuerait à mesurer l'ancien
  // fichier — verte sur une régression. Le SSOT est le seed, la garde doit le
  // suivre. C'est précisément le défaut mesuré (1,5 Mo servis en 64 × 64 sur
  // toutes les pages éditoriales) que ce fichier existe pour empêcher.
  /^src\/components\/knowledge\/public\/AuthorByline\.spec\.tsx$/,
  // Exception ajoutée 2026-08-16 (audit GEO/AEO E2E, mesure des gates).
  //
  // Ce test LIT CE FICHIER-CI, pour vérifier qu'une exception d'architecture ne
  // désigne pas un script disparu : `export-gsc-crawl-stats` a été renommé en
  // `export-gsc-search-analytics`, et une exception qui pointe un fichier
  // inexistant ne protège plus rien — elle a juste l'air de protéger.
  //
  // Une garde qui surveille une frontière doit pouvoir NOMMER LES DEUX CÔTÉS.
  // C'est le seul cas où le nom de la zone est irréductible : on peut reformuler
  // une phrase, pas un chemin qu'on ouvre en lecture. Ajouter l'exception fait
  // donc partie du travail, ce n'est pas un contournement.
  //
  // Lecture de fichier en assertion, aucun `import`, aucune dépendance à
  // l'exécution : le couplage que § 4.1bis interdit n'existe pas ici.
  /^tests\/unit\/ci\/gate-mobile-et-inp\.spec\.ts$/,
  // Exception ajoutée 2026-10-08 — mise en ligne à heures fixes. Le test ouvre en
  // lecture `.github/workflows/content-gen-seed.yml` pour vérifier que sa porte
  // lit la conclusion du job `deploy`. Même nature que l'exception ci-dessus :
  // un chemin irréductible lu en assertion, aucun import.
  /^tests\/unit\/ci\/deploiement-a-heures-fixes\.spec\.ts$/,
  // Exception ajoutée 2026-09-01 — garde « use server » (mêmes raisons que les
  // deux ci-dessus).
  //
  // Cette garde balaie les 274 fichiers `"use server"` du dépôt et refuse tout
  // export non asynchrone : Next transforme chaque export d'un tel fichier en
  // point d'entrée réseau, et une constante n'en est pas un — le fichier ENTIER
  // cesse alors de compiler, sous un message qui désigne la mauvaise cause. Ni
  // `tsc` ni eslint ne voient cette règle ; seul un `next build` la mesure.
  //
  // Le balayage a trouvé une dette PRÉEXISTANTE dans
  // `server/actions/content-gen/expansion-state.ts` (une constante exportée).
  // Elle ne casse rien aujourd'hui parce que personne ne l'importe, et elle
  // cassera le build le jour où quelqu'un le fera. La garde la NOMME dans une
  // liste de dette explicite, pour ne pas rougir les PR d'autrui — c'est la
  // doctrine « seuil aligné d'abord, blocage ensuite » d'AGENTS.md.
  //
  // 🔑 C'est ce nommage, et lui seul, qui fait apparaître le marqueur : le
  // chemin est une CHAÎNE dans une liste, pas un `import`. La masquer pour
  // passer ce contrôle reviendrait à cacher une dette au lieu de la déclarer —
  // exactement l'inverse de ce que les deux gates cherchent à obtenir. Aucun
  // couplage à l'exécution : le § 4.1bis n'interdit rien de ce qui se passe ici.
  /^tests\/unit\/ci\/un-fichier-use-server-n-exporte-que-des-fonctions\.spec\.ts$/,
  // Décision n° 4 de Will (lot L2, 2026-09-24) — la LISTE FERMÉE des textes
  // qui promettaient une lettre « mensuelle » LIT l'encart de fin d'article
  // (`components/content-gen/ArticleNewsletterInline.tsx`), qui en faisait
  // partie. Le marqueur est un CHEMIN cité dans une liste de fichiers à relire,
  // pas un import : aucun couplage à l'exécution.
  /^src\/content\/__tests__\/decision-4-plus-de-mensuel\.spec\.ts$/,
  // Exceptions ajoutées 2026-05-20 (sessions city-quality + S+5 P2 + keywords + sentry).
  // Ces fichiers mentionnent "content-gen" uniquement dans des commentaires JSDoc
  // ou des commentaires de code (référence à un consommateur, contexte audit, URL
  // admin console) — aucun couplage code réel. Pas de violation isolation §4.1bis.
  /^src\/content\/villes\/index\.ts$/,
  /^src\/content\/glossary-extension\.ts$/,
  /^src\/content\/keywords\/master\.ts$/,
  /^src\/content\/keywords\/types\.ts$/,
  /^src\/lib\/geo\.ts$/,
  /^src\/lib\/same-origin\.ts$/,
  /^src\/server\/queue\/lib\/sanitize-job-data\.ts$/,
  /^src\/server\/queue\/lib\/sentry-worker\.ts$/,
  /^src\/server\/queue\/lib\/__tests__\/sentry-worker\.spec\.ts$/,
  /^src\/app\/\[locale\]\/guides\/page\.tsx$/,
  /^prisma\/migrations\/\d+_p1_audit_topic_fingerprint_and_audit_log\/migration\.sql$/,
  /^prisma\/migrations\/\d+_add_rss_source_table\/migration\.sql$/,
  // P4 Sprint correctif 2026-05-21 — migrations Manon qui referencent content-gen
  // dans des commentaires SQL (FK FK campaignId Article). Pas de violation isolation.
  /^prisma\/migrations\/\d+_add_article_campaign_id\/migration\.sql$/,
  // Hero Unsplash (Option A 2026-06-16) — migration additive des colonnes
  // featured_image_photographer_name/url sur articles. Le commentaire SQL
  // mentionne "content-gen" (contexte) mais le nom de migration ne matche pas
  // le pattern _content_gen_. Exception explicite (même cas que ci-dessus).
  /^prisma\/migrations\/\d+_article_unsplash_credit\/migration\.sql$/,
  // P1.5 B.4 — Routes API admin articles : RGPD art.17 (forget) + AI Act art.50 (provenance).
  // Consomment des données content-gen (purge cascade + trace LLM) mais sont des
  // endpoints admin transverses, pas du code content-gen core.
  /^src\/app\/api\/admin\/articles\/\[id\]\/forget\/route\.ts$/,
  /^src\/app\/api\/admin\/articles\/\[id\]\/provenance\/route\.ts$/,
  // P5 Sprint — feedback ArticleFeedback endpoint (consomme données content-gen).
  /^src\/app\/api\/admin\/content-gen\/articles\/\[id\]\/feedback\/route\.ts$/,
  /^src\/app\/api\/admin\/content-gen\/guide-version\/route\.ts$/,
  // Sprint P4 correctif 364f2c65 — pages implantations/ville importent getBlogArticlesByVille
  // depuis content-gen/blog (lecture seule — consommateur, pas producteur).
  /^src\/app\/\[locale\]\/implantations\//,
  /^src\/components\/sections\/VilleServicePageTemplate\.tsx$/,
  // Sprint Final audit-final 2026-05-22 — exceptions ajoutées :
  // - cost-cap-reset-worker : appelle resetMonthlyCostCounters de content-gen/lib
  //   (worker transverse infra cost-cap, pas content-gen core, P0-2 audit final).
  // - external-links-monitor-worker : commentaire référence content-gen consumer
  //   (sprint External Links Database 2026-05-22 Manon).
  // - manual-additions.ts + perplexity-search : data + client transverses external-links.
  // - connaissances/[slug] : KB publique consume content-gen articles factory.
  // - keywords/clusters : data keywords transverse content-gen.
  /^src\/server\/queue\/workers\/cost-cap-reset-worker\.ts$/,
  /^src\/server\/queue\/workers\/external-links-monitor-worker\.ts$/,
  /^src\/data\/external-links\/manual-additions\.ts$/,
  /^src\/server\/clients\/perplexity-search\.ts$/,
  /^src\/app\/\[locale\]\/connaissances\/\[slug\]\/page\.tsx$/,
  /^src\/content\/keywords\/clusters\.ts$/,
  // audit-final-actions.yml : workflow CI qui orchestre les seeds content-gen
  // en prod (actions Will). Contient "content-gen" dans les commandes shell,
  // pas du code source content-gen.
  /^\.github\/workflows\/audit-final-actions\.yml$/,
  // Exceptions ajoutées 2026-05-28 (sprint AEO Phase 3-5 + sprint 2026-05-28
  // header v5 + sessions T4 villes). Ces fichiers mentionnent "content-gen"
  // dans des commentaires JSDoc, des refs commerciales (consumer/orchestrator),
  // ou comme dépendances cross-module — pas du code content-gen core.
  // Migrations Prisma v7 phase1 + phase8 (city_generation_order + 12 content
  // types) : références SQL commentaires uniquement.
  /^prisma\/migrations\/\d+_add_city_generation_order_v7_phase1\/migration\.sql$/,
  /^prisma\/migrations\/\d+_v7_phase8_add_12_content_types\/migration\.sql$/,
  // Scripts utility villes T4 (regen complete/stratified, seed-kb facts,
  // test-openai villecopy) : pipeline régénération T4, content-gen consumer.
  /^scripts\/regen-villes-complete\.ts$/,
  /^scripts\/regen-villes-stratified\.ts$/,
  /^scripts\/seed-kb-villes-facts\.ts$/,
  /^scripts\/test-openai-villecopy\.ts$/,
  // Admin testimonials mark-as-real-action : référence content-gen flag.
  /^src\/app\/\[locale\]\/\(admin\)\/\[adminPrefix\]\/testimonials\/\[id\]\/_v2\/mark-as-real-action\.ts$/,
  // Page presse : référence content-gen dans le contexte (UnifiedContactForm
  // defaultType="presse" — sprint 2026-05-28).
  /^src\/app\/\[locale\]\/presse\/page\.tsx$/,
  // Lib SEO extensions (ab-test-meta, local-citations, wikidata-sameas) :
  // factories SSOT séparées de seo.ts, consommées par content-gen mais pas
  // dans le scope core. Pattern identique à seo-content-gen-factories.ts.
  /^src\/lib\/seo\/ab-test-meta\.ts$/,
  /^src\/lib\/seo\/local-citations\.ts$/,
  /^src\/lib\/seo\/wikidata-sameas\.ts$/,
  // Scripts src/scripts ops villes (backfill RSS, delete landing villes
  // articles, scan routes, test ville hub Paris) : utility scripts pour
  // T4 ops Will, pas code content-gen core.
  /^src\/scripts\/backfill-rss-sources\.ts$/,
  /^src\/scripts\/delete-landing-ville-articles\.ts$/,
  /^src\/scripts\/scan-site-routes\.ts$/,
  /^src\/scripts\/test-ville-hub-copy-paris\.ts$/,
  // Sprint Service-Binding KB V4.1 (2026-05-29). Ces fichiers mentionnent
  // "content-gen" uniquement comme RÉFÉRENCE de chemin/consommateur, pas du
  // code content-gen core :
  // - seed-kb-manual.yml : workflow CI manuel qui exécute le seed KB
  //   `prisma/seeds/content-gen/run-seed-kb.ts` (le chemin est obligatoire).
  // - services.ts : SSOT mapping services KB ; commentaires citant
  //   `src/server/content-gen/kb/*` (verticales des KbFact) — refs doc.
  /^\.github\/workflows\/seed-kb-manual\.yml$/,
  /^src\/content\/knowledge\/services\.ts$/,
  // Fix audit FAQ 2026-05-31 — violation PRÉ-EXISTANTE (commit aaf08c67) qui
  // rendait déjà « CI · Gates A + B » rouge avant le sprint FAQ. Le composant
  // référence `docs/content-gen/UNSPLASH-COMPLIANCE.md` dans un commentaire JSDoc
  // (conformité Unsplash), pas du code du pipeline de génération. Whitelist comme
  // les autres consommateurs/refs-doc ci-dessus.
  /^src\/components\/services\/audit\/AuditClientReviews\.tsx$/,
  // Sprint sites-web 2026-06-02 — twin sites-web de AuditClientReviews ci-dessus
  // (le composant se déclare lui-même « identique à /audit »). Référence
  // `docs/content-gen/UNSPLASH-COMPLIANCE.md` dans des commentaires (crédit +
  // conformité Unsplash), pas du code du pipeline de génération. Même exception
  // explicite que le composant audit.
  /^src\/components\/services\/sites-web\/SitesWebReviews\.tsx$/,
  // Sprint 2026-06-03 — twin implementation de Audit/SitesWeb ClientReviews
  // ci-dessus. Référence `docs/content-gen/UNSPLASH-COMPLIANCE.md` dans un
  // commentaire JSDoc (crédit + conformité Unsplash), pas du code du pipeline de
  // génération. Même exception explicite que ses jumeaux audit & sites-web.
  /^src\/components\/services\/implementation\/ImplementationClientReviews\.tsx$/,
  // Exceptions 2026-06-06 (audit Qualiopi end-to-end). CONSOMMATEURS LÉGITIMES des
  // briques content-gen (provider Anthropic, cost-tracker, retry, KB) — réutilisation
  // cross-module imposée par le contrat (« réutiliser les briques existantes »), pas
  // de logique content-gen dupliquée. Le module Qualiopi a son propre garde-fou
  // (qualiopi:isolation-check). + consommateurs pré-existants (chatbot IA, refs UI).
  /^src\/server\/qualiopi\//,
  /^src\/server\/actions\/qualiopi\//,
  /^src\/server\/queue\/workers\/qualiopi-.*\.ts$/,
  // Observatoire IA 2026 — CONSOMMATEUR LÉGITIME des briques content-gen :
  // les actions admin/public de l'observatoire importent `requireAdmin` et
  // `enqueueDirectGen` (src/server/actions/content-gen/*) pour générer les
  // insights `barometer_insight`. Même cas que qualiopi/carrieres : module
  // distinct qui réutilise le pipeline, pas du code content-gen core. (Débloque
  // l'isolation-check rouge sur main introduite par le merge observatoire.)
  /^src\/server\/actions\/observatoire\//,
  /^src\/server\/chatbot\/generation\//,
  /^src\/server\/chatbot\/ingestion\//,
  /^src\/content\/villes\/copy\//,
  /^src\/components\/services\/sites-web\/SitesWebVisualShowcase\.tsx$/,
  /^src\/lib\/seo\/manon-person\.ts$/,
  /^scripts\/docker-entrypoint\.sh$/,
  /^scripts\/curate-sites-web-unsplash\.mjs$/,
  // Exceptions 2026-06-10 (refonte carrières offres d'emploi + Site Explorer).
  // CONSOMMATEURS LÉGITIMES des briques content-gen, pas du code content-gen core :
  // - carrieres/[slug]/page.tsx + seo/job-posting.ts : importent
  //   `sanitizeContentGenHtml` (content-gen/shared/html-sanitizer) pour assainir
  //   le HTML DB-driven des annonces — réutilisation de la brique sanitizer.
  // - site-route-gsc-worker.ts : importe le client GSC (content-gen/seo/gsc-client).
  // - route-enumerator.ts : Site Explorer énumère les routes du site, y compris
  //   les publications générées par content-gen (consumer en lecture seule).
  /^src\/app\/\[locale\]\/carrieres\/\[slug\]\/page\.tsx$/,
  /^src\/lib\/seo\/job-posting\.ts$/,
  /^src\/server\/queue\/workers\/site-route-gsc-worker\.ts$/,
  /^src\/server\/site-explorer\/route-enumerator\.ts$/,
  // P-produit-4 : les relais `axion-*.ts` de l'adaptateur (`export *`) sont la frontière elle-même ;
  // leur nom porte celui du module relayé, donc qui les importe reste vu. Les autres fichiers du
  // dossier sont nommés un par un plus bas. Son test cite ces chemins pour prouver la règle.
  /^src\/server\/seo-pilotage\/adaptateur\/axion-[A-Za-z0-9-]+\.ts$/,
  /^src\/server\/seo-pilotage\/__tests__\/frontiere-adaptateur\.spec\.ts$/,
  // Redirections 301 validées à l'écran (K10) : lit la rubrique d'un article (`resolveArticleRoute`)
  // pour ne servir qu'une arrivée publiée sous /fr/blog. Consommateur, lecture seule.
  /^src\/server\/seo-redirections\/liste\.ts$/,
  // Fusion d'article (O8-2) : même lecture de la rubrique, pour n'archiver qu'un article servi sous
  // /fr/blog. Consommateur, par le relais d'adaptateur ; aucune génération.
  /^src\/server\/seo-pilotage\/redirections\/index\.ts$/,
  // Exceptions 2026-11-27 (pilotage SEO, P7 « opportunités »). CONSOMMATEURS LÉGITIMES
  // en lecture seule de deux fonctions pures de content-gen, pas du code content-gen :
  // - analyser.ts : `construireCarte` / `normaliserUrl`
  //   (content-gen/strategie/carte-requetes) ;
  // - detecteurs.ts : `normaliserUrl` seul (même module) ;
  // - garde-fous.ts : `evaluerSujetCible` (content-gen/sujet-cible) + `normaliserUrl`.
  // Trois fichiers NOMMÉS, volontairement : aucun autre fichier de seo-pilotage/ n'est
  // exempté, un nouvel import de content-gen y reste donc signalé.
  /^src\/server\/seo-pilotage\/opportunites\/analyser\.ts$/,
  /^src\/server\/seo-pilotage\/opportunites\/detecteurs\.ts$/,
  /^src\/server\/seo-pilotage\/opportunites\/garde-fous\.ts$/,
  // S5 : carte des mots-clés (module pur), fichier NOMMÉ.
  /^src\/server\/seo-pilotage\/carte-mots-cles\/carte\.ts$/,
  // Exceptions 2026-11-27 (pilotage SEO, P4 « robot »). CONSOMMATEURS en lecture seule :
  // - ingestion/jour.ts, ingestion/taches.ts : client Search Console partagé
  //   (content-gen/seo/gsc-client) ;
  // - interrupteur.ts : table `ContentGenConfig` (clé `pilotage_seo`) ;
  // - leurs deux tests. Fichiers NOMMÉS : tout autre fichier de seo-pilotage/ reste signalé.
  /^src\/server\/seo-pilotage\/ingestion\/jour\.ts$/,
  /^src\/server\/seo-pilotage\/ingestion\/taches\.ts$/,
  /^src\/server\/seo-pilotage\/interrupteur\.ts$/,
  /^src\/server\/seo-pilotage\/ingestion\/__tests__\/jour\.spec\.ts$/,
  /^src\/server\/seo-pilotage\/ingestion\/__tests__\/taches\.spec\.ts$/,
  // Exception 2026-11-27 (pilotage SEO, S10-1 liens reçus). CONSOMMATEUR en lecture seule :
  // liens/brouillon.ts réutilise le contrôle de vouvoiement (content-gen/quality) ; son test
  // compare ses motifs à ceux du chargé de liens (content-gen/equipe). Fichiers NOMMÉS.
  /^src\/server\/seo-pilotage\/liens\/brouillon\.ts$/,
  /^src\/server\/seo-pilotage\/liens\/__tests__\/brouillon\.spec\.ts$/,
  // P6a : `recalcul.ts` lit `buildArticleUrl` (content-gen/indexing) pour retrouver l'URL
  // d'un article ; son test. Fichiers NOMMÉS.
  /^src\/server\/seo-pilotage\/recalcul\.ts$/,
  /^src\/server\/seo-pilotage\/__tests__\/recalcul\.spec\.ts$/,
  // Inspection d'URL (P5) : consommateur du même client Search Console partagé. Nominatif.
  /^src\/server\/seo-pilotage\/inspection\/tache\.ts$/,
  // Exceptions 2026-06-21 (campagnes multi-axes + recherche cross-content + Phase 3
  // secteurs). CONSOMMATEURS LÉGITIMES de la pain-matrix / KB content-gen (lecture
  // seule data) ou refs en commentaires — PAS du code content-gen core :
  // - migration campaigns_multi_axes : ALTER coverage_campaigns + commentaires content-gen
  //   (additive ; le nom ne matche pas le pattern _content_gen_, même cas que
  //   _add_service_sector / _article_unsplash_credit déjà whitelistés).
  // - recherche/* + site-search.ts : recherche cross-content qui INDEXE les articles
  //   content-gen (consumer lecture seule, sprint recherche 2026-06).
  // - secteurs/* + sectors.ts + tests : pilier SEO Phase 3 qui consomme la pain-matrix
  //   sectorielle (`src/server/content-gen/kb/sector-pain-matrix`) = data read-only.
  // - admin.css : styles admin référençant la nav /content-gen (même cas que globals.css).
  /^prisma\/migrations\/\d+_campaigns_multi_axes\/migration\.sql$/,
  /^src\/app\/\[locale\]\/recherche\//,
  /^src\/app\/\[locale\]\/secteurs\//,
  /^src\/app\/admin\.css$/,
  /^src\/content\/sectors\.ts$/,
  /^src\/content\/__tests__\/sectors\.spec\.ts$/,
  /^src\/content\/__tests__\/secteurs-pages\.spec\.ts$/,
  /^src\/lib\/search\/site-search\.ts$/,
  // Exceptions 2026-06-27 — violations PRÉ-EXISTANTES sur main (héritées des
  // merges #160 admin-nav, blog hub catégories, backfill hero Unsplash, scripts
  // ops one-shot Will). Révélées seulement maintenant : le Gate A s'arrêtait
  // avant sur l'étape Prettier ; une fois prettier corrigé, l'isolation-check
  // s'exécute et flague ces refs BÉNIGNES (commentaires / string de test /
  // import consommateur / nom de migration). Aucun code pipeline content-gen :
  // - migration content_template_history : commentaire SQL ContentTemplate
  //   (additive ; nom ne matche pas le pattern _content_gen_, même cas que
  //   _add_service_sector / _article_unsplash_credit déjà whitelistés).
  // - activate-content-gen-value-metier.ts / depublish-en-translations.ts :
  //   scripts ops one-shot prod (décision Will), refs content-gen en commentaires.
  // - CategoryArticlesFilter.tsx : UI blog, un seul commentaire « DB content-gen ».
  // - admin-nav.test.ts : le marqueur est dans la STRING descriptive du snapshot
  //   de count (admin-nav.ts est déjà whitelisté ci-dessus).
  // - backfill-hero-images.ts : script ops blog, import consommateur de
  //   src/server/content-gen/images/backfill-hero (rattrapage hero Unsplash).
  // - services-ssot.spec.ts : garde-fou nommage des 5 services (2026-07-28).
  //   Le marqueur vient d'UNE string dans son allowlist de fichiers exemptés
  //   (`"server/content-gen/lib/category-mapper.ts"` — miroir de la migration
  //   20260616180000, non renommable sans migration). Aucun import, aucun code
  //   pipeline : exactement le même cas que `admin-nav.test.ts` ci-dessus.
  // - keyword-opportunity-detector.ts (2026-08-15) : worker du pipeline
  //   content-gen à part entière — il détecte les opportunités de mots-clés qui
  //   alimentent la génération, et il est enregistré parmi les crons content-gen
  //   (`queues.ts`). Son nom ne porte simplement pas le préfixe `content-` du
  //   motif générique `content-*-worker.ts` ci-dessus. Le marqueur vient de son
  //   import d'alerte (`shared/content-gen-alerts`), ajouté pour que la détection
  //   de chute de position PRÉVIENNE réellement : elle se contentait d'un
  //   `console.warn` sous un commentaire affirmant à tort qu'une alerte Telegram
  //   était câblée ailleurs. Consommateur légitime, pas une fuite de périmètre.
  // - .husky/pre-commit (2026-09-10) : le hook ÉNUMÈRE les contrôles de Gate A
  //   qu'il ne joue pas, dont `content-gen:isolation-check`. Le marqueur vient
  //   donc de cette garde ELLE-MÊME, nommée dans une liste de commentaires.
  //   🔑 Un shell hook ne peut rien importer de `src/server/content-gen` : il
  //   n'y a pas de fuite de périmètre possible, seulement une citation. Sans
  //   cette entrée, la garde interdirait qu'on la NOMME — donc qu'on documente
  //   son existence — et c'est exactement ce qu'elle a fait sur la PR qui
  //   ajoutait cette documentation. Même famille que `admin-nav.test.ts` et
  //   `services-ssot.spec.ts` ci-dessus : marqueur cité, jamais importé.
  /^\.husky\/pre-commit$/,
  /^prisma\/migrations\/\d+_content_template_history\/migration\.sql$/,
  /^scripts\/activate-content-gen-value-metier\.ts$/,
  /^scripts\/depublish-en-translations\.ts$/,
  /^src\/components\/blog\/CategoryArticlesFilter\.tsx$/,
  /^src\/lib\/admin-nav\.test\.ts$/,
  /^src\/scripts\/backfill-hero-images\.ts$/,
  /^src\/content\/__tests__\/services-ssot\.spec\.ts$/,
  /^src\/server\/queue\/workers\/keyword-opportunity-detector\.ts$/,
  // - src/server/videos/__tests__/encarts.spec.ts (2026-11-27, #2457) : le test des
  //   encarts vidéo vérifie les catégories de blog RÉELLES en important
  //   `BLOG_CATEGORY_SLUGS` depuis `@/server/content-gen/lib/category-mapper`
  //   (catalogue en lecture seule, source de vérité des slugs). Consommateur
  //   légitime d'une constante, aucun code de pipeline : le test échouerait si le
  //   catalogue des catégories dérivait de la liste des encarts.
  /^src\/server\/videos\/__tests__\/encarts\.spec\.ts$/,
  // a11y-admin.spec.ts (2026-09-13) — la gate d'accessibilité de la console.
  // Elle est passée de 18 écrans à 216 après que les 223 routes admin ont été
  // MESURÉES une par une (198 sans violation serious/critical ; les 25 en faute
  // restent dehors). Une trentaine de ces routes vivent sous `/content-gen/`, et
  // c'est de là, et de là seulement, que vient le marqueur : ce sont des URL
  // dans une liste de chemins à visiter au navigateur.
  //
  // Aucun import, aucun type, aucun appel de brique content-gen — exactement la
  // même nature que `admin-nav.test.ts` et `services-ssot.spec.ts` ci-dessus.
  //
  // 🔑 L'alternative aurait été de RETIRER ces écrans de la gate pour satisfaire
  // la garde. Ce serait le pire échange : on perdrait la couverture réelle de
  // trente écrans mesurés propres, pour un motif purement lexical — et la
  // console content-gen serait le seul pan de l'admin sans garde d'accessibilité.
  /^tests\/e2e\/a11y-admin\.spec\.ts$/,
  // Console editoriale (2026-08-21) — trois fichiers qui NOMMENT `content-gen`
  // sans en importer une seule ligne. Le marqueur vient de la prose, et la
  // prose dit precisement pourquoi le branchement N'A PAS ete fait :
  //
  //   « le calendrier du site reste vide : le branchement content-gen se
  //     decidera plus tard, pour ne pas creer de seconde source de verite »
  //
  // C'est le cas que cette liste couvre depuis le debut — « reference le
  // marqueur en commentaire/contexte, pas du code pipeline ». Reformuler pour
  // esquiver la detection ferait perdre le seul mot qui rend l'avertissement
  // cherchable le jour ou quelqu'un voudra brancher les deux.
  //
  // Verifie : aucun de ces trois fichiers n'importe quoi que ce soit depuis
  // `src/server/content-gen/`.
  /^prisma\/seeds\/editorial\/index\.ts$/,
  /^src\/server\/editorial\/referentiels\/comptes\.ts$/,
  // Circuit visio (PR 6, 2026-09-29 ; ADR 0055 §1.4) — le circuit du compte
  // rendu CONSOMME deux briques partagées de content-gen, par décision :
  //   · le PLAFOND DE DÉPENSE OpenAI (`lib/cost-tracker` : assertCostCapAvailable
  //     + trackCost) — un second plafond laisserait les deux usages dépenser
  //     chacun 200 $ sur le même compte ;
  //   · la CLASSIFICATION des erreurs OpenAI (`providers/openai` : mapOpenAiError,
  //     `providers/IProvider` : ProviderError) — celle qui distingue le 429
  //     « limite de débit » du 429 « crédit épuisé » (audits du 21/07 et du
  //     01/09) ; une copie divergerait au prochain format de 429.
  // Le marqueur vient de ces chemins d'import et des commentaires qui les
  // expliquent ; aucun code du pipeline éditorial n'est exécuté ni modifié
  // (le kill switch de content-gen n'est jamais touché, garde dédiée).
  // Nominatif : un nouveau fichier du circuit qui importerait content-gen
  // rougirait ici.
  /^src\/server\/visio\/openai\/(client|cout|erreurs|tarifs)\.ts$/,
  /^src\/server\/visio\/openai\/__tests__\/(chaque-modele-a-son-tarif|tout-appel-openai-passe-par-le-plafond-et-le-registre-des-couts|un-plafond-atteint-suspend-le-circuit-sans-toucher-au-kill-switch-de-content-gen|un-quota-epuise-suspend-toutes-les-etapes)\.spec\.ts$/,
  /^tests\/outils\/faux-openai-visio\.ts$/,
  // GEO V2-11 (2026-11-19) — garde « un seul « Mis à jour le » par page article » : le
  // marqueur est le CHEMIN du bloc de transparence (`src/components/content-gen/
  // ArticleTransparencyBlock.tsx`), lu en texte pour compter ses étiquettes. Aucun import,
  // aucun code du pipeline : même cas que `services-ssot.spec.ts` ci-dessus. Nominatif.
  /^tests\/unit\/seo\/un-seul-mis-a-jour-par-article\.spec\.ts$/,
  // S2 : table des photos de repli, indexée par le type `GabaritArticle` (import de type seul).
  /^src\/lib\/blog\/photos-repli\.ts$/,
  /^tests\/unit\/blog\/(gabarits-(socle|aiguillage-page)|article-v2-garde-fous|charger-releve)\.spec\.tsx?$/,
];

/**
 * Consommateurs ASSUMÉS du domaine, nommés un par un avec leur raison : jamais un dossier entier,
 * pour que le consommateur suivant rougisse. Une entrée qui ne sert plus fait rougir aussi.
 * « DETTE » : la dépendance est tenue, mais elle serait à déplacer.
 */
const CONSOMMATEURS_ASSUMES: ReadonlySet<string> = new Set([
  // Articles rédigés à la main (JSON relus) : le script réutilise les contrôles et la mise en index du pipeline.
  "scripts/seed-articles-manuels.ts",
  // Console contenus (`/contenus`) : seconde interface du même pipeline, elle appelle ses actions, ses lectures et ses composants.
  "src/app/[locale]/(console-contenus)/[adminPrefix]/contenus/article/[cle]/page.tsx",
  "src/app/[locale]/(console-contenus)/[adminPrefix]/contenus/calendrier/page.tsx",
  "src/app/[locale]/(console-contenus)/[adminPrefix]/contenus/campagnes/[id]/page.tsx",
  "src/app/[locale]/(console-contenus)/[adminPrefix]/contenus/campagnes/page.tsx",
  "src/app/[locale]/(console-contenus)/[adminPrefix]/contenus/reglages/page.tsx",
  "src/app/[locale]/(console-contenus)/[adminPrefix]/contenus/reglages/rythme/page.tsx",
  "src/app/[locale]/(console-contenus)/[adminPrefix]/contenus/relire/page.tsx",
  // Essai de garde « aucune porte vers l'ancienne console » : simule les actions et les lectures
  // du pipeline et cite les anciennes adresses pour vérifier qu'aucun lien n'y mène.
  "src/features/console-contenus/__tests__/aucun-lien-vers-ancienne-console.spec.tsx",
  "src/features/console-contenus/__tests__/calendrier-donnees.spec.ts",
  "src/features/console-contenus/accueil/lire-accueil.ts",
  "src/features/console-contenus/calendrier-donnees.ts",
  "src/features/console-contenus/calendrier-io.ts",
  "src/features/console-contenus/campagne/FicheCampagne.tsx",
  "src/features/console-contenus/campagne/actions.ts",
  "src/features/console-contenus/campagne/libelles.ts",
  // Approuvés en attente de publication : lecture seule des fiches de relecture et de la pause.
  "src/features/console-contenus/relire/lire-approuves.ts",
  "src/features/console-contenus/campagne/lire-articles.ts",
  "src/features/console-contenus/campagnes/Cartes.tsx",
  "src/features/console-contenus/campagnes/Lancer.tsx",
  "src/features/console-contenus/campagnes/Recap.tsx",
  "src/features/console-contenus/campagnes/Titres.tsx",
  "src/features/console-contenus/campagnes/__tests__/lire-nouvelle.spec.ts",
  "src/features/console-contenus/campagnes/__tests__/nouvelle-pure.spec.ts",
  "src/features/console-contenus/campagnes/actions.ts",
  "src/features/console-contenus/campagnes/lancer-actions.ts",
  "src/features/console-contenus/campagnes/lancer-pure.ts",
  "src/features/console-contenus/campagnes/lire-lancer.ts",
  "src/features/console-contenus/campagnes/lire-nouvelle.ts",
  "src/features/console-contenus/campagnes/nouvelle-pure.ts",
  "src/features/console-contenus/campagnes/titres-actions.ts",
  "src/features/console-contenus/fiche/ApercuSite.tsx",
  "src/features/console-contenus/fiche/BarreDecision.tsx",
  "src/features/console-contenus/fiche/DeplacerDate.tsx",
  "src/features/console-contenus/fiche/GestesArticle.tsx",
  "src/features/console-contenus/fiche/__tests__/apercu-comme-le-site.spec.tsx",
  "src/features/console-contenus/fiche/__tests__/lire-fiche.spec.ts",
  "src/features/console-contenus/fiche/actions.ts",
  "src/features/console-contenus/fiche/actions-article.ts",
  "src/features/console-contenus/fiche/donnees-apercu.ts",
  "src/features/console-contenus/fiche/lire-fiche.ts",
  "src/features/console-contenus/fiche/lire-gestes.ts",
  "src/features/console-contenus/fiche/vue-depuis-job.ts",
  "src/features/console-contenus/reglages/actions.ts",
  "src/features/console-contenus/reglages/rythme/Bloques.tsx",
  "src/features/console-contenus/reglages/rythme/Limites.tsx",
  "src/features/console-contenus/reglages/rythme/actions.ts",
  "src/features/console-contenus/reglages/rythme/budget.ts",
  // Pages Sources, Photos et Phrases de la console contenus : mêmes actions que les anciens écrans.
  "src/app/[locale]/(console-contenus)/[adminPrefix]/contenus/reglages/phrases/page.tsx",
  "src/app/[locale]/(console-contenus)/[adminPrefix]/contenus/reglages/sources/page.tsx",
  "src/features/console-contenus/reglages/photos/Photos.tsx",
  "src/features/console-contenus/reglages/photos/actions.ts",
  "src/features/console-contenus/reglages/photos/lire-photos.ts",
  "src/features/console-contenus/reglages/phrases/Phrases.tsx",
  "src/features/console-contenus/reglages/phrases/actions.ts",
  "src/features/console-contenus/reglages/sources/Sources.tsx",
  "src/features/console-contenus/reglages/sources/actions.ts",
  "src/features/console-contenus/reglages/sources/commun.ts",
  "src/features/console-contenus/relire/ApprouverQuandMeme.tsx",
  "src/features/console-contenus/relire/CorrigerPassage.tsx",
  "src/features/console-contenus/relire/EnPanne.tsx",
  "src/features/console-contenus/relire/Liste.tsx",
  "src/features/console-contenus/relire/__tests__/actions.spec.ts",
  "src/features/console-contenus/relire/__tests__/relire.spec.tsx",
  "src/features/console-contenus/relire/__tests__/page-relire-publier-quand-meme.spec.tsx",
  "src/features/console-contenus/relire/__tests__/page-relire-anciens.spec.tsx",
  "src/features/console-contenus/relire/actions.ts",
  "src/features/console-contenus/relire/actions-panne.ts",
  "src/features/console-contenus/relire/donnees.ts",
  "src/features/console-contenus/relire/panne.ts",
  "src/features/console-contenus/relire/points-en-doute.ts",
  // Liste « Points à vérifier » lisible : affichage seulement. Elle lit les mêmes contrôles que
  // l'action d'approbation (porte qualité à blanc, état du job, seuil) ; rien n'est écrit ni jugé ici.
  "src/features/console-contenus/relire/contexte-blocage.ts",
  "src/features/console-contenus/relire/points-lisibles.ts",
  "src/features/console-contenus/relire/__tests__/points-lisibles.spec.tsx",
  // Retrait des anciens articles jamais publiés : la partie repliée de « À relire » appelle la
  // sélection et le retrait du générateur, et son essai les joue contre un vrai Postgres.
  "src/features/console-contenus/relire/AnciensJamaisPublies.tsx",
  "src/features/console-contenus/relire/actions-retrait.ts",
  "src/features/console-contenus/relire/lire-retrait.ts",
  "tests/integration/retrait-jamais-publies/retrait.spec.ts",
  // Essai concurrent du verrou de lancement contre un vrai Postgres (appelle les actions).
  "tests/integration/campagnes/verrou-lancement.spec.ts",
  // Ajout d'articles contre un vrai Postgres (double envoi), même motif.
  "tests/integration/campagnes/ajout-articles.spec.ts",
  "tests/integration/campagnes/reportes-budget.spec.ts",
  "tests/integration/arret-campagnes/places-articles.spec.ts",
  // Rendu public des articles, guides, fiches et flux : lit le contenu publié et ses fonctions de rendu (assainisseur, filtre des documents internes, JSON-LD).
  "src/app/[locale]/centre-aide/_v2027/CorpsAide.tsx",
  "src/app/[locale]/connaissances/[slug]/_v2027/CorpsFiche.tsx",
  "src/app/[locale]/guides/[slug]/__tests__/guides-publies-identiques.spec.tsx",
  "src/app/[locale]/guides/[slug]/__tests__/page-howto.spec.tsx",
  "src/app/[locale]/guides/[slug]/_v2027/Corps.tsx",
  "src/app/[locale]/guides/_v2027/CorpsListe.tsx",
  "src/app/_llms/blog.ts",
  "src/app/api/markdown/[type]/[slug]/route.ts",
  "src/app/sitemap-images-blog.xml/route.ts",
  "src/components/content-gen/faq-page-unique.ts",
  // Bibliothèques partagées du site : réutilisent des fonctions de lecture ou de filtrage du domaine. DETTE : `src/lib/` dépend ici du serveur.
  "src/lib/blog/titre-page-ville.ts",
  "src/lib/knowledge/public-fetch.ts",
  "src/lib/knowledge/sans-source-interne.ts",
  "src/lib/partenaires/placement.ts",
  "src/lib/seo/indexabilite-plan.ts",
  "src/lib/seo/titre-article-par-chemin.ts",
  // Pilotage SEO : clients Search Console et Bing, fournisseurs Claude avec leur registre de dépense, sources d'opportunités et plan 365, réutilisés plutôt que recopiés.
  "src/server/seo-pilotage/lecture-unique/__tests__/geo-concurrents.spec.ts",
  "src/server/seo-pilotage/lecture-unique/geo-concurrents.ts",
  "src/server/seo-pilotage/lecture-unique/ia-bing.ts",
  "src/server/seo-pilotage/actions/__tests__/proposer-reel-rotation.spec.ts",
  "src/server/seo-pilotage/actions/__tests__/proposer-reel.spec.ts",
  "src/server/seo-pilotage/actions/__tests__/proposer-tache.spec.ts",
  "src/server/seo-pilotage/actions/proposer-reel.ts",
  "src/server/seo-pilotage/actions/proposer-tache.ts",
  "src/server/seo-pilotage/alertes/tache.ts",
  "src/server/seo-pilotage/ecran/indexation.ts",
  "src/server/seo-pilotage/ecran/tendances-indexation.ts",
  "src/server/seo-pilotage/equipe/depense/grille.ts",
  "src/server/seo-pilotage/ingestion/__tests__/apparences-archive.spec.ts",
  "src/server/seo-pilotage/ingestion/__tests__/types-recherche.spec.ts",
  "src/server/seo-pilotage/ingestion/apparences-archive.ts",
  "src/server/seo-pilotage/ingestion/apparences.ts",
  // P-gsc-2 : lit le client Search Console par l'adaptateur et écrit une ligne de `ContentGenConfig`.
  "src/server/seo-pilotage/ingestion/__tests__/ia-generative-api.spec.ts",
  "src/server/seo-pilotage/ingestion/ia-generative-api.ts",
  "src/server/seo-pilotage/ingestion/horaire.ts",
  "src/server/seo-pilotage/ingestion/types-recherche.ts",
  "src/server/seo-pilotage/maj-propositions/__tests__/maj-propositions.spec.ts",
  "src/server/seo-pilotage/maj-propositions/lecture.ts",
  "src/server/seo-pilotage/maj-propositions/stockage.ts",
  "src/server/seo-pilotage/maj-propositions/tache.ts",
  "src/server/seo-pilotage/opportunites/__tests__/etalonnage-marque.spec.ts",
  "src/server/seo-pilotage/opportunites/etalonnage-marque.ts",
  "src/server/seo-pilotage/volumes-mots-cles/stockage.ts",
  "src/server/seo-pilotage/volumes-mots-cles/tache.ts",
  "src/server/seo-pilotage/volumes-mots-cles/volumes.ts",
  // Équipe (pages des collaborateurs) : la consigne, l'appel au modèle et l'examen de ces pages vivent dans le domaine.
  "src/server/equipe/chef/executer.ts",
  "src/server/equipe/chef/refaire.ts",
  "src/server/equipe/fiche-departement/__tests__/appel-recherche.spec.ts",
  "src/server/equipe/fiche-departement/appel-recherche.ts",
  "src/server/equipe/fiche-departement/plafonds.ts",
  "src/server/equipe/photo-auto/__tests__/circuit-changer.spec.ts",
  "src/server/equipe/photo-auto/__tests__/circuit-refus.spec.ts",
  "src/server/equipe/photo-auto/__tests__/circuit-retrait-console.spec.ts",
  "src/server/equipe/photo-auto/__tests__/circuit-retrait-personne.spec.ts",
  "src/server/equipe/photo-auto/__tests__/circuit-revenir.spec.ts",
  "src/server/equipe/photo-auto/__tests__/circuit-vision-indisponible.spec.ts",
  "src/server/equipe/photo-auto/__tests__/limite-jour.spec.ts",
  "src/server/equipe/photo-auto/examen.ts",
  // Clés Anthropic et leur rotation, partagées avec la banque d'images et la recherche Claude. DETTE : brique commune rangée dans le domaine.
  "src/server/clients/claude-search.ts",
  "src/server/image-bank/services/image-seo-enrichment.service.ts",
  "src/server/image-bank/services/image-taxonomy-detector.service.ts",
  "src/server/image-bank/services/image-translation.service.ts",
  // Aide du worker des contenus (report borné d'une tâche). DETTE : code du pipeline rangé hors de `content-*-worker.ts`.
  "src/server/queue/workers/lib-report-borne.ts",
  // Aide du worker des contenus (place d'un article dans une campagne). DETTE : même motif.
  "src/server/queue/workers/lib-place-article.ts",
  // Worker du pilotage SEO : client Search Console partagé.
  "src/server/queue/workers/seo-pilotage-worker.ts",
  // Assistant et réalisations du site : lecture seule (filtre des documents internes, matrice des besoins par secteur).
  "src/server/chatbot/tools/chercher-ressource.ts",
  "src/server/realisations-concretes/selection.ts",
  // Scripts et amorçages lancés à la main : indexation Google, liens de la base de connaissances, essai de la chaîne, revalidation après retouche d'images.
  "prisma/seeds/image-bank/publier-photos-fondateur.run.ts",
  "prisma/seeds/image-bank/retirer-mise-en-situation.run.ts",
  "scripts/contenu/essai-chaine-souple.ts",
  // Mesure à blanc du contrôle « chiffre dans l'extrait » (lecture seule, lancée à la main).
  "scripts/contenu/mesure-chiffre-dans-extrait.ts",
  "scripts/seo/liens-kb-fact-retirees.ts",
  "scripts/seo/notifier-offres-google.ts",
  // Tests : ils importent le domaine pour le vérifier ou le simuler, rien ne part en production.
  "src/lib/knowledge/visuel-fiche.test.ts",
  "tests/unit/refonte/connaissances-visuel.spec.tsx",
  "src/app/[locale]/(admin)/[adminPrefix]/analytics/__tests__/redirections-visibilite.spec.ts",
  "src/app/[locale]/__tests__/audit-pages-cibles-2026-12.spec.tsx",
  "src/app/apporteur/dossier/[id]/[jeton]/ma-page/actions-v2-choix.spec.ts",
  "src/lib/__tests__/alt-francais-pages-articles.spec.ts",
  "src/lib/__tests__/faq-sans-qapage.spec.ts",
  "src/lib/__tests__/image-alt-fr.spec.ts",
  "src/lib/equipe/__tests__/logo-photo-etat-listes.spec.ts",
  "src/lib/equipe/donnees/__tests__/indexabilite.spec.ts",
  "src/lib/images/__tests__/image-json-ld.spec.ts",
  "src/lib/knowledge/__tests__/kb-fact-retirees.spec.ts",
  "src/lib/knowledge/extrait-affichable.test.ts",
  "src/lib/knowledge/titre-affichable.test.ts",
  "tests/unit/blog/article-retire-2027.spec.tsx",
  "tests/unit/blog/dates-lisibles.spec.tsx",
  "tests/unit/blog/faq-page-unique.spec.tsx",
  "tests/unit/blog/gabarits-v2-faq-et-alt.spec.tsx",
  "tests/unit/blog/v2027-encarts-partenaires.spec.tsx",
  "tests/unit/blog/v2027-gabarit-analyse.spec.tsx",
  "tests/unit/blog/v2027-gabarit-chiffres.spec.tsx",
  "tests/unit/blog/v2027-gabarit-faq.spec.tsx",
  "tests/unit/blog/v2027-gabarits-affiches.spec.tsx",
  "tests/e2e/gabarits-articles.spec.ts",
  "tests/e2e/gabarits-telephone.spec.ts",
  "tests/unit/blog/voisins-vignettes.spec.ts",
  "tests/unit/console/content-gen-feedback-role.spec.ts",
  "tests/unit/console/ecrans-lot-f2.spec.tsx",
  "tests/unit/console/review-ecrans-lot-f1.spec.ts",
  "tests/unit/content-gen/consignes-sans-faux-cas.spec.ts",
  "tests/unit/contenu/essai-chaine-souple.spec.ts",
  "tests/unit/refonte/blog.spec.tsx",
  "src/server/image-bank/__tests__/images-masquees-requetes-publiques.spec.ts",
  "tests/unit/seo/aucun-doublon-central.spec.ts",
  "tests/unit/seo/auteur-articles-williams.spec.ts",
  "tests/unit/seo/jsonld-pages-cles-champs-google.spec.ts",
  // Train 6 : arrivés avec les branches réunies, lus et notés un par un.
  // Tests des interdits de contenu : ils exercent les contrôles des pages collaborateurs et la doctrine.
  "src/lib/contenu/__tests__/interdits-derives.spec.ts",
  "src/lib/contenu/__tests__/interdits-relecture-l2b.spec.ts",
  // Pilotage SEO : fonctions pures de rapprochement de textes (par l'adaptateur), table de réglages des retraits, test des apparences.
  "src/server/seo-pilotage/articles-ville/releve.ts",
  "src/server/seo-pilotage/corrections-auto/tache.ts",
  // « Changements publiés » : rubrique d'un article (pour son adresse), par l'adaptateur ; lecture seule.
  "src/server/seo-pilotage/ecran/articles-modifies.ts",
  // O8 (articles explorés) : doublon de sujet, suites de mots et rubrique d'un article, par l'adaptateur ; lecture seule.
  "src/server/seo-pilotage/explorees/__tests__/sujet-proche.spec.ts",
  "src/server/seo-pilotage/explorees/proposer.ts",
  "src/server/seo-pilotage/explorees/releve.ts",
  "src/server/seo-pilotage/explorees/sujet-proche.ts",
  // Multipropriété : `site.ts` réunit l'éligibilité à l'API Indexing et le client Search Console ; ses tests les simulent.
  "src/server/seo-pilotage/adaptateur/__tests__/multipropriete.spec.ts",
  "src/server/seo-pilotage/adaptateur/__tests__/propriete-actuelle-inchangee.spec.ts",
  "src/server/seo-pilotage/adaptateur/site.ts",
  "src/server/seo-pilotage/ingestion/__tests__/apparences-fraiche.spec.ts",
  // Vidéos : le contrôle des prix en dur est celui des contenus.
  "src/server/videos/gardes-contenu.ts",
  // Test du choix de thème de la fusion de la base de connaissances : lit la constante de l'amorçage.
  "tests/unit/ci/coolify-drapeau-fusion-kb.spec.ts",
  // Simule la lecture des rubriques du blog pour vérifier les adresses du plan de site.
  "src/app/__tests__/sitemap-pages-noindex-et-doublons.spec.ts",
]);

/**
 * Fichiers de branches pas encore fusionnées (P-gsc-12, P-bing-5) : consommateurs assumés d'avance.
 * Leur ABSENCE n'est pas une entrée périmée. Les tests des offres d'emploi réutilisent l'éligibilité à
 * l'API Indexing.
 */
const CONSOMMATEURS_ATTENDUS: ReadonlySet<string> = new Set([
  "src/features/admin-job-offers/__tests__/admin-job-offers.indexing.spec.ts",
  // P-bing-5 : le relevé Bing élargi réutilise le client Bing Webmaster du domaine.
  "src/server/seo-pilotage/bing/brancher-elargi.ts",
  // PR #4715 (Images) : test des articles sans image cachée, pas encore fusionné.
  "src/app/__tests__/articles-sans-image-cachee.spec.ts",
  // Liste publique des adresses d'articles retirés (réponse 410), lue par le proxy.
  "src/app/api/interne/articles/retires/route.ts",
]);

/**
 * Marqueurs textuels qui suggèrent que le fichier est content-gen
 * (au-delà du chemin). Détection complémentaire.
 */
const CONTENT_GEN_MARKERS: ReadonlyArray<string> = [
  "content-gen",
  "ContentGenJob",
  "ContentGenConfig",
  "ContentTemplate",
  "CoverageCampaign",
];

function isPathAllowed(filePath: string): boolean {
  const normalized = filePath.replace(/\\/g, "/");
  return ALLOWED_PATTERNS.some((re) => re.test(normalized));
}

/**
 * Une ligne qui crée une ARÊTE DE DÉPENDANCE (même règle que la garde qualiopi) : on surveille qui
 * IMPORTE le domaine, pas qui le cite. La recherche du marqueur n'importe où dans le fichier
 * donnait 248 signalements le jour où la garde a relu le dépôt, dont des commentaires, des URL de
 * la console et des données. Ne pas tester `^\s*import` seul : un import multi-lignes porte son
 * chemin sur la ligne `} from "…"`. Un chemin coupé à la ligne (`import(` puis `"…"`, forme que
 * prettier produit) est d'abord recollé, sinon il échapperait à la garde.
 */
const CHEMIN_A_LA_LIGNE = /(\bfrom|\bimport|\()[ \t]*\r?\n\s*(?=["'`])/g;
const EST_ARETE = /\bfrom\s*["']|\brequire\s*\(|\bimport\s*\(|^\s*import\s+["']/;

function looksLikeContentGen(filePath: string, content: string): boolean {
  const normalized = filePath.replace(/\\/g, "/");
  // Skip déjà-allowed paths
  if (isPathAllowed(normalized)) return false;
  // Skip docs/_AUDIT/seeds-templates/CLAUDE.md/etc. (commentaires textuels OK)
  if (
    /^_AUDIT\//.test(normalized) ||
    /\.md$/.test(normalized) ||
    /^CLAUDE\.md$/.test(normalized) ||
    /^README\.md$/.test(normalized) ||
    /^\.claude\//.test(normalized) ||
    /^AxionIA_Dossier/.test(normalized)
  ) {
    return false;
  }
  // Skip schema.prisma (les modèles content-gen sont attendus dedans)
  if (normalized === "prisma/schema.prisma") return false;
  // Skip src/env.ts (env vars content-gen sont attendus)
  if (normalized === "src/env.ts") return false;
  return content
    .replace(CHEMIN_A_LA_LIGNE, "$1 ")
    .split("\n")
    .some((ligne) => EST_ARETE.test(ligne) && CONTENT_GEN_MARKERS.some((m) => ligne.includes(m)));
}

/**
 * Aucune erreur n'est avalée : un `git` en échec doit faire ÉCHOUER la garde. Le tampon par défaut
 * (1 Mo) débordait sur ce dépôt, l'erreur devenait une liste vide et la garde annonçait
 * « OK — 0 fichiers scannés » (cf. qualiopi, #2638).
 */
function listFiles(mode: "staged" | "all"): string[] {
  const cmd =
    mode === "staged" ? "git diff --cached --name-only -z --diff-filter=ACMR" : "git ls-files -z";
  return execSync(cmd, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 })
    .split("\0")
    .filter((s) => s.length > 0);
}

async function main(): Promise<void> {
  const mode = process.argv.includes("--staged") ? "staged" : "all";
  const files = listFiles(mode);

  const violations: Array<{ file: string; reason: string }> = [];
  let lus = 0;
  const assumes = new Set<string>();

  for (const f of files) {
    // Skip allowed paths (rapide)
    if (isPathAllowed(f)) continue;
    // Lookup marqueurs content-gen dans le contenu
    try {
      const content = await readFile(path.join(process.cwd(), f), "utf8");
      lus += 1;
      if (looksLikeContentGen(f, content)) {
        if (CONSOMMATEURS_ASSUMES.has(f) || CONSOMMATEURS_ATTENDUS.has(f)) {
          assumes.add(f);
          continue;
        }
        violations.push({
          file: f,
          reason: "Contient marqueur content-gen mais hors zones dédiées (§ 4.1bis)",
        });
      }
    } catch (err) {
      violations.push({ file: f, reason: `Illisible : ${(err as Error).message}` });
    }
  }

  // En `--staged`, un lot sans fichier à lire est légitime ; sur tout le dépôt, c'est une panne.
  if (mode === "all" && lus === 0) {
    console.error("❌ [isolation-check] AUCUN fichier lu : la garde n'a rien vérifié.");
    process.exit(1);
  }

  // La liste doit rétrécir : une entrée sans import rouvrirait la porte à un futur fichier.
  if (mode === "all") {
    const suivis = new Set(files);
    for (const f of [...CONSOMMATEURS_ASSUMES, ...CONSOMMATEURS_ATTENDUS]) {
      if (assumes.has(f) || (CONSOMMATEURS_ATTENDUS.has(f) && !suivis.has(f))) continue;
      // Sans ce dépôt (petits dépôts des tests), une entrée absente ne dit rien.
      if (!suivis.has("package.json")) continue;
      violations.push({ file: f, reason: "Exception PÉRIMÉE : à retirer de la liste." });
    }
  }

  if (violations.length === 0) {
    console.log(
      `✅ [isolation-check] OK — ${files.length} fichiers suivis, ${lus} lus, 0 violation, ` +
        `${assumes.size} consommateurs assumés.`,
    );
    process.exit(0);
  }

  console.error(`❌ [isolation-check] ${violations.length} violations détectées :`);
  for (const v of violations) {
    console.error(`  - ${v.file} : ${v.reason}`);
  }
  process.exit(1);
}

main().catch((err) => {
  console.error("[isolation-check] FATAL:", err);
  process.exit(2);
});
