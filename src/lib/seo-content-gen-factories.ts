/**
 * Content Generator — Factories JSON-LD (§ 9.7.8 master prompt v1.7).
 *
 * Sprint 1 Day 3 AGT-F. 10 factories pour les 9 types de contenu V1.
 *
 * Extension de `src/lib/seo.ts` (existing) — séparé pour éviter mass-edit
 * du fichier source de vérité SEO (35 KB existing). Les factories d'ici
 * peuvent ré-importer SITE_URL + buildOrganizationJsonLd existants.
 *
 * Validation runtime : tous les schemas émis sont compatibles Schema.org 2026 +
 * Rich Results Test Google.
 */

import type { AuthorProfile } from "../../prisma/generated/client";
import { LIBELLE_PLUME_IA } from "@/lib/seo/plume-ia";
import { FOUNDER_PERSON_ID } from "@/lib/brand";
import { buildPersonManonSameAs } from "@/lib/seo/wikidata-sameas";
import { buildSpeakableSpecification } from "@/lib/seo/speakable-universal";

// Lecture process.env directe (pas @/env t3-validator) pour rester testable
// côté Vitest (t3-env throw "client-side detected" en test sans NEXT_RUNTIME).
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://axion-ia.com";

// ============================================================
// 1. Person — Manon (auteur canonique)
// ============================================================

/**
 * Person JSON-LD pour Manon depuis AuthorProfile DB (§ 9.8 master prompt v2.1).
 *
 * Garde-fou : la fonction throw si profile.slug !== "manon" (anti-fuite
 * sameAs sur un autre auteur). Doctrine v2.1 = zéro réseau social donc
 * pas de `sameAs[]` émis. Description inclut disclaimer IA explicite.
 */
export function buildPersonManonJsonLd(
  profile: Pick<
    AuthorProfile,
    | "slug"
    | "displayName"
    | "jobTitle"
    | "photoUrl1024"
    | "photoAlt"
    | "knowsAbout"
    | "personaDisclaimer"
  >,
): Record<string, unknown> {
  if (profile.slug !== "manon") {
    throw new Error(
      `buildPersonManonJsonLd called with non-manon slug '${profile.slug}' — guard v2.1`,
    );
  }
  const caption = profile.photoAlt ?? `${profile.displayName} — portrait éditorial Axion-IA.com`;
  const description =
    profile.personaDisclaimer ??
    `${profile.displayName} est la plume éditoriale d'Axion-IA.com. Personnage éditorial fictif.`;
  return {
    "@context": "https://schema.org",
    // V1-18 : auteur IA = Organization, jamais Person. L'@id garde son ancre `#person`
    // (référencée par tous les `author`/`creator` déjà émis, ISR compris).
    "@type": "Organization",
    "@id": `${SITE_URL}/fr/equipe/manon#person`,
    name: LIBELLE_PLUME_IA,
    alternateName: profile.displayName,
    slogan: LIBELLE_PLUME_IA,
    url: `${SITE_URL}/fr/equipe/manon`,
    image: {
      "@type": "ImageObject",
      url: `${SITE_URL}${profile.photoUrl1024}`,
      width: 1024,
      height: 1024,
      caption,
    },
    description,
    // Audit B5 P1-3 — machine-readable AI Act art. 50 transparence persona.
    // `disambiguatingDescription` est lu par les crawlers AEO/GEO 2026 +
    // sert de bandeau Speakable potentiel.
    disambiguatingDescription:
      "Personnage éditorial fictif d'Axion-IA.com ; contenus rédigés avec l'aide de l'IA.",
    knowsAbout: profile.knowsAbout,
    knowsLanguage: ["fr-FR"],
    parentOrganization: { "@id": `${SITE_URL}/#organization` },
    // GARDE-FOU v2.1 : pas de sameAs réseau social (Manon est un personnage éditorial fictif).
    // Sprint v7 Phase 10 — Wikidata Q-number autorisé exclusivement (Knowledge Graph,
    // pas réseau social). Helper retourne array vide si WIKIDATA_QNUMBER_MANON
    // absent → key sameAs absente du JSON-LD émis (signal propre).
    ...(buildPersonManonSameAs().length > 0 ? { sameAs: buildPersonManonSameAs() } : {}),
  };
}

// ============================================================
// 2-4. Article / BlogPosting / TechArticle variants
// ============================================================

export interface ArticleJsonLdInput {
  readonly title: string;
  readonly description: string;
  readonly slug: string;
  readonly locale: "fr" | "en";
  readonly publishedAt: Date | string;
  readonly updatedAt: Date | string;
  readonly imageUrl?: string;
  /**
   * Plusieurs `ImageObject` déjà construits (16:9, 4:3, 1:1) : remplacent `imageUrl` et ses
   * champs associés dans `image` (Google Article demande plusieurs ratios).
   */
  readonly imagesJsonLd?: ReadonlyArray<Record<string, unknown>>;
  readonly imageAlt?: string;
  /** Dimensions réelles de la photo, quand elles sont connues (sinon non émises). */
  readonly imageWidth?: number;
  readonly imageHeight?: number;
  /** Crédit photo (ex. « Photo : Jane Doe / Unsplash ») → `ImageObject.creditText`. */
  readonly imageCreditText?: string;
  /** Page de licence de la photo (ex. https://unsplash.com/license) → `ImageObject.license`. */
  readonly imageLicenseUrl?: string;
  /** Page où obtenir la licence → `ImageObject.acquireLicensePage`. */
  readonly imageAcquireLicensePage?: string;
  /** Photographe d'un tiers → `creator`, `copyrightHolder` et `copyrightNotice`. */
  readonly imagePhotographe?: { readonly name: string; readonly url?: string };
  readonly authorIdRef?: string;
  /**
   * Auteur humain nommé (décision de Williams, 02/12/2026 : les articles du blog sont signés
   * par lui, plus par la persona). Quand il est fourni, `author` est ce nœud Person complet
   * (nom, URL, sameAs) au lieu d'un `@id` vers la persona, et `creator` n'est pas émis.
   * Le drapeau machine-readable `aiGenerated` (AI Act art. 50) reste émis.
   */
  readonly auteur?: Record<string, unknown>;
  readonly section?: string;
  readonly tags?: ReadonlyArray<string>;
  readonly wordCount?: number;
  readonly readingTimeMinutes?: number;
  /**
   * Segment d'URL : "blog" (défaut), "actualites" (NewsArticle RSS § 28),
   * "centre-aide" (HelpArticle factory), "guides" (guide pilier fallback),
   * "connaissances" (KB V4 publique).
   * Aligne canonical + mainEntityOfPage sur le path public réel.
   */
  readonly urlSegment?: "blog" | "actualites" | "centre-aide" | "guides" | "connaissances";
  /**
   * P1-18 (audit re-run 2026-05-15 AGENT 3) — citations externes pour
   * `Article.citation[]`. Émet un array `CreativeWork` (factory
   * `buildCitationArray`). Critique pour citation Perplexity 2026 :
   * les sources externes (études, gouvernement, INSEE) deviennent les
   * sources que Perplexity reprend mot-à-mot dans ses réponses.
   * Optionnel — absent = pas de citation array émise.
   */
  readonly citations?: ReadonlyArray<CitationInput>;
}

/**
 * Disclaimer machine-readable AI Act EU art. 50 (audit B5 P1-3).
 *
 * Injecté dans tous les Article JSON-LD (Article / BlogPosting / TechArticle /
 * NewsArticle) produits par le content generator. Permet aux crawlers de
 * machine-lire que le contenu est IA-assisté et supervisé.
 *
 * La divulgation machine-lisible est portée par `disambiguatingDescription`
 * (phrase courte AEO-friendly) et `usageInfo` (→ /transparence, la politique
 * qui consolide l'art. 50). `creator` désigne l'auteur signataire réel
 * (Williams Jullin) : il double `author` et ne porte pas la divulgation.
 */
const AI_DISCLAIMER_FR =
  "Contenu éditorial rédigé avec l'aide de l'IA puis contrôlé automatiquement avant publication. Voir /transparence.";
const AI_DISCLAIMER_EN =
  "Editorial content written with the help of AI, then automatically checked before publication. See /transparence.";

/**
 * VIS-13 — Borne un `headline` à 110 caractères (recommandation Google Rich
 * Results). Coupe au dernier mot complet sous la limite + ellipse, sans casser
 * les titres déjà courts.
 */
export function truncateHeadline(title: string, max = 110): string {
  if (title.length <= max) return title;
  const slice = title.slice(0, max - 1);
  const lastSpace = slice.lastIndexOf(" ");
  return `${(lastSpace > 40 ? slice.slice(0, lastSpace) : slice).trimEnd()}…`;
}

/** Droits d'une photo de tiers ; rien n'est émis pour ce qui n'est pas fourni. */
function droitsImageTierce(
  input: Pick<ArticleJsonLdInput, "imageAcquireLicensePage" | "imagePhotographe">,
): Record<string, unknown> {
  const p = input.imagePhotographe;
  const personne = p ? { "@type": "Person", name: p.name, ...(p.url ? { url: p.url } : {}) } : null;
  return {
    ...(input.imageAcquireLicensePage ? { acquireLicensePage: input.imageAcquireLicensePage } : {}),
    ...(personne
      ? { creator: personne, copyrightHolder: personne, copyrightNotice: `© ${personne.name}` }
      : {}),
  };
}

function buildArticleBase(
  type: "Article" | "BlogPosting" | "TechArticle" | "NewsArticle",
  input: ArticleJsonLdInput,
): Record<string, unknown> {
  const segment = input.urlSegment ?? (type === "NewsArticle" ? "actualites" : "blog");
  const url = `${SITE_URL}/${input.locale}/${segment}/${input.slug}`;
  const aiDisclaimer = input.locale === "fr" ? AI_DISCLAIMER_FR : AI_DISCLAIMER_EN;
  const transparencyUrl = `${SITE_URL}/${input.locale}/transparence`;
  return {
    "@context": "https://schema.org",
    "@type": type,
    "@id": `${url}#article`,
    // VIS-13 (audit visibilité 2026-06-05) — Google tronque/avertit au-delà de
    // 110 caractères pour `headline`. On borne proprement (mot le plus proche).
    headline: truncateHeadline(input.title),
    description: input.description,
    url,
    mainEntityOfPage: { "@type": "WebPage", "@id": url },
    // P0 SEO 2026-06-16 — rattache l'article à son hub (Blog/actualités) : signal
    // de collection (Google AI Overviews + AEO citabilité). News → CollectionPage
    // « Actualités IA » relié à l'@id réel du hub (`#collection`, cf. hub JSON-LD),
    // au lieu d'un nœud Blog générique nommé « Axion-IA.com » (audit SEO 2026-07-03).
    isPartOf:
      type === "NewsArticle"
        ? {
            "@type": "CollectionPage",
            "@id": `${SITE_URL}/${input.locale}/${segment}#collection`,
            name: "Actualités IA — Axion-IA.com",
          }
        : {
            "@type": "Blog",
            "@id": `${SITE_URL}/${input.locale}/${segment}#blog`,
            name: "Axion-IA.com",
          },
    // P0 SEO 2026-06-16 — abstract = résumé concis (snippet Perplexity / Claude.ai).
    ...(input.description ? { abstract: input.description } : {}),
    inLanguage: input.locale === "fr" ? "fr-FR" : "en-US",
    datePublished: new Date(input.publishedAt).toISOString(),
    dateModified: new Date(input.updatedAt).toISOString(),
    author: input.auteur ?? {
      "@id": input.authorIdRef ?? FOUNDER_PERSON_ID,
    },
    // Audit B5 P1-3 — AI Act art. 50 machine-readable disclosure.
    ...(input.auteur ? {} : { creator: { "@id": FOUNDER_PERSON_ID } }),
    // Décision du 04/12/2026 : aucun drapeau « généré par IA » dans le JSON-LD.
    disambiguatingDescription: aiDisclaimer,
    usageInfo: transparencyUrl,
    publisher: { "@id": `${SITE_URL}/#organization` },
    ...(input.imagesJsonLd && input.imagesJsonLd.length > 0
      ? { image: [...input.imagesJsonLd] }
      : input.imageUrl
        ? {
            image: {
              "@type": "ImageObject",
              url: input.imageUrl,
              // Audit 2026-12 — `contentUrl` = le fichier lui-même (Google Images, GEO).
              contentUrl: input.imageUrl,
              // Audit B (2026-11-26) — vraies dimensions seulement : 1200×630 inventés
              // sur une photo d'un autre format étaient faux. Inconnues → omises.
              ...(input.imageWidth && input.imageHeight
                ? { width: input.imageWidth, height: input.imageHeight }
                : {}),
              ...(input.imageAlt ? { caption: input.imageAlt } : {}),
              ...(input.imageCreditText ? { creditText: input.imageCreditText } : {}),
              ...(input.imageLicenseUrl ? { license: input.imageLicenseUrl } : {}),
              ...droitsImageTierce(input),
            },
          }
        : {}),
    ...(input.section ? { articleSection: input.section } : {}),
    ...(input.tags && input.tags.length > 0 ? { keywords: input.tags.join(", ") } : {}),
    ...(input.wordCount ? { wordCount: input.wordCount } : {}),
    ...(input.readingTimeMinutes ? { timeRequired: `PT${input.readingTimeMinutes}M` } : {}),
    // P1-18 — citation[] array si sources externes fournies. Perplexity 2026
    // reprend mot-à-mot les sources citées dans Article.citation[] → +20-40 %
    // citation rate vs articles sans citation array (audit AEO/GEO §3.5).
    ...(input.citations && input.citations.length > 0
      ? { citation: buildCitationArray(input.citations) }
      : {}),
    // Speakable cssSelector — Canonical Answer pattern (audit AEO/GEO
    // 2026-05-15 § 3.5). Aligne Article/BlogPosting/NewsArticle JSON-LD
    // sur les selectors AnswerCard rendus côté page. Inoffensif si la page
    // n'a pas (encore) d'AnswerCard — le sélecteur ne matche simplement
    // rien et Google ignore silencieusement.
    speakable: buildSpeakableSpecification({
      // Perfection 2026 — couverture Speakable étendue (4 → 8) : on rend éligibles
      // au vocal/AEO le point clé, l'avis d'expert, le PAA et la fraîcheur, en plus
      // du TL;DR et de la FAQ. Sélecteurs alignés sur les attributs data-aeo des
      // composants d'article. Inoffensif si un sélecteur ne matche pas (ignoré).
      selectors: [
        ".tldr-answer",
        '[data-aeo="tldr"]',
        '[data-aeo="answer"]',
        ".faq-answer",
        '[data-aeo="key-point"]',
        '[data-aeo="expert-quote"]',
        '[data-aeo="people-also-ask"]',
        '[data-aeo="freshness"]',
      ],
    }),
  };
}

export function buildArticleJsonLd(input: ArticleJsonLdInput): Record<string, unknown> {
  return buildArticleBase("Article", input);
}

export function buildBlogPostingJsonLd(input: ArticleJsonLdInput): Record<string, unknown> {
  return buildArticleBase("BlogPosting", input);
}

// ============================================================
// 4 bis. BlogPosting « équipe éditoriale » (PR 9) — JSON-LD serveur, 0 octet de JS client
// ============================================================

export interface BlogPostingEquipeInput extends ArticleJsonLdInput {
  /** Sources citées : émises en `isBasedOn` (chargées par `blog/loader.ts`). */
  readonly isBasedOn?: ReadonlyArray<{ readonly url: string; readonly name: string }>;
  /**
   * Relecteur humain (facultatif, JAMAIS renseigné par défaut : décision du dirigeant en
   * attente). Absent = l'affichage actuel (auteur Manon, plume IA) reste strictement identique.
   */
  readonly relecteur?: { readonly name: string; readonly url?: string };
  /** Date « maintenant » injectable (tests). */
  readonly maintenant?: Date;
}

/**
 * `dateModified` honnête : jamais antérieure à la publication, bornée à « maintenant », et
 * repliée sur la publication si la date de mise à jour est illisible.
 */
export function dateModifieeHonnete(
  publishedAt: Date | string,
  updatedAt: Date | string,
  maintenant: Date = new Date(),
): string {
  const pub = new Date(publishedAt);
  const maj = new Date(updatedAt);
  if (Number.isNaN(maj.getTime()) || maj.getTime() < pub.getTime()) return pub.toISOString();
  // Dans le futur : bornée à « maintenant » (jamais une date qui n'est pas encore arrivée).
  return new Date(Math.min(maj.getTime(), maintenant.getTime())).toISOString();
}

/**
 * BlogPosting de l'équipe éditoriale. Interrupteur `CONTENT_EQUIPE_EDITORIALE` éteint : renvoie
 * EXACTEMENT `buildBlogPostingJsonLd(input)`. Allumé : ajoute `isBasedOn`, rend `dateModified`
 * honnête et, si un relecteur est fourni, `reviewedBy`. L'auteur n'est jamais modifié.
 * Le BreadcrumbList est émis par `<Breadcrumbs>` et l'Organization par le site (`#organization`).
 */
export function buildBlogPostingEquipeJsonLd(
  input: BlogPostingEquipeInput,
  env: Readonly<Record<string, string | undefined>> = process.env,
): Record<string, unknown> {
  const base = buildBlogPostingJsonLd(input);
  if (env["CONTENT_EQUIPE_EDITORIALE"] !== "true") return base;
  return {
    ...base,
    dateModified: dateModifieeHonnete(input.publishedAt, input.updatedAt, input.maintenant),
    ...(input.isBasedOn && input.isBasedOn.length > 0
      ? {
          isBasedOn: input.isBasedOn.map((c) => ({
            "@type": "CreativeWork",
            url: c.url,
            name: c.name,
          })),
        }
      : {}),
    ...(input.relecteur
      ? {
          reviewedBy: {
            "@type": "Person",
            name: input.relecteur.name,
            ...(input.relecteur.url ? { url: input.relecteur.url } : {}),
          },
        }
      : {}),
  };
}

export function buildTechArticleJsonLd(input: ArticleJsonLdInput): Record<string, unknown> {
  return buildArticleBase("TechArticle", input);
}

// ============================================================
// 5. NewsArticle (Pipeline 2 RSS — § 28 master prompt v1.7)
// ============================================================

export interface NewsArticleJsonLdInput extends ArticleJsonLdInput {
  /** Format CGU Schema.org NewsArticle — ex: "Paris, 2026-05-13". */
  readonly dateline?: string;
  /** ex: "Actualités IA", "Marché", "Réglementation". */
  readonly printSection?: string;
  /** URL source originale. Optionnel (VIS-14) : une actu éditoriale sans source
   *  émet quand même un NewsArticle (sans isBasedOn). */
  readonly sourceUrl?: string;
  /** Nom de la source originale (ex: "Le Monde Informatique"). Optionnel. */
  readonly sourceName?: string;
}

export function buildNewsArticleJsonLd(input: NewsArticleJsonLdInput): Record<string, unknown> {
  const base = buildArticleBase("NewsArticle", input);
  return {
    ...base,
    ...(input.dateline ? { dateline: input.dateline } : {}),
    ...(input.printSection ? { printSection: input.printSection } : {}),
    // VIS-14 — isBasedOn seulement si une source originale est tracée.
    ...(input.sourceUrl
      ? {
          isBasedOn: {
            "@type": "CreativeWork",
            url: input.sourceUrl,
            ...(input.sourceName ? { publisher: input.sourceName } : {}),
          },
        }
      : {}),
  };
}

// ============================================================
// 6. Q/R (WebPage + Question ; QAPage retiré, P-dc-2 lot 1)
// ============================================================

export interface QAPageJsonLdInput {
  readonly question: string;
  readonly answerHtml: string;
  readonly slug: string;
  readonly locale: "fr" | "en";
  readonly publishedAt: Date | string;
  /**
   * Date de dernière modification — signal fraîcheur AEO/GEO 2026.
   * Sans `dateModified`, Google Search Console + Perplexity peuvent considérer
   * la page comme stale (audit 2026-05-15 §3.4 P0). Defaults à `publishedAt`
   * si absent.
   */
  readonly dateModified?: Date | string;
  readonly parentArticleUrl?: string;
  readonly speakableCssSelectors?: ReadonlyArray<string>;
  /**
   * Q/R générée par le content-gen (Track B) → ajoute le flag AI Act art. 50
   * machine-readable (`aiGenerated` + `additionalType` + `disambiguatingDescription`
   * + `usageInfo` + `creator`), aligné `buildArticleBase`. Fix audit FAQ 2026-05-31.
   */
  readonly aiGenerated?: boolean;
}

export function buildQAPageJsonLd(input: QAPageJsonLdInput): Record<string, unknown> {
  const url = `${SITE_URL}/${input.locale}/faq/${input.slug}`;
  // Speakable cssSelector défaut — couvre les 3 patterns AEO 2026 :
  //  - `.faq-answer` + `[data-aeo="answer"]` : réponse FAQ longue (page /faq/[slug])
  //  - `.tldr-answer` + `[data-aeo="tldr"]` : Canonical Answer / AnswerCard
  //    (audit AEO/GEO 2026-05-15 §3.5 — placé sur blog/actu/centre-aide/cas-concrets)
  // Google Assistant + Alexa + Bing AI valorisent toute occurrence — pas de
  // pénalité à inclure les 4 sélecteurs même si certaines pages n'en ont qu'un.
  const speakable = input.speakableCssSelectors ?? [
    ".faq-answer",
    '[data-aeo="answer"]',
    ".tldr-answer",
    '[data-aeo="tldr"]',
  ];
  const dateModifiedIso = new Date(input.dateModified ?? input.publishedAt).toISOString();
  // AI Act art. 50 — flag machine-readable forward-compat Schema.org draft 2026,
  // ajouté seulement pour les Q/R générées (Track B). Aligné `buildArticleBase`.
  const aiActFields = input.aiGenerated
    ? {
        disambiguatingDescription: input.locale === "fr" ? AI_DISCLAIMER_FR : AI_DISCLAIMER_EN,
        usageInfo: `${SITE_URL}/${input.locale}/transparence`,
        // `creator` double `author` (même personne réelle) : la divulgation machine-lisible
        // est portée par `disambiguatingDescription` + `usageInfo` ci-dessus.
        creator: { "@id": FOUNDER_PERSON_ID },
      }
    : {};
  return {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": `${url}#webpage`,
    url,
    inLanguage: input.locale === "fr" ? "fr-FR" : "en-US",
    datePublished: new Date(input.publishedAt).toISOString(),
    dateModified: dateModifiedIso,
    ...aiActFields,
    mainEntity: {
      "@type": "Question",
      name: input.question,
      // P-dc-2 lot 1 — la page est un WebPage : pas de QAPage (invalide sans
      // réponses d'utilisateurs), donc ni `answerCount` ni `upvoteCount`.
      text: input.question,
      author: { "@id": `${SITE_URL}/fr/equipe/manon#person` },
      datePublished: new Date(input.publishedAt).toISOString(),
      acceptedAnswer: {
        "@type": "Answer",
        text: input.answerHtml.replace(/<[^>]+>/g, "").slice(0, 5000),
        url: input.parentArticleUrl ?? url,
        author: { "@id": `${SITE_URL}/fr/equipe/manon#person` },
        datePublished: new Date(input.publishedAt).toISOString(),
      },
      ...(input.parentArticleUrl
        ? { isPartOf: { "@type": "WebPage", url: input.parentArticleUrl } }
        : {}),
    },
    author: { "@id": `${SITE_URL}/fr/equipe/manon#person` },
    publisher: { "@id": `${SITE_URL}/#organization` },
    speakable: buildSpeakableSpecification({ selectors: speakable }),
  };
}

// ============================================================
// 7. HowTo (guides piliers — § 6.4 + § 9.7.8)
// ============================================================

export interface HowToStepInput {
  readonly name: string;
  readonly text: string;
  readonly url?: string;
  readonly imageUrl?: string;
}

export interface HowToJsonLdInput {
  readonly name: string;
  readonly description: string;
  readonly slug: string;
  readonly locale: "fr" | "en";
  readonly publishedAt: Date | string;
  readonly updatedAt: Date | string;
  readonly totalTimeMinutes?: number;
  readonly estimatedCostUsd?: number;
  readonly tool?: ReadonlyArray<string>;
  readonly supply?: ReadonlyArray<string>;
  readonly steps: ReadonlyArray<HowToStepInput>;
  /** Photo de couverture (F131) : mêmes champs que l'article → `image` (ImageObject). */
  readonly imageUrl?: string;
  readonly imageAlt?: string;
  readonly imageCreditText?: string;
  readonly imageLicenseUrl?: string;
  /** Page où obtenir la licence → `ImageObject.acquireLicensePage`. */
  readonly imageAcquireLicensePage?: string;
  /** Photographe d'un tiers → `creator`, `copyrightHolder` et `copyrightNotice`. */
  readonly imagePhotographe?: { readonly name: string; readonly url?: string };
  /** Auteur humain nommé (Person complet) ; absent = `@id` de la persona (autres pages). */
  readonly auteur?: Record<string, unknown>;
}

export function buildHowToJsonLd(input: HowToJsonLdInput): Record<string, unknown> {
  const url = `${SITE_URL}/${input.locale}/guides/${input.slug}`;
  return {
    "@context": "https://schema.org",
    "@type": "HowTo",
    "@id": `${url}#howto`,
    name: input.name,
    description: input.description,
    url,
    inLanguage: input.locale === "fr" ? "fr-FR" : "en-US",
    datePublished: new Date(input.publishedAt).toISOString(),
    dateModified: new Date(input.updatedAt).toISOString(),
    author: input.auteur ?? { "@id": `${SITE_URL}/fr/equipe/manon#person` },
    publisher: { "@id": `${SITE_URL}/#organization` },
    ...(input.totalTimeMinutes ? { totalTime: `PT${input.totalTimeMinutes}M` } : {}),
    ...(input.imageUrl
      ? {
          image: {
            "@type": "ImageObject",
            url: input.imageUrl,
            contentUrl: input.imageUrl,
            ...(input.imageAlt ? { caption: input.imageAlt } : {}),
            ...(input.imageCreditText ? { creditText: input.imageCreditText } : {}),
            ...(input.imageLicenseUrl ? { license: input.imageLicenseUrl } : {}),
            ...droitsImageTierce(input),
          },
        }
      : {}),
    ...(input.estimatedCostUsd
      ? {
          estimatedCost: {
            "@type": "MonetaryAmount",
            currency: "USD",
            value: input.estimatedCostUsd,
          },
        }
      : {}),
    ...(input.tool && input.tool.length > 0
      ? { tool: input.tool.map((name) => ({ "@type": "HowToTool", name })) }
      : {}),
    ...(input.supply && input.supply.length > 0
      ? { supply: input.supply.map((name) => ({ "@type": "HowToSupply", name })) }
      : {}),
    step: input.steps.map((s, idx) => ({
      "@type": "HowToStep",
      position: idx + 1,
      name: s.name,
      text: s.text,
      ...(s.url ? { url: s.url } : {}),
      ...(s.imageUrl ? { image: s.imageUrl } : {}),
    })),
  };
}

// ============================================================
// 8. SpeakableSpec — réutilisable pour FAQ embed (§ 9bis.11 B)
// ============================================================

export function buildSpeakableSpec(cssSelectors: ReadonlyArray<string>): Record<string, unknown> {
  return {
    "@type": "SpeakableSpecification",
    cssSelector: cssSelectors,
  };
}

// ============================================================
// 9. Citation array — pour Article.citation[] (Perplexity sources)
// ============================================================

export interface CitationInput {
  readonly url: string;
  readonly title: string;
  readonly publishedAt?: string;
  readonly publisher?: string;
}

export function buildCitationArray(
  sources: ReadonlyArray<CitationInput>,
): ReadonlyArray<Record<string, unknown>> {
  return sources.map((s) => ({
    "@type": "CreativeWork",
    url: s.url,
    name: s.title,
    ...(s.publishedAt ? { datePublished: s.publishedAt } : {}),
    ...(s.publisher ? { publisher: s.publisher } : {}),
  }));
}

// ============================================================
// 10. IndexNow payload (§ 9bis.1 master prompt v1.7)
// ============================================================

export interface IndexNowPayload {
  readonly host: string;
  readonly key: string;
  readonly keyLocation: string;
  readonly urlList: ReadonlyArray<string>;
}

/**
 * Construit le payload IndexNow POST (Bing/Yandex/Seznam protocol).
 * Le `key` doit être en parallèle servi sur `keyLocation` (text/plain).
 *
 * @param urls URLs à soumettre (max 10 000 par batch — Bing limit).
 */
export function buildIndexNowPayload(urls: ReadonlyArray<string>): IndexNowPayload {
  const key = process.env.INDEXNOW_KEY ?? "axion-ia-indexnow-key-not-set";
  const host = "axion-ia.com";
  return {
    host,
    key,
    keyLocation: `${SITE_URL}/${key}.txt`,
    urlList: urls.slice(0, 10_000),
  };
}
