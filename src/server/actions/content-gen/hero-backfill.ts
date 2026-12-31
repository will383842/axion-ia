/**
 * Content Generator — Rattrapage des photos hero Unsplash (action admin).
 *
 * Bouton console « Rattraper les photos Unsplash ». Tourne DANS le conteneur
 * (app Next), donc accès Prisma direct à la base prod sans aucune exposition
 * réseau de la DB. Réutilise la lib partagée `backfill-hero` (même logique que
 * le script CLI local).
 *
 * Deux opérations :
 *   • previewHeroBackfill  → simulation (dry-run), 0 écriture, renvoie le compte
 *     + un échantillon. Sert à montrer « N articles concernés » avant d'agir.
 *   • runHeroBackfill      → traite un BATCH (plafonné) et écrit en base. Le
 *     plafond évite tout timeout HTTP : on reclique jusqu'à « 0 restant ».
 *
 * Doctrine § 4.1bis : tout effet de bord admin passe par une Server Action.
 */

"use server";

import * as Sentry from "@sentry/nextjs";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import {
  backfillHeroImages,
  countHeroBackfillTargets,
  type BackfillHeroItem,
} from "@/server/content-gen/images/backfill-hero";
import {
  scanDuplicateImages,
  scanHeroDuplicateTargets,
  type DuplicateArticle,
} from "@/server/content-gen/images/duplicate-report";
import { requireAdmin, requireAdminWriteRateLimited } from "./_auth";
import { purgerArticlesModifies } from "./article-purge";

/** Rafraîchit la page de chaque article dont la photo vient de changer. */
async function rafraichirArticles(items: ReadonlyArray<BackfillHeroItem>): Promise<void> {
  await purgerArticlesModifies(
    items.filter((i) => i.action !== "skip").map((i) => i.slug),
    "photo-article",
  );
}

// Plafond d'articles traités par clic. Chaque article = 1 appel Unsplash
// (~0,5–2 s). 25 garde la requête bien sous les timeouts proxy/Coolify.
const BATCH_LIMIT = 25;

const InputSchema = z.object({ replaceBank: z.boolean().optional() }).strict().optional();

export interface HeroBackfillPreview {
  remaining: number;
  sample: BackfillHeroItem[];
  batchLimit: number;
}

export interface HeroBackfillRunResult {
  processed: number;
  updated: number;
  skipped: number;
  remaining: number;
  items: BackfillHeroItem[];
  batchLimit: number;
}

/**
 * Simulation : combien d'articles restent à illustrer + un aperçu (10 max) des
 * photos qui seraient posées. Aucune écriture.
 */
export async function previewHeroBackfill(
  input?: z.infer<typeof InputSchema>,
): Promise<HeroBackfillPreview | { error: string }> {
  try {
    await requireAdmin();
    const { replaceBank = false } = InputSchema.parse(input) ?? {};

    if (!process.env.UNSPLASH_ACCESS_KEY) {
      return { error: "UNSPLASH_ACCESS_KEY absente côté serveur (doctrine Unsplash-only)." };
    }

    const remaining = await countHeroBackfillTargets(replaceBank);
    // Échantillon : dry-run sur un petit lot pour montrer de vraies photos.
    const preview = await backfillHeroImages({ dryRun: true, replaceBank, limit: 10 });

    return { remaining, sample: preview.items, batchLimit: BATCH_LIMIT };
  } catch (err) {
    Sentry.captureException(err);
    return { error: err instanceof Error ? err.message : String(err) };
  }
}

/**
 * Traite un batch (BATCH_LIMIT max) et écrit en base. Renvoie le reste à traiter
 * pour que l'UI invite à recliquer jusqu'à 0.
 */
export async function runHeroBackfill(
  input?: z.infer<typeof InputSchema>,
): Promise<HeroBackfillRunResult | { error: string }> {
  try {
    await requireAdminWriteRateLimited("hero-backfill", { limit: 30, windowSec: 60 });
    const { replaceBank = false } = InputSchema.parse(input) ?? {};

    if (!process.env.UNSPLASH_ACCESS_KEY) {
      return { error: "UNSPLASH_ACCESS_KEY absente côté serveur (doctrine Unsplash-only)." };
    }

    const result = await backfillHeroImages({ replaceBank, limit: BATCH_LIMIT });
    await rafraichirArticles(result.items);
    const remaining = await countHeroBackfillTargets(replaceBank);

    // Les pages blog sont en ISR (revalidate 3600) ; on force un refresh des
    // routes de listing pour voir les miniatures plus vite.
    revalidatePath("/[locale]/blog", "page");

    return {
      processed: result.total,
      updated: result.updated,
      skipped: result.skipped,
      remaining,
      items: result.items,
      batchLimit: BATCH_LIMIT,
    };
  } catch (err) {
    Sentry.captureException(err);
    return { error: err instanceof Error ? err.message : String(err) };
  }
}

// ─── Rapport des doublons d'images (lecture seule) + remplacement UNITAIRE ────

/** Rapport en lecture seule : articles publiés dont une photo est en doublon. */
export async function reportDuplicateImages(): Promise<
  { duplicates: DuplicateArticle[] } | { error: string }
> {
  try {
    await requireAdmin();
    return { duplicates: await scanDuplicateImages() };
  } catch (err) {
    Sentry.captureException(err);
    return { error: err instanceof Error ? err.message : String(err) };
  }
}

const ReplaceOneSchema = z.object({ articleId: z.string().uuid() }).strict();

/**
 * Bouton « Remplacer » : remplace l'image principale d'UN article (jamais en
 * masse) via le chemin hero-backfill et les règles qualité. Sans photo pertinente
 * et inutilisée, l'image actuelle est conservée.
 */
export async function replaceDuplicateHero(
  input: z.infer<typeof ReplaceOneSchema>,
): Promise<{ replaced: boolean; reason?: string } | { error: string }> {
  try {
    await requireAdminWriteRateLimited("hero-replace-one", { limit: 30, windowSec: 60 });
    const { articleId } = ReplaceOneSchema.parse(input);
    if (!process.env.UNSPLASH_ACCESS_KEY) {
      return { error: "UNSPLASH_ACCESS_KEY absente côté serveur (doctrine Unsplash-only)." };
    }
    const result = await backfillHeroImages({ articleIds: [articleId], limit: 1 });
    await rafraichirArticles(result.items);
    revalidatePath("/[locale]/blog", "page");
    const item = result.items[0];
    if (result.updated > 0) return { replaced: true };
    return { replaced: false, reason: item?.reason ?? "aucune photo pertinente et inutilisée" };
  } catch (err) {
    Sentry.captureException(err);
    return { error: err instanceof Error ? err.message : String(err) };
  }
}

// ─── Photos principales en double : par petits lots, avec aperçu avant écriture ───

/** Chaque article peut demander plusieurs recherches Unsplash : lot volontairement petit. */
const LOT_DOUBLONS = 10;

export interface DuplicateHeroBatch {
  /** Articles dont la photo principale est à changer (avant ce lot si aperçu, après sinon). */
  remaining: number;
  items: BackfillHeroItem[];
}

/**
 * La photo reste sur l'article le plus ancien ; les autres en reçoivent une nouvelle. `ecrire` faux
 * = aperçu, aucune écriture. Sans photo libre, l'article garde la sienne.
 */
export async function fixDuplicateHeroes(input: {
  ecrire: boolean;
}): Promise<DuplicateHeroBatch | { error: string }> {
  try {
    const { ecrire } = z.object({ ecrire: z.boolean() }).strict().parse(input);
    if (ecrire) {
      await requireAdminWriteRateLimited("hero-fix-duplicates", { limit: 10, windowSec: 60 });
    } else {
      await requireAdmin();
    }
    if (!process.env.UNSPLASH_ACCESS_KEY) {
      return { error: "UNSPLASH_ACCESS_KEY absente côté serveur (doctrine Unsplash-only)." };
    }
    const cibles = await scanHeroDuplicateTargets();
    if (cibles.length === 0) return { remaining: 0, items: [] };
    const result = await backfillHeroImages({
      articleIds: cibles.slice(0, LOT_DOUBLONS),
      dryRun: !ecrire,
    });
    if (!ecrire) return { remaining: cibles.length, items: result.items };
    await rafraichirArticles(result.items);
    revalidatePath("/[locale]/blog", "page");
    return { remaining: cibles.length - result.updated, items: result.items };
  } catch (err) {
    Sentry.captureException(err);
    return { error: err instanceof Error ? err.message : String(err) };
  }
}
