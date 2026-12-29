/**
 * Helpers public-safe pour exposer la KB V4 sur `/connaissances`.
 *
 * P1-18 audit E2E NAV+CTA 2026-05-15 — la KB V4 est interne par défaut
 * (`audience=team`, `confidentiality=internal`). Pour exposer publiquement,
 * triple filtre strict côté server :
 *   - `status = 'published'`
 *   - `audience = 'public'`
 *   - `confidentiality = 'public'`
 * + `deletedAt IS NULL` (soft-delete)
 * + `publishedAt <= now()` (anti-leak de scheduled posts pas encore live)
 * + `embargoUntil IS NULL OR embargoUntil <= now()` (respect embargo)
 * + `expiresAt IS NULL OR expiresAt > now()` (fiche expirée)
 *
 * Si UN seul filtre est oublié → fuite drafts/team. Centralisé ici pour
 * que toute route publique appelle ces helpers et jamais `prisma.knowledgeEntry`
 * directement.
 */

import { LectureBaseIndisponibleError } from "./lecture-indisponible";
import { prisma } from "@/lib/prisma";
import { sansDocumentsInternes } from "@/server/content-gen/shared/sans-documents-internes";
import { sansSourceInterne } from "./sans-source-interne";
import { extractSources } from "./article-enrich";
import type { KbAudience, Prisma } from "../../../prisma/generated/client";

const FR_LOCALE = "fr" as const;

/**
 * Filtre anti-leak public — SSOT. Toute lecture publique de la KB DOIT passer
 * par ce prédicat (status=published + audience=public + confidentiality=public
 * + deletedAt null + publishedAt <= now + embargo respecté). Centralisé ici
 * pour qu'un nouveau reader (ex. maillage KB→KB) ne puisse pas diverger et
 * fuiter des drafts/team. Cf. en-tête de fichier.
 */
export function publicEntryFilter(
  now: Date,
  audiences?: ReadonlyArray<KbAudience>,
): Prisma.KnowledgeEntryWhereInput {
  return {
    status: "published",
    // Audience « public » par défaut ; seule « Mes ressources » y ajoute « client ».
    audience: audiences ? { in: [...audiences] } : "public",
    confidentiality: "public",
    deletedAt: null,
    publishedAt: { lte: now },
    AND: [
      { OR: [{ embargoUntil: null }, { embargoUntil: { lte: now } }] },
      { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
    ],
  };
}

interface PublicKbItem {
  slug: string;
  title: string;
  excerpt: string | null;
  type: string;
  publishedAt: Date | null;
  readingTime: number | null;
  /** Nom de la première source citée dans le corps (pied des tuiles de la liste) ; `null` si aucune. */
  source: string | null;
}

/**
 * Première source affichable du corps, après retrait des sources internes (même filtre que la fiche, F119).
 *
 * Le nom de la source n'est enregistré nulle part ailleurs que dans le corps, et il en est le DERNIER paragraphe
 * (« Source : … », écrit par l'import) : Prisma ne sait pas ne lire que la fin d'une colonne sans requête SQL brute,
 * qui sortirait du filtre public commun. Le corps est donc lu par la requête (`body: true`), mais il ne quitte pas
 * cette fonction de lecture : l'extraction se fait ici, côté serveur, et `fetchPublicKbList` ne rend aux composants
 * que le nom de la source (`source`), jamais le corps. Lecture bornée à une page (48 fiches), mise en cache par l'ISR.
 */
function premiereSource(corps: string | null): string | null {
  if (!corps) return null;
  return extractSources(sansDocumentsInternes(sansSourceInterne(corps)))[0]?.label ?? null;
}

export async function fetchPublicKbList(
  opts: { take?: number; skip?: number } = {},
): Promise<PublicKbItem[]> {
  const take = opts.take ?? 48;
  const skip = opts.skip ?? 0;
  const now = new Date();
  try {
    const rows = await prisma.knowledgeEntry.findMany({
      where: publicEntryFilter(now),
      // L'ordre doit être TOTAL et STABLE : une pagination par `skip` sur un
      // tri à égalités fait glisser les lignes d'une page à l'autre entre deux
      // requêtes, et des fiches disparaissent du maillage sans que rien ne le
      // signale. `id` départage — il est unique.
      orderBy: [{ pinned: "desc" }, { featured: "desc" }, { publishedAt: "desc" }, { id: "desc" }],
      take,
      skip,
      select: {
        type: true,
        publishedAt: true,
        translations: {
          where: { locale: FR_LOCALE },
          // `body` : lu pour en extraire le nom de la source, jamais renvoyé (cf. `premiereSource`).
          select: { slug: true, title: true, excerpt: true, readingTime: true, body: true },
          take: 1,
        },
      },
    });
    return rows
      .map((row) => {
        const t = row.translations[0];
        if (!t || !t.slug) return null;
        return {
          slug: t.slug,
          title: t.title,
          excerpt: t.excerpt === null ? null : sansDocumentsInternes(t.excerpt),
          type: String(row.type),
          publishedAt: row.publishedAt,
          readingTime: t.readingTime,
          source: premiereSource(t.body),
        };
      })
      .filter((x): x is PublicKbItem => x !== null);
  } catch {
    // Table absente bootstrap → fail-soft listing vide
    return [];
  }
}

/**
 * Nombre total de fiches publiques — pour la pagination du hub.
 *
 * Même prédicat SSOT que `fetchPublicKbList` : un compte qui ne compterait pas
 * exactement ce que la liste montre produirait une dernière page vide, ou pire,
 * une page manquante — donc des fiches de nouveau orphelines.
 *
 * Fail-soft à 0 comme le listing (table absente au bootstrap, ou stub de build).
 */
export async function countPublicKbEntries(): Promise<number> {
  try {
    return await prisma.knowledgeEntry.count({ where: publicEntryFilter(new Date()) });
  } catch {
    return 0;
  }
}

interface PublicKbDetail {
  slug: string;
  title: string;
  excerpt: string | null;
  body: string;
  type: string;
  publishedAt: Date | null;
  updatedAt: Date;
  readingTime: number | null;
  wordCount: number | null;
  metaTitle: string | null;
  metaDescription: string | null;
}

/**
 * Fetch detail KB par slug FR. Renvoie `null` si introuvable OU si l'entry
 * ne respecte pas le triple filtre public (drafts, team, etc). Lève
 * `LectureBaseIndisponibleError` si la base est en panne (jamais `null`).
 */
export async function fetchPublicKbBySlug(slugFr: string): Promise<PublicKbDetail | null> {
  const now = new Date();
  try {
    const translation = await prisma.knowledgeTranslation.findFirst({
      where: {
        locale: FR_LOCALE,
        slug: slugFr,
        // Triple filter sur l'entry parent — la garantie anti-leak (SSOT).
        entry: publicEntryFilter(now),
      },
      select: {
        slug: true,
        title: true,
        excerpt: true,
        body: true,
        metaTitle: true,
        metaDescription: true,
        readingTime: true,
        wordCount: true,
        updatedAt: true,
        entry: {
          select: { type: true, publishedAt: true },
        },
      },
    });
    if (!translation) return null;
    return {
      slug: translation.slug,
      title: translation.title,
      // Le chiffre-clé affiche la source lue dans le résumé : même filtre que le corps.
      excerpt: translation.excerpt === null ? null : sansDocumentsInternes(translation.excerpt),
      // F119 : pas de source interne affichée (ni dans Sources, ni dans le JSON-LD, ni en markdown).
      body: sansDocumentsInternes(sansSourceInterne(translation.body)),
      type: String(translation.entry.type),
      publishedAt: translation.entry.publishedAt,
      updatedAt: translation.updatedAt,
      readingTime: translation.readingTime,
      wordCount: translation.wordCount,
      metaTitle: translation.metaTitle,
      metaDescription: translation.metaDescription,
    };
  } catch (err) {
    // Panne ≠ absent : un `null` ici deviendrait un 404 + noindex mis en cache.
    // On lève, la page rend un 5xx non caché et l'ISR garde la dernière bonne version.
    console.error("[kb] lecture indisponible", slugFr, err);
    throw new LectureBaseIndisponibleError("kb", err);
  }
}
