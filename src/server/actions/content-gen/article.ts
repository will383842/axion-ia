/**
 * Content Generator — Article CRUD admin (Fix P0-9/10/11 audit opérationnel
 * 2026-05-14).
 *
 * § 14 master prompt — workflow post-publication : éditer, demote (tier-1 →
 * tier-2), archive, restore, delete, rollback. Toutes les opérations passent
 * par `requireAdmin()`, revalident les paths impactés + ping IndexNow
 * (signalement Bing/Yandex pour les pages tier-1 modifiées ou supprimées).
 */

"use server";

import * as Sentry from "@sentry/nextjs";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  detecterInterdits,
  motifInterdit,
  MOTIFS_ANCIENS_SLOGANS_GENERATION,
  normaliserPourControle,
} from "@/lib/contenu/interdits-publication";
import { revalidateAndPurge } from "@/server/cache/revalidate-and-purge";
import {
  compterOccurrences,
  decoderTexte,
  remplacerDansEncode,
  remplacerPassage,
  resteAncienPassage,
  textesFaq,
} from "@/server/content-gen/publication/remplacer-hors-corps";
import type { IndexationTier, Prisma, PublishStatus } from "../../../../prisma/generated/client";
import { sanitizeContentGenHtml } from "@/server/content-gen/shared/html-sanitizer";
import { logActivity } from "@/server/content-gen/shared/activity-log";
import { separerCible } from "@/server/content-gen/shared/activity-log-writer";
import { ipVisiteurOuNull } from "@/lib/client-ip";
import {
  enqueueIndexingForTier1,
  enqueueIndexingForUrls,
  type IndexingLifecycleEvent,
} from "@/server/content-gen/indexing/enqueue";
import { buildArticleUrl } from "@/server/content-gen/indexing/url-builder";
import { controlerMiseAJourPorte } from "@/server/content-gen/porte-qualite-mise-a-jour-io";
// Note : audit indexation 2026-05-15 P0-5 — `recordArticleSlugChange` helper
// existe (slug-history.ts) pour les callers qui n'ont pas accès à une tx
// Prisma (futur admin-case-studies/admin-help). Ici on utilise directement
// `tx.articleSlugHistory.create` dans la transaction `updateArticle` ci-dessous
// pour atomicité avec l'update slug.
import { requireAdmin } from "./_auth";
import {
  adressesFaqDeLArticle,
  purgerArticleRetire,
  rafraichirFaqDeLArticle,
} from "./article-purge";
import { refusEditeur, type ResultatAction } from "./_roles";

// Sprint Final P1-3 — Zod runtime validation des inputs Server Actions.
const ArticleIdSchema = z.string().min(1).max(64);
// P0-11 — thumbs feedback input schema
const SubmitFeedbackInputSchema = z
  .object({
    articleId: z.string().cuid(),
    type: z.enum(["thumbs_up", "thumbs_down"]),
    comment: z.string().max(500).optional(),
  })
  .strict();
const UpdateArticleInputSchema = z
  .object({
    articleId: ArticleIdSchema,
    title: z.string().min(3).max(255),
    slug: z
      .string()
      .max(255)
      .regex(/^[a-z0-9-]*$/, "slug doit être [a-z0-9-]")
      .optional(),
    excerpt: z.string().max(2000).optional(),
    body: z.string().min(50).max(500_000),
    metaTitle: z.string().max(70).optional(),
    metaDescription: z.string().max(160).optional(),
  })
  .strict();
// 🔴 La suppression exigeait de taper le mot ANGLAIS « DELETE » dans une
// console française. On accepte « SUPPRIMER » ; « DELETE » reste toléré pour
// ne casser aucun appel existant.
const DeleteArticleConfirmationSchema = z.enum(["SUPPRIMER", "DELETE"]);

const RemplacerPassageInputSchema = z
  .object({
    articleId: ArticleIdSchema,
    champ: z.enum(["keyTakeaway", "faqJson", "expertQuoteText", "directAnswer", "excerpt"]),
    avant: z.string().min(1).max(20_000),
    // Texte seul : les réponses des FAQ filles sont affichées en HTML.
    apres: z
      .string()
      .min(1)
      .max(20_000)
      .refine((v) => v.trim().length > 0 && !/<[a-z/!]/i.test(v)),
    // `updatedAt` de la page qui a affiché le formulaire : un second envoi du même
    // formulaire ne passe plus.
    majVue: z.string().datetime(),
  })
  .strict();

function adminBase(): string {
  return `/fr/${process.env.ADMIN_URL_PREFIX ?? "admin"}/content-gen`;
}

/**
 * P1-10 (audit re-run 2026-05-15 AGENT 4) — délègue à `enqueueIndexingForTier1`
 * (SSOT dispatcher Sprint 9 V2). Avant : shadow local `pingIndexNow` + Queue
 * BullMQ direct → 6 implémentations IndexNow distinctes, divergence URL
 * builder, pas de Google Indexing API en parallèle, jobId timestamp non
 * idempotent.
 *
 * Maintenant : tous les admin actions (update/demote/archive/delete/rollback)
 * passent par le SSOT qui couvre :
 *   - URL via `buildArticleUrl()` SSOT
 *   - IndexNow enqueue si INDEXNOW_KEY set
 *   - Google Indexing API enqueue si GOOGLE_INDEXING_API_ENABLED=true
 *   - jobId déterministe (`indexnow-${articleId}` + `google-indexing-${articleId}`)
 *     → BullMQ dédoublonne automatiquement si re-enqueued rapidement
 *
 * Fire-and-forget, n'échoue jamais (déjà géré dans `enqueueIndexingForTier1`).
 */
async function pingIndexing(
  articleId: string,
  slug: string,
  isNews: boolean,
  lifecycleEvent: IndexingLifecycleEvent = "update",
): Promise<void> {
  try {
    await enqueueIndexingForTier1({
      articleId,
      slug,
      isNews,
      origin: "manual",
      lifecycleEvent,
    });
  } catch {
    // best-effort — le helper ne devrait pas throw, mais double-guard.
  }
}

// ============================================================
// Lecture
// ============================================================

export interface ArticleDetail {
  readonly id: string;
  readonly status: PublishStatus;
  readonly indexationTier: IndexationTier;
  readonly publishedAt: Date | null;
  readonly promotedAt: Date | null;
  readonly qualityScore: number | null;
  readonly seoScore: number | null;
  readonly isNews: boolean;
  readonly updatedAt: Date;
  readonly keyTakeaway: string | null;
  readonly faqJson: unknown;
  readonly expertQuoteText: string | null;
  readonly directAnswer: string | null;
  readonly translation: {
    readonly id: string;
    readonly title: string;
    readonly slug: string;
    readonly excerpt: string | null;
    readonly body: string;
    readonly metaTitle: string | null;
    readonly metaDescription: string | null;
  } | null;
}

export async function getArticleDetail(id: string): Promise<ArticleDetail | null> {
  await requireAdmin();
  // Sprint Final P1-3 — Zod runtime validation.
  ArticleIdSchema.parse(id);
  const a = await prisma.article.findUnique({
    where: { id },
    include: {
      translations: { where: { locale: "fr" }, take: 1 },
    },
  });
  if (!a) return null;
  const t = a.translations[0];
  return {
    id: a.id,
    status: a.status,
    indexationTier: a.indexationTier,
    publishedAt: a.publishedAt,
    promotedAt: a.promotedAt,
    qualityScore: a.qualityScore,
    seoScore: a.seoScore,
    isNews: a.isNews,
    updatedAt: a.updatedAt,
    keyTakeaway: a.keyTakeaway,
    faqJson: a.faqJson,
    expertQuoteText: a.expertQuoteText,
    directAnswer: a.directAnswer,
    translation: t
      ? {
          id: t.id,
          title: t.title,
          slug: t.slug,
          excerpt: t.excerpt,
          body: t.body,
          metaTitle: t.metaTitle,
          metaDescription: t.metaDescription,
        }
      : null,
  };
}

// ============================================================
// Modification (P0-9 M1 / P6)
// ============================================================

export interface UpdateArticleInput {
  readonly articleId: string;
  readonly title: string;
  readonly slug?: string; // changement slug = redirect 301 V2
  readonly excerpt?: string;
  readonly body: string; // HTML (sanitized)
  readonly metaTitle?: string;
  readonly metaDescription?: string;
}

const MESSAGE_ADRESSE_PRISE =
  "Cette adresse de page est déjà prise (par un autre article ou une ancienne adresse) : choisissez-en une autre. Rien n'a été modifié.";

/** Codes d'erreur de `updateArticle` → phrase française (Next masque le texte d'une erreur levée). */
const MESSAGES_ARTICLE: Record<string, string> = {
  title_length: "Le titre doit faire entre 3 et 255 caractères.",
  body_too_short: "Le corps est trop court (50 caractères minimum).",
  meta_title_length: "Le titre SEO est trop long (70 caractères maximum).",
  meta_description_length: "La description SEO est trop longue (160 caractères maximum).",
  article_not_found: "Cet article n'existe plus.",
  translation_fr_not_found: "La version française de cet article est introuvable.",
};

export async function updateArticle(input: UpdateArticleInput): Promise<ResultatAction> {
  const session = await requireAdmin();
  // Sprint Final P1-3 — Zod runtime validation (structurel) AVANT les checks métier :
  // une entrée mal formée (titre absent, corps non texte) ne doit pas faire lever `.length`.
  const verdict = UpdateArticleInputSchema.safeParse(input);
  if (!verdict.success) {
    // Les longueurs gardent leur phrase précise ; tout autre défaut reste générique.
    const champ = verdict.error.issues[0]?.path[0];
    const precis =
      champ === "title"
        ? MESSAGES_ARTICLE.title_length
        : champ === "body" && verdict.error.issues[0]?.code === "too_small"
          ? MESSAGES_ARTICLE.body_too_short
          : champ === "metaTitle"
            ? MESSAGES_ARTICLE.meta_title_length
            : champ === "metaDescription"
              ? MESSAGES_ARTICLE.meta_description_length
              : undefined;
    return {
      ok: false,
      message: precis ?? "Valeurs invalides : vérifiez les champs de l'article.",
    };
  }
  if (input.title.length < 3 || input.title.length > 255) {
    return { ok: false, message: MESSAGES_ARTICLE.title_length! };
  }
  if (input.body.length < 50) return { ok: false, message: MESSAGES_ARTICLE.body_too_short! };
  if (input.metaTitle && input.metaTitle.length > 70) {
    return { ok: false, message: MESSAGES_ARTICLE.meta_title_length! };
  }
  try {
    if (input.metaDescription && input.metaDescription.length > 160)
      return { ok: false, message: MESSAGES_ARTICLE.meta_description_length! };

    // Sanitize HTML pour éviter XSS persisté (même règle que content-publish-worker).
    const cleanBody = sanitizeContentGenHtml(input.body);

    const article = await prisma.article.findUnique({
      where: { id: input.articleId },
      include: { translations: { where: { locale: "fr" }, take: 1 } },
    });
    if (!article) throw new Error("article_not_found");
    const t = article.translations[0];
    if (!t) throw new Error("translation_fr_not_found");

    // Q15 : édition manuelle = porte en avertissement (un humain assume), B01 et B03 bloquants.
    // Drapeau éteint : « inerte », aucun accès base. Le verdict (mode « maj ») reste visible
    // en console ; une erreur de la porte refuse l'écriture (aucun chemin sans verdict).
    const porte = await controlerMiseAJourPorte(
      {
        articleId: input.articleId,
        contentType: article.isNews ? "blog_from_rss" : "blog_article",
        titre: input.title,
        metaDescription: input.metaDescription ?? null,
        corpsHtml: cleanBody,
        datePublished: article.publishedAt?.toISOString() ?? null,
        dateModified: null,
        corpsDejaPublie: t.body,
        miseAJourDeLaPageProprietaire: true,
      },
      "manuel",
    );
    if (porte.action === "retenir") {
      throw new Error(`porte_qualite: ${porte.raison}`);
    }

    const newSlug = input.slug && input.slug.length > 0 ? input.slug : t.slug;
    const slugChanged = newSlug !== t.slug;
    await prisma.$transaction(async (tx) => {
      // Audit indexation 2026-05-15 P0-5 — créer l'historique slug AVANT update
      // pour préserver l'ancien slug (rename perte SEO zéro). FR-only V1.
      if (slugChanged) {
        // Aller-retour (A → B → A → C) : l'adresse est déjà notée pour CE MÊME article, rien à
        // ajouter. Notée pour un autre : la contrainte d'unicité refuse, comme avant.
        const deja = await tx.articleSlugHistory.findUnique({
          where: { oldLocale_oldSlug: { oldLocale: "fr", oldSlug: t.slug } },
          select: { articleId: true },
        });
        if (deja?.articleId !== input.articleId) {
          await tx.articleSlugHistory.create({
            data: {
              articleId: input.articleId,
              oldSlug: t.slug,
              oldLocale: "fr",
              reason: `rename_via_updateArticle:${session.userId}`,
            },
          });
        }
      }
      await tx.articleTranslation.update({
        where: { id: t.id },
        data: {
          title: input.title,
          slug: newSlug,
          body: cleanBody,
          excerpt: input.excerpt ?? null,
          metaTitle: input.metaTitle ?? null,
          metaDescription: input.metaDescription ?? null,
        },
      });
      await tx.article.update({
        where: { id: input.articleId },
        data: { updatedAt: new Date() },
      });
    });

    // Revalidate paths impactés + IndexNow ping si tier-1 indexable
    revalidatePath(`/fr/blog/${t.slug}`);
    if (slugChanged) revalidatePath(`/fr/blog/${newSlug}`);
    if (slugChanged)
      await purgerArticleRetire({ slug: t.slug, isNews: article.isNews }, "article-rename");
    if (article.isNews) {
      revalidatePath(`/fr/actualites/${t.slug}`);
      if (slugChanged) revalidatePath(`/fr/actualites/${newSlug}`);
    }
    revalidatePath("/sitemap.xml");
    revalidatePath("/sitemap-news.xml"); // 2026-09-02 : une news dépubliée restait listée jusqu'à 1 h
    revalidatePath(`${adminBase()}/publications`);
    // Article en ligne : la vraie page (guide compris) et le cache Cloudflare, comme au retrait.
    if (article.status === "published") {
      await purgerArticleRetire({ slug: newSlug, isNews: article.isNews }, "article-update");
    }

    if (article.status === "published" && article.indexationTier === "tier_1_indexable") {
      // Audit indexation 2026-05-15 P0-5/P0-6 — ping nouveau URL en `update` +
      // ancien URL en `delete` si rename (signal Google URL_DELETED → désindexe
      // l'ancien slug en ~24h tout en faisant remonter le nouveau via redirect 301).
      await pingIndexing(article.id, newSlug, article.isNews, "update");
      if (slugChanged) {
        const oldUrl = buildArticleUrl({ slug: t.slug, isNews: article.isNews, locale: "fr" });
        try {
          await enqueueIndexingForUrls({
            entityId: `${article.id}-old`,
            urls: [oldUrl],
            origin: "manual",
            lifecycleEvent: "delete",
          });
        } catch {
          // best-effort
        }
      }
    }
    await logActivity({
      session,
      action: "content-gen.article.update",
      targetType: "Article",
      targetId: input.articleId,
      changes: {
        titleChanged: input.title !== t.title,
        slugChanged: newSlug !== t.slug,
        bodyLen: cleanBody.length,
      },
    });
    return { ok: true };
  } catch (e) {
    Sentry.captureException(e, { tags: { area: "content-gen", action: "updateArticle" } });
    // Contrainte d'unicité : l'adresse appartient à un autre article ou à une ancienne redirection.
    if ((e as { code?: unknown } | null)?.code === "P2002") {
      return { ok: false, message: MESSAGE_ADRESSE_PRISE };
    }
    if (e instanceof Error) {
      const connu = MESSAGES_ARTICLE[e.message];
      if (connu) return { ok: false, message: connu };
      if (e.message.startsWith("porte_qualite:")) {
        return {
          ok: false,
          message: `Enregistrement refusé par la porte qualité :${e.message.slice("porte_qualite:".length)}`,
        };
      }
    }
    throw e;
  }
}

/** Refus métier des gestes sur une publication : renvoyés, jamais levés (Next masque le texte). */
const MESSAGES_GESTE = {
  introuvable: "Cet article n'existe plus.",
  deja_hors_google: "Cet article n'est pas visible sur Google : rien à retirer.",
  pas_archive: "Cet article n'est pas archivé : il n'y a rien à remettre en ligne.",
  pas_en_ligne: "Cet article n'est pas en ligne : il n'y a rien à dépublier.",
} as const;

// ============================================================
// Remplacer un passage hors du corps (SLOG-8)
// ============================================================

export interface RemplacerPassageInput {
  readonly articleId: string;
  readonly champ: "keyTakeaway" | "faqJson" | "expertQuoteText" | "directAnswer" | "excerpt";
  readonly avant: string;
  readonly apres: string;
  readonly majVue: string;
}

const CONFLIT = "conflit_updated_at";
/** Taille des colonnes `question_fr` / `question_en` de la table `faqs`. */
const LIMITE_QUESTION = 500;
const COLONNES_FILLE = ["questionFr", "questionEn", "answerFr", "answerEn"] as const;

/**
 * Variante de l'ancien slogan refusée ici seulement (texte normalisé : sans accent, en
 * minuscules). La liste partagée avec la génération n'est pas touchée.
 */
const VARIANTE_ANCIEN_SLOGAN = /\bl'ia prepare,? ?(?:et )?une personne valide/g;

/** Anciens slogans et interdits trouvés dans un texte, avec l'expression exacte. */
function fautes(texte: string, actualite: boolean): string[] {
  const normalise = normaliserPourControle(texte);
  const motifs = [
    ...MOTIFS_ANCIENS_SLOGANS_GENERATION.map((m) => ({ slogan: true, re: m.re })),
    { slogan: true, re: VARIANTE_ANCIEN_SLOGAN },
    ...detecterInterdits(texte, { actualite, financementPublicAutorise: false }).map((d) => {
      const re = motifInterdit(d.code);
      return { slogan: false, re: new RegExp(re.source, `${re.flags}g`) };
    }),
  ];
  return motifs.flatMap(({ slogan, re }) =>
    [...normalise.matchAll(re)].map((m) => `${slogan ? "slogan" : "interdit"}:${m[0].trim()}`),
  );
}

/** Phrase de refus si le texte OBTENU porte une faute qui n'y était pas avant, sinon `null`. */
function refusTexte(avant: string, apres: string, actualite: boolean): string | null {
  const reste = fautes(avant, actualite);
  for (const faute of fautes(apres, actualite)) {
    const i = reste.indexOf(faute);
    if (i !== -1) {
      reste.splice(i, 1);
      continue;
    }
    return faute.startsWith("slogan:")
      ? "Refusé : le texte obtenu reprendrait un ancien slogan."
      : `Refusé : formulation interdite dans le texte obtenu (${faute.slice("interdit:".length)}).`;
  }
  return null;
}

const texteDuChamp = (valeur: unknown): string =>
  typeof valeur === "string" ? valeur : textesFaq(valeur).join("\n");

export async function remplacerPassageHorsCorps(
  input: RemplacerPassageInput,
): Promise<ResultatAction> {
  const session = await requireAdmin();
  const refus = refusEditeur(session.role);
  if (refus) return refus;
  const verdict = RemplacerPassageInputSchema.safeParse(input);
  if (!verdict.success) {
    return {
      ok: false,
      message: "Valeurs invalides : remplissez les deux passages, en texte seul (sans balise).",
    };
  }
  const { articleId, champ, majVue } = verdict.data;
  // Une zone de texte envoie des fins de ligne « \r\n ».
  const avant = verdict.data.avant.replace(/\r\n/g, "\n");
  const apres = verdict.data.apres.replace(/\r\n/g, "\n");
  if (avant === apres) {
    return { ok: false, message: "Le nouveau passage est identique au passage actuel." };
  }

  // IP et navigateur pour le journal, lus hors de la transaction.
  let ipAddress: string | null = null;
  let userAgent: string | null = null;
  try {
    const h = await headers();
    ipAddress = ipVisiteurOuNull(h);
    userAgent = h.get("user-agent") || null;
  } catch {
    // Hors requête : la ligne d'audit est écrite sans eux.
  }

  try {
    const article = await prisma.article.findUnique({
      where: { id: articleId },
      include: { translations: { where: { locale: "fr" }, take: 1 } },
    });
    if (!article) return { ok: false, message: MESSAGES_GESTE.introuvable };
    if (article.status !== "published") {
      return { ok: false, message: "Cet article n'est pas publié : rien à corriger en ligne." };
    }

    // Le résumé « L'essentiel » vient de `directAnswer`, sinon de `excerpt` (traduction FR).
    const traduction = article.translations[0];
    const ancienne: unknown = champ === "excerpt" ? traduction?.excerpt : article[champ];
    const contientAvant = compterOccurrences(apres, avant) > 0;
    if (contientAvant && compterOccurrences(ancienne, apres) > 0) {
      return { ok: false, message: "Déjà remplacé : ce champ porte déjà le nouveau passage." };
    }
    const remplacement = remplacerPassage(ancienne, avant, apres);
    if (!remplacement.ok) {
      return {
        ok: false,
        message:
          remplacement.occurrences === 0
            ? "Le passage actuel est introuvable dans ce champ. Copiez-le exactement."
            : `Le passage actuel apparaît ${remplacement.occurrences} fois : allongez-le pour qu'il soit unique.`,
      };
    }
    const interdit = refusTexte(
      texteDuChamp(ancienne),
      texteDuChamp(remplacement.valeur),
      article.isNews,
    );
    if (interdit) return { ok: false, message: interdit };

    const filles = await prisma.$transaction(async (tx) => {
      const ecrit = await tx.article.updateMany({
        where: { id: articleId, updatedAt: new Date(majVue) },
        data: {
          ...(champ === "excerpt" ? {} : { [champ]: remplacement.valeur as Prisma.InputJsonValue }),
          updatedAt: new Date(),
        },
      });
      if (ecrit.count === 0) throw new Error(CONFLIT);
      // L'extrait est sur la traduction ; la garde `updatedAt` de l'article vaut pour lui.
      if (champ === "excerpt") {
        await tx.articleTranslation.update({
          where: { id: traduction!.id },
          data: { excerpt: remplacement.valeur as string },
        });
      }

      const changees: Array<{ slug: string; champ: string; ancienne: string; nouvelle: string }> =
        [];
      const slugs: string[] = [];
      let restantes = 0;
      // Les FAQ filles ne recopient que les questions-réponses. Leur slug ne change jamais.
      const faqs =
        champ === "faqJson"
          ? await tx.fAQ.findMany({
              where: { parentArticleId: articleId },
              select: {
                id: true,
                slug: true,
                questionFr: true,
                questionEn: true,
                answerFr: true,
                answerEn: true,
              },
            })
          : [];
      for (const faq of faqs) {
        const data: Partial<Record<(typeof COLONNES_FILLE)[number], string>> = {};
        let reste = false;
        for (const colonne of COLONNES_FILLE) {
          const actuel = faq[colonne];
          const question = colonne.startsWith("question");
          const dejaFait =
            contientAvant && compterOccurrences(decoderTexte(actuel), decoderTexte(apres)) > 0;
          const nouvelle = dejaFait ? null : remplacerDansEncode(actuel, avant, apres, !question);
          let final = actuel;
          if (nouvelle !== null && !(question && nouvelle.length > LIMITE_QUESTION)) {
            final = nouvelle;
            data[colonne] = final;
            changees.push({ slug: faq.slug, champ: colonne, ancienne: actuel, nouvelle: final });
          }
          if (resteAncienPassage(decoderTexte(final), decoderTexte(avant), decoderTexte(apres))) {
            reste = true;
          }
        }
        if (reste) restantes += 1;
        if (Object.keys(data).length > 0) {
          slugs.push(faq.slug);
          await tx.fAQ.update({ where: { id: faq.id, parentArticleId: articleId }, data });
        }
      }

      // Écrit DANS la transaction : c'est la seule copie de l'ancien texte. Si le journal
      // échoue, rien n'est écrit (contrairement à `logActivity`, qui avale l'échec).
      const cible = separerCible(articleId, {
        champ,
        ancienne,
        nouvelle: remplacement.valeur,
        faqFilles: changees,
      });
      await tx.activityLog.create({
        data: {
          adminUserId: session.userId,
          action: "content-gen.article.remplacer-passage",
          targetType: "Article",
          targetId: cible.targetId,
          changes: cible.changes as Prisma.InputJsonValue,
          ipAddress: ipAddress?.slice(0, 64) ?? null,
          userAgent: userAgent?.slice(0, 2000) ?? null,
        },
      });
      return { slugs, restantes };
    });

    const slug = traduction?.slug;
    if (slug) await purgerArticleRetire({ slug, isNews: article.isNews }, "article-passage");
    try {
      await revalidateAndPurge(
        ["/fr/faq", ...filles.slugs.map((f) => `/fr/faq/${f}`)],
        (c) => revalidatePath(c),
        "article-passage",
      );
    } catch (err) {
      // Le texte est déjà écrit : une purge ratée ne doit pas faire croire à un échec.
      console.warn("[article-passage] purge des FAQ échouée :", err);
    }
    if (slug && article.indexationTier === "tier_1_indexable") {
      await pingIndexing(article.id, slug, article.isNews, "update");
    }
    revalidatePath(`${adminBase()}/publications`);
    revalidatePath(`${adminBase()}/publications/${articleId}/edit`);
    const bilan =
      champ === "faqJson"
        ? ` Fiches FAQ modifiées : ${filles.slugs.length}. Fiches FAQ qui contiennent encore l'ancien passage : ${filles.restantes}.`
        : "";
    return { ok: true, message: `Passage remplacé.${bilan}` };
  } catch (e) {
    if (e instanceof Error && e.message === CONFLIT) {
      return {
        ok: false,
        message: "L'article a changé entre-temps : rechargez la page puis recommencez.",
      };
    }
    Sentry.captureException(e, {
      tags: { area: "content-gen", action: "remplacerPassageHorsCorps" },
    });
    throw e;
  }
}

// ============================================================
// Demote tier-1 → tier-2 (P0-10 D2)
// ============================================================

export async function demoteArticle(articleId: string): Promise<ResultatAction> {
  const session = await requireAdmin();
  // Sprint Final P1-3 — Zod runtime validation.
  ArticleIdSchema.parse(articleId);
  try {
    const article = await prisma.article.findUnique({
      where: { id: articleId },
      include: { translations: { where: { locale: "fr" }, take: 1 } },
    });
    if (!article) return { ok: false, message: MESSAGES_GESTE.introuvable };
    if (article.indexationTier !== "tier_1_indexable") {
      return { ok: false, message: MESSAGES_GESTE.deja_hors_google };
    }

    await prisma.article.update({
      where: { id: articleId },
      data: {
        indexationTier: "tier_2_noindex_follow",
        promotedAt: null,
      },
    });

    const t = article.translations[0];
    if (t) {
      revalidatePath(`/fr/blog/${t.slug}`);
      if (article.isNews) revalidatePath(`/fr/actualites/${t.slug}`);
      revalidatePath("/sitemap.xml");
      revalidatePath("/sitemap-news.xml");
      await purgerArticleRetire({ slug: t.slug, isNews: article.isNews }, "article-demote");
      // Audit indexation 2026-05-15 P0-6 — demote tier-1 → tier-2 = page sort du
      // sitemap indexable. Signal Google `URL_DELETED` pour désindexation rapide
      // (~24h vs ~6 mois en attente naturelle).
      await pingIndexing(article.id, t.slug, article.isNews, "delete");
    }
    revalidatePath(`${adminBase()}/publications`);
    await logActivity({
      session,
      action: "content-gen.article.demote",
      targetType: "Article",
      targetId: articleId,
      changes: { transition: "tier_1→tier_2" },
    });
    return { ok: true };
  } catch (e) {
    Sentry.captureException(e, { tags: { area: "content-gen", action: "demoteArticle" } });
    throw e;
  }
}

// ============================================================
// Archive manuel (P0-11 D5)
// ============================================================

export async function archiveArticle(articleId: string): Promise<ResultatAction> {
  const session = await requireAdmin();
  // Sprint Final P1-3 — Zod runtime validation.
  ArticleIdSchema.parse(articleId);
  try {
    const article = await prisma.article.findUnique({
      where: { id: articleId },
      include: { translations: { where: { locale: "fr" }, take: 1 } },
    });
    if (!article) return { ok: false, message: MESSAGES_GESTE.introuvable };
    if (article.status === "archived") return { ok: true }; // idempotent

    await prisma.article.update({
      where: { id: articleId },
      data: {
        status: "archived",
        indexationTier: "tier_3_noindex_nofollow", // archived → noindex+nofollow
      },
    });

    const t = article.translations[0];
    if (t) {
      revalidatePath(`/fr/blog/${t.slug}`);
      if (article.isNews) revalidatePath(`/fr/actualites/${t.slug}`);
      revalidatePath("/sitemap.xml");
      revalidatePath("/sitemap-news.xml");
      await purgerArticleRetire({ slug: t.slug, isNews: article.isNews }, "article-archive");
      await rafraichirFaqDeLArticle(articleId, "article-archive");
      // Audit indexation 2026-05-15 P0-6 — archive → URL retirée du sitemap +
      // status=archived → 410 Gone côté route handler. Signal Google `URL_DELETED`.
      await pingIndexing(article.id, t.slug, article.isNews, "delete");
    }
    revalidatePath(`${adminBase()}/publications`);
    await logActivity({
      session,
      action: "content-gen.article.archive",
      targetType: "Article",
      targetId: articleId,
      changes: { transition: "published→archived+tier_3" },
    });
    return { ok: true };
  } catch (e) {
    Sentry.captureException(e, { tags: { area: "content-gen", action: "archiveArticle" } });
    throw e;
  }
}

// ============================================================
// Restore archived (P1-9 R5)
// ============================================================

export async function unarchiveArticle(articleId: string): Promise<ResultatAction> {
  const session = await requireAdmin();
  // Sprint Final P1-3 — Zod runtime validation.
  ArticleIdSchema.parse(articleId);
  try {
    const article = await prisma.article.findUnique({
      where: { id: articleId },
      include: { translations: { where: { locale: "fr" }, take: 1 } },
    });
    if (!article) return { ok: false, message: MESSAGES_GESTE.introuvable };
    if (article.status !== "archived") {
      return { ok: false, message: MESSAGES_GESTE.pas_archive };
    }

    const t = article.translations[0];

    // Q15 : le désarchivage remet le contenu en ligne. Même porte manuelle que l'édition :
    // B01 (doctrine) et B03 (faits canoniques) bloquent, le reste est un avertissement.
    if (t) {
      const porte = await controlerMiseAJourPorte(
        {
          articleId,
          contentType: article.isNews ? "blog_from_rss" : "blog_article",
          titre: t.title,
          metaDescription: t.metaDescription,
          corpsHtml: t.body,
          datePublished: article.publishedAt?.toISOString() ?? null,
          dateModified: null,
          corpsDejaPublie: t.body,
          miseAJourDeLaPageProprietaire: true,
        },
        "manuel",
      );
      if (porte.action === "retenir") {
        // Refus de la porte : renvoyé avec sa raison, aucune écriture (pas de contournement).
        return {
          ok: false,
          message: `Remise en ligne refusée par la porte qualité : ${porte.raison}`,
        };
      }
    }

    // Gardé sur « archivé » : deux clics ou un article remis en ligne entre-temps ne sont pas écrasés.
    const remis = await prisma.article.updateMany({
      where: { id: articleId, status: "archived" },
      data: {
        status: "published",
        indexationTier: "tier_2_noindex_follow", // restore en tier-2 par sécurité
      },
    });
    if (remis.count === 0) return { ok: false, message: MESSAGES_GESTE.pas_archive };
    if (t) {
      revalidatePath(`/fr/blog/${t.slug}`);
      if (article.isNews) revalidatePath(`/fr/actualites/${t.slug}`);
      revalidatePath("/sitemap.xml");
      revalidatePath("/sitemap-news.xml");
      // Comme à l'archivage : sans purge, le CDN garde la page « Ressource retirée ».
      await purgerArticleRetire({ slug: t.slug, isNews: article.isNews }, "article-unarchive");
      await rafraichirFaqDeLArticle(articleId, "article-unarchive");
    }
    revalidatePath(`${adminBase()}/publications`);
    await logActivity({
      session,
      action: "content-gen.article.unarchive",
      targetType: "Article",
      targetId: articleId,
      changes: { transition: "archived→published+tier_2" },
    });
    return { ok: true };
  } catch (e) {
    Sentry.captureException(e, { tags: { area: "content-gen", action: "unarchiveArticle" } });
    throw e;
  }
}

// ============================================================
// Suppression définitive (P0/D6 — destructif, double-confirm UI)
// ============================================================

export async function deleteArticle(
  articleId: string,
  confirmation: string,
): Promise<ResultatAction> {
  const session = await requireAdmin();
  const refus = refusEditeur(session.role);
  if (refus) return refus;
  // Sprint Final P1-3 — Zod runtime validation.
  ArticleIdSchema.parse(articleId);
  if (!DeleteArticleConfirmationSchema.safeParse(confirmation).success) {
    return { ok: false, message: "Saisissez SUPPRIMER pour confirmer la suppression." };
  }
  // Anti-clic accidentel : impose une chaîne de confirmation côté UI.
  if (confirmation !== "SUPPRIMER" && confirmation !== "DELETE") {
    return { ok: false, message: "Saisissez SUPPRIMER pour confirmer la suppression." };
  }

  try {
    const article = await prisma.article.findUnique({
      where: { id: articleId },
      include: { translations: { where: { locale: "fr" }, take: 1 } },
    });
    if (!article) return { ok: false, message: "Cet article n'existe plus." };

    // Cascade Prisma : ArticleTranslation supprimée (onDelete: Cascade).
    // FAQ.parentArticleId → SetNull (préserve les Q/R post-process). Sans parent, une question
    // redeviendrait publique : elle est archivée d'abord (rien n'est supprimé).
    // ContentCitation.articleId → SetNull.
    // ContentGenJob.outputBlogPostId reste (audit trail).
    const adressesFaq = await adressesFaqDeLArticle(articleId);
    await prisma.$transaction([
      prisma.fAQ.updateMany({
        where: { parentArticleId: articleId, status: "published" },
        data: { status: "archived" },
      }),
      prisma.article.delete({ where: { id: articleId } }),
    ]);

    const t = article.translations[0];
    if (t) {
      revalidatePath(`/fr/blog/${t.slug}`);
      if (article.isNews) revalidatePath(`/fr/actualites/${t.slug}`);
      revalidatePath("/sitemap.xml");
      revalidatePath("/sitemap-news.xml");
      await purgerArticleRetire({ slug: t.slug, isNews: article.isNews }, "article-delete");
      await rafraichirFaqDeLArticle(articleId, "article-delete", adressesFaq);
      // Audit indexation 2026-05-15 P0-6 — delete = disparition définitive. Signal
      // Google `URL_DELETED` pour désindexation rapide (la table DB est purgée,
      // la page renvoie 404 ; les pages archived renvoient 410, cf. P0-7).
      await pingIndexing(article.id, t.slug, article.isNews, "delete");
    }
    revalidatePath(`${adminBase()}/publications`);
    await logActivity({
      session,
      action: "content-gen.article.delete",
      targetType: "Article",
      targetId: articleId,
      changes: { destructive: true, isNews: article.isNews },
    });
    return { ok: true };
  } catch (e) {
    Sentry.captureException(e, { tags: { area: "content-gen", action: "deleteArticle" } });
    throw e;
  }
}

// ============================================================
// Rollback (P1-8 R1) — V1 = unpublish + revert tier
// ============================================================

/**
 * Rollback Article publié : repasse en `draft` + `tier_3` (caché des sitemaps
 * + robots noindex). Pas de versioning history V1 (table ContentPublication
 * snapshot reportée V2). Will pourra re-générer le contenu ou éditer.
 *
 * Pour conserver l'historique de publication, on garde `publishedAt`
 * inchangé (sert d'audit trail) mais `status='draft'` + `tier_3`.
 */
export async function rollbackArticle(articleId: string): Promise<ResultatAction> {
  const session = await requireAdmin();
  // Sprint Final P1-3 — Zod runtime validation.
  ArticleIdSchema.parse(articleId);
  try {
    const article = await prisma.article.findUnique({
      where: { id: articleId },
      include: { translations: { where: { locale: "fr" }, take: 1 } },
    });
    if (!article) return { ok: false, message: MESSAGES_GESTE.introuvable };
    if (article.status !== "published") {
      return { ok: false, message: MESSAGES_GESTE.pas_en_ligne };
    }

    await prisma.article.update({
      where: { id: articleId },
      data: {
        status: "draft",
        indexationTier: "tier_3_noindex_nofollow",
        promotedAt: null,
      },
    });

    const t = article.translations[0];
    if (t) {
      revalidatePath(`/fr/blog/${t.slug}`);
      if (article.isNews) revalidatePath(`/fr/actualites/${t.slug}`);
      revalidatePath("/sitemap.xml");
      revalidatePath("/sitemap-news.xml");
      await purgerArticleRetire({ slug: t.slug, isNews: article.isNews }, "article-rollback");
      await rafraichirFaqDeLArticle(articleId, "article-rollback");
      // Audit indexation 2026-05-15 P0-6 — rollback published→draft+tier_3 = page
      // sort du sitemap indexable. Signal Google `URL_DELETED`.
      await pingIndexing(article.id, t.slug, article.isNews, "delete");
    }
    revalidatePath(`${adminBase()}/publications`);
    await logActivity({
      session,
      action: "content-gen.article.rollback",
      targetType: "Article",
      targetId: articleId,
      changes: { transition: "published→draft+tier_3" },
    });
    return { ok: true };
  } catch (e) {
    Sentry.captureException(e, { tags: { area: "content-gen", action: "rollbackArticle" } });
    throw e;
  }
}

// ============================================================
// Thumbs feedback (P0-11 — D-P5-8, V5-08)
// ============================================================

export interface SubmitFeedbackInput {
  readonly articleId: string;
  readonly type: "thumbs_up" | "thumbs_down";
  readonly comment?: string;
}

export interface SubmitFeedbackResult {
  readonly created: boolean;
  readonly message: string;
}

/**
 * Enregistre un feedback thumbs up/down sur un article publié.
 *
 * Protection doublon : 1 feedback par (articleId × userId). Si un feedback
 * existe déjà pour ce binôme, on throw `feedback_already_submitted` pour que
 * l'UI puisse afficher un état "déjà voté".
 *
 * Le `userId` est l'email admin (session.userId = cuid DB ; session.email pour
 * lisibilité dans l'audit log). On stocke session.userId en colonne `user_id`
 * pour rester cohérent avec le schéma existant (VARCHAR 255).
 */
export async function submitArticleFeedback(
  input: SubmitFeedbackInput,
): Promise<SubmitFeedbackResult> {
  const session = await requireAdmin();
  // P0-11 — Zod runtime validation.
  SubmitFeedbackInputSchema.parse(input);

  // Protection doublon : vérifie si un feedback existe déjà pour cet articleId + userId.
  try {
    const existing = await prisma.articleFeedback.findFirst({
      where: { articleId: input.articleId, userId: session.userId },
      select: { id: true },
    });
    if (existing) {
      throw new Error("feedback_already_submitted");
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (prisma as any).articleFeedback.create({
      data: {
        articleId: input.articleId,
        userId: session.userId,
        type: input.type,
        comment: input.comment ?? null,
      },
    });

    await logActivity({
      session,
      action: "content-gen.article.feedback",
      targetType: "Article",
      targetId: input.articleId,
      changes: { type: input.type, hasComment: Boolean(input.comment) },
    });

    return { created: true, message: "feedback_recorded" };
  } catch (e) {
    Sentry.captureException(e, { tags: { area: "content-gen", action: "submitArticleFeedback" } });
    throw e;
  }
}
