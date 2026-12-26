# Image Bank — Documentation V1

> Banque d'images SEO/AEO/GEO 2026 Axion-IA SAS. Spec maître :
> [`_AUDIT/PROMPT-IMAGE-BANK-AUDIT-AUTOPILOT-2026.md`](../../_AUDIT/PROMPT-IMAGE-BANK-AUDIT-AUTOPILOT-2026.md).
> ADR : [`0027-image-bank-architecture.md`](../adr/0027-image-bank-architecture.md).

## Overview

Stack Next.js 16 App Router + Postgres 16 + Prisma 5.22 + BullMQ + Sharp +
Claude Sonnet 4.6 vision. Bilingue FR canonique + EN miroir.

**10 tables Prisma** : Country (prérequis) + 8 image-bank core +
ImageDownloadLog + ImageImportBatch.

**11 services TS** : image-bank, image-import, image-seo, image-country-detector,
image-translation, image-seo-enrichment, image-watermark, image-attribute-validator,
image-taxonomy-detector, image-jsonld-graph + taxonomy SSOT.

**4 workers BullMQ** : enrich, import, translate, crons.

**15 sous-pages admin** (overview, library, library/[id], upload, quality

- 10 stubs Sprint 2.x).

**6 routes publiques** : `/galerie/` index + `/galerie/[slug]` detail +
`/galerie/[slug]/telecharger` download + 3 hubs (interventions-formations,
audits, implementations).

**2 sub-sitemaps** Image Sitemap 1.1 : `/sitemaps/images-{fr,en}.xml`.

## Texte gravé dans les images (« Ce que dit l'image »)

`src/content/galerie/textes-des-images.json` : une entrée par slug public, lue à l'œil sur
l'image, une ligne par bloc de sens. Affichée par la page `/galerie/[slug]`
(`src/server/image-bank/texte-image.ts`), avant le champ `embeddedText` de la base ; rien n'est écrit
en base. Ajouter une image à texte = ajouter une entrée (slugs triés).

- Mot pour mot, mais le texte sert à lire : fautes gravées corrigées, nombres au format français,
  « Axion-IA.com » entier, capitales de mise en page en casse de phrase.
- Phrase coupée au bord ou en partie illisible : omise en entier, jamais de « … » de trou.
- Ni marque de tiers présentée comme cliente ou partenaire, ni ancien slogan, ni graduations d'axes.
- `langue: "en"` si tout le texte est en anglais.
- `promesse: true` si le visuel annonce un résultat, un chiffre, un prix ou un délai (données d'écran
  de démonstration comprises) : ni bloc, ni propriété `text` dans les données structurées.
- Jamais de ligne avec « ETI », « garanti », « offert », « zéro risque », « 100 % gain », « diagnostic
  complet », « certifié », « Qualiopi », « 4 pays » ou « international » : la ligne est omise.
- Le texte de la base (`embeddedText`), non relu, est écarté dès qu'il porte un nombre (hors année)
  ou un mot de promesse.
- Si la description dit déjà tout, la page n'affiche pas le bloc.
- Pas d'entrée pour une image sans texte ou qui ne porte que le nom de la marque.

`docs/image-bank/transcriptions.json` reste la source du script d'écriture en base.

## Quick start

```bash
# 1. Migration DB (requiert Docker pour pnpm db:up)
pnpm db:up
pnpm prisma:migrate
psql $DATABASE_URL -f prisma/migrations_fts/20260516142018_image_bank_fts.sql

# 2. Seed countries + categories + tags
pnpm image-bank:seed

# 3. Lancer dev
pnpm dev
# Admin : http://localhost:3000/fr/admin-dev-x7k2n9/image-bank
# Public : http://localhost:3000/fr/galerie

# 4. Workers (terminal séparé, requiert Redis localhost:6381)
pnpm worker
```

## Activation des workers en prod

Les 4 workers exportent `startXxxWorker()`. Pour activation en prod, patcher
`src/server/queue/worker.ts` :

```ts
import { startImageBankEnrichWorker } from "./workers/image-bank-enrich-worker";
import { startImageBankImportWorker } from "./workers/image-bank-import-worker";
import { startImageBankTranslateWorker } from "./workers/image-bank-translate-worker";
import { startImageBankCronsWorker } from "./workers/image-bank-crons-worker";

if (!isBullmqDisabled()) {
  startImageBankEnrichWorker();
  startImageBankImportWorker();
  startImageBankTranslateWorker();
  startImageBankCronsWorker();
}
```

À faire **après QA staging** (Redis + Prisma live + ANTHROPIC_API_KEY set).

## Pipelines

### Upload

```
admin UI → upload.action.ts → imageImportService.importImage()
  → Sharp variants (4 widths × WebP+AVIF) + LQIP + thumbnail + EXIF strip
  → DB insert ImageAsset + FR translation (draft)
  → enqueue image-bank-enrich worker
```

### Enrich

```
image-bank-enrich worker
  → ImageSeoEnrichmentService.enrichAndSave({ lang: "fr" })
    → Claude Sonnet 4.6 vision : alt, caption, description, keywords,
      ai_summary, meta_title, meta_description
    → image-attribute-validator.service : 8 validators, reroll max 2,
      flag requiresHumanReview si KO
  → ImageTranslationService.translateAndSave({ source: "fr", target: "en" })
    → Claude vision FR→EN
  → recalc seoScore via image-seo.service.calculateSeoScore()
  → si seoScore ≥ IMAGE_AUTO_PUBLISH_SCORE → auto-publish
```

### Download

```
public /galerie/[slug]/telecharger
  → rate-limit Redis 10/min/IP (checkRateLimit)
  → DB lookup ImageAsset publiée
  → fs.readFile variant (sm/md/lg/xl/original)
  → si watermarkEnabled : imageWatermarkService.apply(buffer, {position, opacity})
  → track ImageDownloadLog (ip_hash SHA-256, non-blocking)
  → bump downloadCount (non-blocking)
  → serve binary Cache-Control: no-store
```

## Gates CI

- `pnpm typecheck` (strict + exactOptionalPropertyTypes)
- `pnpm lint` (0 errors)
- `pnpm image-bank:isolation-check` (path-based + content-based, 1500+ fichiers)
- `pnpm verify:all` (inclut image-bank:isolation-check)
- `pnpm lhci` (lighthouserc.json + URLs `/galerie` ajoutées Sprint 6)
- `pnpm bundle:check` (size-limit galerie ≤ 75 KB gz/route)

## Contrôle en ligne et indexation

```bash
# Lecture seule : l'accueil de la galerie, ses vues, chaque fiche et son image.
node scripts/image-bank/controle-en-ligne.mjs
# Chaque adresse de tous les plans du site (plus long).
node scripts/image-bank/controle-en-ligne.mjs --portee=tout
# IndexNow des pages d'image : essai à blanc, affiche la liste et n'envoie rien.
SKIP_ENV_VALIDATION=true pnpm exec tsx scripts/image-bank/indexnow-images.ts
```

- Le contrôle rend 0 (tout passe), 1 (au moins un défaut) ou 2 (le script a échoué). Il vérifie
  statut, h1, canonique, noindex, données structurées, fichier de l'image et accès des robots d'IA.
- « À VÉRIFIER » : un robot d'IA est refusé alors que `robots.txt` l'autorise. Le script ne fait
  que porter son nom ; le pare-feu peut refuser cette copie et laisser passer le vrai robot.
- L'envoi IndexNow est éteint. Il demande à la fois `--envoyer`, `INDEXNOW_IMAGES_ENABLED=true`,
  `INDEXNOW_KEY` et le fichier d'état du cron (`INDEXNOW_ETAT_FICHIER`). Aucun workflow ne le lance :
  le cron quotidien signale déjà les pages d'image modifiées.

## Env vars

Voir `.env.example`. Variables image-bank :

- `IP_HASH_SALT` (≥ 32 chars, superRefine prod, RGPD)
- `IMAGE_AUTO_PUBLISH_SCORE` (int 0-100, default 999 = jamais auto)
- `RETENTION_IMAGE_LOGS_MONTHS` (int ≥ 1, default 12)
- `IMAGE_BANK_CDN_URL` (optional, fallback SITE_URL)
- `IMAGE_BANK_STORAGE_PATH` (default `/data/image-bank`)

## RGPD

- IP downloads : SHA-256 hashées avec `IP_HASH_SALT` (jamais l'IP brute en DB)
- Soft delete `ImageAsset.deletedAt` + purge fichiers/S3 après 90 jours
- Endpoint admin pour droit à l'effacement (Sprint 2.x — TODO)
- Pas de cookie tracking sur `/galerie/*`
- Logs purge auto via retention-purge-worker (12 mois par défaut)

## Voir aussi

- [pipeline.md](./pipeline.md) — détail pipelines pas-à-pas
- [admin-guide.md](./admin-guide.md) — guide admin (upload, edit, publish)
- [faq.md](./faq.md) — FAQ admin/public
- [takedown.md](./takedown.md) — procédure DMCA / droit à l'oubli
