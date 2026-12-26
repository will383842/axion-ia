/**
 * Publication en base des articles de blog écrits à la main
 * (`src/content/articles-manuels/<slug>.json`, format : CONSIGNE.md § 2).
 *
 *   tsx scripts/seed-articles-manuels.ts --only=slug1,slug2 [--dry-run | --ecrire] [--remplacer] [--etat]
 *
 * À blanc par défaut : seul `--ecrire` écrit. Un article existant est refusé sans `--remplacer`.
 * Rien n'est écrit tant qu'UN des articles demandés est refusé (format, note < 70, doctrine,
 * formule refusée, soft-404, article existant). Une transaction par article.
 * Aucune suppression : au remplacement, les citations retirées du JSON sont détachées
 * (`articleId` nul) et les anciennes étiquettes restent.
 *
 * L'image `/images/articles/<slug>.png` est servie par le SITE (absente du worker) : sa présence
 * est contrôlée par le test du dépôt et par le workflow, pas ici.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import { Prisma, type PrismaClient } from "../prisma/generated/client";
import { prisma as prismaDuSite } from "../src/lib/prisma";
import { slugify } from "../src/lib/slug";
import { isKbBackendUnifiedFor } from "../src/lib/knowledge/feature-flag";
import { formulesRefuseesTrouvees } from "../src/server/content-gen/brand/formules-refusees";
import { persistArticleEmbedding } from "../src/server/content-gen/dedup/persist-article-embedding";
import { enqueueIndexingForTier1 } from "../src/server/content-gen/indexing/enqueue";
import { resolveCategoryIdForSector } from "../src/server/content-gen/lib/category-mapper";
import { extractAnchorText } from "../src/server/content-gen/links/persist-citations";
import { computeTrustTier, extractDomain } from "../src/server/content-gen/links/trust-tier";
import {
  articlePageSeoDefaults,
  qualityFromScores,
} from "../src/server/content-gen/quality/article-quality";
import { checkDoctrine } from "../src/server/content-gen/quality/doctrine-check";
import { computeReadabilityFr } from "../src/server/content-gen/quality/readability";
import { buildAuxBodyText, computeSeoScore } from "../src/server/content-gen/quality/seo-score";
import { evaluateSoft404 } from "../src/server/content-gen/quality/soft-404-gate";

export const NOTE_MINIMALE = 70;
export const DOSSIER_ARTICLES = "src/content/articles-manuels";

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const BALISES = new Set("p h2 h3 ul ol li strong a table caption thead tbody tr th td".split(" "));

const texte = z.string().trim().min(1);
const urlSource = z
  .string()
  .max(500)
  .regex(/^https:\/\/[^\s`"'<>]+$/, "adresse https attendue, sans espace ni guillemet");

export const schemaArticle = z
  .object({
    n: z.number().int().optional(),
    // `guide-…` serait servi sous /guides et non sous /blog (resolve-article-route).
    slug: z
      .string()
      .max(80)
      .regex(SLUG)
      .refine((s) => !s.startsWith("guide-"), "un slug « guide-… » sort du blog"),
    title: texte.max(255),
    metaTitle: texte.max(60),
    metaDescription: texte.max(160),
    motCle: texte,
    searchIntent: z.enum([
      "informational",
      "commercial_investigation",
      "transactional",
      "navigational",
      "local",
      "voice_search",
      "ai_overview",
      "featured_snippet",
    ]),
    forme: z.enum(["guide", "comparatif"]),
    directAnswer: texte,
    bodyHtml: texte,
    faq: z.array(z.object({ question: texte, answer: texte }).strict()).min(1),
    keyTakeaway: texte,
    citations: z.array(
      z
        .object({ title: texte, url: urlSource, editeur: texte, phrase: texte, extrait: texte })
        .strict(),
    ),
    tags: z.array(texte.max(120)).min(1).max(8),
    image: z
      .object({
        titre: texte,
        alt: texte.max(255),
        legende: texte,
        colonnes: z.array(z.string()),
        lignes: z.array(z.array(z.string())),
      })
      .strict(),
    /** Rubrique du blog, comme le secteur d'un job. */
    serviceSector: z.enum([
      "interventions_formations",
      "un_a_un",
      "audits",
      "implementations",
      "sites_web_augmentes",
    ]),
    notes: z.string().optional(),
  })
  .strict()
  .superRefine((a, ctx) => {
    const refus = (message: string) =>
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["bodyHtml"], message });
    for (const m of a.bodyHtml.matchAll(/<\/?([a-zA-Z][a-zA-Z0-9]*)([^>]*)>/g)) {
      const balise = (m[1] ?? "").toLowerCase();
      const attributs = (m[2] ?? "").replace(/\/$/, "").trim();
      if (!BALISES.has(balise)) refus(`balise <${balise}> non autorisée`);
      else if (balise !== "a" && attributs) refus(`attribut interdit sur <${balise}>`);
    }
    for (const m of a.bodyHtml.matchAll(/<a\b([^>]*)>/gi)) {
      if (!/^\s*href="(?:\/fr\/|https:\/\/)[^"\s]*"\s*$/.test(m[1] ?? "")) {
        refus(`lien à écrire <a href="/fr/…"> ou <a href="https://…"> : ${m[0].slice(0, 80)}`);
      }
    }
    if (a.forme === "comparatif") {
      // Le gabarit comparatif du site affirme au lecteur que la page ne porte aucun prix.
      if (JSON.stringify([a.bodyHtml, a.faq, a.directAnswer, a.keyTakeaway]).includes("€")) {
        refus("un comparatif ne porte aucun prix");
      }
      if (!/<table>/i.test(a.bodyHtml)) refus("un comparatif exige un tableau");
    }
  });

export type ArticleManuel = z.infer<typeof schemaArticle>;

export function lireArticle(slug: string, dossier: string): ArticleManuel {
  const brut: unknown = JSON.parse(readFileSync(path.join(dossier, `${slug}.json`), "utf8"));
  const lu = schemaArticle.safeParse(brut);
  if (!lu.success) {
    const details = lu.error.issues.map((i) => `${i.path.join(".")} : ${i.message}`).join(" ; ");
    throw new Error(`format invalide (${details})`);
  }
  if (lu.data.slug !== slug) throw new Error(`le slug du fichier (${lu.data.slug}) diffère`);
  return lu.data;
}

/**
 * Le nettoyage HTML du site retire `<caption>` en laissant son texte dans le tableau :
 * le titre du tableau est donc écrit en paragraphe juste avant.
 */
export function corpsPourLeSite(html: string): string {
  return html.replace(
    /<table>\s*<caption>([\s\S]*?)<\/caption>/gi,
    "<p><strong>$1</strong></p>\n<table>",
  );
}

/**
 * Phrases officielles de la Journée IA qui portent un montant autre que son prix (garantie,
 * déduction). Le contrôle des prix n'admet que 1 490 € : il les prendrait pour des tarifs.
 * Seule la phrase EXACTE est tolérée (apostrophes et espaces insécables près).
 */
const PHRASES_OFFICIELLES = [
  "Au moins 10 000 € de gains identifiés par an. Sinon, la journée est remboursée intégralement.",
  "Ces 10 000 € ne sont pas une promesse de résultat : ce sont des gains identifiés chez vous et chiffrés dans le rapport.",
];
const DEDUCTION =
  "Le prix de la journée déduit, une seule fois, d'une mise en place d'au moins 5 000 € HT signée dans les 60 jours";
const LIMITE_DEDUCTION = "sur la mise en service seulement, jamais sur une formation";

const motif = (phrase: string) =>
  new RegExp(
    phrase
      .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
      .replace(/'/g, "['’]")
      .replace(/ /g, "[ \\u00a0\\u202f]"),
    "g",
  );

/** Le texte sans ces phrases, pour le SEUL contrôle de doctrine. */
export function sansPhrasesOfficielles(texte: string): string {
  // La déduction n'est tolérée que si sa limite est dite dans le même article.
  const tolerees = motif(LIMITE_DEDUCTION).test(texte)
    ? [...PHRASES_OFFICIELLES, DEDUCTION]
    : PHRASES_OFFICIELLES;
  return tolerees.reduce((t, phrase) => t.replace(motif(phrase), " "), texte);
}

const imageDe = (slug: string) => `/images/articles/${slug}.png`;

/** Un article du robot (ou d'un autre script) ne se réécrit jamais, même avec --remplacer. */
function pasDeCeScript(
  slug: string,
  article: { readonly generatedByJobId: string | null; readonly featuredImage: string | null },
): boolean {
  return article.generatedByJobId !== null || article.featuredImage !== imageDe(slug);
}

export async function evaluerArticle(a: ArticleManuel) {
  const bodyHtml = corpsPourLeSite(a.bodyHtml);
  const bodyText = bodyHtml
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const wordCount = bodyText.split(/\s+/).filter((w) => w.length > 0).length;
  const readability = computeReadabilityFr(bodyText);
  const tousLesTextes = [
    a.title,
    a.metaTitle,
    a.metaDescription,
    a.directAnswer,
    bodyText,
    ...a.faq.flatMap((q) => [q.question, q.answer]),
    a.keyTakeaway,
    a.image.alt,
    ...a.tags,
  ].join("\n");
  const doctrine = await checkDoctrine(sansPhrasesOfficielles(tousLesTextes));
  const formules = formulesRefuseesTrouvees(tousLesTextes).map((f) => f.formule.formule);
  const seo = computeSeoScore({
    title: a.title,
    metaDescription: a.metaDescription,
    bodyHtml,
    bodyText,
    auxBodyText: buildAuxBodyText({
      directAnswer: a.directAnswer,
      faq: a.faq.map((q) => ({ q: q.question, a: q.answer })),
      keyTakeaway: a.keyTakeaway,
    }),
    directAnswer: a.directAnswer,
    faqCount: a.faq.length,
    internalLinkCount: (bodyHtml.match(/<a\b[^>]*href="\/[^"]*"/gi) ?? []).length,
    citationCount: (bodyHtml.match(/<a\b[^>]*href="https?:\/\//gi) ?? []).length,
    primaryKeyword: a.motCle,
    motCleNaturel: true,
    searchIntent: a.searchIntent,
    ...articlePageSeoDefaults(a.slug, "blog_article", { count: 1, withAlt: 1 }),
  });
  const qualityScore = qualityFromScores(seo.score, readability.score, doctrine.passed);
  const soft404 = evaluateSoft404({
    wordCount,
    hasFullLocalBusinessJsonLd: false,
    hasLocalCase: false,
    faqCount: a.faq.length,
  });

  const refus: string[] = [];
  if (qualityScore < NOTE_MINIMALE) refus.push(`note ${qualityScore} < ${NOTE_MINIMALE}`);
  for (const v of doctrine.blockingViolations) refus.push(`doctrine : ${v.pattern} (${v.reason})`);
  for (const f of formules) refus.push(`formule refusée : « ${f} »`);
  if (soft404.isSoft404) refus.push(`soft-404 : ${wordCount} mots`);

  return {
    bodyHtml,
    bodyText,
    wordCount,
    seo,
    readability: readability.score,
    qualityScore,
    refus,
  };
}

export type Evaluation = Awaited<ReturnType<typeof evaluerArticle>>;

function compteRendu(slug: string, e: Evaluation, log: (l: string) => void): void {
  log(
    `${slug} : note ${e.qualityScore} (SEO ${e.seo.score}, lisibilité ${e.readability}), ${e.wordCount} mots`,
  );
  for (const c of e.seo.breakdown.filter((c) => c.got < c.max)) {
    log(`  critère manqué : ${c.criterion} ${c.got}/${c.max}${c.reason ? ` (${c.reason})` : ""}`);
  }
  if (!e.seo.intentAligned) log("  intention de recherche : structure non alignée (indicatif)");
  for (const r of e.refus) log(`  REFUS : ${r}`);
}

export function lireOptions(argv: readonly string[]) {
  let only: string[] = [];
  const drapeaux = new Set<string>();
  for (const arg of argv) {
    if (arg.startsWith("--only=")) only = arg.slice("--only=".length).split(",");
    else if (["--dry-run", "--ecrire", "--remplacer", "--etat"].includes(arg)) drapeaux.add(arg);
    else throw new Error(`option inconnue : ${arg}`);
  }
  if (only.length === 0 || !only.every((s) => SLUG.test(s))) {
    throw new Error("--only=slug1,slug2 est obligatoire (minuscules, chiffres, tirets)");
  }
  if (drapeaux.has("--ecrire") && drapeaux.has("--dry-run")) {
    throw new Error("--ecrire et --dry-run s'excluent");
  }
  return {
    slugs: [...new Set(only)],
    ecrire: drapeaux.has("--ecrire"),
    remplacer: drapeaux.has("--remplacer"),
    etat: drapeaux.has("--etat"),
  };
}

export async function ecrireArticle(
  db: PrismaClient,
  a: ArticleManuel,
  e: Evaluation,
  opts: { readonly remplacer: boolean; readonly maintenant: Date },
): Promise<string> {
  const categoryId = await resolveCategoryIdForSector(a.serviceSector);

  return db.$transaction(async (tx) => {
    const existant = await tx.articleTranslation.findFirst({
      where: { locale: "fr", slug: a.slug },
      select: {
        articleId: true,
        article: { select: { publishedAt: true, generatedByJobId: true, featuredImage: true } },
      },
    });
    if (existant && !opts.remplacer) throw new Error(`${a.slug} existe déjà (--remplacer absent)`);
    if (existant && pasDeCeScript(a.slug, existant.article)) {
      throw new Error(`${a.slug} : l'article en base ne vient pas de ce script`);
    }

    const donnees = {
      status: "published" as const,
      indexationTier: "tier_1_indexable" as const,
      isNews: false,
      readingTime: Math.max(1, Math.round(e.wordCount / 200)),
      qualityScore: e.qualityScore,
      seoScore: e.seo.score,
      readabilityScore: e.readability,
      plagiarismScore: null,
      generatedByJobId: null,
      directAnswer: a.directAnswer,
      faqJson: a.faq,
      keyTakeaway: a.keyTakeaway,
      searchIntent: a.searchIntent,
      featuredImage: imageDe(a.slug),
      featuredImageAltFr: a.image.alt,
      // Un « guide » ici enverrait l'article sous /guides : jamais de valeur.
      templateVariant: null,
      mentionedCities: [],
      ...(categoryId ? { categoryId } : {}),
    };

    const article = existant
      ? await tx.article.update({
          where: { id: existant.articleId },
          data: {
            ...donnees,
            ...(existant.article.publishedAt ? {} : { publishedAt: opts.maintenant }),
            // Restes d'une version précédente qui ne décrivent plus le texte.
            factCheckScore: null,
            editorialScore: null,
            featuredImageAltEn: null,
            featuredImagePhotographerName: null,
            featuredImagePhotographerUrl: null,
            expertQuoteName: null,
            expertQuoteTitle: null,
            expertQuoteText: null,
          },
        })
      : await tx.article.create({ data: { ...donnees, publishedAt: opts.maintenant } });

    for (const nom of a.tags) {
      const slug = slugify(nom);
      if (!slug) continue;
      const tag = await tx.articleTag.upsert({
        where: { slug },
        create: { slug, nameFr: nom, nameEn: nom },
        update: {},
      });
      await tx.articleTagOnArticle.upsert({
        where: { articleId_tagId: { articleId: article.id, tagId: tag.id } },
        create: { articleId: article.id, tagId: tag.id },
        update: {},
      });
    }

    const traduction = {
      title: a.title,
      slug: a.slug,
      body: e.bodyHtml,
      bodyText: e.bodyText,
      metaTitle: a.metaTitle,
      metaDescription: a.metaDescription,
      excerpt: a.metaDescription,
    };
    await tx.articleTranslation.upsert({
      where: { articleId_locale: { articleId: article.id, locale: "fr" } },
      create: { articleId: article.id, locale: "fr", ...traduction },
      update: { ...traduction, bodyJson: Prisma.DbNull, ogImage: null, ogImageAlt: null },
    });

    const citations: string[] = [];
    for (const c of a.citations) {
      const domaine = extractDomain(c.url);
      if (!domaine) continue;
      const id = `manuel-${createHash("sha256").update(`${article.id}|${c.url}`).digest("hex").slice(0, 24)}`;
      const deja = await tx.contentCitation.findUnique({ where: { id }, select: { id: true } });
      const reference = await tx.externalReference.upsert({
        where: { url: c.url },
        create: {
          url: c.url,
          title: c.title,
          publisher: c.editeur,
          publisherDomain: domaine,
          trustTier: computeTrustTier(domaine),
          language: "fr",
          isAlive: true,
          citationCount: 1,
        },
        update: { ...(deja ? {} : { citationCount: { increment: 1 } }) },
        select: { id: true },
      });
      const ancre = (extractAnchorText(e.bodyHtml, c.url) ?? c.title).trim();
      const citation = {
        articleId: article.id,
        externalReferenceId: reference.id,
        anchorText: ancre.slice(0, 300),
        citationContext: c.phrase.slice(0, 500),
      };
      await tx.contentCitation.upsert({
        where: { id },
        create: { id, ...citation },
        update: citation,
      });
      citations.push(id);
    }
    if (existant) {
      await tx.contentCitation.updateMany({
        where: { articleId: article.id, id: { notIn: citations } },
        data: { articleId: null },
      });
    }

    return article.id;
  });
}

/** Suites d'une écriture, comme pour un article du robot. Un échec se lit mais ne bloque pas. */
async function signaler(
  db: PrismaClient,
  articleId: string,
  a: ArticleManuel,
  e: Evaluation,
  remplacement: boolean,
  log: (l: string) => void,
): Promise<void> {
  try {
    const r = await enqueueIndexingForTier1({
      articleId,
      slug: a.slug,
      isNews: false,
      templateVariant: null,
      origin: "content-gen",
      ...(remplacement ? { lifecycleEvent: "update" as const } : {}),
    });
    log(`${a.slug} : IndexNow ${r.indexnowEnqueued ? "demandé" : "non demandé"}.`);
  } catch (err) {
    log(`${a.slug} : IndexNow en échec (${err instanceof Error ? err.name : "erreur"}).`);
  }
  try {
    const r = await persistArticleEmbedding(db, {
      articleId,
      title: a.title,
      metaDescription: a.metaDescription,
      bodyText: e.bodyText,
      bodyHtml: e.bodyHtml,
      provider: "voyage",
    });
    log(`${a.slug} : empreinte anti-doublon ${r.persisted ? "écrite" : `absente (${r.reason})`}.`);
  } catch (err) {
    log(`${a.slug} : empreinte en échec (${err instanceof Error ? err.name : "erreur"}).`);
  }
}

export async function executer(
  argv: readonly string[],
  dep: {
    readonly db?: PrismaClient;
    readonly dossier?: string;
    readonly log?: (ligne: string) => void;
    readonly maintenant?: Date;
  } = {},
): Promise<number> {
  const db = dep.db ?? prismaDuSite;
  const dossier = dep.dossier ?? path.resolve(process.cwd(), DOSSIER_ARTICLES);
  const log = dep.log ?? ((l: string) => console.log(l));
  const opts = lireOptions(argv);
  const existants = () =>
    db.articleTranslation.findMany({
      where: { locale: "fr", slug: { in: opts.slugs } },
      select: {
        slug: true,
        title: true,
        article: {
          select: {
            status: true,
            publishedAt: true,
            qualityScore: true,
            indexationTier: true,
            generatedByJobId: true,
            featuredImage: true,
          },
        },
      },
    });

  if (opts.etat) {
    const lignes = await existants();
    for (const slug of opts.slugs) {
      const t = lignes.find((l) => l.slug === slug);
      log(
        t
          ? `${slug} | ${t.article.status} | ${t.article.indexationTier} | note ${t.article.qualityScore ?? "-"} | ${t.article.publishedAt?.toISOString() ?? "-"} | ${t.title}`
          : `${slug} | absent`,
      );
    }
    return 0;
  }

  const prets: Array<{ a: ArticleManuel; e: Evaluation }> = [];
  let refuses = 0;
  for (const slug of opts.slugs) {
    try {
      const a = lireArticle(slug, dossier);
      const e = await evaluerArticle(a);
      compteRendu(slug, e, log);
      if (e.refus.length > 0) refuses++;
      else prets.push({ a, e });
    } catch (err) {
      refuses++;
      log(`${slug} : REFUS : ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  if (refuses > 0) {
    log(`${refuses} article(s) refusé(s) : rien n'est écrit.`);
    return 1;
  }

  if (isKbBackendUnifiedFor("article")) {
    log("REFUS : le blog lit la base de connaissances (KB_BACKEND_UNIFIED_*), pas Article.");
    return 1;
  }
  const enBase = await existants();
  const presents = enBase.map((l) => l.slug);
  if (presents.length > 0 && !opts.remplacer) {
    log(
      `REFUS : article(s) déjà en base : ${presents.join(", ")}. Rien n'est écrit (--remplacer pour les réécrire).`,
    );
    return 1;
  }

  const etrangers = enBase.filter((l) => pasDeCeScript(l.slug, l.article)).map((l) => l.slug);
  if (etrangers.length > 0) {
    log(`REFUS : pas écrit(s) par ce script : ${etrangers.join(", ")}. Rien n'est écrit.`);
    return 1;
  }

  const maintenant = dep.maintenant ?? new Date();
  for (const { a, e } of prets) {
    const action = presents.includes(a.slug) ? "remplacement" : "création";
    if (!opts.ecrire) {
      log(`${a.slug} : essai à blanc, ${action} non faite.`);
      continue;
    }
    const id = await ecrireArticle(db, a, e, { remplacer: opts.remplacer, maintenant });
    log(`${a.slug} : ${action} faite (article ${id}).`);
    await signaler(db, id, a, e, presents.includes(a.slug), log);
  }
  return 0;
}

if (/seed-articles-manuels\.[cm]?[jt]s$/.test(process.argv[1] ?? "")) {
  executer(process.argv.slice(2))
    .then((code) => {
      process.exitCode = code;
    })
    .catch((err: unknown) => {
      const message = err instanceof Error ? err.message : String(err);
      // Jamais d'adresse de connexion dans le journal.
      console.error(message.replace(/\b(?:postgres(?:ql)?|redis):\/\/\S+/gi, "[adresse masquée]"));
      process.exitCode = 1;
    })
    .finally(() => prismaDuSite.$disconnect().then(() => process.exit()));
}
