/**
 * Enrichissement SEO/AEO/GEO (FR) — batch pour toutes les images sans metaTitle.
 *
 * Usage (dans le terminal Coolify de l'app, après le seed) :
 *   npx tsx scripts/enrich-seeded-images.mts
 *
 * Options :
 *   --slug <slug>  Traite uniquement ce slug
 *   --limit <n>    Limite à n images (pratique pour tester)
 *
 * Ne réécrit JAMAIS une fiche déjà enrichie ; une fiche refusée par les contrôles n'est pas écrite.
 *
 * Env requis : DATABASE_URL, ANTHROPIC_API_KEY, NEXT_PUBLIC_SITE_URL
 * Env optionnel : ENRICH_DELAY_MS (défaut 2500ms entre chaque appel Anthropic)
 */
import { createRequire } from "node:module";
import Anthropic from "@anthropic-ai/sdk";
import { PrismaClient } from "../prisma/generated/client";

// Consigne et contrôles partagés avec enrich-images.cjs.
const charger = createRequire(import.meta.url);
const { MODELE, MODULE_LABELS, CONSIGNE, controlerFiche } = charger(
  "./regles-fiche-images.cjs",
) as {
  MODELE: string;
  MODULE_LABELS: Record<string, string>;
  CONSIGNE: string;
  controlerFiche: (
    fiche: object,
    contexte: { slug: string; ville: string | null },
  ) => string | null;
};

// ─── Config ──────────────────────────────────────────────────────────────────

const args = process.argv.slice(2);
const SLUG_FILTER = args.includes("--slug") ? args[args.indexOf("--slug") + 1] : null;
const LIMIT = args.includes("--limit")
  ? parseInt(args[args.indexOf("--limit") + 1] ?? "999", 10)
  : 999;
const DELAY_MS = parseInt(process.env.ENRICH_DELAY_MS ?? "2500", 10);
const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://axion-ia.com").replace(/\/$/, "");

const prisma = new PrismaClient();
const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

// ─── Types ────────────────────────────────────────────────────────────────────

interface RawClaude {
  alt?: unknown;
  caption?: unknown;
  description?: unknown;
  meta_title?: unknown;
  meta_description?: unknown;
  og_title?: unknown;
  og_description?: unknown;
  ai_summary?: unknown;
  embed_title?: unknown;
  keywords_primary?: unknown;
  keywords_secondary?: unknown;
}

interface EnrichResult {
  alt: string;
  caption: string;
  description: string;
  metaTitle: string;
  metaDescription: string;
  ogTitle: string;
  ogDescription: string;
  aiSummary: string;
  embedTitle: string;
  keywordsPrimary: string;
  keywordsSecondary: string[];
}

// ─── Core enrichment ──────────────────────────────────────────────────────────

async function enrichOne(asset: {
  id: string;
  slug: string;
  filePath: string;
  module: string | null;
  subModule: string | null;
  keywordsPrimary: string | null;
}): Promise<EnrichResult> {
  const imageUrl = asset.filePath.startsWith("http")
    ? asset.filePath
    : `${SITE_URL}/${asset.filePath.replace(/^\/+/, "")}`;

  const moduleLabel = MODULE_LABELS[asset.module ?? ""] ?? asset.module ?? "Axion-IA";

  const userPrompt = [
    `Analyse cette image Axion-IA et rédige sa fiche en FRANÇAIS.`,
    ``,
    `Contexte :`,
    `- Slug technique : ${asset.slug}`,
    `- Module métier  : ${moduleLabel}`,
    ...(asset.subModule ? [`- Sous-module    : ${asset.subModule}`] : []),
    ...(asset.keywordsPrimary ? [`- Mots-clés SEO  : ${asset.keywordsPrimary}`] : []),
    ``,
    `Toute la réponse doit être en FRANÇAIS. JSON uniquement.`,
  ].join("\n");

  const response = await anthropic.messages.create({
    model: MODELE,
    max_tokens: 1200,
    system: CONSIGNE,
    messages: [
      {
        role: "user",
        content: [
          {
            type: "image",
            source: { type: "url", url: imageUrl },
          },
          { type: "text", text: userPrompt },
        ],
      },
    ],
  });

  const block = response.content.find((b) => b.type === "text");
  if (!block || block.type !== "text") throw new Error("Claude: réponse non-texte");

  const jsonMatch = block.text.match(/\{[\s\S]*\}/);
  if (!jsonMatch)
    throw new Error(`Claude: pas de JSON dans la réponse — "${block.text.slice(0, 120)}"`);

  const raw = JSON.parse(jsonMatch[0]) as RawClaude;

  const str = (v: unknown, max = 500) =>
    String(v ?? "")
      .trim()
      .slice(0, max);
  const arr = (v: unknown): string[] =>
    Array.isArray(v) ? (v as unknown[]).map(String).slice(0, 10) : [];

  return {
    alt: str(raw.alt, 125),
    caption: str(raw.caption, 200),
    description: str(raw.description, 500),
    metaTitle: str(raw.meta_title, 60),
    metaDescription: str(raw.meta_description, 160),
    ogTitle: str(raw.og_title, 90),
    ogDescription: str(raw.og_description, 200),
    aiSummary: str(raw.ai_summary, 500),
    embedTitle: str(raw.embed_title, 60),
    keywordsPrimary: str(raw.keywords_primary, 120),
    keywordsSecondary: arr(raw.keywords_secondary),
  };
}

// ─── Upsert DB ────────────────────────────────────────────────────────────────

async function saveEnriched(imageId: string, slug: string, e: EnrichResult): Promise<void> {
  const titleFr = e.metaTitle || slug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

  await prisma.$transaction(async (tx) => {
    // Translation FR — update uniquement les champs SEO, préserve isPublished
    await tx.imageAssetTranslation.upsert({
      where: { imageId_languageCode: { imageId, languageCode: "fr" } },
      update: {
        alt: e.alt,
        caption: e.caption,
        description: e.description,
        metaTitle: e.metaTitle || null,
        metaDescription: e.metaDescription || null,
        ogTitle: e.ogTitle || null,
        ogDescription: e.ogDescription || null,
        aiSummary: e.aiSummary || null,
        embedTitle: e.embedTitle || null,
      },
      create: {
        imageId,
        languageCode: "fr",
        slug,
        title: titleFr,
        alt: e.alt,
        caption: e.caption,
        description: e.description,
        metaTitle: e.metaTitle || null,
        metaDescription: e.metaDescription || null,
        ogTitle: e.ogTitle || null,
        ogDescription: e.ogDescription || null,
        aiSummary: e.aiSummary || null,
        embedTitle: e.embedTitle || null,
        isPublished: true,
        publishedAt: new Date(),
      },
    });

    // Asset — mise à jour keywords + seoScore
    await tx.imageAsset.update({
      where: { id: imageId },
      data: {
        ...(e.keywordsPrimary ? { keywordsPrimary: e.keywordsPrimary } : {}),
        ...(e.keywordsSecondary.length ? { keywordsSecondary: e.keywordsSecondary } : {}),
        seoScore: 90, // enrichi par Claude Vision → score élevé par défaut
      },
    });
  });
}

// ─── Main ─────────────────────────────────────────────────────────────────────

async function main() {
  if (!process.env.ANTHROPIC_API_KEY) {
    console.error("❌  ANTHROPIC_API_KEY manquante");
    process.exit(1);
  }

  console.log(`\n🔍 Recherche des images à enrichir…`);
  if (SLUG_FILTER) console.log(`   Filtre : --slug ${SLUG_FILTER}`);
  if (LIMIT < 999) console.log(`   Limite : ${LIMIT} images`);
  console.log();

  const whereClause = {
    NOT: {
      translations: {
        some: { languageCode: "fr", metaTitle: { not: null } },
      },
    },
  };

  const images = await prisma.imageAsset.findMany({
    where: {
      isActive: true,
      ...(SLUG_FILTER ? { slug: SLUG_FILTER } : {}),
      ...whereClause,
    },
    select: {
      id: true,
      slug: true,
      filePath: true,
      module: true,
      subModule: true,
      keywordsPrimary: true,
      geoPlacename: true,
    },
    orderBy: { createdAt: "asc" },
    take: LIMIT,
  });

  const total = images.length;

  if (total === 0) {
    console.log("✅  Toutes les images sont déjà enrichies. Rien à faire.\n");
    return;
  }

  console.log(`📸  ${total} image(s) à enrichir (Claude Vision → FR)\n`);
  console.log("─".repeat(80));

  let ok = 0;
  let failed = 0;
  let refusees = 0;
  const errors: { slug: string; error: string }[] = [];

  for (let i = 0; i < images.length; i++) {
    const img = images[i]!;
    const prefix = `  [${String(i + 1).padStart(3)}/${total}]`;

    process.stdout.write(`${prefix} ${img.slug.slice(0, 55).padEnd(55)} … `);

    try {
      const enriched = await enrichOne(img);
      const refus = controlerFiche(enriched, { slug: img.slug, ville: img.geoPlacename });
      if (refus) {
        console.log(`⊘  refusée, non écrite (${refus})`);
        refusees++;
      } else {
        await saveEnriched(img.id, img.slug, enriched);
        console.log("✓");
        ok++;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message.slice(0, 100) : String(err);
      console.log(`✗  ${msg}`);
      errors.push({ slug: img.slug, error: msg });
      failed++;
    }

    if (i < images.length - 1) await sleep(DELAY_MS);
  }

  console.log("─".repeat(80));
  console.log(
    `\n📊  Récap : ${ok} enrichis ✓  |  ${refusees} refusées ⊘  |  ${failed} erreurs ✗\n`,
  );

  if (errors.length > 0) {
    console.log("Erreurs :");
    for (const e of errors) console.log(`  - ${e.slug}: ${e.error}`);
    console.log();
  }

  if (failed > 0) process.exit(1);
}

main()
  .catch((e) => {
    console.error("Erreur fatale :", e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
