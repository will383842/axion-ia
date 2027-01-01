#!/usr/bin/env tsx
/**
 * Image Bank — Isolation check CI (§ 7.1 spec maître).
 *
 * Pattern emprunté à `scripts/content-gen/isolation-check.ts` (déjà éprouvé).
 *
 * Vérifie que tous les fichiers image-bank vivent EXCLUSIVEMENT dans les
 * zones dédiées :
 *
 *  - src/server/image-bank/**
 *  - src/app/[locale]/(admin)/[adminPrefix]/image-bank/**
 *  - src/app/[locale]/galerie/**
 *  - src/app/[locale]/gallery/**
 *  - src/app/sitemaps/images-*.xml/route.ts
 *  - src/components/admin/image-bank/**
 *  - src/server/queue/workers/image-bank-*-worker.ts
 *  - prisma/seeds/image-bank/**
 *  - prisma/migrations/*_image_bank_*
 *  - prisma/migrations_fts/*_image_bank_fts.sql
 *  - scripts/image-bank/**
 *  - tests/image-bank/**
 *  - tests/e2e/image-bank/**
 *  - docs/image-bank/**
 *  - public/image-bank/**
 *
 * Détection double :
 *  - Path-based : ALLOWED_PATTERNS
 *  - Content-based : IMAGE_BANK_MARKERS (fichier *mentionne* image-bank mais hors zone)
 *
 * Exit code 1 si violation détectée (CI fail).
 * Mode `--staged` (pre-commit) ou full scan (CI).
 *
 * Usage : `pnpm image-bank:isolation-check` (à ajouter package.json).
 */

import { execSync } from "node:child_process";
import path from "node:path";

const ALLOWED_PATTERNS: ReadonlyArray<RegExp> = [
  /^src\/server\/image-bank\//,
  /^src\/server\/actions\/image-bank\//,
  /^src\/app\/\[locale\]\/\(admin\)\/\[adminPrefix\]\/image-bank\//,
  /^src\/app\/\[locale\]\/galerie\//,
  /^src\/app\/\[locale\]\/gallery\//,
  /^src\/app\/api\/image-bank\//,
  /^src\/app\/sitemaps\/images-/,
  /^src\/components\/admin\/image-bank\//,
  /^src\/components\/galerie\//,
  /^src\/server\/queue\/workers\/image-bank-.*-worker\.ts$/,
  /^prisma\/seeds\/image-bank\//,
  /^prisma\/migrations\/\d+_(add_)?image_bank_/,
  /^prisma\/migrations\/\d+_create_country/,
  /^prisma\/migrations_fts\/.*_image_bank_/,
  /^scripts\/image-bank\//,
  /^tests\/image-bank\//,
  /^tests\/e2e\/image-bank\//,
  /^docs\/image-bank\//,
  /^public\/image-bank\//,

  // Exceptions explicites (références internes inter-modules)
  // Layout admin — nav admin doit pouvoir référencer /image-bank
  /^src\/app\/\[locale\]\/\(admin\)\/\[adminPrefix\]\/layout\.tsx$/,
  // AdminCommandPalette ⌘K — référence routes /image-bank pour navigation rapide
  /^src\/app\/\[locale\]\/\(admin\)\/\[adminPrefix\]\/AdminCommandPalette\.tsx$/,
  // Sitemap principal — référence sub-sitemaps images-*.xml
  /^src\/app\/sitemap\.ts$/,
  // Sitemap-index racine — référence sub-sitemaps images-{fr,en}.xml
  /^src\/app\/sitemap-index\.xml\/route\.ts$/,
  // Routing i18n — déclare pathnames /galerie et /gallery
  /^src\/i18n\/routing\.ts$/,
  // Footer — lien "Banque d'images" / "Image bank"
  /^src\/components\/nav\/Footer\.tsx$/,
  // Queue manager + worker entry — orchestrent les queues image-bank
  /^src\/server\/queue\/queues\.ts$/,
  /^src\/server\/queue\/worker\.ts$/,
  /^src\/server\/queue\/connection\.ts$/,
  // package.json — npm scripts image-bank:seed / image-bank:isolation-check
  /^package\.json$/,
  // schema.prisma — modèles image-bank attendus dedans
  /^prisma\/schema\.prisma$/,
  // env.ts — env vars IP_HASH_SALT attendues
  /^src\/env\.ts$/,
  // IndexNow ping — patché pour collectImageBankUrls
  /^scripts\/indexnow-ping\.ts$/,
  // RGPD / retention — purge image_usage_logs
  /^src\/server\/queue\/workers\/retention-purge-worker\.ts$/,
  /^src\/app\/api\/gdpr-export\/route\.ts$/,
  // vitest.config — patterns include/exclude image-bank
  /^vitest\.config\.ts$/,
  /^vitest\.integration\.config\.ts$/,
  // lighthouserc — URLs /galerie ajoutées
  /^lighthouserc\.json$/,
  // size-limit — bundle gates
  /^\.size-limit\.json$/,
  // Content-gen consomme image-bank en lecture seule
  /^src\/server\/content-gen\/images\/image-optimizer\.ts$/,
  // B.6 P0-4 P1.5 — Content-gen pick hero image depuis image-bank (read-only via prisma).
  /^src\/server\/content-gen\/images\/assign-hero-image\.ts$/,
  /^src\/server\/content-gen\/images\/__tests__\/assign-hero-image\.spec\.ts$/,
  // B.6 P0-4 P1.5 — Workers content-gen/publish consomment hero image-bank en read-only.
  /^src\/server\/queue\/workers\/content-gen-worker\.ts$/,
  /^src\/server\/queue\/workers\/content-publish-worker\.ts$/,
  // Shared Sharp helpers (extracted to lib for content-gen + image-bank reuse)
  /^src\/lib\/image-utils\.ts$/,
  // Page presse — section "Banque d'images" (lien promotion héritage SOS-Expat)
  /^src\/app\/\[locale\]\/presse\/page\.tsx$/,
  /^src\/components\/sections\/PressImageBank\.tsx$/,
  // GH Actions workflow — peut mentionner image-bank (build commits, etc.)
  /^\.github\/workflows\//,
  // Exceptions ajoutées 2026-05-18 (audit verif-fix-deploy refonte admin V2).
  // Nav SSOT v2 (`src/lib/admin-nav.ts` PR 9) référence le groupe "image-bank"
  // comme label, loading.tsx skeleton générique, .env.ci.example liste env vars,
  // tests baseline screenshots, et le sister isolation-check content-gen.
  // Pas de couplage code réel.
  /^src\/lib\/admin-nav\.ts$/,
  /^src\/app\/\[locale\]\/\(admin\)\/\[adminPrefix\]\/loading\.tsx$/,
  /^\.env\.ci\.example$/,
  /^scripts\/content-gen\/isolation-check\.ts$/,
  /^tests\/e2e\/admin-baseline-screenshots\.spec\.ts$/,
  // Exceptions ajoutées 2026-06-03 (audit footer) — références TEXTUELLES
  // légitimes (commentaires/prose/registre), aucun couplage code réel :
  //  - sentry-worker.ts : registre central des noms de workers (inclut les
  //    identifiants `image-bank-*` des workers image-bank, type union SSOT).
  //  - slug.ts : commentaire de doc listant les modules consommateurs.
  //  - loader.ts : commentaire CGU Unsplash référence `ImageAsset` (lookup read-only).
  //  - j-presse.ts : `note` descriptive mentionnant le pipeline image-bank.
  /^src\/server\/queue\/lib\/sentry-worker\.ts$/,
  /^src\/lib\/slug\.ts$/,
  /^src\/server\/content-gen\/blog\/loader\.ts$/,
  /^src\/content\/keywords\/j-presse\.ts$/,
  // Routes sitemaps images — DOIVENT vivre à la racine `app/` pour le routing
  // Next.js (URL = /sitemap-images-*.xml). Zone image-bank légitime ; le pattern
  // `sitemaps/images-` (l.46) ne matchait pas le nom réel `sitemap-images-*`.
  /^src\/app\/sitemap-images-.*\.xml\/route\.ts$/,
  // Scripts infra image-bank/sitemaps images (génération, conversion, seed) —
  // vivent dans scripts/ racine (référencés par leur chemin actuel ailleurs).
  /^scripts\/image-bank-convert-all\.mjs$/,
  /^scripts\/convert-images-batch\.mjs$/,
  /^scripts\/generate-image-sitemap-t3-t4\.ts$/,
  /^scripts\/extract-service-sitemap-data\.ts$/,
  /^scripts\/seed-images\.cjs$/,
  // Exceptions 2026-06-06 (audit Qualiopi end-to-end). Fichiers mentionnant
  // "image-bank" hors zone de façon légitime : script de backup R2 dédié,
  // KB readers consommés en lecture, spec loader blog (référence cross-module).
  // Pas de logique image-bank dupliquée.
  /^scripts\/backup-image-bank-r2\.sh$/,
  /^src\/lib\/knowledge\/readers\.ts$/,
  /^src\/server\/content-gen\/blog\/__tests__\/loader\.spec\.ts$/,
];

const IMAGE_BANK_MARKERS: ReadonlyArray<string> = [
  "image-bank",
  "ImageAsset",
  "ImageAssetTranslation",
  "ImageCategory",
  "ImageTag",
  "ImageUsageLog",
  "imageBankService",
  "ImageBankService",
];

function isPathAllowed(filePath: string): boolean {
  const normalized = filePath.replace(/\\/g, "/");
  return ALLOWED_PATTERNS.some((re) => re.test(normalized));
}

/**
 * Une ligne qui crée une ARÊTE DE DÉPENDANCE — la seule chose à surveiller.
 *
 * ⚠️ Ne PAS tester `^\s*import` : un import multi-lignes porte son chemin sur la
 * ligne `} from "…"`, qui ne commence pas par `import`. Même piège que dans
 * `scripts/qualiopi/isolation-check.ts`.
 */
const EST_ARETE = /\bfrom\s*["']|\brequire\s*\(|\bimport\s*\(/;

/**
 * Les fichiers hors zone qui IMPORTENT vraiment quelque chose — un CLIQUET.
 *
 * Mesuré le 2026-08-24 : sur les 31 fichiers que cette garde signalait,
 * **3 seulement** portaient un import ; les 28 autres ne faisaient que
 * MENTIONNER le mot. Le cloisonnement du code était donc déjà sain — c'est
 * l'instrument qui criait.
 *
 * ⚠️ Cette liste doit RÉTRÉCIR, jamais grandir : `main()` échoue si une entrée
 * n'importe plus rien.
 */
const CONSOMMATEURS_ASSUMES: ReadonlySet<string> = new Set([
  // Affiches et flyers (`/affiches-ia`) : l'outil écrit le crédit et la licence CC BY 4.0 dans chaque fichier avec les
  // utilitaires XMP de la banque, et l'essai les relit. Les réécrire ferait deux formats de crédit.
  "scripts/affiches/preparer.mts",
  "src/app/[locale]/affiches-ia/_v2027/__tests__/affiches-2027.spec.tsx",
  // ✅ 2026-08-24, quelques heures plus tard — `sitemap-news-evergreen.xml` est
  // SORTI de cette liste. Il n'y était que pour `escapeXml`, un utilitaire XML
  // générique qui se trouvait rangé sous `server/image-bank/utils/` ; le helper
  // vit désormais dans `@/lib/xml`, où il n'appartient à aucun domaine.
  // 🔑 C'est le contrôle d'exception périmée qui l'a signalé, tout seul, dès que
  // l'import a disparu — et il a nommé le fichier à retirer. Une liste
  // d'exceptions qui ne sait pas rétrécir se serait tue.
  //
  // Ces deux-là importent `ImageAsset` / `ImageAssetTranslation` depuis
  // `prisma/generated/client` : ce sont les TYPES DE LA BASE, générés par
  // Prisma, pas du code du module image-bank. La salle de presse affiche des
  // images de la banque, donc elle en manipule les types — c'est le schéma
  // partagé qui les relie, pas une dépendance de module.
  "src/components/sections/PressImageCarousel.tsx",
  "src/server/press/queries.ts",
  // 2026-12-03 (G9-10c, images phares dans llms.txt) : la section lit les fiches
  // publiées et reprend la règle d'indexabilité et l'URL des pages de la galerie,
  // pour ne lister que ce que le plan du site des images sert. Lecture seule. Son
  // test relit les gardes du module (promesses interdites, mention de production).
  "src/app/_llms/images-phares.ts",
  "src/app/_llms/images-phares.spec.ts",
  // 2026-12-04 (rubriques de la galerie dans llms.txt) : même surface que les images phares. La
  // section reprend la taxonomie du module (libellés français et validité des rubriques) pour
  // n'annoncer que les rubriques `?module=` du hub. Lecture seule ; son test relit les libellés.
  "src/app/_llms/rubriques-galerie.ts",
  "src/app/_llms/rubriques-galerie.spec.ts",
  // 2026-12-22 (lot 7, liens internes) : les cinq corps 2027 des pages de service (audit,
  // formations, mise en place, Journée IA, coaching) lisent 3 ou 4 fiches indexables de la
  // galerie (`fichesGaleriePourService`) pour les lier en bas de page. Lecture seule ; la
  // sélection (indexable, jamais une image cachée) reste dans `liens-croises.ts`.
  "src/app/[locale]/audit/_v2027/Corps.tsx",
  "src/app/[locale]/formations/_v2027/CorpsHub.tsx",
  "src/app/[locale]/implementation/_v2027/CorpsHub.tsx",
  "src/app/[locale]/journee-ia/_v2027/Corps.tsx",
  "src/app/[locale]/un-a-un/_v2027/Corps.tsx",
  // 2026-12-03 (G5) : retire la carte de la ville réservée des « images liées »
  // des autres fiches ; reprend la fonction de détection du module. Lecture seule.
  "src/lib/galerie/sans-grenoble.ts",
  // 2026-12-03 (L5, hub en sections) : range les images de villes par région ; reprend la
  // règle de slug de ville de `indexabilite.ts` (la même que l'indexation des fiches).
  // Lecture seule ; son test relit la graine du module pour contrôler chaque ville.
  "src/lib/galerie/villes-par-region.ts",
  "src/lib/galerie/__tests__/villes-par-region.spec.ts",
  // 2026-11-29 (G0, URL unique des images) : ces deux tests de garde SEO
  // vérifient que la galerie et le sitemap ne donnent qu'UNE URL par image ;
  // ils lisent donc volontairement le module image-bank pour le contrôler.
  "tests/unit/seo/galerie-url-unique.spec.ts",
  "tests/unit/seo/sitemap-hygiene.spec.ts",
  // 2026-12-22 (licence et crédit) : gardes du semis et des fichiers des lots. Ils comparent les
  // licences écrites par `seed-images.cjs` à celles que le module affiche, et relisent le crédit
  // des fichiers avec les lecteurs XMP du module. Lecture seule.
  "tests/unit/seo/credit-fichiers-lots.spec.ts",
  "tests/unit/seo/seed-images-licence.spec.ts",
  // 2026-11-30 (G4, cache d'un an sur URL versionnée) : la route qui SERT les
  // fichiers de la banque (`/image-bank/<id>/<fichier>`) et son test lisent le
  // dossier de stockage et l'en-tête de cache du module (règle D3 : immutable
  // seulement si `?v=` est présent).
  "src/app/image-bank/[id]/[file]/route.ts",
  "src/app/image-bank/[id]/[file]/route.test.ts",
  // 2026-12-23 (carte de partage 1200 × 630) : la route rend la carte d'une image de la banque. Elle
  // reprend du module le rendu, le dossier de stockage, l'empreinte et les règles de crédit (jamais de
  // CC BY sur un logo ou une photo réservée). Lecture seule ; son test lit la même empreinte.
  "src/app/api/og/galerie/[fichier]/route.ts",
  "src/app/api/og/galerie/[fichier]/route.spec.ts",
  // 2026-12-23 (cache des fichiers de `public/images`) : ce test compare l'empreinte `?v=` calculée
  // par le module à la règle de cache de `next.config.ts`. Lecture seule.
  "tests/unit/ci/cache-images-a-empreinte.spec.ts",
  // 2026-12-23 (contrôle des plans du site) : ce test compare la taille maximale attendue de `images-fr.xml`
  // à `SITEMAP_CHUNK_SIZE`, le vrai découpage du module. Lecture seule ; recopier le nombre le ferait diverger.
  "src/server/seo-pilotage/plans-du-site/__tests__/plans-du-site.spec.ts",
  // 2026-12-25 (551, faux écarts de l'inventaire) : le recensement des pages dit si une fiche de galerie est à
  // indexer. Il applique `isGalleryPageIndexable` et `slugCanoniqueJumelle`, comme la page et le plan
  // d'images : recopier la règle la ferait diverger. N'importe que `indexabilite`. Lecture seule.
  "src/server/site-explorer/route-enumerator.ts",
  // 2026-12-03 (contrôle central des doublons) : la source « FAQ galerie » lit le gabarit
  // de questions de `image-faq.service.ts` en lecture seule, pour vérifier qu'aucune autre
  // famille de pages ne reprend ses questions. Copier le texte le ferait diverger.
  "src/server/content-gen/dedup/sources-blocs-statiques.ts",
  // 2026-12-03 (S-2, réception des images d'épingle) : la réception appelle
  // `imageImportService.importImage` DIRECTEMENT (jamais `imageBankService.create`, qui met en
  // file l'enrichissement IA et réécrirait l'alt du Studio) et lit le dossier de stockage. Son
  // script de mesure et ses tests (stockage, nom parlant, XMP relu dans le fichier produit,
  // absence de mention IA) lisent le même module pour le contrôler. Un seul fichier de production.
  "src/server/epingles/reception.ts",
  "scripts/epingles/mesurer-import.mts",
  "tests/unit/epingles/aucune-mention-ia.spec.ts",
  "tests/unit/epingles/image-bank-nom-parlant.spec.ts",
  // Profil d'import des épingles : le test lit le pipeline d'import pour contrôler les variantes
  // réellement fabriquées.
  "tests/unit/epingles/import-profil-epingle.spec.ts",
  "tests/unit/epingles/reception.spec.ts",
  "tests/unit/epingles/xmp.spec.ts",
  // 2026-12-03 (S-2, lot de correctifs) : le profil « épingle » de l'import (plafond de pixels,
  // délai, AVIF effort 2) vit dans `image-bank/constants` : la vérification de l'image lit le même
  // plafond que l'import, et l'après-réception lit `imageVersionFor` pour purger les URL `?v=` des
  // anciennes images.
  "src/server/epingles/apres-reception.ts",
  "src/server/epingles/verifier-image.ts",
  // 2026-12-03 (S-7, retrait des orphelins) : le test lit `MARQUEUR_EPINGLE` pour poser le même
  // marqueur que la réception dans ses dossiers de volume factices.
  "tests/unit/epingles/orphelins.spec.ts",
  // Le retrait lit `getStorageBasePath` et `MARQUEUR_EPINGLE` : mêmes racine et marqueur que la
  // réception, pour ne jamais toucher un dossier d'une autre source.
  "src/server/epingles/orphelins.ts",
  // 2026-12-26 (IMAGES-173) : le test du titre de la galerie rend `CorpsGalerie2027` avec la vraie
  // liste `MODULES` de la taxonomie, en lecture seule, pour mesurer les titres réellement affichés.
  "tests/unit/refonte/repli-heros-galerie.spec.ts",
  // Console contenus, page Photos : reprend seulement `resolveAdminThumbSrc` pour ses vignettes.
  "src/features/console-contenus/reglages/photos/lire-photos.ts",
]);

function looksLikeImageBank(filePath: string, content: string): boolean {
  const normalized = filePath.replace(/\\/g, "/");
  if (isPathAllowed(normalized)) return false;
  // Skip docs/_AUDIT/CLAUDE.md/README/.claude/ (commentaires textuels OK)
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

  // 🔴 2026-08-24 — c'était `IMAGE_BANK_MARKERS.some((m) => content.includes(m))`.
  // La garde marquait donc sur une simple MENTION du mot, et signalait :
  //   · `.env.example` — pour la ligne de config `IMAGE_BANK_STORAGE_PATH` ;
  //   · `src/app/admin.css` — pour des COMMENTAIRES CSS ;
  //   · `cv-storage.ts`, `console-documents/storage.ts`, `editorial/stockage.ts`
  //     — du stockage qui écrit À CÔTÉ, sur le même volume, sans rien importer ;
  //   · une dizaine de tests qui parlent de la banque d'images.
  // 28 des 31 signalements, pour 3 imports réels. Ce qu'on surveille est l'arête
  // de dépendance, pas le vocabulaire.
  //
  // Ce choix ABANDONNE une promesse : la garde ne vérifie plus que le module
  // pourrait être « arraché » d'un bloc (rollback modulaire V1 → V2). Décision
  // de Will, 2026-08-24 : ce rollback n'est plus un scénario prévu. Si un jour
  // il le redevient, c'est cette ligne qu'il faut rouvrir — pas une liste
  // d'exceptions qu'il faudrait deviner.
  return content
    .split("\n")
    .some((ligne) => EST_ARETE.test(ligne) && IMAGE_BANK_MARKERS.some((m) => ligne.includes(m)));
}

function listStagedFiles(): string[] {
  try {
    const out = execSync("git diff --cached --name-only --diff-filter=ACMR", {
      encoding: "utf8",
    });
    return out
      .split("\n")
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
  } catch {
    return [];
  }
}

function listAllTrackedFiles(): string[] {
  try {
    const out = execSync("git ls-files", {
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    });
    return out
      .split("\n")
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
  } catch {
    return [];
  }
}

async function main(): Promise<void> {
  const mode = process.argv.includes("--staged") ? "staged" : "all";
  const files = mode === "staged" ? listStagedFiles() : listAllTrackedFiles();

  const violations: Array<{ file: string; reason: string }> = [];
  const exceptionsUtilisees = new Set<string>();

  for (const f of files) {
    if (isPathAllowed(f)) continue;
    try {
      const content = await import("node:fs").then((m) =>
        m.promises.readFile(path.join(process.cwd(), f), "utf8"),
      );
      if (!looksLikeImageBank(f, content)) continue;

      const normalized = f.replace(/\\/g, "/");
      if (CONSOMMATEURS_ASSUMES.has(normalized)) {
        exceptionsUtilisees.add(normalized);
        continue;
      }
      violations.push({
        file: f,
        reason: "Importe le module image-bank hors des zones dédiées (§ 7.1)",
      });
    } catch {
      // unreadable / binary → skip
    }
  }

  // Une exception qui ne correspond plus à rien est une garde desserrée pour
  // rien. Vérifiable seulement en mode « all » : en `--staged`, la plupart des
  // fichiers ne sont pas dans le lot examiné.
  const perimees =
    mode === "all" ? [...CONSOMMATEURS_ASSUMES].filter((f) => !exceptionsUtilisees.has(f)) : [];

  if (violations.length === 0 && perimees.length === 0) {
    console.log(
      `✅ [image-bank:isolation-check] OK — ${files.length} fichiers scannés, ` +
        `0 violation, ${exceptionsUtilisees.size} consommateurs assumés (tous encore actifs).`,
    );
    process.exit(0);
  }

  if (violations.length > 0) {
    console.error(`❌ [image-bank:isolation-check] ${violations.length} violation(s) :`);
    for (const v of violations) {
      console.error(`  - ${v.file} : ${v.reason}`);
    }
    console.error(
      "\n  Ce fichier importe le module image-bank depuis une surface qui ne le faisait pas.\n" +
        "  Deux issues, et une seule est un choix :\n" +
        "    · le code appartient au module → le déplacer dans une zone dédiée ;\n" +
        "    · la surface le consomme vraiment → l'ajouter à CONSOMMATEURS_ASSUMES,\n" +
        "      AVEC sa raison.",
    );
  }

  if (perimees.length > 0) {
    console.error(
      `\n❌ [image-bank:isolation-check] ${perimees.length} exception(s) PÉRIMÉE(S) — ` +
        "ces fichiers n'importent plus le module (ou n'existent plus) :",
    );
    for (const f of perimees) console.error(`  - ${f}`);
    console.error("\n  Les retirer de CONSOMMATEURS_ASSUMES.");
  }

  process.exit(1);
}

main().catch((err) => {
  console.error("[image-bank:isolation-check] FATAL:", err);
  process.exit(2);
});
