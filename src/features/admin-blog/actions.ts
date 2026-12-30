// Server Actions admin /blog (M9 Tier 2 section 4 — ordre canon CLAUDE.md §14).
//
// Architecture multilingue option (b) — table ArticleTranslation séparée
// (CLAUDE.md §13 + addendum v4) : 1 Article structurel + N ArticleTranslation
// (locale + slug + title + body + excerpt + meta). Slug unique par locale.
//
// Tiptap editor cote client (body riche HTML). IndexNow ping a la publication
// (V1 placeholder — branchement complet en M9 v2 quand IndexNow valide la
// nouvelle URL).

"use server";

import { randomUUID } from "node:crypto";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { getClientIp } from "@/lib/client-ip";
import { adminPath } from "@/lib/admin-path";
import { pingIndexNow } from "@/lib/indexnow";
import { enqueueIndexingForUrls } from "@/server/content-gen/indexing/enqueue";
import { controlerMiseAJourPorte } from "@/server/content-gen/porte-qualite-mise-a-jour-io";
import {
  purgerArticleRetire,
  rafraichirFaqDeLArticle,
} from "@/server/actions/content-gen/article-purge";
import { depuisSaisieParis } from "./date-paris";
import { decidePhotoCouverture } from "./photo-couverture";
import { champEnManquant, classerTraductionEn, MESSAGE_EN_PARTIEL } from "./traduction-en";
import { champDuRefus, messageZod, ongletDuRefus } from "@/lib/formulaire/message-zod";
import { langueDuSlugPris } from "@/lib/formulaire/slug-pris";
import { memeTexte, texteFrInchange } from "./texte-inchange";
import type { Locale, PublishStatus } from "../../../prisma/generated/client";

async function requireAdminWrite() {
  const session = await auth();
  if (!session?.user?.id) throw new Error("unauthorized");
  const role = (session.user as { role?: string }).role;
  if (role !== "super_admin" && role !== "admin" && role !== "editor") {
    throw new Error("forbidden");
  }
  return { userId: session.user.id, role };
}
async function requireAdminRead() {
  const session = await auth();
  if (!session?.user?.id) throw new Error("unauthorized");
  return session.user.id;
}

/** Cache seulement, APRÈS l'écriture : un échec ne change pas le résultat de l'action. */
async function purgerSansEchec(slug: string, isNews: boolean, contexte: string): Promise<void> {
  try {
    await purgerArticleRetire({ slug, isNews }, contexte);
  } catch (err) {
    console.warn(`[admin-blog] ${contexte} — purge échouée pour ${slug} :`, err);
  }
}

// ============================================================
// list
// ============================================================

const listSchema = z.object({
  status: z.enum(["draft", "published", "archived", "all"]).default("all"),
  authorSlug: z.string().optional(),
  categoryId: z.string().uuid().optional(),
  tagSlug: z.string().optional(),
  search: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(10).max(100).default(25),
});
export type ListArticlesInput = z.infer<typeof listSchema>;

export async function listArticlesAction(input: Partial<ListArticlesInput> = {}) {
  await requireAdminRead();
  const parsed = listSchema.parse(input);
  const where: Record<string, unknown> = {};
  if (parsed.status !== "all") where.status = parsed.status;
  if (parsed.categoryId) where.categoryId = parsed.categoryId;
  if (parsed.authorSlug) where.author = { slug: parsed.authorSlug };
  if (parsed.tagSlug) where.tags = { some: { tag: { slug: parsed.tagSlug } } };
  if (parsed.search && parsed.search.length >= 2) {
    where.translations = {
      some: { title: { contains: parsed.search, mode: "insensitive" } },
    };
  }

  const [total, items] = await Promise.all([
    prisma.article.count({ where }),
    prisma.article.findMany({
      where,
      orderBy: [{ publishedAt: "desc" }, { updatedAt: "desc" }],
      skip: (parsed.page - 1) * parsed.pageSize,
      take: parsed.pageSize,
      select: {
        id: true,
        status: true,
        publishedAt: true,
        readingTime: true,
        viewsCount: true,
        author: { select: { name: true, slug: true } },
        category: { select: { nameFr: true, slug: true } },
        translations: {
          where: { locale: "fr" },
          select: { title: true, slug: true },
        },
        _count: { select: { tags: true } },
        updatedAt: true,
      },
    }),
  ]);
  return {
    items,
    total,
    page: parsed.page,
    pageSize: parsed.pageSize,
    totalPages: Math.max(1, Math.ceil(total / parsed.pageSize)),
  };
}

export async function getArticleDetailAction(id: string) {
  await requireAdminRead();
  return prisma.article.findUnique({
    where: { id },
    include: {
      translations: { orderBy: { locale: "asc" } },
      tags: { include: { tag: true } },
      author: { select: { id: true, slug: true, name: true } },
      category: { select: { id: true, slug: true, nameFr: true } },
    },
  });
}

/** Selects helpers — pour les selects authors/categories/tags du form. */
export async function listAuthorsAction() {
  await requireAdminRead();
  return prisma.author.findMany({
    select: { id: true, slug: true, name: true },
    orderBy: { name: "asc" },
  });
}
export async function listBlogCategoriesAction() {
  await requireAdminRead();
  return prisma.category.findMany({
    where: { module: null, status: "published" },
    select: { id: true, slug: true, nameFr: true },
    orderBy: { displayOrder: "asc" },
  });
}
export async function listAllTagsAction() {
  await requireAdminRead();
  return prisma.articleTag.findMany({
    select: { id: true, slug: true, nameFr: true },
    orderBy: { nameFr: "asc" },
  });
}

// ============================================================
// upsert
// ============================================================

/** Libellés tels qu'affichés à l'écran. */
const LIBELLES = {
  authorId: "Auteur",
  categoryId: "Catégorie",
  featuredImage: "Image de couverture (URL)",
  status: "Statut",
  publishedAt: "Date publication (heure de Paris)",
  readingTime: "Temps lecture (min)",
  commentsEnabled: "Commentaires",
  tagIds: "Tags",
  title: "Titre",
  slug: "Slug",
  excerpt: "Chapeau",
  body: "Corps de l'article",
  metaTitle: "Méta-titre",
  metaDescription: "Méta-description",
  ogImage: "URL de l'image OG",
};

const refusZod = (error: z.ZodError) => ({
  ok: false as const,
  error: messageZod(error, LIBELLES),
  champ: champDuRefus(error),
  onglet: ongletDuRefus(error),
});

const slugRegex = /^[a-z0-9-]+$/;
const slugSchema = z.string().min(3).max(255).regex(slugRegex);

// Sprint 24 / C4 : Tiptap fournit 3 sources (HTML rendu / JSON canon / text plain).
// JSON arrive en string serialise — on le re-parse server-side puis on persiste.
const tiptapJsonString = z
  .string()
  .optional()
  .transform((v) => {
    if (!v) return null;
    try {
      return JSON.parse(v) as unknown;
    } catch {
      return null;
    }
  });

const translationSchema = z.object({
  locale: z.enum(["fr", "en"]),
  title: z.string().min(3).max(255),
  slug: slugSchema,
  excerpt: z.string().max(500).optional(),
  body: z.string().min(10), // HTML brut Tiptap
  bodyJson: tiptapJsonString,
  bodyText: z.string().optional(),
  metaTitle: z.string().max(70).optional(),
  metaDescription: z.string().max(160).optional(),
  ogImage: z.string().url().optional().or(z.literal("")),
});

const upsertSchema = z.object({
  id: z.string().uuid().optional(),
  authorId: z.string().uuid().nullable().optional(),
  categoryId: z.string().uuid().nullable().optional(),
  featuredImage: z.string().url().optional().or(z.literal("")),
  status: z.enum(["draft", "published", "archived"]).default("draft"),
  // Date saisie en heure de Paris (champ datetime-local). Une date future est
  // permise pour un BROUILLON seulement : la publication programmee n'existe pas
  // (rien ne publie un article a l'heure dite), donc « publie » + futur est refuse.
  publishedAt: z.string().optional(),
  readingTime: z.coerce.number().int().min(0).optional(),
  commentsEnabled: z.coerce.boolean().default(false),
  fr: translationSchema,
  tagIds: z.array(z.string().uuid()).default([]),
});
import {
  conflitDeVersion,
  ecrasementForce,
  lireVersionAttendue,
  versionPerimee,
  type ConflitDeVersion,
} from "@/server/concurrence/version-attendue";

export type UpsertArticleState =
  // `updatedAt` : la version ECRITE. L'ecran la renvoie a l'enregistrement suivant, sinon la page
  // ouverte garderait l'ancienne version et se mettrait en conflit avec sa propre sauvegarde.
  | { ok: true; id: string; created: boolean; updatedAt?: string }
  | { ok: false; error: string; champ?: string | undefined; onglet?: "fr" | "en" | undefined }
  // Verrou optimiste (2026-09-10) — la base a bouge sous l'editeur. L'ecran
  // ouvre `AdminConflictDialog` ; ce n'est PAS une erreur de saisie, et le
  // confondre avec `error` afficherait un message rouge la ou il faut un choix.
  | { ok: false; conflit: ConflitDeVersion };

export async function upsertArticleAction(
  _prev: UpsertArticleState,
  formData: FormData,
): Promise<UpsertArticleState> {
  let session;
  try {
    session = await requireAdminWrite();
  } catch {
    return { ok: false, error: "Permission insuffisante." };
  }

  const tagIdsRaw = formData.getAll("tagIds");
  const tagIds = tagIdsRaw.filter((v): v is string => typeof v === "string");

  const parsed = upsertSchema.safeParse({
    id: formData.get("id") || undefined,
    authorId: formData.get("authorId") || null,
    categoryId: formData.get("categoryId") || null,
    featuredImage: formData.get("featuredImage") || "",
    status: formData.get("status") || "draft",
    publishedAt: formData.get("publishedAt") || undefined,
    readingTime: formData.get("readingTime") || undefined,
    commentsEnabled: formData.get("commentsEnabled") === "on",
    tagIds,
    fr: {
      locale: "fr",
      title: formData.get("fr_title"),
      slug: formData.get("fr_slug"),
      excerpt: formData.get("fr_excerpt") || undefined,
      body: formData.get("fr_body_html"),
      bodyJson: formData.get("fr_body_json") || undefined,
      bodyText: formData.get("fr_body_text") || undefined,
      metaTitle: formData.get("fr_metaTitle") || undefined,
      metaDescription: formData.get("fr_metaDescription") || undefined,
      ogImage: formData.get("fr_ogImage") || "",
    },
  });
  if (!parsed.success) {
    return refusZod(parsed.error);
  }

  // Anglais facultatif : vide = on n'ecrit rien en anglais (et on ne touche pas a
  // une traduction deja en base) ; partiel = refus ; complet = comportement habituel.
  const texteEn = (cle: string) => {
    const v = formData.get(cle);
    return typeof v === "string" ? v : "";
  };
  const etatEn = classerTraductionEn({
    title: texteEn("en_title"),
    slug: texteEn("en_slug"),
    body: texteEn("en_body_html"),
    excerpt: texteEn("en_excerpt"),
    metaTitle: texteEn("en_metaTitle"),
    metaDescription: texteEn("en_metaDescription"),
    ogImage: texteEn("en_ogImage"),
  });
  if (etatEn === "partielle") {
    const champ = champEnManquant({
      en_title: texteEn("en_title"),
      en_slug: texteEn("en_slug"),
      en_body_html: texteEn("en_body_html"),
    });
    return { ok: false, error: MESSAGE_EN_PARTIEL, champ, onglet: "en" };
  }
  let enEcrite: z.infer<typeof translationSchema> | null = null;
  if (etatEn === "complete") {
    const en = translationSchema.safeParse({
      locale: "en",
      title: formData.get("en_title"),
      slug: formData.get("en_slug"),
      excerpt: formData.get("en_excerpt") || undefined,
      body: formData.get("en_body_html"),
      bodyJson: formData.get("en_body_json") || undefined,
      bodyText: formData.get("en_body_text") || undefined,
      metaTitle: formData.get("en_metaTitle") || undefined,
      metaDescription: formData.get("en_metaDescription") || undefined,
      ogImage: formData.get("en_ogImage") || "",
    });
    if (!en.success) {
      return refusZod(
        new z.ZodError(en.error.issues.map((i) => ({ ...i, path: ["en", ...i.path] }))),
      );
    }
    enEcrite = en.data;
  }

  // Date : lue en heure de Paris (comme elle est affichee). Invalide = refusee.
  let datePublication: Date | null = null;
  if (parsed.data.publishedAt) {
    datePublication = depuisSaisieParis(parsed.data.publishedAt);
    if (!datePublication) {
      return {
        ok: false,
        error: "La date de publication n'est pas valide. Rien n'a été enregistré.",
        champ: "publishedAt",
      };
    }
  }
  if (
    parsed.data.status === "published" &&
    datePublication &&
    datePublication.getTime() > Date.now() + 5 * 60_000
  ) {
    return {
      ok: false,
      error:
        "La publication programmée n'existe pas encore. Choisissez une date passée, ou enregistrez en brouillon. Rien n'a été enregistré.",
      champ: "publishedAt",
    };
  }

  // F131 — photo, crédit et alt voyagent ensemble ; URL inchangée = rien ne bouge.
  const texteForm = (cle: string) => {
    const v = formData.get(cle);
    return typeof v === "string" ? v : "";
  };
  const photoEnBase = parsed.data.id
    ? await prisma.article.findUnique({
        where: { id: parsed.data.id },
        select: { featuredImage: true },
      })
    : null;
  const photo = decidePhotoCouverture(photoEnBase ? { url: photoEnBase.featuredImage } : null, {
    url: parsed.data.featuredImage ?? "",
    photographe: texteForm("featuredImagePhotographerName"),
    lienPhotographe: texteForm("featuredImagePhotographerUrl"),
    alt: texteForm("featuredImageAltFr"),
  });
  if (!photo.ok) return { ok: false, error: photo.error };

  const articleData = {
    authorId: parsed.data.authorId ?? null,
    categoryId: parsed.data.categoryId ?? null,
    ...(photo.ecrire ?? {}),
    status: parsed.data.status as PublishStatus,
    publishedAt: datePublication,
    readingTime: parsed.data.readingTime ?? null,
    commentsEnabled: parsed.data.commentsEnabled,
  };

  // 🔴 VERROU OPTIMISTE — AVANT TOUTE ECRITURE.
  //
  // `AdminConflictDialog` decrit ce risque depuis mai 2026 et n'etait branchee
  // nulle part : « Will ouvre la meme fiche dans 2 onglets et edite dans les 2.
  // Sans protection : dernier write gagne silencieusement, modifs externes
  // ecrasees. » Un article est du texte long : l'onglet oublie est le cas
  // NORMAL, pas le cas rare.
  //
  // 🔑 La verification est ici et pas dans la transaction plus bas, parce qu'un
  // conflit n'est pas une erreur : il ne doit RIEN annuler ni journaliser, il
  // doit rendre la main a l'utilisateur avec ses deux dates. La placer dans le
  // `try` la ferait passer pour un echec technique.
  const versionAttendue = lireVersionAttendue(formData);
  if (parsed.data.id && versionAttendue !== null && !ecrasementForce(formData)) {
    const enBase = await prisma.article.findUnique({
      where: { id: parsed.data.id },
      select: { updatedAt: true },
    });
    if (enBase && versionPerimee(enBase.updatedAt, versionAttendue)) {
      return { ok: false, conflit: conflitDeVersion(enBase.updatedAt, versionAttendue) };
    }
  }

  try {
    const created = !parsed.data.id;
    // Audit indexation 2026-05-15 P0-5 — capturer les anciens slugs AVANT upsert
    // pour pouvoir détecter un rename et créer ArticleSlugHistory + ping IndexNow.
    const oldSlugs: { fr?: string; en?: string } = {};
    let ancienCorpsFr: string | null = null;
    // Corps FR identique à la base : ni body, ni bodyJson, ni bodyText réécrits.
    let corpsFrInchange = false;
    // Article publié qui le reste, texte FR identique : rien de neuf à contrôler.
    let dejaEnLigneInchange = false;
    let articleIsNews = false;
    let etaitPublie = false;
    let idCree: string | undefined;
    if (parsed.data.id) {
      const existing = await prisma.article.findUnique({
        where: { id: parsed.data.id },
        select: {
          status: true,
          isNews: true,
          translations: {
            select: {
              locale: true,
              title: true,
              slug: true,
              excerpt: true,
              body: true,
              bodyText: true,
              metaTitle: true,
              metaDescription: true,
            },
          },
        },
      });
      if (existing) {
        articleIsNews = existing.isNews;
        etaitPublie = existing.status === "published";
        for (const e of existing.translations) {
          if (e.locale === "fr") {
            oldSlugs.fr = e.slug;
            ancienCorpsFr = e.body;
            corpsFrInchange = memeTexte(parsed.data.fr.body, e.body);
            dejaEnLigneInchange =
              etaitPublie &&
              parsed.data.status === "published" &&
              texteFrInchange(parsed.data.fr, e);
          }
          if (e.locale === "en") oldSlugs.en = e.slug;
        }
      }
    }

    // Q15 : édition manuelle existante = porte en avertissement (un humain assume),
    // B01 (doctrine) et B03 (faits canoniques) bloquants. Drapeau éteint : « inerte ».
    if (parsed.data.id && !dejaEnLigneInchange) {
      const porte = await controlerMiseAJourPorte(
        {
          articleId: parsed.data.id,
          contentType: articleIsNews ? "blog_from_rss" : "blog_article",
          titre: parsed.data.fr.title,
          metaDescription: parsed.data.fr.metaDescription ?? null,
          corpsHtml: parsed.data.fr.body,
          datePublished: datePublication ? datePublication.toISOString() : null,
          dateModified: null,
          corpsDejaPublie: ancienCorpsFr,
          miseAJourDeLaPageProprietaire: true,
        },
        "manuel",
      );
      if (porte.action === "retenir") {
        return { ok: false, error: porte.raison };
      }
    } else if (!parsed.data.id && parsed.data.status === "published") {
      // Creation directement publiee : meme porte qu'une edition (mode manuel,
      // seuls B01 et B03 bloquent). L'id est genere ICI pour que le verdict
      // porte sur l'article qui sera reellement cree ; refus = avant toute ecriture.
      idCree = randomUUID();
      const porte = await controlerMiseAJourPorte(
        {
          articleId: idCree,
          contentType: "blog_article",
          titre: parsed.data.fr.title,
          metaDescription: parsed.data.fr.metaDescription ?? null,
          corpsHtml: parsed.data.fr.body,
          datePublished: datePublication ? datePublication.toISOString() : null,
          dateModified: null,
          corpsDejaPublie: null,
          miseAJourDeLaPageProprietaire: false,
        },
        "manuel",
      );
      if (porte.action === "retenir") {
        return { ok: false, error: porte.raison };
      }
    }
    const article = await prisma.$transaction(async (tx) => {
      const a = parsed.data.id
        ? await tx.article.update({ where: { id: parsed.data.id }, data: articleData })
        : await tx.article.create({ data: idCree ? { id: idCree, ...articleData } : articleData });

      // Audit indexation 2026-05-15 P0-5 — créer slug history avant l'upsert
      // de la translation, par locale, si rename détecté.
      const renames: Array<{ locale: Locale; oldSlug: string }> = [];
      if (oldSlugs.fr && oldSlugs.fr !== parsed.data.fr.slug) {
        renames.push({ locale: "fr" as Locale, oldSlug: oldSlugs.fr });
      }
      if (enEcrite && oldSlugs.en && oldSlugs.en !== enEcrite.slug) {
        renames.push({ locale: "en" as Locale, oldSlug: oldSlugs.en });
      }
      for (const r of renames) {
        await tx.articleSlugHistory.create({
          data: {
            articleId: a.id,
            oldSlug: r.oldSlug,
            oldLocale: r.locale,
            reason: `rename_via_admin_blog:${session.userId}`,
          },
        });
      }

      // Upsert translations (1 par locale)
      for (const tr of enEcrite ? [parsed.data.fr, enEcrite] : [parsed.data.fr]) {
        const corps = {
          body: tr.body,
          ...(tr.bodyJson !== null ? { bodyJson: tr.bodyJson as object } : {}),
          bodyText: tr.bodyText ?? null,
        };
        await tx.articleTranslation.upsert({
          where: { articleId_locale: { articleId: a.id, locale: tr.locale } },
          create: {
            articleId: a.id,
            locale: tr.locale,
            title: tr.title,
            slug: tr.slug,
            excerpt: tr.excerpt ?? null,
            ...corps,
            metaTitle: tr.metaTitle ?? null,
            metaDescription: tr.metaDescription ?? null,
            ogImage: tr.ogImage || null,
          },
          update: {
            title: tr.title,
            slug: tr.slug,
            excerpt: tr.excerpt ?? null,
            ...(tr.locale === "fr" && corpsFrInchange ? {} : corps),
            metaTitle: tr.metaTitle ?? null,
            metaDescription: tr.metaDescription ?? null,
            ogImage: tr.ogImage || null,
          },
        });
      }

      // Tags : delete tous puis recreate (simple V1, pas de diff fin)
      await tx.articleTagOnArticle.deleteMany({ where: { articleId: a.id } });
      if (parsed.data.tagIds.length > 0) {
        await tx.articleTagOnArticle.createMany({
          data: parsed.data.tagIds.map((tagId) => ({ articleId: a.id, tagId })),
        });
      }

      await tx.activityLog.create({
        data: {
          adminUserId: session.userId,
          action: created ? "article.created" : "article.updated",
          targetType: "article",
          targetId: a.id,
          changes: { status: parsed.data.status },
          ipAddress: await getClientIp(),
        },
      });
      return a;
    });

    revalidatePath(adminPath("fr", "blog"));
    revalidatePath("/fr/blog");
    revalidatePath("/en/blog");
    revalidatePath(`/fr/blog/${parsed.data.fr.slug}`);
    if (enEcrite) revalidatePath(`/en/blog/${enEcrite.slug}`);

    // Les questions de FAQ tirées de l'article suivent son retrait et sa remise en ligne.
    if (parsed.data.id && etaitPublie !== (parsed.data.status === "published")) {
      await rafraichirFaqDeLArticle(article.id, "admin-blog-statut");
    }

    // GSC-14 — purge du CDN dans deux cas seulement : article publié qui cesse de
    // l'être, ou article publié qui change d'adresse.
    if (etaitPublie && oldSlugs.fr) {
      if (parsed.data.status !== "published") {
        await purgerSansEchec(oldSlugs.fr, articleIsNews, "admin-blog-retrait");
      } else if (oldSlugs.fr !== parsed.data.fr.slug) {
        await purgerSansEchec(oldSlugs.fr, articleIsNews, "admin-blog-adresse");
        await purgerSansEchec(parsed.data.fr.slug, articleIsNews, "admin-blog-adresse");
      }
    }

    // IndexNow notify (Bing+Yandex+...) à la publication. 2026-05-13 :
    // migré vers helper centralisé `pingIndexNow` qui appelle directement
    // api.indexnow.org (vs ancien round-trip fetch vers /api/indexnow qui
    // envoyait `{ urls }` au lieu de `{ urlList }` → 400 silencieux).
    if (parsed.data.status === "published") {
      const baseUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://axion-ia.com";
      pingIndexNow(
        [
          `${baseUrl}/fr/blog/${parsed.data.fr.slug}`,
          ...(enEcrite ? [`${baseUrl}/en/blog/${enEcrite.slug}`] : []),
        ],
        `admin-blog:${article.id}`,
      );

      // Audit indexation 2026-05-15 P0-5/P0-6 — si slug a changé, signaler
      // l'ancien URL à Google en `URL_DELETED` + ping IndexNow (Bing/Yandex)
      // pour désindexation rapide en parallèle du redirect 301 que les pages
      // publiques rendent via lookup ArticleSlugHistory.
      const oldUrls: string[] = [];
      if (oldSlugs.fr && oldSlugs.fr !== parsed.data.fr.slug) {
        oldUrls.push(`${baseUrl}/fr/blog/${oldSlugs.fr}`);
      }
      if (enEcrite && oldSlugs.en && oldSlugs.en !== enEcrite.slug) {
        oldUrls.push(`${baseUrl}/en/blog/${oldSlugs.en}`);
      }
      if (oldUrls.length > 0) {
        try {
          await enqueueIndexingForUrls({
            entityId: `${article.id}-old`,
            urls: oldUrls,
            origin: "manual",
            lifecycleEvent: "delete",
          });
        } catch {
          // best-effort
        }
      }
    }

    return {
      ok: true,
      id: article.id,
      created,
      ...(article.updatedAt instanceof Date ? { updatedAt: article.updatedAt.toISOString() } : {}),
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "internal";
    if (msg.includes("Unique") || msg.includes("unique")) {
      const designe = await langueDuSlugPris(
        [parsed.data.fr, ...(enEcrite ? [enEcrite] : [])],
        ({ locale, slug }) =>
          prisma.articleTranslation.findFirst({
            where: {
              locale,
              slug,
              ...(parsed.data.id ? { articleId: { not: parsed.data.id } } : {}),
            },
            select: { locale: true },
          }),
      );
      return { ok: false, error: "Slug déjà utilisé pour cette langue.", ...designe };
    }
    return { ok: false, error: "Erreur interne." };
  }
}

// ============================================================
// archive
// ============================================================

export type ArchiveArticleState = { ok: true } | { ok: false; error: string };

export async function archiveArticleAction(
  _prev: ArchiveArticleState,
  formData: FormData,
): Promise<ArchiveArticleState> {
  let session;
  try {
    session = await requireAdminWrite();
  } catch {
    return { ok: false, error: "Permission insuffisante." };
  }
  const id = formData.get("id");
  if (typeof id !== "string" || !z.string().uuid().safeParse(id).success) {
    return { ok: false, error: "ID invalide." };
  }

  // Audit indexation 2026-05-15 P0-8 — capturer slugs FR + EN AVANT archive
  // pour pinger IndexNow URL_DELETED + Google URL_DELETED (signal Google ~24h
  // vs 6 mois en 404 silent).
  const translations = await prisma.articleTranslation.findMany({
    where: { articleId: id },
    select: { locale: true, slug: true, article: { select: { isNews: true } } },
  });

  await prisma.$transaction([
    prisma.article.update({ where: { id }, data: { status: "archived" } }),
    prisma.activityLog.create({
      data: {
        adminUserId: session.userId,
        action: "article.archived",
        targetType: "article",
        targetId: id,
        ipAddress: await getClientIp(),
      },
    }),
  ]);
  revalidatePath(adminPath("fr", "blog"));
  revalidatePath("/fr/blog");
  revalidatePath("/en/blog");

  // GSC-14 — FR seulement, comme les retraits de la console des contenus.
  for (const t of translations) {
    if (t.locale === "fr") {
      await purgerSansEchec(t.slug, t.article.isNews, "admin-blog-archive");
    }
  }

  await rafraichirFaqDeLArticle(id, "admin-blog-archive");

  // Audit indexation 2026-05-15 P0-8 — ping IndexNow + Google `URL_DELETED`
  // pour chaque URL devenue archivée. Sans ce ping, Bing/Yandex continuaient à
  // crawler ~30j avant détection naturelle.
  if (translations.length > 0) {
    const baseUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://axion-ia.com";
    const urls = translations.map((t) => `${baseUrl}/${t.locale}/blog/${t.slug}`);
    try {
      await enqueueIndexingForUrls({
        entityId: id,
        urls,
        origin: "manual",
        lifecycleEvent: "delete",
      });
    } catch {
      // best-effort
    }
  }

  return { ok: true };
}
