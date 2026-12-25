/**
 * KB-6 — Readers unifiés pour pages publiques.
 *
 * Chaque reader exposé sait lire :
 * - depuis `KnowledgeEntry WHERE type=X` si feature flag `KB_BACKEND_UNIFIED_X=1`,
 * - sinon depuis la table legacy correspondante.
 *
 * Retourne un format **uniforme** pour le rendu (façade `KnowledgeEntryFacade`),
 * permettant aux pages publiques d'être indépendantes de la source réelle.
 *
 * Pattern adapter / strangler fig — permet bascule progressive sans casser.
 */

import { LectureBaseIndisponibleError } from "./lecture-indisponible";
import { altFrOuNull } from "@/lib/image-alt-fr";
import { prisma } from "@/lib/prisma";
import { sansDocumentsInternes } from "@/server/content-gen/shared/sans-documents-internes";
import { isKbBackendUnifiedFor, type KbBackendTarget } from "./feature-flag";
import { ALL_GLOSSARY_TERMS_EXTENDED } from "@/content/glossary-extension";
import {
  serviceTagSlug,
  SERVICE_TAG_PREFIX,
  isServiceSlug,
  type ServiceSlug,
} from "@/content/knowledge/services";
import type { KbType, Locale, IndexationTier, Prisma } from "../../../prisma/generated/client";
import { photoMontrable, sansPhotoCachee } from "@/lib/galerie/photo-article-cachee";

/**
 * Façade uniforme pour le rendu public.
 * Indépendante de la source (legacy table ou KnowledgeEntry).
 */
export interface PublicEntryFacade {
  readonly id: string;
  readonly type: KbBackendTarget;
  readonly slug: string;
  readonly title: string;
  readonly excerpt: string | null;
  readonly body: string;
  readonly bodyText: string | null;
  readonly metaTitle: string | null;
  readonly metaDescription: string | null;
  readonly locale: Locale;
  readonly publishedAt: Date | null;
  readonly updatedAt: Date;
  /**
   * P2-3 — URL de l'image hero (Article.featuredImage DB String?).
   * Optionnel : absent pour KnowledgeEntry et les autres types de contenu.
   * La page /blog/[slug] l'utilise pour le rendu <Image priority> LCP.
   */
  readonly featuredImage?: string | null;
  /**
   * Image de partage choisie à la main dans la console
   * (`ArticleTranslation.ogImage`, champ « URL de l'image OG » de `BlogForm`).
   *
   * 🔴 Recensement OG du 2026-08-17 — cette colonne existait, la console
   * l'écrivait, et **aucune page ne la lisait**. `/blog/[slug]` prenait
   * `featuredImage`, `/actualites/[slug]` ne s'en servait que pour le JSON-LD.
   * Le champ était donc une commande morte : on pouvait le remplir sans que
   * l'aperçu partagé bouge d'un pixel. Elle remonte ici pour que
   * `generateMetadata` puisse enfin la préférer à la hero.
   */
  readonly ogImage?: string | null;
  /**
   * Dimensions réelles de `ogImage` quand elles sont connues (asset de la base
   * de connaissances). Une URL saisie à la main n'en a pas : on ne déclare
   * alors aucune dimension plutôt qu'un nombre inventé (cf. `og-format.ts`).
   */
  readonly ogImageWidth?: number | null;
  readonly ogImageHeight?: number | null;
  /**
   * VIS-02 (audit visibilité 2026-06-05) — Tier d'indexation réel de l'Article.
   * Optionnel : absent pour KnowledgeEntry (défaut tier-2 côté loader).
   * Permet à /blog/[slug] de dériver le `<meta robots>` correct (avant ce patch
   * le loader hardcodait tier-2 → un article promu tier-1 restait noindex).
   */
  readonly indexationTier?:
    "tier_1_indexable" | "tier_2_noindex_follow" | "tier_3_noindex_nofollow";
  /**
   * VIS-03 — Réponse directe (featured snippet / snippet 0) générée par le
   * content-gen. Optionnel : null si non générée.
   */
  readonly directAnswer?: string | null;
  /**
   * VIS-08 — Alt sémantique de l'image hero (image-bank), localisé.
   * Optionnel : null si pas d'image / pas d'alt.
   */
  readonly featuredImageAlt?: string | null;
  /**
   * Unsplash hero (Option A 2026-06-16) — attribution photographe CGU §6, posée
   * sur l'Article quand la hero est une photo Unsplash hotlinkée. Optionnel :
   * null pour image-bank (le crédit est alors dérivé de l'ImageAsset côté loader).
   */
  readonly featuredImagePhotographerName?: string | null;
  readonly featuredImagePhotographerUrl?: string | null;
  /**
   * Maillage ville (2026-06-21) — villes mentionnées de l'Article content-gen,
   * pour le lien retour article → page /implantations. Optionnel : absent pour
   * KnowledgeEntry et les contenus non ancrés sur une ville.
   */
  readonly mentionedCities?: readonly string[];
}

// ============================================================
// GLOSSARY
// ============================================================

export interface GlossaryTerm {
  readonly slug: string;
  readonly term: string;
  readonly fr: string;
  readonly en: string;
}

/**
 * Lit les termes glossaire :
 * - depuis KnowledgeEntry si KB_BACKEND_UNIFIED_GLOSSARY ou _GLOBAL.
 * - sinon depuis le SSOT enrichi `ALL_GLOSSARY_TERMS_EXTENDED` (60 termes).
 *
 * Sprint S+4-A 2026-05-18 (audit P1-19) : la source par défaut est désormais
 * la version étendue (60 termes IA opérationnel : foundational + agents + rag
 * + models + infra + security + evaluation). Le SSOT historique de 12 termes
 * (`GLOSSARY_TERMS_HARDCODE`) reste intouché — sert encore aux tests legacy
 * et au mapping `KnowledgeEntry` (seeders). `ALL_GLOSSARY_TERMS_EXTENDED` le
 * réutilise puis y ajoute 48 entrées + catégories/aliases/related/examples.
 *
 * La structure renvoyée (`GlossaryTerm`) reste minimale (slug/term/fr/en)
 * pour rétro-compat — les consumers riches (`/glossaire/[slug]`) utilisent
 * directement `getGlossaryTermBySlug()` du module `glossary-extension`.
 */
export async function getGlossaryTerms(): Promise<readonly GlossaryTerm[]> {
  if (!isKbBackendUnifiedFor("glossary_term")) {
    // Audit P1-19 — passage 12 → 60 termes via vue enrichie SSOT.
    // Shape minimale identique → zéro breaking change pour `/glossaire/page.tsx`.
    return ALL_GLOSSARY_TERMS_EXTENDED.map((t) => ({
      slug: t.slug,
      term: t.term,
      fr: t.fr,
      en: t.en,
    }));
  }

  const entries = await prisma.knowledgeEntry.findMany({
    where: {
      type: "glossary_term",
      audience: "public",
      status: { in: ["published", "deprecated"] },
      deletedAt: null,
    },
    include: { translations: true },
    orderBy: { slug: "asc" },
  });

  // Fallback fail-soft : si DB vide (pas encore seedé) ou query échoue
  // côté backend unifié, on retombe sur la vue étendue pour ne pas servir
  // un /glossaire vide à Will. Cohérent avec doctrine `help-articles/reader.ts`.
  const mapped = entries
    .map((e) => {
      const fr = e.translations.find((t) => t.locale === "fr");
      const en = e.translations.find((t) => t.locale === "en");
      if (!fr || !en) return null;
      return {
        slug: e.slug,
        term: fr.title,
        fr: fr.bodyText ?? stripHtml(fr.body),
        en: en.bodyText ?? stripHtml(en.body),
      };
    })
    .filter((t): t is GlossaryTerm => t !== null);

  if (mapped.length === 0) {
    return ALL_GLOSSARY_TERMS_EXTENDED.map((t) => ({
      slug: t.slug,
      term: t.term,
      fr: t.fr,
      en: t.en,
    }));
  }
  return mapped;
}

/**
 * Liste les slugs de termes glossaire publiés (pour `generateStaticParams`).
 * Sprint S+4-A 2026-05-18 — anti soft-404 SSG (`dynamicParams = false`).
 */
export async function listGlossaryTermSlugs(): Promise<readonly string[]> {
  const terms = await getGlossaryTerms();
  return terms.map((t) => t.slug);
}

// ============================================================
// FAQ
// ============================================================

/** Tier d'indexation (miroir enum Prisma `IndexationTier`). */
export type FaqIndexationTier =
  "tier_1_indexable" | "tier_2_noindex_follow" | "tier_3_noindex_nofollow";

export interface FaqItem {
  readonly id: string;
  readonly slug: string;
  /** Catégorie (enum FAQCategory côté DB ; "general" pour le legacy FAQ_GLOBAL/KB). */
  readonly category: string;
  readonly questionFr: string;
  readonly questionEn: string;
  readonly answerFr: string;
  readonly answerEn: string;
  /** Titre et description SERP propres à l'entrée (FR), quand elle en porte. */
  readonly metaTitleFr?: string;
  readonly metaDescriptionFr?: string;
  readonly viewCount: number;
  readonly helpfulCount: number;
  /** Track B (content-gen) si true → disclosure AI Act + noindex par défaut. */
  readonly isAutoGenerated: boolean;
  /** Tier d'indexation porté par la ligne DB (legacy/KB éditorial = tier-1). */
  readonly indexationTier: FaqIndexationTier;

  // ── Enrichissement éditorial (2026-08-10) ────────────────────────────────
  // Tous optionnels : seules les entrées retravaillées les portent, et la fiche
  // `/faq/[slug]` ne rend une section que si sa donnée existe. Les Q/R générées
  // (Track B) et les entrées historiques restent donc strictement inchangées.
  /** Points scannables sous la réponse. */
  readonly keyPointsFr?: readonly string[];
  /** Chiffres-clés de la réponse. */
  readonly factsFr?: readonly { figure: string; label: string }[];
  /** Déroulé concret, quand la réponse en décrit un. */
  readonly stepsFr?: readonly { title: string; detail: string }[];
  /** Confusions à lever — ce que la réponse n'est PAS. */
  readonly nuancesFr?: readonly { title: string; detail: string }[];
  /**
   * Date de révision PROPRE à l'entrée (ISO). Sans elle, la fiche retombe sur
   * la constante globale, qui donnait la même date aux 88 pages.
   */
  readonly reviewedAt?: string;
  /** Questions réellement liées (ids), sinon repli sur la catégorie. */
  readonly related?: readonly string[];
}

/**
 * Politique d'indexabilité FAQ (Phase 2 — fix audit FAQ 2026-05-31, axe A2/G4) :
 * - **Track A** (éditorial, `isAutoGenerated=false`) : toujours indexable, quel
 *   que soit le `indexationTier` stocké (corrige le seed naissant en tier-2 sans
 *   migration DB).
 * - **Track B** (auto, `isAutoGenerated=true`) : indexable seulement si promu
 *   `tier_1_indexable`. Sinon `noindex,follow` au rendu + exclu du sitemap.
 */
export function isFaqItemIndexable(
  item: Pick<FaqItem, "isAutoGenerated" | "indexationTier">,
): boolean {
  return !item.isAutoGenerated || item.indexationTier === "tier_1_indexable";
}

/**
 * Lit les FAQ :
 * - depuis KnowledgeEntry si KB_BACKEND_UNIFIED_FAQ ou _GLOBAL.
 * - sinon depuis `FAQ_GLOBAL` (SSOT hardcode dans `src/content/transversal.ts`)
 *   qui est la source historique de `/faq/page.tsx`.
 *
 * Fix P0-3 audit opérationnel 2026-05-14 : on fusionne aussi la table `faqs`
 * Prisma (Q/R auto-générées par `content-qa-extract-worker` § 29 master prompt).
 * Sans ce merge, les Q/R post-process insérées en DB étaient invisibles sur
 * `/fr/faq/[slug]` (la page lisait uniquement FAQ_GLOBAL ou KnowledgeEntry).
 *
 * Filtre : `status="published"` + `slug` non null. tier-1 et tier-2 sont
 * exposés au lecteur (tier-2 = noindex côté HTML mais accessible via lien
 * direct). tier-3 noindex_nofollow exclu.
 */
export async function listFaqs(): Promise<readonly FaqItem[]> {
  const [base, dbFaqs] = await Promise.all([loadBaseFaqs(), loadAutoGeneratedFaqs()]);
  return mergeFaqs(base, dbFaqs);
}

/**
 * Source « de base » des FAQ, hors table `faqs` : corpus éditorial `FAQ_GLOBAL`
 * (mode legacy) ou `KnowledgeEntry` (mode unifié). Volume borné (une centaine),
 * donc sans plafond.
 */
async function loadBaseFaqs(): Promise<FaqItem[]> {
  if (!isKbBackendUnifiedFor("faq")) {
    const { FAQ_GLOBAL, getFaqGlobalCategory } = await import("@/content/transversal");
    const legacy: FaqItem[] = FAQ_GLOBAL.map((f) => ({
      id: f.id,
      slug: f.id,
      category: getFaqGlobalCategory(f.id),
      questionFr: f.fr.question,
      questionEn: f.en.question,
      answerFr: f.fr.answer,
      answerEn: f.en.answer,
      viewCount: 0,
      helpfulCount: 0,
      isAutoGenerated: false,
      indexationTier: "tier_1_indexable",
      // Champs d'enrichissement — absents pour les entrées non retravaillées.
      ...(f.fr.metaTitle ? { metaTitleFr: f.fr.metaTitle } : {}),
      ...(f.fr.metaDescription ? { metaDescriptionFr: f.fr.metaDescription } : {}),
      ...(f.fr.keyPoints ? { keyPointsFr: f.fr.keyPoints } : {}),
      ...(f.fr.facts ? { factsFr: f.fr.facts } : {}),
      ...(f.fr.steps ? { stepsFr: f.fr.steps } : {}),
      ...(f.fr.nuances ? { nuancesFr: f.fr.nuances } : {}),
      ...(f.reviewedAt ? { reviewedAt: f.reviewedAt } : {}),
      ...(f.related ? { related: f.related } : {}),
    }));
    return legacy;
  }

  const entries = await prisma.knowledgeEntry.findMany({
    where: {
      type: "faq",
      audience: "public",
      status: { in: ["published", "deprecated"] },
      deletedAt: null,
    },
    include: { translations: true },
    orderBy: { createdAt: "asc" },
  });

  return entries
    .map((e): FaqItem | null => {
      const fr = e.translations.find((t) => t.locale === "fr");
      const en = e.translations.find((t) => t.locale === "en");
      if (!fr || !en) return null;
      return {
        id: e.id,
        slug: e.slug,
        category: "general",
        questionFr: fr.title,
        questionEn: en.title,
        answerFr: fr.bodyText ?? stripHtml(fr.body),
        answerEn: en.bodyText ?? stripHtml(en.body),
        viewCount: e.viewsCount,
        helpfulCount: e.helpfulUpCount,
        isAutoGenerated: false,
        indexationTier: "tier_1_indexable",
      };
    })
    .filter((f): f is FaqItem => f !== null);
}

/** Plafond de lecture de la liste complète (`listFaqs`) : liste d'affichage seulement. */
export const FAQ_LISTE_PLAFOND = 5000;
/** Seuil d'alerte : 80 % du plafond. */
export const FAQ_LISTE_SEUIL_ALERTE = Math.floor(FAQ_LISTE_PLAFOND * 0.8);

/** Niveaux d'alerte déjà journalisés dans ce processus (mémo). */
const niveauxAlerteFaqDeja = new Set<string>();

/** Réservé aux tests : oublie les alertes déjà journalisées. */
export function reinitialiserAlertePlafondFaq(): void {
  niveauxAlerteFaqDeja.clear();
}

/** Clause commune : Q/R publiées de la table `faqs`, tiers lisibles (1 et 2). */
const WHERE_FAQ_LISIBLES: Prisma.FAQWhereInput = {
  status: "published",
  indexationTier: { in: ["tier_1_indexable", "tier_2_noindex_follow"] },
};

type FaqRow = Awaited<ReturnType<typeof prisma.fAQ.findMany>>[number];

function faqRowToItem(r: FaqRow): FaqItem | null {
  if (!r.slug) return null;
  return {
    id: r.id,
    slug: r.slug,
    category: r.category,
    questionFr: r.questionFr,
    questionEn: r.questionEn,
    answerFr: r.answerFr,
    answerEn: r.answerEn,
    viewCount: r.viewCount,
    helpfulCount: r.helpfulCount,
    isAutoGenerated: r.isAutoGenerated,
    indexationTier: r.indexationTier,
  };
}

/**
 * Journalise une alerte quand le total des Q/R en base approche (ou atteint) le
 * plafond de `listFaqs()`. Au-delà, les plus anciennes sortent de la LISTE ; les
 * pages de détail et le plan du site n'en dépendent plus (lecture par slug et
 * requête directe des indexables), mais les hubs d'affichage seraient tronqués.
 */
export function alerterSiPlafondFaqProche(total: number): boolean {
  if (total < FAQ_LISTE_SEUIL_ALERTE) return false;
  const niveau = total >= FAQ_LISTE_PLAFOND ? "ATTEINT" : "proche";
  // Une seule fois par processus et par niveau : `listFaqs` est appelée à chaque
  // rendu, l'alerte ne doit pas inonder les journaux.
  if (niveauxAlerteFaqDeja.has(niveau)) return false;
  niveauxAlerteFaqDeja.add(niveau);
  console.warn(
    `[readers.faq-plafond] plafond de lecture ${niveau} : ${total} Q/R en base pour un plafond de ${FAQ_LISTE_PLAFOND} (listFaqs). Les hubs d'affichage seront tronqués ; relever FAQ_LISTE_PLAFOND ou paginer.`,
  );
  return true;
}

/**
 * Charge les Q/R publiées depuis la table `faqs` Prisma (P0-3 fix) pour la
 * LISTE d'affichage (plafonnée, la plus récente d'abord).
 *
 * Filtre : `status='published'`, slug non-null, indexationTier ∈ {tier-1, tier-2}.
 * Les Q/R legacy sans slug (FAQ admin manuel sans content-gen) sont ignorées.
 * Erreur DB → return [] (anti-crash si table absente en migration).
 *
 * ⚠️ Ne JAMAIS s'en servir pour décider qu'une page n'existe pas ni pour bâtir
 * le plan du site : voir `getFaqBySlug` et `listIndexableFaqs`.
 */
async function loadAutoGeneratedFaqs(): Promise<ReadonlyArray<FaqItem>> {
  try {
    const rows = await prisma.fAQ.findMany({
      where: WHERE_FAQ_LISIBLES,
      orderBy: { publishedAt: "desc" },
      take: FAQ_LISTE_PLAFOND,
    });
    if (rows.length >= FAQ_LISTE_SEUIL_ALERTE) {
      // Sous le plafond, `rows.length` EST le total : aucun compte nécessaire (niveau « proche »).
      // Au plafond, la requête est tronquée : le vrai total n'est connu que par un compte, qu'on
      // ne paie qu'une fois (niveau « ATTEINT » mémoïsé).
      if (rows.length < FAQ_LISTE_PLAFOND) {
        alerterSiPlafondFaqProche(rows.length);
      } else if (!niveauxAlerteFaqDeja.has("ATTEINT")) {
        const total = await prisma.fAQ
          .count({ where: WHERE_FAQ_LISIBLES })
          .catch(() => rows.length);
        alerterSiPlafondFaqProche(Math.max(total, rows.length));
      }
    }
    return rows.map(faqRowToItem).filter((f): f is FaqItem => f !== null);
  } catch (err) {
    // Table absente (migration pas appliquée) ou DB down → return [] silencieux
    if (process.env.NODE_ENV !== "production") {
      console.warn("[readers.loadAutoGeneratedFaqs] FAQ DB read failed:", err);
    }
    return [];
  }
}

/**
 * Une FAQ PAR SLUG, sans plafond : source de base d'abord (priorité, comme
 * `mergeFaqs`), puis requête directe sur la table `faqs`. La page de détail ne
 * dépend ainsi plus de la taille de la liste.
 */
export async function getFaqBySlug(slug: string): Promise<FaqItem | null> {
  const base = (await loadBaseFaqs()).find((f) => f.slug === slug);
  if (base) return base;
  try {
    const row = await prisma.fAQ.findFirst({ where: { ...WHERE_FAQ_LISIBLES, slug } });
    return row ? faqRowToItem(row) : null;
  } catch (err) {
    // Panne ≠ absent : `null` ferait un 404 + noindex caché. On lève (5xx non caché).
    console.error("[faq] lecture indisponible", slug, err);
    throw new LectureBaseIndisponibleError("faq", err);
  }
}

/** Plafond de sécurité de `listIndexableFaqs` (bien au-dessus d'une centaine attendue). */
export const FAQ_INDEXABLES_PLAFOND_SECURITE = 20_000;

/** Compteur d'alertes « plafond de sécurité atteint » (lisible par les tests et la supervision). */
let alertesPlafondIndexables = 0;
export function compteurAlertesPlafondFaqIndexables(): number {
  return alertesPlafondIndexables;
}

/**
 * Vue minimale d'une FAQ pour le plan du site et `generateStaticParams` : ni
 * questions ni réponses (le filtre `isFaqItemIndexable` ne lit que
 * `isAutoGenerated` et `indexationTier`).
 */
export type FaqIndexableLight = Pick<
  FaqItem,
  "id" | "slug" | "category" | "isAutoGenerated" | "indexationTier"
>;

/**
 * Toutes les FAQ **indexables**, par requête directe (Track A + Track B tier-1).
 * Leur nombre est borné par la promotion éditoriale (une centaine), pas par le
 * volume de Q/R générées. Remplace `listFaqs().filter(...)` pour le plan du site,
 * `generateStaticParams` et le flux.
 *
 * `select` minimal : les réponses complètes ne sont pas lues (aucun appelant n'en
 * a besoin). Les FAQ de la source de base, elles, gardent tous leurs champs.
 * `take` de sécurité à 20 000 : atteint, une alerte `console.error` est émise et
 * le compteur incrémenté (le plan serait tronqué).
 */
export async function listIndexableFaqs(): Promise<readonly FaqIndexableLight[]> {
  const base = await loadBaseFaqs();
  let db: FaqIndexableLight[] = [];
  try {
    const rows = await prisma.fAQ.findMany({
      where: {
        status: "published",
        OR: [{ isAutoGenerated: false }, { indexationTier: "tier_1_indexable" }],
        indexationTier: { in: ["tier_1_indexable", "tier_2_noindex_follow"] },
      },
      select: {
        id: true,
        slug: true,
        category: true,
        isAutoGenerated: true,
        indexationTier: true,
      },
      orderBy: { publishedAt: "desc" },
      take: FAQ_INDEXABLES_PLAFOND_SECURITE,
    });
    if (rows.length >= FAQ_INDEXABLES_PLAFOND_SECURITE) {
      alertesPlafondIndexables += 1;
      console.error(
        `[readers.faq-indexables-plafond] plafond de sécurité ATTEINT : ${rows.length} FAQ indexables lues (max ${FAQ_INDEXABLES_PLAFOND_SECURITE}). Le plan du site et les pages statiques sont tronqués ; vérifier la promotion tier-1.`,
      );
    }
    db = rows.flatMap((r) => (r.slug ? [{ ...r, slug: r.slug }] : []));
  } catch (err) {
    if (process.env.NODE_ENV !== "production") {
      console.warn("[readers.listIndexableFaqs] FAQ DB read failed:", err);
    }
  }
  return mergeFaqs<FaqIndexableLight>(base, db).filter(isFaqItemIndexable);
}

/**
 * Variante COMPLÈTE de `listIndexableFaqs` : questions et réponses FR/EN comprises. Pour les
 * seuls appelants qui les lisent (flux `faq/feed.xml`) ; le plan du site et
 * `generateStaticParams` gardent la vue légère. Même filtre, même plafond de sécurité.
 */
export async function listIndexableFaqsCompletes(): Promise<readonly FaqItem[]> {
  const base = await loadBaseFaqs();
  let db: FaqItem[] = [];
  try {
    const rows = await prisma.fAQ.findMany({
      where: {
        status: "published",
        OR: [{ isAutoGenerated: false }, { indexationTier: "tier_1_indexable" }],
        indexationTier: { in: ["tier_1_indexable", "tier_2_noindex_follow"] },
      },
      orderBy: { publishedAt: "desc" },
      take: FAQ_INDEXABLES_PLAFOND_SECURITE,
    });
    if (rows.length >= FAQ_INDEXABLES_PLAFOND_SECURITE) {
      alertesPlafondIndexables += 1;
      console.error(
        `[readers.faq-indexables-plafond] plafond de sécurité ATTEINT : ${rows.length} FAQ indexables lues (max ${FAQ_INDEXABLES_PLAFOND_SECURITE}) pour le flux. Le flux est tronqué ; vérifier la promotion tier-1.`,
      );
    }
    db = rows.map(faqRowToItem).filter((f): f is FaqItem => f !== null);
  } catch (err) {
    if (process.env.NODE_ENV !== "production") {
      console.warn("[readers.listIndexableFaqsCompletes] FAQ DB read failed:", err);
    }
  }
  return mergeFaqs<FaqItem>(base, db).filter(isFaqItemIndexable);
}

/**
 * Fusionne 2 sources FAQ en dédoublonnant par slug (priorité à la source A).
 * Utilisé pour merger {FAQ_GLOBAL | KnowledgeEntry} avec table `faqs` DB.
 */
function mergeFaqs<T extends { slug: string }>(a: ReadonlyArray<T>, b: ReadonlyArray<T>): T[] {
  const map = new Map<string, T>();
  for (const it of a) map.set(it.slug, it);
  for (const it of b) if (!map.has(it.slug)) map.set(it.slug, it);
  return Array.from(map.values());
}

/**
 * Slugs des FAQ **réellement indexables** (Track A + Track B tier-1), pour le
 * sitemap. Fix audit FAQ 2026-05-31 (axe A3) : `buildFaqSitemap` n'émettait que
 * `getAllFaqIds()` (FAQ_GLOBAL legacy) → les Q/R DB (seed Track A + auto tier-1)
 * étaient absentes du sitemap. On s'appuie sur `listIndexableFaqs()` (requête directe,
 * SANS plafond de 5 000 ; DB-safe via try/catch).
 */
export async function listIndexableFaqSlugs(): Promise<readonly string[]> {
  return (await listIndexableFaqs()).map((f) => f.slug);
}

/** FAQ d'une catégorie donnée (hub `/faq/[categorie]`). Fix audit FAQ 2026-05-31 (axe C1). */
export async function listFaqsByCategory(category: string): Promise<readonly FaqItem[]> {
  const faqs = await listFaqs();
  return faqs.filter((f) => f.category === category);
}

// ============================================================
// ARTICLE (blog)
// ============================================================

/** Sortie publique : aucune mention d'un document interne d'Axion-IA (extrait, méta, corps). */
function nettoyer(texte: string | null | undefined): string | null {
  return texte == null ? null : sansDocumentsInternes(texte);
}

export interface ArticleSummary {
  readonly id: string;
  readonly slug: string;
  readonly title: string;
  readonly excerpt: string | null;
  readonly publishedAt: Date | null;
  /**
   * Date de dernière modification connue. Sert à la ligne de méta des cartes
   * du hub (`Mis à jour le …`, même libellé que la page article) et au
   * `dateModified` du `CollectionPage`. Optionnelle : certaines sources (et
   * les mocks de test) n'en exposent pas — on retombe alors sur `publishedAt`.
   */
  readonly updatedAt?: Date | null;
  readonly readingTime: number | null;
  readonly author: { readonly slug: string; readonly name: string } | null;
  readonly category: { readonly slug: string; readonly name: string } | null;
  /**
   * VIS-10 (audit visibilité 2026-06-05) — Tier d'indexation, pour filtrer les
   * articles connexes (anti-doorway : ne pas suggérer du tier-2 noindex).
   * Articles éditoriaux KB = tier-1 par nature.
   */
  readonly indexationTier: IndexationTier;
  /** Miniature 16/9 (Article.featuredImage) — null si absente / backend KB unifié. */
  readonly featuredImage: string | null;
  /** Alt sémantique per-locale de la miniature (Article.featuredImageAlt{Fr,En}). */
  readonly featuredImageAlt: string | null;
  /** F122 — crédit Unsplash de la miniature (nom + page du photographe) ; absent hors photo Unsplash. */
  readonly featuredImagePhotographerName?: string | null;
  readonly featuredImagePhotographerUrl?: string | null;
}

/**
 * Liste les articles publiés (pour la page liste blog).
 * Pattern legacy → unifié progressif.
 */
export async function listPublishedArticles(locale: Locale): Promise<readonly ArticleSummary[]> {
  if (!isKbBackendUnifiedFor("article")) {
    const legacy = await prisma.article.findMany({
      // Séparation Actualités (2026-07-01) : les news (`isNews=true`) ont leur
      // propre hub `/actualites` + sitemap-news. On les EXCLUT du listing blog et
      // des articles connexes (seuls consommateurs de cette fonction) pour éviter
      // le mélange éditorial/actualité. Aligné sur `app/sitemap.ts` qui filtre
      // déjà `isNews: false` pour les URLs `/blog/:slug`.
      where: { status: "published", isNews: false },
      include: {
        translations: { where: { locale } },
        author: { select: { slug: true, name: true } },
        category: { select: { slug: true, nameFr: true, nameEn: true } },
      },
      orderBy: [{ publishedAt: "desc" }, { updatedAt: "desc" }],
    });
    return legacy.map(sansPhotoCachee).map((a) => {
      const t = a.translations[0];
      return {
        id: a.id,
        slug: t?.slug ?? a.id,
        title: t?.title ?? "(sans titre)",
        excerpt: nettoyer(t?.excerpt),
        publishedAt: a.publishedAt,
        // Date honnête : celle du texte (traduction), pas Article.updatedAt.
        updatedAt: t?.updatedAt ?? null,
        readingTime: a.readingTime,
        author: a.author,
        category: a.category
          ? { slug: a.category.slug, name: locale === "fr" ? a.category.nameFr : a.category.nameEn }
          : null,
        // VIS-10 — tier réel de l'Article (le leak tier-2 dans les suggestions
        // venait de l'absence de ce filtre).
        indexationTier: a.indexationTier,
        // Miniatures cartes (audit 2026-06-24) — déjà chargé via `include`.
        featuredImage: a.featuredImage ?? null,
        featuredImageAlt:
          locale === "fr"
            ? altFrOuNull(a.featuredImageAltFr, t?.title ?? "article")
            : (a.featuredImageAltEn ?? null),
        featuredImagePhotographerName: a.featuredImagePhotographerName ?? null,
        featuredImagePhotographerUrl: a.featuredImagePhotographerUrl ?? null,
      };
    });
  }

  const entries = await prisma.knowledgeEntry.findMany({
    where: {
      type: "article",
      audience: "public",
      status: { in: ["published", "deprecated"] },
      deletedAt: null,
    },
    include: {
      translations: { where: { locale } },
      assignedAuthor: { select: { slug: true, name: true } },
    },
    orderBy: [{ publishedAt: "desc" }, { updatedAt: "desc" }],
  });

  return entries.map((e) => {
    const t = e.translations[0];
    return {
      id: e.id,
      slug: t?.slug ?? e.slug,
      title: t?.title ?? "(sans titre)",
      excerpt: nettoyer(t?.excerpt),
      publishedAt: e.publishedAt,
      updatedAt: e.updatedAt,
      readingTime: null, // V1 : pas dans KnowledgeEntry direct, à enrichir KB-16 readingTime helper
      author: e.assignedAuthor,
      category: null, // V1 : tags KB → category mapping KB-7+
      // VIS-10 — KnowledgeEntry (articles éditoriaux) n'a pas de colonne tier ;
      // éditorial = indexable par nature.
      indexationTier: "tier_1_indexable",
      // KnowledgeEntry n'expose pas featuredImage en V1 → placeholder de marque.
      featuredImage: null,
      featuredImageAlt: null,
    };
  });
}

/**
 * Détail article par slug (pour /blog/[slug]).
 */
export async function findArticleBySlug(
  slug: string,
  locale: Locale,
): Promise<PublicEntryFacade | null> {
  if (!isKbBackendUnifiedFor("article")) {
    const translation = await prisma.articleTranslation.findFirst({
      where: { slug, locale },
      include: { article: true },
    });
    if (!translation || translation.article.status !== "published") return null;
    // Une photo cachée de la banque n'est jamais rendue à la lecture.
    const article = sansPhotoCachee(translation.article);
    return {
      id: translation.article.id,
      type: "article",
      slug: translation.slug,
      title: translation.title,
      excerpt: nettoyer(translation.excerpt),
      body: sansDocumentsInternes(translation.body),
      bodyText: nettoyer(translation.bodyText),
      metaTitle: translation.metaTitle,
      metaDescription: nettoyer(translation.metaDescription),
      locale: translation.locale,
      publishedAt: translation.article.publishedAt,
      updatedAt: translation.updatedAt,
      // P2-3 — Image hero article (Article.featuredImage DB String?).
      featuredImage: article.featuredImage ?? null,
      // Recensement OG 2026-08-17 — la colonne que la console écrivait depuis
      // toujours et que personne ne lisait. Elle est per-locale, comme le reste
      // de la traduction. Aucune dimension connue : c'est une URL libre saisie
      // dans le formulaire, pas un asset mesuré.
      ogImage: photoMontrable(translation.ogImage ?? null),
      // VIS-02/03/08 (audit visibilité 2026-06-05) — tier réel, snippet 0 et alt
      // hero pour que /blog/[slug] rende le bon robots + directAnswer + alt.
      indexationTier: translation.article.indexationTier,
      directAnswer: translation.article.directAnswer ?? null,
      featuredImageAlt:
        locale === "fr"
          ? altFrOuNull(article.featuredImageAltFr, translation.title)
          : (article.featuredImageAltEn ?? null),
      // Unsplash hero (Option A 2026-06-16) — attribution CGU §6 (null = image-bank).
      featuredImagePhotographerName: article.featuredImagePhotographerName ?? null,
      featuredImagePhotographerUrl: article.featuredImagePhotographerUrl ?? null,
      // Maillage ville (2026-06-21) — villes mentionnées (inclut la ville ancrée
      // via forceInclude au publish) pour le lien retour article → /implantations.
      mentionedCities: translation.article.mentionedCities ?? [],
    };
  }

  const translation = await prisma.knowledgeTranslation.findFirst({
    where: {
      slug,
      locale,
      entry: {
        type: "article",
        audience: "public",
        status: { in: ["published", "deprecated"] },
        deletedAt: null,
      },
    },
    // Recensement OG 2026-08-17 — `ogImageId` pointe un `KnowledgeAsset` déjà
    // MESURÉ (`width`/`height` en base). C'est le seul cas où l'on peut
    // déclarer des dimensions sans les inventer. La relation était déclarée au
    // schéma et chargée par `prisma-helpers`, mais aucune page ne s'en servait.
    include: {
      entry: true,
      ogImage: { select: { originalPath: true, width: true, height: true } },
    },
  });
  if (!translation) return null;
  return {
    id: translation.entry.id,
    type: "article",
    slug: translation.slug,
    title: translation.title,
    excerpt: nettoyer(translation.excerpt),
    body: sansDocumentsInternes(translation.body),
    bodyText: nettoyer(translation.bodyText),
    metaTitle: translation.metaTitle,
    metaDescription: nettoyer(translation.metaDescription),
    locale: translation.locale,
    publishedAt: translation.entry.publishedAt,
    updatedAt: translation.updatedAt,
    ogImage: translation.ogImage?.originalPath ?? null,
    ogImageWidth: translation.ogImage?.width ?? null,
    ogImageHeight: translation.ogImage?.height ?? null,
  };
}

// ============================================================
// CASE STUDY
// ============================================================

export async function findCaseStudyBySlug(
  slug: string,
  locale: Locale,
): Promise<PublicEntryFacade | null> {
  if (!isKbBackendUnifiedFor("case_study")) {
    const translation = await prisma.caseStudyTranslation.findFirst({
      where: { slug, locale },
      include: { caseStudy: true },
    });
    if (!translation || translation.caseStudy.status !== "published") return null;
    // Body = problem + solution concat (façade uniforme).
    const body = `<h2>Problème</h2>${translation.problem}<h2>Solution</h2>${translation.solution}`;
    const bodyText = `${translation.problemText ?? translation.problem}\n\n${translation.solutionText ?? translation.solution}`;
    return {
      id: translation.caseStudy.id,
      type: "case_study",
      slug: translation.slug,
      title: translation.title,
      excerpt: null,
      body,
      bodyText,
      metaTitle: translation.metaTitle,
      metaDescription: translation.metaDescription,
      locale: translation.locale,
      publishedAt: translation.caseStudy.publishedAt,
      updatedAt: translation.updatedAt,
    };
  }

  const translation = await prisma.knowledgeTranslation.findFirst({
    where: {
      slug,
      locale,
      entry: {
        type: "case_study",
        audience: "public",
        status: { in: ["published", "deprecated"] },
        deletedAt: null,
      },
    },
    include: { entry: true },
  });
  if (!translation) return null;
  return {
    id: translation.entry.id,
    type: "case_study",
    slug: translation.slug,
    title: translation.title,
    excerpt: translation.excerpt,
    body: translation.body,
    bodyText: translation.bodyText,
    metaTitle: translation.metaTitle,
    metaDescription: translation.metaDescription,
    locale: translation.locale,
    publishedAt: translation.entry.publishedAt,
    updatedAt: translation.updatedAt,
  };
}

// ============================================================
// HELP ARTICLE
// ============================================================

export async function findHelpArticleBySlug(
  slug: string,
  locale: Locale,
): Promise<PublicEntryFacade | null> {
  if (!isKbBackendUnifiedFor("help_article")) {
    const translation = await prisma.helpArticleTranslation.findFirst({
      where: { slug, locale },
      include: { helpArticle: true },
    });
    if (!translation || translation.helpArticle.status !== "published") return null;
    return {
      id: translation.helpArticle.id,
      type: "help_article",
      slug: translation.slug,
      title: translation.title,
      excerpt: translation.excerpt,
      body: translation.body,
      bodyText: translation.bodyText,
      metaTitle: translation.metaTitle,
      metaDescription: translation.metaDescription,
      locale: translation.locale,
      publishedAt: translation.helpArticle.publishedAt,
      updatedAt: translation.updatedAt,
    };
  }

  const translation = await prisma.knowledgeTranslation.findFirst({
    where: {
      slug,
      locale,
      entry: {
        type: "help_article",
        audience: "public",
        status: { in: ["published", "deprecated"] },
        deletedAt: null,
      },
    },
    include: { entry: true },
  });
  if (!translation) return null;
  return {
    id: translation.entry.id,
    type: "help_article",
    slug: translation.slug,
    title: translation.title,
    excerpt: translation.excerpt,
    body: translation.body,
    bodyText: translation.bodyText,
    metaTitle: translation.metaTitle,
    metaDescription: translation.metaDescription,
    locale: translation.locale,
    publishedAt: translation.entry.publishedAt,
    updatedAt: translation.updatedAt,
  };
}

// ============================================================
// SERVICE BINDING (KB V4.1) — connaissances liées à un service
// ============================================================

/** Carte publique minimale d'une entrée KB liée à un service. */
export interface ServiceKnowledgeCard {
  readonly entryId: string;
  readonly type: KbType;
  readonly slug: string;
  readonly title: string;
  readonly excerpt: string | null;
  readonly href: string | null;
  readonly publishedAt: Date | null;
}

/**
 * Liste les entrées KB publiées rattachées à un service (tag `service:<slug>`).
 *
 * Triple filtre public strict (status+audience+confidentiality+deletedAt+
 * publishedAt<=now+embargo) — aligné sur `public-fetch.ts`. Aucune fuite
 * draft/team/internal/futur/embargo possible.
 *
 * Build-time : si DATABASE_URL = stub `stub.invalid`, le Proxy Prisma renvoie
 * `[]` → le bloc « connaissances liées » est masqué, repeuplé par l'ISR de la
 * page service sous son `revalidate`.
 */
export async function listEntriesByService(
  serviceSlug: ServiceSlug,
  opts?: { readonly locale?: Locale; readonly limit?: number; readonly types?: readonly KbType[] },
): Promise<readonly ServiceKnowledgeCard[]> {
  const locale: Locale = opts?.locale ?? "fr";
  const limit = opts?.limit ?? 6;
  const now = new Date();
  try {
    const rows = await prisma.knowledgeEntry.findMany({
      where: {
        status: "published",
        audience: "public",
        confidentiality: "public",
        deletedAt: null,
        publishedAt: { lte: now },
        OR: [{ embargoUntil: null }, { embargoUntil: { lte: now } }],
        tags: { some: { tag: { slug: serviceTagSlug(serviceSlug) } } },
        ...(opts?.types && opts.types.length > 0 ? { type: { in: [...opts.types] } } : {}),
      },
      orderBy: [{ pinned: "desc" }, { featured: "desc" }, { publishedAt: "desc" }],
      take: limit,
      select: {
        id: true,
        type: true,
        publishedAt: true,
        translations: {
          where: { locale },
          select: { slug: true, title: true, excerpt: true },
          take: 1,
        },
      },
    });
    return rows
      .map((row): ServiceKnowledgeCard | null => {
        const t = row.translations[0];
        if (!t || !t.slug) return null;
        return {
          entryId: row.id,
          type: row.type,
          slug: t.slug,
          title: t.title,
          excerpt: t.excerpt,
          // Lien universel vers la page détail KB : `/connaissances/[slug]` sert
          // TOUTE entrée publique par slug FR (sans filtre de type), contrairement
          // à buildKbPublicUrl qui mappe industry_use_case → /ressources/<type>/…
          // (route inexistante → 404). Les faits services sont industry_use_case.
          href: `/connaissances/${t.slug}`,
          publishedAt: row.publishedAt,
        };
      })
      .filter((c): c is ServiceKnowledgeCard => c !== null);
  } catch {
    // Table absente bootstrap / DB down → bloc masqué (fail-soft).
    return [];
  }
}

/**
 * Retourne le service (`ServiceSlug`) rattaché à une entrée KB publiée via son
 * slug de traduction FR, ou `null`. Lit le tag `service:*` posé en Vague A.
 *
 * Triple filtre public strict (l'entrée doit être réellement publique). Si
 * plusieurs services taggés (rare, multi-verticale), retourne le premier.
 * Fail-soft `null` (build stub / DB down) → l'appelant n'affiche pas de bloc.
 */
export async function getServiceForEntrySlug(slugFr: string): Promise<ServiceSlug | null> {
  const now = new Date();
  try {
    const translation = await prisma.knowledgeTranslation.findFirst({
      where: {
        locale: "fr",
        slug: slugFr,
        entry: {
          status: "published",
          audience: "public",
          confidentiality: "public",
          deletedAt: null,
          publishedAt: { lte: now },
          OR: [{ embargoUntil: null }, { embargoUntil: { lte: now } }],
        },
      },
      select: {
        entry: {
          select: {
            // Source de vérité gouvernance (KB V4.1) : binding primaire d'abord.
            serviceBindings: {
              orderBy: { isPrimary: "desc" },
              select: { serviceKind: true },
            },
            // Fallback : tag `service:*` (Vague A — marche sans binding peuplé).
            tags: {
              where: { tag: { slug: { startsWith: SERVICE_TAG_PREFIX } } },
              select: { tag: { select: { slug: true } } },
            },
          },
        },
      },
    });
    if (!translation) return null;
    // 1) Binding explicite (admin override ou seed) — prioritaire.
    for (const b of translation.entry.serviceBindings) {
      if (isServiceSlug(b.serviceKind)) return b.serviceKind;
    }
    // 2) Fallback tag dérivé.
    for (const t of translation.entry.tags) {
      const candidate = t.tag.slug.slice(SERVICE_TAG_PREFIX.length);
      if (isServiceSlug(candidate)) return candidate;
    }
    return null;
  } catch {
    return null;
  }
}

// ============================================================
// Helpers
// ============================================================

function stripHtml(html: string): string {
  return html
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
