// Template : src/server/image-bank/services/image-bank.service.ts
//
// CRUD service principal pour ImageAsset + translations.
// Toutes les constantes (cache tags, gates SEO, defaults) viennent de
// `../constants` — SSOT du module.

import { revalidateTag } from "next/cache";
import type {
  ImageAsset,
  ImageAssetTranslation,
  Prisma,
} from "../../../../prisma/generated/client";

import { prisma } from "@/lib/prisma";
import { contentIndexNowQueue } from "@/server/queue/queues";
import { planifierControlePublication } from "@/server/seo-pilotage/controle-publication/planifier";

import {
  CACHE_TAGS,
  DEFAULT_COPYRIGHT_HOLDER,
  DEFAULT_LICENSE_TYPE,
  DEFAULT_LICENSE_URL,
  USAGE_COUNTER_FIELD,
  detectAiReferrerSource,
  type ImageBankLocale,
  type Orientation,
  type SourceType,
} from "../constants";
import { ensureAsciiSlug } from "../utils/slug";
import { visuelsSansPrix } from "@/lib/galerie/retirer-prix-affiches";
import { SANS_IMAGES_RETIREES } from "@/lib/galerie/images-retirees";
import { SANS_IMAGES_MASQUEES, SLUGS_IMAGES_MASQUEES } from "@/lib/galerie/sans-masquees";
import { idsFichesNoindex } from "@/server/image-bank/fiches-noindex";
import { isGalleryPageIndexable } from "@/server/image-bank/indexabilite";
import { groupeDeProximite } from "@/content/galerie/classement";
import { sansJumelles } from "@/content/galerie/images-jumelles";
import {
  estSansLicenceAnnoncee,
  estSousDroitsReserves,
  genrePhotoFondateur,
  licenceAffichee,
} from "../droits-reserves";
import { lirePrincipaleJumelle } from "../principale-jumelle";

export interface CreateImageInput {
  /**
   * Identifiant imposé par l'appelant — GEO-094.
   *
   * 🔑 Le pipeline d'import crée un dossier `<base>/<uuid>/` et TOUS les
   * consommateurs publics (galerie, carrousel presse, page détail, console)
   * reconstruisent l'URL en `{CDN}/image-bank/{image.id}/…`. Le nom du dossier
   * et l'identifiant de la ligne doivent donc être le MÊME uuid.
   *
   * Ils ne l'étaient pas : l'import tirait son uuid et le jetait, Prisma en
   * générait un autre. Résultat, la ligne pointait un dossier qui n'a jamais
   * existé. Passer l'uuid ici rétablit le contrat **par construction** — c'est
   * plus sûr que de renommer le dossier après coup (fenêtre de course).
   *
   * Omis (seed, imports historiques) : Prisma génère l'id comme avant.
   */
  id?: string;
  categoryId?: string;
  filePath: string;
  thumbnailPath?: string;
  avifPath?: string;
  lqipDataUri?: string;
  fileFormat?: string;
  fileSize: number;
  width: number;
  height: number;
  orientation: Orientation;
  aspectRatio?: string;
  srcset?: string;
  fileHash: string;
  slug: string;
  keywordsPrimary?: string;
  keywordsSecondary?: string[];
  targetCountries?: string[];
  targetLanguages?: string[];
  geoRegion?: string;
  geoPlacename?: string;
  geoPosition?: string;
  licenseType?: string;
  licenseUrl?: string;
  copyrightHolder?: string;
  photographerName?: string;
  photographerUrl?: string;
  sourceUrl?: string;
  sourceType?: SourceType;
  aiModel?: string;
  isAiGenerated?: boolean;
  module?: string;
  targetPersona?: string;
  targetCity?: string;
}

export interface CreateTranslationInput {
  imageId: string;
  languageCode: ImageBankLocale;
  title: string;
  slug: string;
  /** Alt text FR. Peut être vide "" — Claude Vision le génère via enrich worker. */
  alt: string;
  caption?: string;
  description?: string;
  metaTitle?: string;
  metaDescription?: string;
  ogTitle?: string;
  ogDescription?: string;
  aiSummary?: string;
  embedTitle?: string;
}

export class ImageBankService {
  /**
   * Crée un ImageAsset + 1 translation initiale dans une transaction.
   * Slug ASCII garanti (centralisé via `ensureAsciiSlug`).
   */
  async create(
    image: CreateImageInput,
    initialTranslation: Omit<CreateTranslationInput, "imageId">,
  ): Promise<ImageAsset & { translations: ImageAssetTranslation[] }> {
    // Un logo n'entre jamais en CC BY, quel que soit le choix fait à l'import.
    const affichee = licenceAffichee(image);
    // Image faite par IA : la colonne garde sa valeur, aucune adresse de licence n'est écrite.
    const sansLicence = estSansLicenceAnnoncee({ licenseType: affichee });
    const licenseType = (sansLicence ? image.licenseType : affichee) ?? DEFAULT_LICENSE_TYPE;
    const result = await prisma.$transaction(async (tx) => {
      const created = await tx.imageAsset.create({
        data: {
          ...image,
          licenseType,
          // Image sous « tous droits réservés » : aucune URL de licence (jamais celle de CC BY).
          licenseUrl:
            sansLicence || estSousDroitsReserves({ licenseType })
              ? null
              : (image.licenseUrl ?? DEFAULT_LICENSE_URL),
          copyrightHolder: image.copyrightHolder ?? DEFAULT_COPYRIGHT_HOLDER,
          sourceType: image.sourceType ?? "local",
          targetLanguages: image.targetLanguages ?? [initialTranslation.languageCode],
          isActive: true,
          isFeatured: false,
          sortOrder: 0,
        },
      });

      const safeSlug = ensureAsciiSlug(initialTranslation.slug, initialTranslation.languageCode);
      const tr = await tx.imageAssetTranslation.create({
        data: {
          ...initialTranslation,
          slug: safeSlug,
          imageId: created.id,
          isPublished: false,
        },
      });

      return { ...created, translations: [tr] };
    });

    // Auto-enrichissement SEO/AEO/GEO FR via BullMQ (fire-and-forget, non-bloquant).
    // Déclenché pour toute image importée via admin ou API.
    // Le worker image-bank-enrich lit l'image depuis NEXT_PUBLIC_SITE_URL + filePath.
    void (async () => {
      try {
        const { enqueueImageBankEnrich } = await import("@/server/queue/queues");
        await enqueueImageBankEnrich({ imageId: result.id });
      } catch {
        // Non-bloquant — enrichissement relançable via scripts/enrich-seeded-images.mts
      }
    })();

    return result;
  }

  async update(id: string, data: Partial<Omit<CreateImageInput, "fileHash">>) {
    const updated = await prisma.imageAsset.update({ where: { id }, data });
    revalidateTag(CACHE_TAGS.root, "default");
    return updated;
  }

  async upsertTranslation(input: CreateTranslationInput) {
    const slug = ensureAsciiSlug(input.slug, input.languageCode);
    const tr = await prisma.imageAssetTranslation.upsert({
      where: {
        imageId_languageCode: {
          imageId: input.imageId,
          languageCode: input.languageCode,
        },
      },
      update: { ...input, slug },
      create: { ...input, slug, isPublished: false },
    });

    revalidateTag(CACHE_TAGS.image(slug), "default");
    revalidateTag(CACHE_TAGS.byLang(input.languageCode), "default");
    return tr;
  }

  async publish(imageId: string, lang: ImageBankLocale) {
    const tr = await prisma.imageAssetTranslation.update({
      where: { imageId_languageCode: { imageId, languageCode: lang } },
      data: { isPublished: true, publishedAt: new Date() },
    });

    await prisma.imageAsset.updateMany({
      where: { id: imageId, publishedAt: null },
      data: { publishedAt: new Date() },
    });

    revalidateTag(CACHE_TAGS.image(tr.slug), "default");
    revalidateTag(CACHE_TAGS.byLang(lang), "default");
    revalidateTag(CACHE_TAGS.galleryByLang(lang), "default");
    revalidateTag(CACHE_TAGS.sitemap, "default");

    // Image jumelle dont la principale est en ligne : sa canonique est une autre page, rien à
    // annoncer ni à contrôler. Sans principale en ligne, elle est annoncée comme une autre.
    if (lang === "fr" && (await lirePrincipaleJumelle(tr.slug))) return tr;

    // IndexNow — ping Bing/Yandex immédiatement après publication.
    // Fail silencieux : IndexNow down ne doit jamais bloquer une publication.
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://axion-ia.com";
    const segment = lang === "fr" ? "galerie" : "gallery";
    const imageUrl = `${siteUrl}/${lang}/${segment}/${tr.slug}`;
    // V5-1 : contrôle de la page galerie ~60 s après la publication.
    if (lang === "fr") {
      await planifierControlePublication([
        { url: imageUrl, type: "image_banque", origine: "image-bank-publish" },
      ]);
    }
    // Image cachée ou page non indexable (`isGalleryPageIndexable`) : rien aux moteurs.
    // Lecture en échec : on n'envoie pas non plus, et la publication reste faite.
    const image = await prisma.imageAsset
      .findUnique({
        where: { id: imageId },
        select: { module: true, targetCity: true, geoPlacename: true },
      })
      .catch(() => null);
    if (contentIndexNowQueue && image && isGalleryPageIndexable(lang, tr, image)) {
      await contentIndexNowQueue
        .add(`indexnow-image-${tr.slug}`, { urls: [imageUrl], origin: "image-bank-publish" })
        .catch((err) => console.warn("[image-bank.publish] IndexNow enqueue failed:", err));
    }

    return tr;
  }

  async unpublish(imageId: string, lang: ImageBankLocale) {
    const tr = await prisma.imageAssetTranslation.update({
      where: { imageId_languageCode: { imageId, languageCode: lang } },
      data: { isPublished: false },
    });
    revalidateTag(CACHE_TAGS.image(tr.slug), "default");
    revalidateTag(CACHE_TAGS.byLang(lang), "default");
    revalidateTag(CACHE_TAGS.galleryByLang(lang), "default");
    revalidateTag(CACHE_TAGS.sitemap, "default");
    return tr;
  }

  /**
   * Soft delete + invalidation cache.
   * Hard delete fichiers/S3 par cron `retention-purge-worker` après 90 jours (RGPD).
   */
  async softDelete(imageId: string) {
    await prisma.imageAsset.update({
      where: { id: imageId },
      data: { deletedAt: new Date(), isActive: false },
    });
    await prisma.imageAssetTranslation.updateMany({
      where: { imageId },
      data: { isPublished: false },
    });
    revalidateTag(CACHE_TAGS.root, "default");
    revalidateTag(CACHE_TAGS.sitemap, "default");
  }

  async findBySlug(slug: string, lang: ImageBankLocale) {
    return prisma.imageAssetTranslation.findFirst({
      where: { slug, languageCode: lang, isPublished: true },
      include: {
        image: {
          include: {
            translations: { where: { isPublished: true } },
            category: { include: { translations: true } },
            tags: { include: { tag: { include: { translations: true } } } },
          },
        },
      },
    });
  }

  /**
   * Images voisines pour la page détail `/galerie/[slug]`.
   *
   * Maillage interne et différenciation anti-doublon : chaque fiche reçoit des voisines
   * PROCHES de son sujet. Classement par ordre de priorité décroissante : (1) même famille ou
   * même thème de la galerie (`groupeDeProximite`), (2) mots-clés communs, (3) même rubrique
   * (`module`). Égalité départagée par le slug : même liste à chaque lecture, quel que soit
   * l'ordre renvoyé par la base. Exclut l'image courante, les images retirées ET les images
   * cachées (`images-masquees.ts`) et toute page que `isGalleryPageIndexable` refuse (ville non indexée,
   * texte trop court) : une image `noindex` n'est jamais liée depuis une autre.
   * Page du fondateur : seulement des images du même genre (`genrePhotoFondateur`), jamais une bannière commerciale.
   * Une seule image par groupe de jumelles (`images-jumelles.ts`), aucune jumelle de l'image courante.
   */
  async findRelatedImages(opts: {
    imageId: string;
    lang: ImageBankLocale;
    module?: string | null;
    /** Slug de la fiche courante (famille et thème). */
    slug?: string | null;
    keywordsPrimary?: string | null;
    keywordsSecondary?: unknown;
    limit?: number;
  }): Promise<(ImageAsset & { translations: ImageAssetTranslation[] })[]> {
    const { imageId, lang, module, slug, limit = 10 } = opts;

    const pool = await prisma.imageAsset.findMany({
      where: {
        isActive: true,
        deletedAt: null,
        publishedAt: { not: null },
        translations: { some: { languageCode: lang, isPublished: true } },
        id: { not: imageId },
        AND: [SANS_IMAGES_RETIREES, SANS_IMAGES_MASQUEES],
      },
      include: { translations: { where: { languageCode: lang }, take: 1 } },
      orderBy: { publishedAt: "desc" },
      take: 500,
    });

    const motsDe = (primaire: unknown, secondaires: unknown): Set<string> => {
      const brut = [
        typeof primaire === "string" ? primaire : "",
        ...(Array.isArray(secondaires) ? secondaires.filter((k) => typeof k === "string") : []),
      ].join(" ");
      return new Set(
        brut
          .toLowerCase()
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .split(/[^a-z0-9]+/)
          .filter((m) => m.length >= 4),
      );
    };
    const groupe = groupeDeProximite(slug);
    const genre = genrePhotoFondateur(slug);
    const mots = motsDe(opts.keywordsPrimary, opts.keywordsSecondary);

    const classes = pool
      .filter((c) => !SLUGS_IMAGES_MASQUEES.includes(c.translations[0]?.slug ?? ""))
      // Même règle que la page elle-même. « fr » : hors français, toute page est `noindex` ; on juge
      // ici le texte et la ville, pas la langue.
      .filter((c) => isGalleryPageIndexable("fr", c.translations[0] ?? {}, c))
      .filter((c) => !genre || genrePhotoFondateur(c.translations[0]?.slug ?? c.slug) === genre)
      .map((c) => {
        const slugC = c.translations[0]?.slug ?? c.slug;
        const communs = [...motsDe(c.keywordsPrimary, c.keywordsSecondary)].filter((m) =>
          mots.has(m),
        ).length;
        return {
          c,
          slugC,
          memeGroupe: groupe !== null && groupeDeProximite(slugC) === groupe ? 1 : 0,
          communs,
          memeRubrique: module && c.module === module ? 1 : 0,
        };
      })
      .sort(
        (x, y) =>
          y.memeGroupe - x.memeGroupe ||
          y.communs - x.communs ||
          y.memeRubrique - x.memeRubrique ||
          (x.slugC < y.slugC ? -1 : x.slugC > y.slugC ? 1 : 0),
      );

    return visuelsSansPrix(
      sansJumelles(classes, (e) => e.slugC, slug)
        .slice(0, limit)
        .map((e) => e.c),
    );
  }

  async listGallery(opts: {
    lang: ImageBankLocale;
    page?: number;
    pageSize?: number;
    categorySlug?: string;
    orientation?: Orientation;
    country?: string;
    search?: string;
  }) {
    const { lang, page = 1, pageSize = 24, categorySlug, orientation, country, search } = opts;

    const where: Prisma.ImageAssetWhereInput = {
      isActive: true,
      deletedAt: null,
      publishedAt: { not: null },
      translations: { some: { languageCode: lang, isPublished: true } },
      AND: [SANS_IMAGES_RETIREES, { id: { notIn: await idsFichesNoindex(lang) } }],
      ...(categorySlug && {
        category: {
          translations: { some: { languageCode: lang, slug: categorySlug } },
        },
      }),
      ...(orientation && { orientation }),
      ...(country && {
        targetCountries: {
          array_contains: country.toUpperCase() as Prisma.InputJsonValue,
        },
      }),
      ...(search && {
        translations: {
          some: {
            languageCode: lang,
            isPublished: true,
            OR: [
              { title: { contains: search, mode: "insensitive" } },
              { alt: { contains: search, mode: "insensitive" } },
              { caption: { contains: search, mode: "insensitive" } },
            ],
          },
        },
      }),
    };

    const [items, total] = await Promise.all([
      prisma.imageAsset.findMany({
        where,
        include: { translations: { where: { languageCode: lang } } },
        orderBy: [{ isFeatured: "desc" }, { publishedAt: "desc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.imageAsset.count({ where }),
    ]);

    return {
      items,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  /**
   * Track usage (view, download, embed, share).
   *
   * Auto-détecte les AI referrers (Perplexity, ChatGPT Search, Claude.ai,
   * Bing Copilot, Gemini, etc.) et tag `countryCode` avec `AI-{source}` —
   * permet analytics AEO/GEO ROI (combien de visites viennent des LLMs).
   */
  async trackUsage(input: {
    imageId: string;
    action: keyof typeof USAGE_COUNTER_FIELD;
    referrerUrl?: string;
    userAgent?: string;
    ipHash?: string;
    language?: string;
    countryCode?: string;
  }) {
    // Auto-tag AI referrers (AEO/GEO analytics).
    // Si referrerUrl matche un agent IA, on remplace countryCode par "AI-{source}"
    // (perplexity, chatgpt, claude, copilot, gemini, you, mistral, poe, duck-assist).
    // Permet `SELECT count(*) WHERE country_code LIKE 'AI-%'` pour analytics.
    const aiSource = detectAiReferrerSource(input.referrerUrl);
    const enriched = aiSource ? { ...input, countryCode: `AI-${aiSource}` } : input;

    await prisma.imageUsageLog.create({ data: enriched });

    const counterField = USAGE_COUNTER_FIELD[input.action];
    if (counterField) {
      await prisma.imageAsset.update({
        where: { id: input.imageId },
        data: { [counterField]: { increment: 1 } },
      });
    }
  }
}

export const imageBankService = new ImageBankService();
