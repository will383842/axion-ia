import { VILLES_PUBLIABLES_CAP } from "@/generated/villes-publiables";
import { cheminsRetiresDuPlan, filtrerEntreesRetirees } from "@/lib/seo/plan-retraits";
import { porteQualiteVilleActive, villeIndexableParPorte } from "@/lib/villes-porte-qualite";
import { CAS_CONCRETS_AFFICHES } from "@/content/preuves-sociales";
import type { MetadataRoute } from "next";
import { routing } from "@/i18n/routing";
import { SITE_URL } from "@/lib/seo";
import {
  isQualiopiPublicDisclosureEnabled,
  isQualiopiCertificationObtenue,
} from "@/server/qualiopi/config/flag";
import { PRIX_PUBLICS_AFFICHES } from "@/content/pricing";
import { DB_BLOG_CATEGORY_SLUGS } from "@/server/content-gen/blog/category-loader";
import {
  isRoutableArticleSlug,
  resolveArticleRoute,
} from "@/server/content-gen/blog/resolve-article-route";
import { getAllSlugs as getAllCaseStudySlugs, getAllIndustrySlugs } from "@/content/case-studies";
import {
  getAllBlogCategorySlugs,
  getAllBlogTagSlugs,
  getAllBlogAuthorSlugs,
  getAllFaqIds,
  getAllHelpSlugs,
  getAllHelpCategorySlugs,
} from "@/content/transversal";
import { getAllComparisonSlugs } from "@/content/comparaisons";
import { livresPublies } from "@/content/livres";
import {
  BLOG_SITEMAP_MIN_QUALITY_SCORE,
  articleEstAuPlanBlog,
  pageStatiqueAuPlan,
} from "@/lib/seo/indexabilite-plan";
import { AUTOMATISATION_SLUGS_FR, AUTOMATISATION_SLUGS_EN } from "@/content/automatisations";
import { getIndexableRegions } from "@/content/regions";
import { getRegionByDepartement } from "@/content/villes/core";
import { tousLesCodesDepartement } from "@/lib/equipe/departements-limitrophes";
import { departementsHorsIndex } from "@/lib/equipe/departements-sans-contenu";
import { VILLES, getIndexableVilles, isVilleIndexable } from "@/content/villes";
import {
  getIndexableBlogPosts,
  getAllBlogSectorSlugs,
  getAllBlogCompanySizeSlugs,
  getAllBlogServiceTypeSlugs,
} from "@/content/blog";
// KB sub-sitemap : déplacé hors de `generateSitemaps()` (build-time stub.invalid
// → count toujours 0 → IDs `knowledge-N` jamais déclarés → 404 fantômes côté GSC).
// Désormais émis par le Route Handler runtime `app/sitemap-knowledge.xml/route.ts`
// (lit la vraie DB via ISR), référencé dans `app/sitemap-index.xml` (CUSTOM_SITEMAPS).
// `buildExcludeSlugsByType` (exporté plus bas) reste le SSOT de dédup, réutilisé
// par ce Route Handler.
import { listIndexableFaqs, isFaqItemIndexable } from "@/lib/knowledge/readers";
import { FAQ_CATEGORIES } from "@/content/faq-categories";
import { prisma } from "@/lib/prisma";
import { isNoindexStubRoute } from "@/lib/seo-noindex-routes";
import { slugsCasNonConformes } from "@/server/content-gen/quality/controle-cas-io";
import { listPublishedMembers } from "@/lib/equipe/collaborateurs";
import { fichesSitemapEquipe } from "@/lib/equipe/hub";
import { lireHubsIndexables } from "@/lib/equipe/hubs-type-lecture";
import { SitemapDbIndisponibleError, estPanneBase } from "@/lib/seo/sitemap-erreur";
// Sprint S+4-A 2026-05-18 — glossary extension (60 termes /glossaire/[slug]).
import {
  GLOSSARY_UPDATED_ISO,
  listGlossaryTermSlugs,
  isGlossaryTermIndexable,
} from "@/content/glossary-extension";
// Sprint S+4-B 2026-05-18 (audit P1-17 TYPE-9-STACK-IA) — pages détail outils.
import { getAllStackToolSlugs } from "@/content/stack-ia-details";
// Fraîcheur réelle par famille (dernier commit git des sources), générée en CI —
// cf. `editorialFor()` plus bas et `scripts/gen-content-freshness.mjs`.
import { CONTENT_FRESHNESS } from "@/generated/content-freshness";
import { EDITORIAL_BASELINE_ISO, dateRoute } from "@/lib/seo/fraicheur";
// Fix sitemap 2026-07-06 — `buildPresseSitemap` lit désormais la DB (communiqués
// publiés en console admin), la MÊME source que la page `/presse/[slug]`. Avant :
// lecture des fixtures `PRESS_RELEASES` (3 slugs figés) alors que le fallback
// fixtures a été RETIRÉ du rendu des pages (admin-only, décision Will 2026-06-23,
// cf. `server/press/queries.ts`) → le sitemap annonçait 3 URLs qui 404-aient.
// `buildBlogSitemap` route désormais les guides (`guide-…`) vers `/guides/[slug]`
// (leur URL canonique) au lieu de `/blog/guide-…` qui 308-redirige (miroir du
// redirect réel dans `blog/[slug]/page.tsx` via `resolveArticleRoute`, importé
// plus haut avec `isRoutableArticleSlug`).
// Catalogue Formations V2 (Qualiopi déploiement phasé) — sub-sitemap dédié, GATÉ
// par le flag OF_PUBLIC_DISCLOSURE_ENABLED. Tant que l'agrément OF n'est pas
// obtenu (Phase A), AUCUNE URL formation ne doit fuiter dans le sitemap public
// (afficher Qualiopi/CPF/OPCO avant certification est illégal — cf. flag.ts).
import { FORMATIONS_V2 } from "@/content/formations/catalog-v2";
// Phase 3 SEO secteurs (2026-06-21) — hub /secteurs + 10 piliers + 50 croisées.
// Contenu unique par combo (pain-matrix 50/50) → indexable, anti-doorway.
import { CLIENT_SECTORS } from "@/content/sectors";
import { barometreEstPublic } from "@/content/barometre-2027/donnees";
import { communiqueIndexable } from "@/server/press/indexabilite";
import { REFONTE } from "@/lib/refonte/pages";
import { cheminsExclusDuPlan } from "@/lib/seo/plans-exclusions";
import { daterEntrees } from "@/lib/seo/lastmod-reel";
import { clePourOuNull } from "@/app/[locale]/pour/[public]/cles";
import {
  CAS_USAGE,
  CHEMIN_HUB as CHEMIN_CAS_USAGE,
  DATE_MAJ_ISO as DATE_MAJ_CAS_USAGE,
} from "@/app/[locale]/ce-que-l-ia-fait/_v2027/donnees";
import {
  CHEMIN_POUR,
  DATE_MAJ_ISO as DATE_MAJ_POUR,
  PAGES_POUR,
} from "@/app/[locale]/pour/[public]/_v2027/contenu-2027";
import { communiqueRetire } from "@/lib/presse/communiques-retires";
import { WILLIAMS_REVISION_DATE } from "@/content/equipe/williams";
import { lastmodPageFondateur } from "@/lib/equipe/fondateur/page-v2";
import { hubGuidesEstIndexable } from "@/server/content-gen/guides/hub-indexable";
import { avisPublies } from "@/server/reviews/presence";
import { WHERE_ARTICLE_DANS_LE_PLAN_BLOG } from "@/lib/seo/indexabilite-article";

// Next.js 16 sitemap-index pattern via `generateSitemaps()`.
//
// Static sub-sitemaps :
//   /sitemap.xml                    = sitemap-index (auto, lists sub-sitemaps)
//   /sitemap/pages.xml              = static routes (excluding [slug] templates + dev shells)
//   /sitemap/help.xml               = centre-aide + faq
//   /sitemap/cas-concrets.xml       = case studies + industry filters
//   /sitemap/comparaisons.xml       = comparison pages
//   /sitemap/implementation.xml     = /par-fonction/[slug] programmatic
//   /sitemap/implantations.xml      = hub + 18 régions indexables (`getIndexableRegions()`)
//
// Dynamic sub-sitemaps (auto-paginés à 1 000 URLs max — best practice 2026) :
//   /sitemap/villes-<region>.xml         = villes indexables de la région (≤ 1 000 URLs)
//   /sitemap/villes-<region>-<n>.xml     = chunk N quand région > 500 villes indexables
//
// Why split + chunking?
//   - Google hard limit = 50 000 URLs/sitemap, mais qualité crawl dégrade > 1 000 URLs/file
//   - Search Console diagnostics granulaires (problème localisé à 1 chunk de 1K, pas 50K)
//   - Scale 100 K+ URLs sans toucher à ce fichier — `getIndexableVilles()` peut grandir
//     à 2 150 villes (V2 phase 2/3) ou plus, le chunking auto suit
//   - Crawl budget priorisé : Google peut « refresher » `pages` (weekly) sans re-crawler
//     les chunks villes (monthly)
//
// Each entry exposes `alternates.languages` per next-intl pathnames map so
// search engines pick the correct localized URL (Google ignores `priority`
// since 2017 but still uses hreflang + lastmod + changefreq for crawl budget).

/**
 * Best-practice cap par sub-sitemap : 1 000 URLs.
 * Limite hard Google = 50 000. On reste à 2 % du plafond pour garder
 * Search Console lisible et le crawl budget bien alloué.
 */
const SITEMAP_CHUNK_SIZE = 1000;

// Cap d'articles DB dans le sub-sitemap `blog` (P3 scaling 2026-06-21). Limite
// hard Google = 50 000 URLs/sitemap ; on plafonne les articles à 45 000 pour
// laisser ~5 000 d'en-tête à la taxonomie (catégories/tags/auteurs/secteurs/…).
// Couvre « des dizaines de milliers » d'articles (~16 mois à 100/jour) dans un
// SEUL sitemap valide. Avant : cap arbitraire 5 000 → les articles au-delà
// disparaissaient du sitemap (invisibles Googlebot/Bingbot).
//
// ⚠️ Au-delà de ~50 000 articles, il faudra un chunking RUNTIME dédié (pattern
// `sitemap-knowledge.xml/route.ts`) : `generateSitemaps()` tourne au build sous
// `stub.invalid` (DB → 0) et ne peut PAS énumérer des chunks `blog-N` dépendant
// d'un compte DB. L'alerte ci-dessous (≥ 40 000) prévient AVANT d'atteindre le
// plafond pour planifier ce chantier.
const BLOG_SITEMAP_MAX_URLS = 45_000;
const BLOG_SITEMAP_ALERT_THRESHOLD = 40_000;
// Plancher de qualité du sitemap blog (lot 9, audit 24/10/2026) : défini avec le filtre commun.
export { BLOG_SITEMAP_MIN_QUALITY_SCORE };

// Drip indexation (Will 2026-05-28) — le sitemap se régénère toutes les 24h
// (ISR). La cohorte indexable (`getIndexableVilles` / `isVilleIndexable`) est
// calculée depuis la date runtime, donc à chaque revalidation le sitemap inclut
// automatiquement les nouvelles villes débloquées (+50/jour) SANS nouveau deploy.
// Couplé à l'ISR 24h des pages villes (qui recalcule `robots index|noindex`),
// l'élargissement de l'indexation est 100 % automatique.
export const revalidate = 86400;

type StaticSitemapId =
  | "pages"
  | "blog"
  | "faq"
  | "help"
  | "cas-concrets"
  | "comparaisons"
  // Sprint S+4-A 2026-05-18 (audit 22-TYPE-11) — sub-sitemap dédié glossaire
  // (hub /glossaire + 60 termes /glossaire/[slug]).
  | "glossaire"
  // Sprint S+4-D 2026-05-18 (audit 19-TYPE-8-PRESSE P1-18) — sub-sitemap dédié
  // communiqués de presse (`/presse/[slug]` × N locales). Le hub `/presse`
  // reste émis via `pages.xml` (statique routing.pathnames).
  | "presse"
  | "implementation"
  | "implantations"
  | "services-villes-audit"
  | "services-villes-interventions"
  | "services-villes-implementation"
  // Sprint S+2 City Domination — 4e verticale `un-a-un` × villes (~2150 routes).
  | "services-villes-un-a-un"
  // 2026-06-04 — 5e verticale `sites-web-augmentes` × villes (~2150 routes).
  | "services-villes-sites-web-augmentes"
  // Sprint S+4-B City Domination 2026-05-18 (audit P1-17 TYPE-9-STACK-IA) —
  // sub-sitemap dédié pour les 11 pages détail outils `/stack-ia/[tool]`.
  // Phase 3 SEO secteurs (2026-06-21) — hub + 10 piliers + 50 croisées = 61 URLs.
  | "secteurs"
  // ~22 URLs V1 (11 outils × 2 locales). Sub-sitemap propre pour isoler le
  // diagnostic Product JSON-LD côté Search Console. Scale prête pour +5
  // outils/trimestre sans refactor.
  | "stack-ia-tools"
  // Catalogue Formations V2 (Qualiopi, déploiement phasé) — hub /formations,
  // /formations/tarifs, /formations/metiers, /formations/secteurs et
  // les 22 fiches /formations/<slug>. GATÉ par OF_PUBLIC_DISCLOSURE_ENABLED :
  // l'ID n'est même pas déclaré dans generateSitemaps() en Phase A, et le
  // builder retourne [] par sécurité (defense-in-depth).
  | "formations";
// Refonte villes 2026-05-26 — sub-sitemap `implantations-villes-verticales` retiré
// suite à la suppression des 10 750 pages `/implantations/[region]/[ville]/[verticale]`
// (risque doorway HCU 2024 + cannibalisation des pages services). Les 301 redirects
// sont gérés via `next.config.ts`.

type ServiceVillesKey =
  "audit" | "interventions" | "implementation" | "un-a-un" | "sites-web-augmentes";

type PathnameKey = keyof typeof routing.pathnames;

export const EXCLUDED_FROM_INDEX: ReadonlyArray<PathnameKey> = [
  // Vidéos du studio (lot W3, ADR 0070) : la galerie répond 404 tant qu'aucune vidéo n'est
  // publiée. Elle est annoncée par `sitemap-videos.xml`, qui est lui-même 404 dans ce cas ;
  // la déclarer ici ferait figurer une URL 404 dans pages.xml.
  "/videos",
  // V2-10 PR-4 : 301 next.config vers le Score (/diagnostic#observatoire) : ne pas annoncer une URL redirigée.
  "/observatoire-ia/participer",
  // 301 next.config (2026-11) : doublons de /formations et /tarifs, à ne pas annoncer dans pages.xml.
  "/formations/entreprise",
  "/formations/tarifs",
  "/design",
  "/components",
  "/desabonnement",
  // Page du robot de collecte : `noindex`, hors plan du site.
  "/robot",
  "/mes-donnees",
  // Audit méta-cert 2026-05-15 AGENT 13 P1-1 — `/mes-donnees/export` exposait
  // un statut HTML `robots:noindex` mais figurait dans `sitemap/pages.xml`
  // (incohérence Search Console "noindexed URL in sitemap"). Comme la version
  // EN `/my-data/export` partage le même endpoint, on exclut la clé canonique.
  "/mes-donnees/export",
  // Lot L09 — `/reclamations/deposer` renvoie un 404 tant que l'interrupteur
  // `qualiopi.reclamations.actif` est éteint, et porte `noindex` une fois allumé.
  "/reclamations/deposer",
  "/confirmation",
  // GEO-130 (audit GEO/AEO 2026-08-14) — `/demande-devis/confirmation` porte
  // `robots: { index: false }` (cf. sa `generateMetadata`) et figurait pourtant
  // dans `pages.xml` : mesure en production le 2026-08-16, 3 occurrences.
  // Meme incoherence « noindexed URL in sitemap » que `/mes-donnees/export`
  // ci-dessus. La cle `/confirmation` ne la couvrait pas : ce sont deux entrees
  // distinctes de `routing.pathnames`.
  "/demande-devis/confirmation",
  // Variante tunnel du simulateur (2026-08-12) : même contenu que `/roi`, sans
  // en-tête ni pied de page, servie au trafic payant. Elle porte `noindex` —
  // l'annoncer dans pages.xml produirait exactement l'incohérence Search
  // Console « URL noindexée dans le sitemap » corrigée plus haut pour
  // `/mes-donnees/export`.
  "/simulateur",
  "/recherche",
  "/preferences-cookies",
  // V-11 sprint UX 2026-05-22 — `/glossaire` hub double-déclaré entre pages.xml
  // et glossaire.xml. On retire de pages.xml — il reste émis depuis glossaire.xml
  // (sub-sitemap dédié : hub + 60 termes) où il est canonique.
  "/glossaire",
  // Refonte /formations 2026-06-11 — l'ancienne offre collective /interventions
  // est 301/308-redirigée vers /formations (next.config `source: /interventions`).
  // ⚠️ Fix 2026-07-06 : la CLÉ DE BASE `/interventions` est TOUJOURS déclarée dans
  // routing.ts (l.41) → elle réapparaissait dans pages.xml en 308 vers /formations
  // (URL redirigée annoncée = crawl-budget gaspillé + bucket « Page avec redirection »
  // GSC). On l'exclut. Les SOUS-routes 1-to-1 (`/interventions/{demande,individuel,
  // dirigeants,coaching-decouverte,dirigeant-vision-strategique}`) sont de VRAIES
  // pages 200 (clés distinctes) → NON impactées par cette exclusion, elles restent
  // dans le sitemap. `/formations` (clé propre) reste émise normalement.
  "/interventions",
  // V2-08 (GEO) — une seule page de référence pour le coaching individuel : `/fr/un-a-un`.
  // Ces trois pages restent en ligne (aucune URL supprimée) mais leur canonical pointe vers
  // elle ; une URL non canonique n'a pas sa place dans pages.xml. Liste : `coaching-reference.ts`.
  "/interventions/individuel",
  "/interventions/dirigeants",
  "/interventions/dirigeant-vision-strategique",
  // Audit "page vide / noindexed in sitemap" 2026-06-15 — `/carrieres/widget`
  // (embed iframe, robots:noindex,nofollow) et `/carrieres/widget-builder`
  // (outil de configuration, robots:noindex) sont émis tels quels dans
  // pages.xml alors qu'ils portent un `<meta robots noindex>` → incohérence
  // GSC "noindexed URL in sitemap" + crawl budget gaspillé. Même traitement
  // que `/mes-donnees/export` ci-dessus.
  "/carrieres/widget",
  "/carrieres/widget-builder",
  // R5a (08/11/2026) — « Audit sur place · 1 journée » retiré : la page renvoie en 308 vers
  // /journee-ia. Une URL redirigée n'a pas sa place dans pages.xml (crawl-budget, GSC).
  "/audit/tpe-1-jour",
  // Questionnaire du Baromètre 2027 : diffusé par lien, `noindex`, collecte permanente, sans date de fin.
  "/questionnaire-barometre-ia-2027",
  // Vérification en ligne du 04/12/2026 : pages formulaire/utilitaire dont la balise robots est
  // `noindex` sans condition. Le sitemap suit la balise (jamais l'inverse).
  "/vivier-opposition",
  "/candidature/supprimer",
  "/completer-ma-candidature",
];

function isSlugTemplate(key: PathnameKey): boolean {
  return /\[[^\]]+\]/.test(key as string);
}

function localizedHref(key: PathnameKey, locale: (typeof routing.locales)[number]): string {
  const def = routing.pathnames[key];
  if (typeof def === "string") return def;
  return (def as Record<string, string>)[locale] ?? (def as Record<string, string>).fr ?? key;
}

// URL absolue d'une page localisée. Normalise le href racine ("/" → "") pour NE
// PAS émettre `${SITE_URL}/fr/` (slash final) : Next 16 redirige `/fr/` → `/fr`
// (308), donc l'ancienne construction annonçait la home en URL redirigée dans
// pages.xml ET dans les hreflang alternates (fix 2026-07-06). Toutes les autres
// clés ont un href déjà préfixé `/…` sans slash final → comportement inchangé.
function localeUrl(key: PathnameKey, locale: (typeof routing.locales)[number]): string {
  const href = localizedHref(key, locale);
  return `${SITE_URL}/${locale}${href === "/" ? "" : href}`;
}

// EN locale désactivé (2026-05-16) → on filtre les EN URLs hors du sitemap
// pour ne pas dépenser de crawl budget Google sur des 301s. Quand EN sera
// réactivé (EN_LOCALE_ENABLED=true), les URLs EN reviennent automatiquement.
// Import dynamique pour éviter import circulaire/Edge runtime issues.
const EN_LOCALE_DISABLED = process.env.EN_LOCALE_ENABLED !== "true";
const effectiveLocales = EN_LOCALE_DISABLED
  ? routing.locales.filter((l) => l !== "en")
  : [...routing.locales];

function alternateLanguages(
  key: PathnameKey,
): Record<(typeof routing.locales)[number] | "x-default", string> {
  const map = Object.fromEntries(
    effectiveLocales.map((alt) => [alt, localeUrl(key, alt)]),
  ) as Record<(typeof routing.locales)[number], string>;
  return {
    ...map,
    "x-default": localeUrl(key, routing.defaultLocale),
  };
}

interface DynamicSlug {
  /** FR-canonical path with `:slug` placeholder. */
  fr: string;
  /** EN mirror path (defaults to FR). */
  en?: string;
  /** FR-canonical slugs. */
  slugs: ReadonlyArray<string>;
  /**
   * Optional EN-translated slugs aligned by index with `slugs`.
   * Use when EN slug is genuinely different (ex: `customer-service` for
   * `service-client` in `/implementation/by-function/`). Defaults to `slugs`.
   */
  slugsEn?: ReadonlyArray<string>;
  changeFrequency: NonNullable<MetadataRoute.Sitemap[number]["changeFrequency"]>;
  priority: number;
  /** Optional per-slug lastModified resolver. Defaults to `now`. */
  lastModFor?: (slug: string) => Date | string;
}

function buildDynamic(entries: ReadonlyArray<DynamicSlug>, now: Date): MetadataRoute.Sitemap {
  const out: MetadataRoute.Sitemap = [];
  for (const entry of entries) {
    for (let i = 0; i < entry.slugs.length; i++) {
      const slugFr = entry.slugs[i]!;
      const slugEn = entry.slugsEn?.[i] ?? slugFr;
      const lastMod = entry.lastModFor?.(slugFr) ?? now;
      const frUrl = `${SITE_URL}/fr${entry.fr.replace(":slug", slugFr)}`;
      const enUrl = `${SITE_URL}/en${(entry.en ?? entry.fr).replace(":slug", slugEn)}`;
      out.push({
        url: frUrl,
        lastModified: lastMod,
        changeFrequency: entry.changeFrequency,
        priority: entry.priority,
        alternates: {
          languages: {
            fr: frUrl,
            en: enUrl,
            "x-default": frUrl,
          },
        },
      });
      out.push({
        url: enUrl,
        lastModified: lastMod,
        changeFrequency: entry.changeFrequency,
        priority: entry.priority,
        alternates: {
          languages: {
            fr: frUrl,
            en: enUrl,
            "x-default": frUrl,
          },
        },
      });
    }
  }
  return out;
}

// Liste stable des IDs villes-<region>[-<chunk>] dérivée de `getIndexableVilles()`.
// L'ordre est déterministe (par regionSlug ascendant + chunkIdx) pour que les IDs
// restent identiques entre builds — Google n'aime pas qu'un sub-sitemap apparaisse
// puis disparaisse sans raison.
function getVillesSitemapIds(): string[] {
  const ids: string[] = [];
  // 18/11/2026 : les IDs dérivent UNIQUEMENT des villes de `villes-indexees.ts`
  // (40 villes dans 12 régions, jamais plus de 10 villes par région → aucun découpage).
  // Une région sans ville gardée (Corse, DROM) n'a PAS de sub-sitemap : l'index
  // refuse les sitemaps vides (`sitemap-index.xml/route.ts`). Test de garde :
  // `src/app/__tests__/sitemap-villes.spec.ts`.
  const gardees = VILLES.filter((v) => !!v.copy && isVilleIndexable(v.slug));
  const regions = [...getIndexableRegions()].sort((a, b) => a.slug.localeCompare(b.slug));

  for (const region of regions) {
    const villesInRegion = gardees.filter((v) => v.region === region.slug);
    if (villesInRegion.length === 0) continue;

    // 2 locales (FR + EN) par ville → multiplie le compte d'URLs par 2
    const totalUrls = villesInRegion.length * 2;
    const chunkCount = Math.ceil(totalUrls / SITEMAP_CHUNK_SIZE);

    if (chunkCount <= 1) {
      ids.push(`villes-${region.slug}`);
    } else {
      for (let i = 1; i <= chunkCount; i++) {
        ids.push(`villes-${region.slug}-${i}`);
      }
    }
  }
  return ids;
}

// `generateSitemaps` — déclare les sub-sitemaps statiques + dynamiques villes.
// Next.js 16 wrap ces IDs dans `/sitemap.xml` (sitemap-index auto) et expose
// chaque enfant à `/sitemap/<id>.xml`.
//
// ⚠️ NE déclare PLUS les chunks KB (`knowledge-N`) : leur compte se faisait au
// build via `countKnowledgePublicEntries()`, qui retourne toujours 0 sous le
// build stub.invalid (ADR 0026) → IDs jamais déclarés → 404. Le KB est désormais
// émis au runtime par `app/sitemap-knowledge.xml/route.ts` (référencé dans
// `app/sitemap-index.xml`). La dédup reste portée par `buildExcludeSlugsByType()`.
export async function generateSitemaps(): Promise<Array<{ id: string }>> {
  const staticIds: StaticSitemapId[] = [
    "pages",
    // "blog" RETIRÉ de generateSitemaps() 2026-07-06 — cf. `app/sitemap-blog.xml/route.ts`.
    // Depuis le vidage de BLOG_POSTS (2026-07-03) le sous-sitemap blog est 100 % DB.
    // Émis via la convention metadata (pré-rendue au build stub.invalid → `[]`), il
    // était baké VIDE dans l'image puis resservi ~24h (revalidate=86400) après chaque
    // deploy → GSC « Balise XML manquante : url ». Déplacé vers un Route Handler runtime
    // `force-dynamic` (`/sitemap-blog.xml`, référencé dans CUSTOM_SITEMAPS, gaté anti-vide),
    // même pattern que knowledge/news/carrieres. Le `case "blog"` du switch ci-dessous
    // est CONSERVÉ : le nouveau Route Handler réutilise ce builder via `sitemap({id:"blog"})`.
    // Audit final P1-12 fix : split sitemap-faq.xml dédié (auparavant bundled
    // `help.xml`). Q/R Speakable distinctes.
    //
    // Audit Sitemap+IndexNow 2026-05-15 (AGENT 4 §4.1.3 P0-3) : "news" RETIRÉ
    // d'ici car la convention `MetadataRoute.Sitemap` Next 16 ne supporte pas
    // le namespace `xmlns:news` requis par Google News. Le sitemap-news vit
    // désormais dans `app/sitemap-news.xml/route.ts` (Route Handler XML brut
    // conforme spec, fenêtre 48h stricte, max 1000 URLs). Référencé dans
    // `app/sitemap-index.xml/route.ts` manuellement.
    "faq",
    "help",
    ...(CAS_CONCRETS_AFFICHES ? (["cas-concrets"] as const) : []),
    "comparaisons",
    // "guides" RETIRÉ de generateSitemaps() 2026-08-16 (audit GEO/AEO, GEO-147).
    // Ce sub-sitemap ne contenait QU'UNE URL — le hub `/fr/guides` — déjà émise
    // par `pages.xml` (la clé `/guides` est dans `routing.pathnames` et n'a
    // jamais figuré dans `EXCLUDED_FROM_INDEX`). Mesuré en production le
    // 2026-08-16 : `guides.xml` = 1 `<loc>`, la MÊME que dans `pages.xml`.
    // Un sub-sitemap redondant à une URL coûte une entrée d'index et un
    // `lastmod` figé au 2026-06-08 pour toujours, sans rien annoncer de neuf.
    // AUCUNE URL n'est perdue : les guides individuels sont émis par le
    // sub-sitemap `blog` (`resolveArticleRoute` les route vers `/guides/:slug`).
    // Sprint S+4-A 2026-05-18 (audit 22-TYPE-11) — sub-sitemap glossaire (hub + 60 termes).
    "glossaire",
    // "presse" RETIRÉ de generateSitemaps() 2026-07-31 (audit indexation GSC) —
    // même bug et même remède que "blog" ci-dessus : depuis le passage DB-driven
    // du builder (2026-07-06), la route metadata était pré-rendue VIDE au build
    // stub.invalid et resservie ~24h, pendant que le gate de l'index (runtime,
    // vraie DB) la listait → incohérence index↔route observée en live le
    // 2026-07-31 (urlset vide servi ET listé). Déplacé vers le Route Handler
    // runtime `force-dynamic` `/sitemap-presse.xml` (CUSTOM_SITEMAPS, gaté
    // anti-vide). Le `case "presse"` du switch est CONSERVÉ : le Route Handler
    // réutilise ce builder via `sitemap({id:"presse"})`.
    "implementation",
    "implantations",
    // Audit indexation 2026-06-20 — décision Will (B) : les ~5000 pages
    // services×villes (`/audit/par-ville/<ville>`, `/formations/par-ville/...`,
    // etc.) sont RETIRÉES du sitemap. Elles sont orphelines (0 lien interne,
    // sitemap-only) et diluaient le crawl-budget d'un domaine jeune. On concentre
    // le crawl sur les ~1776 villes-hub (sub-sitemaps villes, inchangés).
    // Depuis la décision du 18/11/2026 ces pages sont en `noindex, follow` (page + en-tête
    // Edge) : hors plan du site ET hors index (certaines, sans contenu, redirigent vers
    // une ville-hub). Ne réintroduire ces ids que si la page repasse indexable.
    //   "services-villes-audit", "services-villes-interventions",
    //   "services-villes-implementation", "services-villes-un-a-un",
    //   "services-villes-sites-web-augmentes",
    // (le `case` correspondant dans `sitemap()` + l'union de type sont conservés,
    //  inertes : aucune génération tant que l'id n'est pas dans `staticIds`.)
    // Sprint S+4-B City Domination 2026-05-18 (audit P1-17 TYPE-9-STACK-IA) —
    // ~22 URLs V1 (11 outils × 2 locales). Statique.
    "stack-ia-tools",
    // Phase 3 SEO secteurs (2026-06-21) — hub + 10 piliers + 50 croisées.
    "secteurs",
  ];

  // Catalogue Formations V2 — PUBLIC/live (décision Will 2026-06-11) : le
  // sub-sitemap `formations` (hub + tarifs + métiers/secteurs + 22 fiches) est toujours
  // déclaré. Les pages sont des pages marketing publiques (ZÉRO mention Qualiopi
  // côté public) ; la divulgation Qualiopi légale reste une couche DB séparée.
  staticIds.push("formations");

  // Porte de qualité des villes (28/11/2026) : drapeau ÉTEINT par défaut ⇒ aucun id ajouté,
  // plan du site inchangé. Allumé ET au moins une ville publiable (jamais de sous-plan vide), les 5 sous-plans service × ville reparaissent, mais
  // `buildServicesVillesSitemap` n'y émet que les villes qui ont passé la porte.
  if (porteQualiteVilleActive(process.env) && VILLES_PUBLIABLES_CAP.length > 0) {
    staticIds.push(
      "services-villes-audit",
      "services-villes-interventions",
      "services-villes-implementation",
      "services-villes-un-a-un",
      "services-villes-sites-web-augmentes",
    );
  }

  // KB : plus de chunks `knowledge-N` ici. Le compte se faisait au build via
  // `countKnowledgePublicEntries()` qui retourne TOUJOURS 0 sous le build stub
  // (ADR 0026) → IDs jamais déclarés → `/sitemap/knowledge-N.xml` en 404.
  // Le KB est désormais émis par `app/sitemap-knowledge.xml/route.ts` (runtime,
  // vraie DB), référencé dans `app/sitemap-index.xml`.
  return [...staticIds.map((id) => ({ id })), ...getVillesSitemapIds().map((id) => ({ id }))];
}

/**
 * Référence temporelle « aujourd'hui » utilisée UNIQUEMENT pour calculer la
 * cohorte de drip d'indexation des villes (`isVilleIndexable(slug, now)` →
 * `cohortSize(now)`, +VILLES_PER_DAY/jour). Stable au build via `BUILD_TIME`.
 *
 * ⚠️ NE sert PLUS aux `<lastmod>` depuis l'audit fraîcheur 2026-06-08 : les
 * lastmod statiques sont désormais figés sur des dates éditoriales (cf.
 * `EDITORIAL_BASELINE` / `VILLES_EDITORIAL` ci-dessous). Voir
 * `_AUDIT/PLAN-FRESHNESS-EXHAUSTIF-2026-06-08.md`.
 *
 * Fallback `new Date()` en dev local (BUILD_TIME absent) — pas d'impact, la
 * cohorte de dev n'est pas servie en prod.
 */
function buildTimeOrNow(): Date {
  const iso = process.env.BUILD_TIME;
  if (iso) {
    const parsed = new Date(iso);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return new Date();
}

/**
 * Date éditoriale FIGÉE des `<lastmod>` statiques (audit fraîcheur 2026-06-08).
 *
 * AVANT : tous les lastmod statiques = `BUILD_TIME` → avançaient à CHAQUE deploy
 * sans changement de contenu = date-gaming involontaire. Sur un site JEUNE à
 * faible crawl-budget, Google re-crawle alors des pages inchangées (au lieu des
 * pages jamais crawlées) et finit par déclasser le `lastmod` de tout le domaine.
 *
 * MAINTENANT : une date STABLE qui ne bouge JAMAIS au build. À bumper À LA MAIN
 * uniquement lors d'une refonte de contenu large → le bump redevient un signal
 * de fraîcheur honnête. Les dates par-entrée réelles (blog `publishedAt`, presse,
 * knowledge DB) continuent d'avoir priorité via `lastModFor`.
 * Cf. `_AUDIT/PLAN-FRESHNESS-EXHAUSTIF-2026-06-08.md`.
 */
// Audit SEO 2026-11-11 (I2) : dérivée de la source unique (`seo/fraicheur.ts`),
// que `SITE_EDITORIAL_DATE` (`seo.ts`) lit aussi — plus de copie à synchroniser.
const EDITORIAL_BASELINE = new Date(EDITORIAL_BASELINE_ISO);

/**
 * Date de refonte des pages villes (2026-05-26). Utilisée pour les `<lastmod>`
 * des sub-sitemaps villes + services×villes, alignée sur le `datePublished` du
 * JSON-LD des pages villes (cohérence inter-surfaces). Bump manuel si refonte.
 */
const VILLES_EDITORIAL = new Date("2026-05-26T00:00:00.000Z");

/**
 * Fraîcheur RÉELLE par famille — audit indexation GSC 2026-07-31.
 *
 * Les deux constantes ci-dessus devaient être « bumpées à la main lors d'une
 * refonte ». Personne ne l'a jamais fait, et elles mentaient DANS LES DEUX SENS
 * (mesuré le 2026-07-31) :
 *   - SOUS-estimation : 125 commits avaient touché le contenu villes depuis le
 *     2026-05-26 (dernier : 2026-07-28) → Google ne re-crawlait pas des pages
 *     réellement modifiées ;
 *   - SUR-estimation : `cas-concrets` n'avait pas bougé depuis le 2026-05-24,
 *     soit AVANT la baseline du 2026-06-08 qu'il déclarait → date-gaming
 *     involontaire sur une famille inchangée.
 *
 * `CONTENT_FRESHNESS` porte la date du dernier commit git ayant touché les
 * sources de CHAQUE famille (généré en CI par `scripts/gen-content-freshness.mjs`
 * avant `docker build`, le `.git` étant hors du contexte Docker).
 *
 * Ce n'est PAS un retour au `BUILD_TIME` : une date de build avance à chaque
 * deploy sans changement de contenu (le date-gaming que l'audit fraîcheur du
 * 2026-06-08 avait justement supprimé). Ici une famille inchangée GARDE une date
 * ancienne — c'est le comportement voulu.
 *
 * Fail-soft total : famille absente du manifeste (git indisponible, chemin sans
 * historique) → retour à la constante figée, comportement d'avant.
 */
function editorialFor(family: string, fallback: Date = EDITORIAL_BASELINE): Date {
  const iso = CONTENT_FRESHNESS[family];
  if (!iso) return fallback;
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime()) ? fallback : parsed;
}

/**
 * `<lastmod>` d'un sub-sitemap généré, par ID. Exporté pour que
 * `app/sitemap-index.xml/route.ts` lise LA MÊME source — auparavant l'index
 * dupliquait `EDITORIAL_BASELINE` en dur avec un commentaire « garder en sync
 * manuellement » (fragilité relevée par l'audit).
 */
export function editorialLastmodForSitemapId(id: string): Date {
  if (id === "implantations" || id.startsWith("villes-") || id.startsWith("services-villes-")) {
    return editorialFor("villes", VILLES_EDITORIAL);
  }
  return editorialFor(id);
}

/**
 * Filtre les entries EN si locale EN désactivé (env EN_LOCALE_ENABLED!=true).
 * Élimine les URLs /en/* du sitemap pour éviter que Googlebot crawle des 301s.
 * Nettoie aussi les `alternates.languages.en` qui pointeraient vers 301.
 */
function filterEnIfDisabled(entries: MetadataRoute.Sitemap): MetadataRoute.Sitemap {
  if (!EN_LOCALE_DISABLED) return entries;
  return entries
    .filter((e) => !e.url.includes("/en/") && !e.url.endsWith("/en"))
    .map((e) => {
      const langs = e.alternates?.languages;
      if (!langs) return e;
      const cleaned: Record<string, string> = {};
      for (const [k, v] of Object.entries(langs)) {
        if (k !== "en" && typeof v === "string") cleaned[k] = v;
      }
      return { ...e, alternates: { languages: cleaned } };
    });
}

/**
 * Garde-fou final (audit Search Console du 05/12/2026 : 48 adresses `noindex` listées dans les
 * plans du site). Un plan du site ne liste que des pages indexables : on retire ici toute URL
 * dont la page est `noindex` par la règle Edge (`isNoindexStubRoute`, même source que l'en-tête
 * `X-Robots-Tag`) ou qui est une action de téléchargement (`/telecharger`, `/download`), jamais
 * une page. Aucune page n'est supprimée ni modifiée : seule sa déclaration au plan disparaît.
 */
export function estIndexableAuPlan(
  url: string,
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  let chemin: string;
  try {
    chemin = new URL(url).pathname;
  } catch {
    return false;
  }
  if (/\/(telecharger|download)(\/|$)/.test(chemin)) return false;
  // `env` : la porte de qualité des villes (drapeau `VILLES_PORTE_QUALITE_ACTIVE`) décide, comme
  // l'en-tête Edge. Sans lui, une ville publiable listée par `buildServicesVillesSitemap` serait
  // retirée à tort dès que le drapeau est allumé.
  return !isNoindexStubRoute(chemin, env);
}

export default async function sitemap(props: {
  id: Promise<string>;
  strict?: boolean;
}): Promise<MetadataRoute.Sitemap> {
  const entrees = await construireSitemap(props);
  // Deux retraits, chacun éteint par défaut (ensemble vide) :
  // K10-auto (adresses cassées) et P-sitemap-8 (retrait avec mesure).
  const exclus = await cheminsExclusDuPlan();
  const retenues = filtrerEntreesRetirees(
    entrees.filter(
      (e) =>
        estIndexableAuPlan(e.url) && (exclus.size === 0 || !exclus.has(new URL(e.url).pathname)),
    ),
    await cheminsRetiresDuPlan(),
  );
  // K8 : dates de modification réelles. Éteint par défaut : le plan sort inchangé.
  return daterEntrees(retenues);
}

async function construireSitemap(props: {
  id: Promise<string>;
  /**
   * Mode strict (lot 9 audit blog 2026-10-24) : pour l'id `blog`, une base
   * injoignable lève `SitemapDbIndisponibleError` au lieu de servir un plan sans
   * articles. Réservé au Route Handler `sitemap-blog.xml` (qui répond 503).
   * Le défaut (faux) garde le comportement tolérant du build SSG (stub.invalid).
   */
  strict?: boolean;
}): Promise<MetadataRoute.Sitemap> {
  const id = await props.id;
  // Drip cohort « aujourd'hui » = build time (cohorte villes calculée au build,
  // +VILLES_PER_DAY/jour). NE sert PLUS aux lastmod (figés, cf. EDITORIAL_BASELINE).
  const dripNow = buildTimeOrNow();

  // Static IDs
  switch (id) {
    case "pages":
      return filterEnIfDisabled(
        buildPagesSitemap(
          editorialFor("pages"),
          await hubGuidesEstIndexable(),
          await fichesEquipeSitemap(),
          await dateDernierArticleBlog(),
          await avisPublies(),
          await hubsTypeSitemap(),
          await lastmodPageFondateur(),
        ),
      );
    case "blog":
      // Les articles portent leur `publishedAt` réel via `lastModFor` ; cette
      // date ne sert que de défaut pour les entrées sans date propre.
      return filterEnIfDisabled(
        await buildBlogSitemap(editorialFor("blog"), props.strict === true),
      );
    case "faq":
      return filterEnIfDisabled(await buildFaqSitemap(editorialFor("faq")));
    case "help":
      return filterEnIfDisabled(buildHelpSitemap(editorialFor("help")));
    case "cas-concrets":
      return filterEnIfDisabled(buildCasConcretsSitemap(editorialFor("cas-concrets")));
    case "comparaisons":
      return filterEnIfDisabled(buildComparaisonsSitemap(editorialFor("comparaisons")));
    case "glossaire":
      return filterEnIfDisabled(buildGlossarySitemap(editorialFor("glossaire")));
    case "presse":
      // `publishedAt` réel par communiqué côté builder ; défaut ici.
      return filterEnIfDisabled(
        await buildPresseSitemap(editorialFor("presse"), props.strict === true),
      );
    case "implementation":
      return filterEnIfDisabled(buildImplementationSitemap(editorialFor("implementation")));
    case "implantations":
      return filterEnIfDisabled(
        buildImplantationsHubSitemap(
          editorialFor("villes", VILLES_EDITORIAL),
          await departementsHorsIndex(),
        ),
      );
    case "services-villes-audit":
      return filterEnIfDisabled(
        buildServicesVillesSitemap(editorialFor("villes", VILLES_EDITORIAL), dripNow, "audit"),
      );
    case "services-villes-interventions":
      return filterEnIfDisabled(
        buildServicesVillesSitemap(
          editorialFor("villes", VILLES_EDITORIAL),
          dripNow,
          "interventions",
        ),
      );
    case "services-villes-implementation":
      return filterEnIfDisabled(
        buildServicesVillesSitemap(
          editorialFor("villes", VILLES_EDITORIAL),
          dripNow,
          "implementation",
        ),
      );
    // Sprint S+2 City Domination — 4e verticale un-a-un sitemap dédié.
    case "services-villes-un-a-un":
      return filterEnIfDisabled(
        buildServicesVillesSitemap(editorialFor("villes", VILLES_EDITORIAL), dripNow, "un-a-un"),
      );
    // 2026-06-04 — 5e verticale sites-web-augmentes sitemap dédié.
    case "services-villes-sites-web-augmentes":
      return filterEnIfDisabled(
        buildServicesVillesSitemap(
          editorialFor("villes", VILLES_EDITORIAL),
          dripNow,
          "sites-web-augmentes",
        ),
      );
    // Sprint S+4-B City Domination 2026-05-18 — pages détail outils stack-ia.
    case "stack-ia-tools":
      return filterEnIfDisabled(buildStackIaToolsSitemap(editorialFor("stack-ia-tools")));
    // Phase 3 SEO secteurs (2026-06-21).
    case "secteurs":
      return filterEnIfDisabled(buildSecteursSitemap(editorialFor("secteurs")));
    // Catalogue Formations V2 (Qualiopi, déploiement phasé) — GATÉ par flag.
    case "formations":
      return filterEnIfDisabled(buildFormationsSitemap(editorialFor("formations")));
  }

  // Dynamic IDs : `villes-<regionSlug>` ou `villes-<regionSlug>-<chunkIdx>`.
  // Les regionSlugs ne se terminent jamais par `-<chiffres>` (cf. REGIONS),
  // donc parsing structurel sans ambiguïté.
  if (id.startsWith("villes-")) {
    const rest = id.slice("villes-".length);
    const trailMatch = rest.match(/^(.+)-(\d+)$/);
    if (trailMatch) {
      return filterEnIfDisabled(
        buildVillesByRegionSitemap(
          trailMatch[1]!,
          parseInt(trailMatch[2]!, 10),
          editorialFor("villes", VILLES_EDITORIAL),
          dripNow,
        ),
      );
    }
    return filterEnIfDisabled(
      buildVillesByRegionSitemap(rest, 1, editorialFor("villes", VILLES_EDITORIAL), dripNow),
    );
  }

  // KB DB-aware : déplacé vers le Route Handler runtime
  // `app/sitemap-knowledge.xml/route.ts` (cf. note en tête de fichier). Plus
  // d'ID `knowledge-*` servi par la convention metadata. Un éventuel ancien
  // `/sitemap/knowledge-N.xml` connu de Google tombe naturellement en 404 (param
  // non déclaré) et sera retiré de l'index par Google.

  return [];
}

/**
 * Dédup KB DB-aware : retourne, par type KB, l'ensemble des slugs déjà émis
 * par les builders TS. Le builder DB sautera ces slugs pour éviter qu'un même
 * article apparaisse 2 fois dans sitemap-index (une fois via TS file, une
 * fois via DB row).
 *
 * Convention : on dédupe sur le tuple (type, slug). Si un blog post tier-1
 * existe dans `@/content/blog/posts/*.ts` ET est aussi en DB (cas migration
 * progressive TS → DB), le builder TS gagne (contenu canonique pré-factory).
 *
 * IMPORTANT : tenir cette map en sync avec les builders. Tout nouveau builder
 * TS qui émet des slugs pour un type KB doit ajouter son set ici.
 */
export function buildExcludeSlugsByType(): ReadonlyMap<string, ReadonlySet<string>> {
  const map = new Map<string, Set<string>>();

  // article ← @/content/blog (tier-1 only, déjà filtré par getIndexableBlogPosts)
  map.set("article", new Set(getIndexableBlogPosts().map((p) => p.slug)));

  // case_study ← @/content/case-studies
  map.set("case_study", new Set(getAllCaseStudySlugs()));

  // help_article ← @/content/transversal (centre-aide)
  map.set("help_article", new Set(getAllHelpSlugs()));

  // faq ← @/content/transversal
  map.set("faq", new Set(getAllFaqIds()));

  // glossary_term, guide : pas de fichiers TS aujourd'hui, slugs viennent
  // uniquement de la DB → set vide = aucune exclusion.
  map.set("glossary_term", new Set());
  map.set("guide", new Set());

  return map;
}

// ---------- builders ----------

// Static routes — declared in `routing.pathnames` minus excluded + slug templates.
// Priority 1.0 (home) > 0.8 (depth 2) > 0.6 (depth ≥ 3). changefreq weekly.
/**
 * Fiches équipe indexables. Une lecture en échec ne doit pas faire tomber tout `pages.xml` :
 * sans ces fiches le plan reste valide (elles reviennent à la régénération suivante).
 */
async function fichesEquipeSitemap(): Promise<Array<{ slug: string; lastModified: Date }>> {
  try {
    return fichesSitemapEquipe(await listPublishedMembers());
  } catch (e) {
    console.warn("[sitemap] fiches équipe indisponibles :", e instanceof Error ? e.message : e);
    return [];
  }
}

/**
 * F2 : hubs par type INDEXABLES (N ≥ 2 fiches indexables). Interrupteur `equipe.hubs_par_type` éteint,
 * build stub ou base en erreur : `[]`. Un hub `noindex` (N = 1) n'entre jamais au plan.
 */
async function hubsTypeSitemap(): Promise<Array<{ hubSlug: string; lastModified: Date | null }>> {
  try {
    return (await lireHubsIndexables()).map((h) => ({
      hubSlug: h.hubSlug,
      lastModified: h.derniereMaj,
    }));
  } catch {
    return [];
  }
}

/**
 * Date du dernier article du blog publié (ou modifié). Sert au `lastmod` de l'accueil du blog
 * (`/fr/blog`) : la liste change à chaque article publié, et Google se sert du lastmod pour
 * décider de revenir (Search Console 28/11/2026 : pas de retour sur /fr/blog depuis le 11/09).
 * `null` si la base ne répond pas (build stub, panne) : l'accueil du blog garde sa date éditoriale.
 */
async function dateDernierArticleBlog(): Promise<Date | null> {
  const fs = getIndexableBlogPosts()
    .map((p) => new Date(p.publishedAt).getTime())
    .filter((t) => Number.isFinite(t) && t <= Date.now());
  let db: Date | null = null;
  try {
    const row = await prisma.article.findFirst({
      where: {
        status: "published",
        ...WHERE_ARTICLE_DANS_LE_PLAN_BLOG,
        publishedAt: { not: null, lte: new Date() },
      },
      orderBy: { publishedAt: "desc" },
      select: { publishedAt: true, updatedAt: true },
    });
    db = row?.publishedAt ?? row?.updatedAt ?? null;
  } catch {
    db = null;
  }
  const tous = [...fs, ...(db ? [db.getTime()] : [])];
  return tous.length > 0 ? new Date(Math.max(...tous)) : null;
}

/**
 * Pages « L'IA pour <public> » (refonte 2027) : une adresse FR par page dont la clé `pour-<public>` vaut « nouvelle »
 * (éteinte, la page répond 404 : jamais au plan). Jamais d'URL EN (langue désactivée). Liste lue de
 * `contenu-2027.ts` (données seules, aucun composant). `lastModified` = la date que la page montre (`<time>`).
 */
export function pourEntries(): MetadataRoute.Sitemap {
  return PAGES_POUR.flatMap((p) => {
    const cle = clePourOuNull(p.slug);
    if (!cle || (REFONTE.pages[cle] as string) !== "nouvelle") return [];
    return [
      {
        url: `${SITE_URL}/fr${CHEMIN_POUR}/${p.slug}`,
        lastModified: new Date(DATE_MAJ_POUR),
        changeFrequency: "monthly" as const,
        priority: 0.6,
      },
    ];
  });
}

/**
 * Pages « Ce que l'IA fait pour vous » (refonte 2027) : le hub si `cas-usage-hub` vaut « nouvelle », chaque cas si
 * `cas-usage` vaut « nouvelle » (éteinte, la page répond 404 : jamais au plan). Jamais d'URL EN. `lastModified` = la date
 * que les pages montrent (`<time>`).
 */
export function casUsageEntries(): MetadataRoute.Sitemap {
  const entree = (chemin: string): MetadataRoute.Sitemap[number] => ({
    url: `${SITE_URL}/fr${chemin}`,
    lastModified: new Date(DATE_MAJ_CAS_USAGE),
    changeFrequency: "monthly" as const,
    priority: 0.6,
  });
  const hub =
    (REFONTE.pages["cas-usage-hub"] as string) === "nouvelle" ? [entree(CHEMIN_CAS_USAGE)] : [];
  const cas =
    (REFONTE.pages["cas-usage"] as string) === "nouvelle"
      ? CAS_USAGE.map((c) => entree(`${CHEMIN_CAS_USAGE}/${c.slug}`))
      : [];
  return [...hub, ...cas];
}

/** P-sitemap-7 : adresses portées par le plan de leur famille, donc absentes de `pages.xml` (pas de doublon). */
const PORTEES_PAR_UN_AUTRE_PLAN: ReadonlySet<string> = new Set([
  "/carrieres",
  "/formations",
  "/formations/secteurs",
  "/formations/metiers",
  "/implantations",
]);

function buildPagesSitemap(
  now: Date,
  hubGuidesIndexable = true,
  fichesEquipe: ReadonlyArray<{ slug: string; lastModified: Date }> = [],
  dernierArticleBlog: Date | null = null,
  avisAffiches = true,
  hubsType: ReadonlyArray<{ hubSlug: string; lastModified: Date | null }> = [],
  lastmodFondateur: Date = new Date(WILLIAMS_REVISION_DATE),
): MetadataRoute.Sitemap {
  const entries: MetadataRoute.Sitemap = [];
  for (const key of Object.keys(routing.pathnames) as PathnameKey[]) {
    if (EXCLUDED_FROM_INDEX.includes(key)) continue;
    // Règle GÉNÉRALE (07/12/2026) : une page `noindex` n'entre jamais au plan. La fonction est celle
    // que lit la page (`indexabilite-plan.ts`) ; ex. `/livres` tant qu'aucun livre n'est en vente.
    if (!pageStatiqueAuPlan(key)) continue;
    // Vérification en ligne du 04/12/2026 : `/fr/avis` répond 404 tant qu'aucun avis n'est publié
    // (règle automatique de `avisPublies`) mais figurait dans pages.xml. Il revient seul au 1er avis.
    if (key === "/avis" && !avisAffiches) continue;
    if (isSlugTemplate(key)) continue;
    if (PORTEES_PAR_UN_AUTRE_PLAN.has(key as string)) continue;
    // V1-17 : hub /guides vide = noindex, donc hors pages.xml (revient seul avec le 1er guide).
    if (key === "/guides" && !hubGuidesIndexable) continue;
    // Baromètre 2027 (horloge réelle, `now` ici est une date éditoriale) : noindex donc hors pages.xml avant BAROMETRE_DATE_OUVERTURE (1er décembre 2026).
    if (key === "/ressources/barometre-ia-tpe-pme-2027" && !barometreEstPublic()) continue;
    // Cas concrets éteints (2026-11-08) : la page répond 404, donc hors pages.xml.
    if (key === "/cas-concrets" && !CAS_CONCRETS_AFFICHES) continue;
    // Page de réassurance Qualiopi : Phase-B uniquement (la page `notFound()` en
    // Phase A tant que l'agrément n'est pas public). On la garde HORS sitemap tant
    // que `OF_PUBLIC_DISCLOSURE_ENABLED` ≠ "true" pour éviter une URL 404 dans
    // pages.xml (incohérence GSC + crawl budget gaspillé).
    if (
      key === "/certification-qualiopi" &&
      (!isQualiopiPublicDisclosureEnabled() || !isQualiopiCertificationObtenue())
    )
      continue;
    // Catalogue : redirige vers /fr/formations tant que la certification n'est
    // pas délivrée (feuilletoir avec logo Qualiopi, 2026-10-14) → hors sitemap.
    // R7 (08/11/2026) : la page redirige aussi tant que les prix publics sont masqués.
    if (key === "/catalogue" && !isQualiopiCertificationObtenue()) continue;
    if (key === "/catalogue" && !PRIX_PUBLICS_AFFICHES) continue;
    // Date PAR ROUTE (audit SEO 2026-11-11, I2) : avant, les 87 URL portaient
    // toutes `now` (date de la famille `pages`). `dateRoute` est la fonction que
    // lit aussi le `dateModified` JSON-LD de la page (`buildWebPageJsonLd`) ;
    // elle retombe sur la famille `pages` — donc sur `now` — si la route est
    // absente du manifeste.
    let lastModified = new Date(dateRoute(key));
    // Accueil du blog : lastmod = dernier article publié (jamais « maintenant », jamais dans le futur).
    if (key === "/blog" && dernierArticleBlog && dernierArticleBlog > lastModified) {
      // (`now` est ici une date éditoriale figée : le garde-fou du futur lit l'horloge réelle.)
      if (dernierArticleBlog.getTime() <= Date.now()) lastModified = dernierArticleBlog;
    }
    // Le hub change quand une fiche paraît ou change : lastmod = fiche la plus récente (jamais dans le futur).
    if (key === "/equipe") {
      const derniere = fichesEquipe.reduce<Date | null>(
        (max, f) => (!max || f.lastModified > max ? f.lastModified : max),
        null,
      );
      if (derniere && derniere > lastModified && derniere.getTime() <= Date.now()) {
        lastModified = derniere;
      }
    }
    for (const locale of effectiveLocales) {
      // Baromètre 2027 : FR seul, pas d'URL EN dans le sitemap.
      if (key === "/ressources/barometre-ia-tpe-pme-2027" && locale === "en") continue;
      const url = localeUrl(key, locale);
      entries.push({
        url,
        lastModified,
        changeFrequency: "weekly",
        priority: key === "/" ? 1 : (key as string).split("/").length === 2 ? 0.8 : 0.6,
        alternates: { languages: alternateLanguages(key) },
      });
    }
  }
  // Fiche fondateur `/equipe/williams` — page d'autorité d'entité (E-E-A-T /
  // Knowledge Panel), servie statiquement (FR only, `williams-person.ts`). Le
  // template `/equipe/[slug]` est exclu du sitemap (slug template) ; on ajoute
  // donc explicitement l'URL réelle pour la rendre découvrable par Google
  // (audit sitelinks 2026-07-06). FR uniquement (doctrine content-gen v1.2).
  //
  // Priorité 0.8 (2026-08-19) : c'est la page d'entité du dirigeant, refondue
  // en fiche d'autorité complète. 0.6 la classait au niveau d'une sous-page de
  // service, sous les hubs de premier niveau — pour une URL que l'on veut voir
  // rattachée à l'entité de marque dans le Knowledge Graph.
  entries.push({
    url: `${SITE_URL}/fr/equipe/williams`,
    // Date de révision éditoriale (celle de la fiche et du JSON-LD), pas « maintenant » : un
    // `lastModified` qui avance à chaque génération n'est plus un signal de fraîcheur.
    // F1 allumé : la date de la page v8 (= `dateModified` = date visible) ; éteint : inchangé.
    lastModified: lastmodFondateur,
    changeFrequency: "monthly",
    priority: 0.8,
  });
  entries.push(...pourEntries());
  entries.push(...casUsageEntries());
  // L'auteur des articles est Williams Jullin : la cible du `@id` d'auteur est sa fiche, déjà
  // déclarée plus haut (`/fr/equipe/williams`).
  // Fiches des collaborateurs publiés : toutes (jamais cachées des moteurs). Base stub : liste vide.
  for (const f of fichesEquipe) {
    entries.push({
      url: `${SITE_URL}/fr/equipe/${f.slug}`,
      lastModified: f.lastModified,
      changeFrequency: "monthly",
      priority: 0.5,
    });
  }
  // F2 : hubs par type indexables (lastmod = dernière publication ou modification d'une fiche du type).
  for (const h of hubsType) {
    entries.push({
      url: `${SITE_URL}/fr/equipe/${h.hubSlug}`,
      ...(h.lastModified ? { lastModified: h.lastModified } : {}),
      changeFrequency: "weekly",
      priority: 0.6,
    });
  }
  /**
   * Catalogue des livres (2026-08-17) — SEULS les ouvrages réellement en vente.
   *
   * `livresPublies()` filtre sur l'URL d'achat, et c'est la même condition qui met les
   * fiches en `noindex`. Déclarer au sitemap une page qu'on demande par ailleurs de ne pas
   * indexer est une contradiction que la Search Console remonte en « page exclue par la
   * balise noindex » — un signal de négligence sur un domaine, pour un gain nul. Le hub
   * suit ses fiches : rien à lister, rien à déclarer.
   */
  const livres = livresPublies();
  if (livres.length > 0) {
    entries.push({
      url: `${SITE_URL}/fr/livres`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.7,
    });
    for (const livre of livres) {
      entries.push({
        url: `${SITE_URL}/fr/livres/${livre.slug}`,
        lastModified: now,
        changeFrequency: "monthly",
        priority: 0.7,
      });
    }
  }
  // Une URL ne sort qu'UNE fois au plan (`/fr/equipe/williams` sortait deux fois) : la première entrée, la plus riche, est gardée.
  const vues = new Set<string>();
  for (let i = 0; i < entries.length; i++) {
    const u = entries[i]!.url;
    if (vues.has(u)) entries.splice(i--, 1);
    else vues.add(u);
  }
  return entries;
}

// Blog posts use real `publishedAt` for `lastModified` — Google rewards
// accurate lastmod (signal not gameable, used for crawl prioritization).
// Categories / tags / authors stay on `now` (the listing page changes when
// a new post enters the corpus).
async function buildBlogSitemap(now: Date, strict = false): Promise<MetadataRoute.Sitemap> {
  // Anti-doorway HCU 2024 (Sprint 14.10) : seuls les articles tier-1 dont le
  // `qualityScore` est ≥ 70 entrent dans le sitemap (filtre RÉEL depuis le lot 9
  // de l'audit blog du 24/10/2026 : avant, le commentaire promettait le score
  // mais seul le palier tier-1 était testé, et le publish force tier-1).
  // Les seuils « 800 mots / FAQ ≥ 4 / réponse directe 40-80 mots » ne sont PAS
  // contrôlés ici : ils relèvent du worker de génération (lots 2 et suivants) et
  // le plancher de longueur reste une décision de Will. Tier-2 (bulk en attente
  // review) et tier-3 (drafts) restent crawlables mais hors sitemap → crawl
  // budget Google concentré.
  //
  // Audit indexation 2026-05-15 P1-11 — DB-aware : on lit aussi les Article
  // tier-1 indexable publiés via la factory content-gen (table Article) +
  // dédup sur les slugs FS (FS hardcodé prioritaire car contenu éditorial
  // original, DB factory secondaire). Avant ce patch, les articles factory
  // n'apparaissaient PAS dans sitemap-blog si KB_BACKEND_UNIFIED_ARTICLE=false
  // → invisibles pour Googlebot/Bingbot via discovery.
  const fsIndexable = getIndexableBlogPosts();
  const fsSlugs = new Set(fsIndexable.map((p) => p.slug));
  const datesBySlug = new Map<string, string>(fsIndexable.map((p) => [p.slug, p.publishedAt]));

  let dbArticles: Array<{
    slug: string;
    updatedAt: Date | null;
    publishedAt: Date | null;
    templateVariant: string | null;
  }> = [];
  try {
    const rows = await prisma.article.findMany({
      // Filtre COMMUN au plan d'images du blog (lot 9 : plancher de qualité, `null` exclu).
      // Règle unique page ↔ plan (`@/lib/seo/indexabilite-article`) : plancher de qualité pour les articles
      // publiés depuis la barrière ; les articles existants restent au plan quelle que soit leur note.
      where: { status: "published", ...WHERE_ARTICLE_DANS_LE_PLAN_BLOG },
      select: {
        publishedAt: true,
        // `templateVariant` requis pour router les guides vers `/guides/:slug`
        // (fix 2026-07-06, cf. `resolveArticleRoute` — SSOT du redirect canonique).
        templateVariant: true,
        translations: {
          where: { locale: "fr" },
          take: 1,
          // Date honnête : celle du texte (traduction), la même que la page et son JSON-LD.
          select: { slug: true, updatedAt: true },
        },
      },
      take: BLOG_SITEMAP_MAX_URLS,
    });
    dbArticles = rows
      .map((r) => {
        const t = r.translations[0];
        if (!t) return null;
        // Garde-fou 2026-07-11 : un slug à slash (`glossaire/…`) génère une URL
        // 2-segments qui 404 → ne JAMAIS l'exposer au sitemap (sinon « indexation
        // refusée » côté GSC). Cf. isRoutableArticleSlug.
        if (!isRoutableArticleSlug(t.slug)) return null;
        return {
          slug: t.slug,
          updatedAt: t.updatedAt,
          publishedAt: r.publishedAt,
          templateVariant: r.templateVariant,
        };
      })
      .filter(
        (
          r,
        ): r is {
          slug: string;
          updatedAt: Date;
          publishedAt: Date | null;
          templateVariant: string | null;
        } => r !== null,
      );
    // P3 (2026-06-21) — alerte AVANT le plafond Google (50k) : prévoir le chunking
    // runtime dédié quand on approche. `take` plafonne déjà à 45k, donc si on
    // atteint ce seuil, des articles commencent à être tronqués du sitemap.
    if (dbArticles.length >= BLOG_SITEMAP_ALERT_THRESHOLD) {
      console.warn(
        `[sitemap] blog articles=${dbArticles.length} ≥ ${BLOG_SITEMAP_ALERT_THRESHOLD} ` +
          `(plafond ${BLOG_SITEMAP_MAX_URLS}, limite Google 50k) — planifier le chunking runtime du sitemap blog.`,
      );
    }
  } catch (err) {
    // Mode strict (Route Handler runtime) : on NE sert PAS un plan sans articles
    // en 200, la route répond 503. Mode tolérant (build SSG, stub.invalid) :
    // best-effort, la DB peut être down.
    if (strict) {
      if (estPanneBase(err)) throw new SitemapDbIndisponibleError("blog");
      throw err;
    }
    dbArticles = [];
  }

  // P-CAS : les études de cas qui ne passent pas le contrôle d'honnêteté sont hors sitemap
  // (noindex posé aussi sur la page). Filet temporaire, réversible, rien n'est supprimé.
  const casMasques = await slugsCasNonConformes();
  dbArticles = dbArticles.filter((a) => articleEstAuPlanBlog(a.slug, casMasques));

  // Inject DB slugs not already in FS
  for (const a of dbArticles) {
    if (fsSlugs.has(a.slug)) continue;
    // F148 (D9) : date ET heure (ISO complet), pas le jour seul — le plan du blog classe ainsi
    // les articles d'une même journée (le flux RSS donnait déjà l'heure).
    const isoDate = (a.updatedAt ?? a.publishedAt ?? now).toISOString();
    datesBySlug.set(a.slug, isoDate);
  }

  const indexableSlugs = Array.from(datesBySlug.keys());

  // Fix 2026-07-06 — router chaque slug vers sa route CANONIQUE (blog vs guides)
  // via `resolveArticleRoute` (miroir EXACT du redirect réel `blog/[slug]/page.tsx`
  // + `guides/loader.ts`). AVANT : tous les slugs étaient émis sous `/blog/:slug`,
  // donc les guides piliers (slug `guide-…` OU templateVariant « guide ») étaient
  // annoncés en `/blog/guide-…` qui 308-redirige vers `/guides/guide-…` → URL
  // redirigée dans le sitemap + guides ABSENTS de leur URL canonique. On sépare.
  // (Les FS posts n'ont pas de `templateVariant` → routés par slug = /blog sauf
  //  slug `guide-` ; `isNews:false` garanti par le `where` DB ci-dessus.)
  const templateVariantBySlug = new Map<string, string | null>();
  for (const a of dbArticles) templateVariantBySlug.set(a.slug, a.templateVariant);
  const blogSlugs: string[] = [];
  const guideSlugs: string[] = [];
  for (const slug of indexableSlugs) {
    const route = resolveArticleRoute({
      isNews: false,
      slug,
      templateVariant: templateVariantBySlug.get(slug) ?? null,
    });
    (route === "guides" ? guideSlugs : blogSlugs).push(slug);
  }

  // Catégories content-gen (DB-driven) ayant >=1 article publié non-news.
  // Audit e2e 2026-06-17 : les 5 hubs /blog/categorie/blog-* (générés par
  // generateStaticParams) n'étaient pas découvrables via le sitemap (seules les
  // catégories FS l'étaient). On exclut les catégories vides (anti-thin, cohérent
  // avec le noindex de la page catégorie). Au build stub (cf. ADR 0026) la requête
  // renvoie [] ; l'ISR (revalidate 86400) repeuple avec la vraie DB.
  const cgCategorySlugs = (
    await prisma.category
      .findMany({
        where: {
          slug: { in: [...DB_BLOG_CATEGORY_SLUGS] },
          // Même règle que la page `/blog/categorie/<slug>` : une catégorie sans article
          // traduit en FR est `noindex` côté page, donc absente du plan.
          articles: {
            some: {
              status: "published",
              isNews: false,
              translations: { some: { locale: "fr" } },
            },
          },
        },
        select: { slug: true },
      })
      .catch(() => [])
  ).map((c) => c.slug);

  return buildDynamic(
    [
      {
        fr: "/blog/:slug",
        slugs: blogSlugs,
        changeFrequency: "monthly",
        priority: 0.5,
        lastModFor: (slug) => datesBySlug.get(slug) ?? now,
      },
      {
        // Guides piliers — URL canonique `/guides/:slug` (cf. resolveArticleRoute).
        // Émis ici (et plus sous `/blog/guide-…` qui 308-redirige) pour rester
        // découvrables via le sitemap-blog sans URL redirigée (fix 2026-07-06).
        fr: "/guides/:slug",
        slugs: guideSlugs,
        changeFrequency: "monthly",
        priority: 0.6,
        lastModFor: (slug) => datesBySlug.get(slug) ?? now,
      },
      {
        fr: "/blog/categorie/:slug",
        en: "/blog/category/:slug",
        slugs: [...getAllBlogCategorySlugs(), ...cgCategorySlugs],
        changeFrequency: "monthly",
        priority: 0.5,
      },
      {
        fr: "/blog/tag/:slug",
        slugs: getAllBlogTagSlugs(),
        changeFrequency: "monthly",
        priority: 0.4,
      },
      {
        fr: "/blog/auteur/:slug",
        en: "/blog/author/:slug",
        slugs: getAllBlogAuthorSlugs(),
        changeFrequency: "monthly",
        priority: 0.4,
      },
      // Sprint 14.10 — pages taxonomies métier (secteur · taille · service).
      {
        fr: "/blog/secteur/:slug",
        en: "/blog/sector/:slug",
        slugs: [...getAllBlogSectorSlugs()],
        changeFrequency: "monthly",
        priority: 0.5,
      },
      {
        fr: "/blog/taille/:slug",
        en: "/blog/size/:slug",
        slugs: [...getAllBlogCompanySizeSlugs()],
        changeFrequency: "monthly",
        priority: 0.5,
      },
      {
        fr: "/blog/service/:slug",
        slugs: [...getAllBlogServiceTypeSlugs()],
        changeFrequency: "monthly",
        priority: 0.5,
      },
    ],
    now,
  );
}

function buildHelpSitemap(now: Date): MetadataRoute.Sitemap {
  // Audit final P1-12 fix : `/faq/:slug` déplacé dans `buildFaqSitemap`
  // (sub-sitemap dédié `sitemap-faq.xml`). Help reste centre-aide + categories.
  return buildDynamic(
    [
      {
        fr: "/centre-aide/:slug",
        en: "/help/:slug",
        slugs: getAllHelpSlugs(),
        changeFrequency: "monthly",
        priority: 0.6,
      },
      {
        fr: "/centre-aide/categorie/:slug",
        en: "/help/category/:slug",
        slugs: getAllHelpCategorySlugs(),
        changeFrequency: "monthly",
        priority: 0.5,
      },
    ],
    now,
  );
}

/**
 * Audit final P1-12 fix — sub-sitemap dédié FAQ (Q/R Speakable).
 *
 * Auparavant bundled dans `help.xml`. La séparation permet à Google /
 * Bing AI / Perplexity d'isoler les Q/R structurées (Q/R Speakable)
 * du centre-aide rédactionnel. Volume V1 modéré, scale 100+ Q/R post
 * Q/R post-process auto § 29 (commit S6.1 `a2f9638`).
 *
 * V1 = FAQ legacy `getAllFaqIds()` depuis `@/content/transversal.ts`.
 * Fix audit FAQ 2026-05-31 (axe A3) : on ajoute les Q/R DB réellement indexables
 * (Track A éditorial + Track B promu tier-1) via `listIndexableFaqSlugs()`
 * (DB-safe, try/catch → legacy seul si DB down). Dédup par slug avec le legacy.
 */
async function buildFaqSitemap(now: Date): Promise<MetadataRoute.Sitemap> {
  // V1-3 : requête directe des indexables, sans le plafond de 5 000 de listFaqs().
  // Le prédicat reste appliqué ICI aussi : le plan et la page partagent
  // `isFaqItemIndexable` (garde S2-4, tests/unit/seo/sitemap-hygiene.spec.ts).
  const indexable = (await listIndexableFaqs()).filter(isFaqItemIndexable);
  const slugs = Array.from(new Set([...getAllFaqIds(), ...indexable.map((f) => f.slug)]));

  // Hubs thématiques (axe C1) : index `/faq/par-thematique` + catégories avec
  // ≥ 3 Q/A indexables (les thin sortent noindex, donc hors sitemap — doctrine
  // « tier-1 only » du sitemap, anti-doorway HCU).
  const countByCat = new Map<string, number>();
  for (const f of indexable) countByCat.set(f.category, (countByCat.get(f.category) ?? 0) + 1);
  const catSlugs = FAQ_CATEGORIES.filter((c) => (countByCat.get(c.slug) ?? 0) >= 3).map(
    (c) => c.slug,
  );

  return [
    ...buildDynamic([{ fr: "/faq/:slug", slugs, changeFrequency: "monthly", priority: 0.7 }], now),
    ...buildDynamic(
      [{ fr: "/faq/par-thematique", slugs: [""], changeFrequency: "weekly", priority: 0.6 }],
      now,
    ),
    ...buildDynamic(
      [
        {
          fr: "/faq/par-thematique/:slug",
          slugs: catSlugs,
          changeFrequency: "monthly",
          priority: 0.5,
        },
      ],
      now,
    ),
  ];
}

// NB : `buildNewsSitemap` retiré 2026-05-15 (audit Sitemap+IndexNow §4.1.3 P0-3).
// Le sitemap-news vit désormais à `src/app/sitemap-news.xml/route.ts` (Route
// Handler XML brut conforme Google News : namespace `xmlns:news`, fenêtre 48h
// stricte, max 1000 URLs). La convention `MetadataRoute.Sitemap` de Next 16 ne
// supporte pas le namespace requis par Google News.

function buildCasConcretsSitemap(now: Date): MetadataRoute.Sitemap {
  // Cas concrets éteints (2026-11-08) : aucune URL, la page répond 404.
  if (!CAS_CONCRETS_AFFICHES) return [];
  return buildDynamic(
    [
      {
        fr: "/cas-concrets/:slug",
        slugs: getAllCaseStudySlugs(),
        changeFrequency: "monthly",
        priority: 0.6,
      },
      {
        fr: "/cas-concrets/secteur/:slug",
        en: "/case-studies/industry/:slug",
        slugs: getAllIndustrySlugs(),
        changeFrequency: "monthly",
        priority: 0.5,
      },
    ],
    now,
  );
}

function buildComparaisonsSitemap(now: Date): MetadataRoute.Sitemap {
  return buildDynamic(
    [
      {
        fr: "/comparaisons/:slug",
        slugs: getAllComparisonSlugs(),
        changeFrequency: "monthly",
        priority: 0.5,
      },
    ],
    now,
  );
}

/**
 * Sub-sitemap `guides` — Sprint S+3 P0-7 (audit 18-TYPE-7-COMPARAISONS-GUIDES §8).
 *
 * Contient UNIQUEMENT le hub `/guides` (1 URL × N locales). Les guides
 * individuels (`/guides/[slug]`) sont déjà émis via le sub-sitemap `blog`
 * (continuité éditoriale Articles : un guide pilier est un Article avec
 * `templateVariant="guide-pilier"`, indexé tier-1 via `buildBlogSitemap`).
 *
 * `lastModified` = `EDITORIAL_BASELINE` (date éditoriale figée, audit fraîcheur
 * 2026-06-08). Avant : `BUILD_TIME` → le hub se prétendait modifié à chaque deploy.
 * TODO Vague 2 : passer à `max(publishedAt)` DB des guides (signal de fraîcheur
 * réel quand un nouveau guide est publié) — nécessite de rendre ce builder async.
 */
// Sub-sitemap `secteurs` — Phase 3 SEO (2026-06-21). 11 URLs : hub /secteurs +
// 10 piliers /secteurs/[secteur] (les 50 croisées sont retirées : 301 vers le pilier).
// Anti-doorway HCU : chaque page porte du contenu pain-matrix UNIQUE par combo
// (hand-authored 50/50), pas un gabarit ville-swap. `lastModified = BUILD/EDITORIAL`
// (contenu éditorial stable). Priorité hub 0.8 > pilier 0.7 > croisée 0.6.
function buildSecteursSitemap(_now: Date): MetadataRoute.Sitemap {
  const entries: MetadataRoute.Sitemap = [];
  const push = (path: string, priority: number) => {
    for (const locale of effectiveLocales) {
      const frUrl = `${SITE_URL}/fr${path}`;
      const url = `${SITE_URL}/${locale}${path}`;
      entries.push({
        url,
        // Même clé que la date affichée par la page : `dateRoute(path)`.
        lastModified: new Date(dateRoute(path)),
        changeFrequency: "monthly",
        priority,
        alternates: { languages: { fr: frUrl, "x-default": frUrl } },
      });
    }
  };
  // Hub
  push("/secteurs", 0.8);
  // 10 piliers + 50 croisées
  for (const sector of CLIENT_SECTORS) {
    push(`/secteurs/${sector.slug}`, 0.7);
    // 2026-12-02 : les 50 croisées /secteurs/<secteur>/<prestation> sont retirées (301 vers le
    // pilier, cf. next.config.ts) : une URL qui redirige n'a rien à faire dans un sitemap.
  }
  return entries;
}

/**
 * Sub-sitemap `glossaire` — Sprint S+4-A 2026-05-18 (audit 22-TYPE-11 P1-19).
 *
 * Contient :
 *   - le hub `/glossaire` (1 URL × locales effectives) — déjà émis aussi via
 *     `pages.xml` (mapping `routing.pathnames`) mais on le re-déclare ici pour
 *     que Search Console groupe le hub avec ses termes (UX diagnostique).
 *   - 60 termes `/glossaire/[slug]` × locales effectives = ~60 URLs en mode
 *     FR-only (cohérence EN désactivé prod 2026-05-16) ou ~120 URLs si EN réactivé.
 *
 * `lastModified = BUILD_TIME` — un terme glossaire évolue rarement, et même
 * une mise à jour de définition est captée par le BUILD_TIME (chaque deploy
 * regénère le sitemap). Pas de DB-aware ici car la SSOT vit en TS hardcode
 * (`src/content/glossary-extension.ts`).
 *
 * Priority 0.6 (sous les pages stratégiques 0.8, au-dessus des taxonomies 0.4-0.5).
 * ChangeFrequency `monthly` — alignement réaliste avec la cadence d'enrichissement
 * du glossaire (Will valide périodiquement les ajouts).
 */
function buildGlossarySitemap(_now: Date): MetadataRoute.Sitemap {
  const modifie = new Date(GLOSSARY_UPDATED_ISO);
  const entries: MetadataRoute.Sitemap = [];

  // 1) Le hub /glossaire (FR canonique + EN miroir si activé).
  const hubKey = "/glossaire" as PathnameKey;
  for (const locale of effectiveLocales) {
    const url = `${SITE_URL}/${locale}${localizedHref(hubKey, locale)}`;
    entries.push({
      url,
      lastModified: modifie,
      changeFrequency: "monthly",
      priority: 0.7,
      alternates: { languages: alternateLanguages(hubKey) },
    });
  }

  // 2) Chaque terme /glossaire/[slug] (FR canonique + EN miroir si activé).
  // Slugs identiques en FR et EN (les termes IA sont des sigles anglo-saxons
  // ou des concepts internationaux — pas de translation des slugs).
  // Audit indexation 2026-06-17 : n'inclure QUE les termes réellement indexables
  // (prose FR ≥ 120 mots cumulés). Les termes thin rendent `noindex` côté page
  // (`glossaire/[slug]/page.tsx`) → les sitemapper créait une incohérence
  // sitemap↔page (Google perd confiance dans le sitemap). SSOT = isGlossaryTermIndexable.
  const slugs = listGlossaryTermSlugs().filter((slug) => isGlossaryTermIndexable(slug));
  for (const slug of slugs) {
    const frUrl = `${SITE_URL}/fr/glossaire/${slug}`;
    const enUrl = `${SITE_URL}/en/glossary/${slug}`;
    const langs = { fr: frUrl, en: enUrl, "x-default": frUrl };
    entries.push({
      url: frUrl,
      lastModified: modifie,
      changeFrequency: "monthly",
      priority: 0.6,
      alternates: { languages: langs },
    });
    if (!EN_LOCALE_DISABLED) {
      entries.push({
        url: enUrl,
        lastModified: modifie,
        changeFrequency: "monthly",
        priority: 0.6,
        alternates: { languages: langs },
      });
    }
  }

  return entries;
}

/**
 * Sub-sitemap `presse` — Sprint S+4-D 2026-05-18 (audit 19-TYPE-8-PRESSE P1-18).
 *
 * Contient les pages détail communiqués `/presse/[slug]` × locales effectives.
 * Le hub `/presse` est déjà émis via `pages.xml` (mapping statique `routing.pathnames`).
 *
 * Source de vérité = la DB (communiqués publiés en console admin), la MÊME que la
 * page `/presse/[slug]` (`getPressReleaseBySlug` → `notFound()` si absent). Fix
 * 2026-07-06 : avant, ce builder lisait les fixtures `PRESS_RELEASES` (3 slugs)
 * alors que le fallback fixtures a été RETIRÉ du rendu (admin-only, décision Will
 * 2026-06-23) → le sitemap annonçait 3 URLs qui 404-aient. `lastModified` =
 * `publishedAt` réel (signal de fraîcheur honnête). Stub-safe : au build
 * `stub.invalid` la query renvoie `[]` → sitemap presse vide → GATÉ hors de
 * `sitemap-index.xml` (cf. `presseEmittableCount`, pattern anti-vide KB/blog) ;
 * l'ISR runtime le repeuple dès qu'un communiqué est publié en console.
 *
 * Priority 0.7 — entre les pages stratégiques (0.8) et le contenu éditorial
 * récurrent (0.5). Un communiqué annonce un événement précis (lancement,
 * jalon) qui mérite découverte prioritaire les premières semaines.
 * ChangeFrequency `monthly` (un communiqué change rarement après publication,
 * fixes mineurs ratrappés par BUILD_TIME dans `pages.xml`).
 *
 * Slugs FR/EN identiques (les slugs de communiqués sont des identifiants
 * canoniques typés `lancement-plateforme-axion-ia-2026` non traduits — la
 * traduction est dans le titre + body, pas l'URL).
 */
async function buildPresseSitemap(_now: Date, strict = false): Promise<MetadataRoute.Sitemap> {
  // DB-driven (même source que la page). Slug par locale via la translation
  // correspondante (FR canonique requis, EN miroir si présent + EN activé).
  // try/catch défensif : une table absente / DB down ne doit jamais casser le
  // sitemap → `[]` (le gate anti-vide de l'index retire alors presse.xml).
  let rows: Array<{
    publishedAt: Date | null;
    createdAt: Date;
    pdfStoragePath: string | null;
    translations: Array<{
      locale: string;
      slug: string;
      title: string;
      dek: string | null;
      body: string | null;
    }>;
  }> = [];
  try {
    rows = await prisma.pressRelease.findMany({
      where: { status: "published", deletedAt: null },
      orderBy: [{ sortOrder: "asc" }, { publishedAt: "desc" }],
      select: {
        publishedAt: true,
        createdAt: true,
        pdfStoragePath: true,
        translations: {
          select: { locale: true, slug: true, title: true, dek: true, body: true },
        },
      },
    });
  } catch (err) {
    // Mode strict (route runtime) : panne ≠ « aucun communiqué » → 503, pas un plan vide.
    if (strict) {
      if (estPanneBase(err)) throw new SitemapDbIndisponibleError("presse");
      throw err;
    }
    rows = [];
  }

  const entries: MetadataRoute.Sitemap = [];
  for (const row of rows) {
    const fr = row.translations.find((t) => t.locale === "fr");
    if (!fr) continue; // FR canonique requis (doctrine content-gen)
    // S2-2 : même règle que la page `/presse/[slug]` (`communiqueIndexable`).
    // Un communiqué court sans PDF est `noindex` → hors plan du site. La page
    // teste `pdfUrl`, dérivé de `pdfStoragePath` (src/server/press/queries.ts).
    const pdfUrl = row.pdfStoragePath;
    if (!communiqueIndexable({ pdfUrl, body: fr.body })) continue;
    // Communiqué retiré (formes interdites) : l'adresse redirige (301) → hors plan du site, quelle que
    // soit la version de la page (ancienne ou nouvelle).
    if (
      communiqueRetire({
        slug: fr.slug,
        title: fr.title,
        dek: fr.dek ?? "",
        body: fr.body ?? "",
      })
    )
      continue;
    const enRaw = row.translations.find((t) => t.locale === "en");
    const en = enRaw && communiqueIndexable({ pdfUrl, body: enRaw.body }) ? enRaw : undefined;
    // `publishedAt` peut être null (brouillon promu) → fallback createdAt.
    // P-technique-9 : date ET heure réelles (tronquée au jour, une reprise le jour même passait inaperçue).
    const lastMod = (row.publishedAt ?? row.createdAt).toISOString();
    const frUrl = `${SITE_URL}/fr/presse/${fr.slug}`;
    const enUrl = en ? `${SITE_URL}/en/press/${en.slug}` : undefined;
    const langs: Record<string, string> = { fr: frUrl, "x-default": frUrl };
    if (enUrl) langs.en = enUrl;
    entries.push({
      url: frUrl,
      lastModified: lastMod,
      changeFrequency: "monthly",
      priority: 0.7,
      alternates: { languages: langs },
    });
    if (!EN_LOCALE_DISABLED && enUrl) {
      entries.push({
        url: enUrl,
        lastModified: lastMod,
        changeFrequency: "monthly",
        priority: 0.7,
        alternates: { languages: langs },
      });
    }
  }
  return entries;
}

function buildImplementationSitemap(now: Date): MetadataRoute.Sitemap {
  return buildDynamic(
    [
      {
        fr: "/implementation/par-fonction/:slug",
        en: "/implementation/by-function/:slug",
        slugs: AUTOMATISATION_SLUGS_FR,
        slugsEn: AUTOMATISATION_SLUGS_EN,
        changeFrequency: "monthly",
        priority: 0.6,
      },
    ],
    now,
  );
}

/**
 * Sub-sitemap `stack-ia-tools` — Sprint S+4-B City Domination 2026-05-18
 * (audit P1-17 `_AUDIT/CONTENT-GEN-DEEP-AUDIT-2026-05-18/20-TYPE-9-STACK-IA.md`).
 *
 * Émet les 11 pages détail outils `/stack-ia/[tool]` (FR) +
 * `/ai-stack/[tool]` (EN miroir). Volume V1 ~22 URLs (11 × 2 locales) ;
 * `effectiveLocales` filtre auto EN si désactivé (`EN_LOCALE_ENABLED!=true`).
 *
 * `lastModified` = `BUILD_TIME` (les fiches outils bougent peu — révisées
 * 1-2 fois/trimestre lors des revues stack). `priority` = 0.6 (depth ≥ 3,
 * mais valeur éditoriale supérieure aux pages techniques `/components` etc).
 */
function buildStackIaToolsSitemap(now: Date): MetadataRoute.Sitemap {
  return buildDynamic(
    [
      {
        fr: "/stack-ia/:slug",
        en: "/ai-stack/:slug",
        slugs: getAllStackToolSlugs(),
        changeFrequency: "monthly",
        priority: 0.6,
      },
    ],
    now,
  );
}

/**
 * Sub-sitemap `formations` — Catalogue Formations V2 (Qualiopi, déploiement phasé).
 *
 * ⚠️ GATING OBLIGATOIRE : ce builder retourne un tableau VIDE tant que
 * `OF_PUBLIC_DISCLOSURE_ENABLED` ≠ "true" (Phase A). Le sitemap public ne doit
 * PAS exposer les URLs formation tant que l'agrément OF (NDA + Qualiopi) n'est
 * pas obtenu — afficher Qualiopi/CPF/OPCO avant certification est illégal.
 * `generateSitemaps()` ne déclare déjà PAS l'ID `formations` en Phase A ; ce
 * `return []` est une garde secondaire (defense-in-depth) au cas où l'ID serait
 * sollicité directement (`/sitemap/formations.xml`).
 *
 * Contenu (Phase B uniquement) :
 *   - le hub `/formations` (priority 0.8)
 *   - les 2 listings par catégorie `/formations/metiers` + `/formations/secteurs`
 *   - les 22 fiches `/formations/<slug>` (FORMATIONS_V2, slug FR canonique +
 *     slug EN miroir routing-only)
 *
 * Slugs EN = mapping de route uniquement (contenu 100 % FR, EN désactivé
 * 301→FR). `effectiveLocales` / `filterEnIfDisabled` retirent les URLs EN du
 * sitemap servi tant que `EN_LOCALE_ENABLED` ≠ "true". `lastModified` =
 * `EDITORIAL_BASELINE` (date éditoriale figée, audit fraîcheur 2026-06-08).
 * Aucun prix ici (le sitemap ne porte pas de montant ; les prix dérivent de
 * FORMATION_PRICE_MATRIX côté pages).
 */
function buildFormationsSitemap(now: Date): MetadataRoute.Sitemap {
  // Public/live (décision Will 2026-06-11) — pages marketing publiques
  // (hub + tarifs + métiers/secteurs + 22 fiches), ZÉRO mention Qualiopi côté public.
  const entries: MetadataRoute.Sitemap = [];

  // Hub /formations · /training.
  const hubs: ReadonlyArray<{ fr: string; en: string; priority: number }> = [
    // /formations/entreprise et /formations/tarifs ne figurent plus ici : elles redirigent en
    // 301 (next.config) vers /formations et /tarifs ; une URL qui redirige n'a rien à faire
    // dans un sitemap.
    { fr: "/formations", en: "/training", priority: 0.8 },
  ];
  for (const hub of hubs) {
    const frUrl = `${SITE_URL}/fr${hub.fr}`;
    const enUrl = `${SITE_URL}/en${hub.en}`;
    const langs = { fr: frUrl, en: enUrl, "x-default": frUrl };
    entries.push({
      url: frUrl,
      lastModified: now,
      changeFrequency: "weekly",
      priority: hub.priority,
      alternates: { languages: langs },
    });
    if (!EN_LOCALE_DISABLED) {
      entries.push({
        url: enUrl,
        lastModified: now,
        changeFrequency: "weekly",
        priority: hub.priority,
        alternates: { languages: langs },
      });
    }
  }

  // Listings par catégorie (refonte 2026-07-19 — l'axe durée est supprimé,
  // /formations/duree/* 301 → hub). Segments FR/EN identiques (routing fr==en).
  entries.push(
    ...buildDynamic(
      [
        {
          fr: "/formations/:slug",
          en: "/formations/:slug",
          slugs: ["metiers", "secteurs"],
          changeFrequency: "monthly",
          priority: 0.8,
        },
      ],
      now,
    ),
  );

  // Les fiches /formations/<slug> (slug FR canonique + slug EN miroir).
  entries.push(
    ...buildDynamic(
      [
        {
          fr: "/formations/:slug",
          en: "/training/:slug",
          slugs: FORMATIONS_V2.map((f) => f.slugFr),
          slugsEn: FORMATIONS_V2.map((f) => f.slugEn),
          changeFrequency: "monthly",
          priority: 0.7,
        },
      ],
      now,
    ),
  );

  return entries;
}

// pSEO Implantations — hub + régions indexable seulement.
// Anti-doorway HCU 2024 : seules les régions `noindex: false` entrent ici.
// Les villes sont émises dans des sub-sitemaps dédiés `villes-<region>(-<n>)`
// pour rester sous SITEMAP_CHUNK_SIZE par fichier (best practice 2026).
function buildImplantationsHubSitemap(
  now: Date,
  departementsSortis: ReadonlySet<string>,
): MetadataRoute.Sitemap {
  const entries: MetadataRoute.Sitemap = [];

  // Hub /implantations · /locations
  const hubFr = `${SITE_URL}/fr/implantations`;
  const hubEn = `${SITE_URL}/en/locations`;
  for (const url of [hubFr, hubEn]) {
    entries.push({
      url,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.8,
      alternates: { languages: { fr: hubFr, en: hubEn, "x-default": hubFr } },
    });
  }

  // Régions indexable (12 métropole en V1, Corse reste noindex)
  for (const region of getIndexableRegions()) {
    const frUrl = `${SITE_URL}/fr/implantations/${region.slug}`;
    const enUrl = `${SITE_URL}/en/locations/${region.slug}`;
    const langs = { fr: frUrl, en: enUrl, "x-default": frUrl };
    entries.push({
      url: frUrl,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.7,
      alternates: { languages: langs },
    });
    entries.push({
      url: enUrl,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.7,
      alternates: { languages: langs },
    });
  }

  // G5 : une page par département. L10 : une page sans collaborateur ni contenu propre sort du plan
  // (drapeau éteint : la liste est vide, les 101 restent).
  for (const code of tousLesCodesDepartement()) {
    const region = getRegionByDepartement(code);
    if (!region || departementsSortis.has(code)) continue;
    const frUrl = `${SITE_URL}/fr/implantations/${region.slug}/departement/${code.toLowerCase()}`;
    const enUrl = `${SITE_URL}/en/locations/${region.slug}/department/${code.toLowerCase()}`;
    // EN désactivé : /en/ redirige en 301, donc ni URL ni hreflang EN (cf. AGENTS.md).
    const langs = EN_LOCALE_DISABLED
      ? { fr: frUrl, "x-default": frUrl }
      : { fr: frUrl, en: enUrl, "x-default": frUrl };
    for (const url of EN_LOCALE_DISABLED ? [frUrl] : [frUrl, enUrl]) {
      entries.push({
        url,
        lastModified: now,
        changeFrequency: "weekly",
        priority: 0.5,
        alternates: { languages: langs },
      });
    }
  }

  return entries;
}

// pSEO Villes — sub-sitemap par région (chunké à SITEMAP_CHUNK_SIZE URLs).
// Anti-doorway HCU 2024 : `getIndexableVilles()` filtre déjà sur `copy` présent
// (V1 = Paris uniquement) → garantie zéro page thin dans le sitemap. Les ~2 280
// stubs structurels SSG existent physiquement mais portent `<meta robots="noindex">`
// côté page et n'apparaissent jamais ici.
//
// Ordre tri par slug ascendant pour que le découpage en chunks soit déterministe
// — un nouveau ville indexable change le contenu d'1 chunk, pas l'ordre des autres.
function buildVillesByRegionSitemap(
  regionSlug: string,
  chunkIdx: number,
  now: Date,
  dripNow: Date,
): MetadataRoute.Sitemap {
  // Drip indexation (Will 2026-05-28) : on part de TOUTES les villes de la région
  // avec copy (structure stable, tri slug), mais on n'émet l'URL que si la ville
  // est dans la cohorte indexable du jour (`isVilleIndexable`, basée sur `dripNow`
  // = build time). Les villes pas encore dans la cohorte sont absentes du sitemap
  // ET `noindex` côté page → elles basculeront quand la cohorte les atteindra.
  // `now` = date éditoriale figée (lastmod), découplée du drip depuis l'audit 2026-06-08.
  const villesInRegion = [...VILLES]
    .filter((v) => v.region === regionSlug && !!v.copy && isVilleIndexable(v.slug, dripNow))
    .sort((a, b) => a.slug.localeCompare(b.slug));

  // Build all URL pairs (FR + EN) for the region, paire par paire pour qu'un
  // chunk contienne toujours une ville complète (pas FR sur chunk N + EN sur N+1).
  const allUrls: MetadataRoute.Sitemap = [];
  for (const ville of villesInRegion) {
    const frUrl = `${SITE_URL}/fr/implantations/${ville.region}/${ville.slug}`;
    const enUrl = `${SITE_URL}/en/locations/${ville.region}/${ville.slug}`;
    const langs = { fr: frUrl, en: enUrl, "x-default": frUrl };
    allUrls.push({
      url: frUrl,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.6,
      alternates: { languages: langs },
    });
    allUrls.push({
      url: enUrl,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.6,
      alternates: { languages: langs },
    });
  }

  // Slice par chunkIdx (1-indexed). Hors limites = array vide (sitemap ignoré).
  const start = (chunkIdx - 1) * SITEMAP_CHUNK_SIZE;
  return allUrls.slice(start, start + SITEMAP_CHUNK_SIZE);
}

// pSEO services × villes — 3 services × villes pilotes (avec copy.services).
// Sprint 14.10.1 Commit B : émet `/audit/par-ville/<ville>`,
// `/interventions/par-ville/<ville>`, `/implementation/par-ville/<ville>`
// uniquement pour les villes dont `copy.services.<service>` est présent
// (auto-promotion tier-1 dès qu'il y a un copy substantiel — décision Will
// 2026-05-08 « toutes les villes indexables »).
//
// V1 = Paris seul a copy.services → 6 URLs (3 services × 2 locales). Quand
// l'outil de génération produit les copies pour toutes les villes pilotes,
// volume cible : ~50 villes × 3 services × 2 locales = 300 URLs Phase 1,
// puis ~2150 × 3 × 2 = 12 900 URLs Phase 3 (chunking auto à activer).
// C6 cert 2026-05-08 : split en 3 sub-sitemaps par service pour anticiper
// le scale 2150 villes × 3 services × 2 locales = 12 900 URLs (chaque service
// = 4 300 URLs max, sous le cap 50 000 imposé par sitemaps.org). Search Console
// préfère des sub-sitemaps homogènes par template plutôt qu'un mega-sitemap mixte.
const SERVICE_VILLES_PATHS: Record<ServiceVillesKey, { pathFr: string; pathEn: string }> = {
  audit: { pathFr: "/audit/par-ville", pathEn: "/audit/by-city" },
  interventions: { pathFr: "/formations/par-ville", pathEn: "/formations/by-city" },
  implementation: { pathFr: "/implementation/par-ville", pathEn: "/implementation/by-city" },
  // Sprint S+2 City Domination — 4e verticale `un-a-un`.
  "un-a-un": { pathFr: "/un-a-un/par-ville", pathEn: "/one-to-one/by-city" },
  // 2026-06-04 — 5e verticale `sites-web-augmentes` (copy sous `services.sitesWeb`).
  "sites-web-augmentes": {
    pathFr: "/sites-web-augmentes/par-ville",
    pathEn: "/ai-augmented-websites/by-city",
  },
};

function buildServicesVillesSitemap(
  now: Date,
  _dripNow: Date,
  service: ServiceVillesKey,
): MetadataRoute.Sitemap {
  const entries: MetadataRoute.Sitemap = [];
  const { pathFr, pathEn } = SERVICE_VILLES_PATHS[service];

  for (const ville of getIndexableVilles()) {
    // Mapping ServiceKey → copy property (cf VilleServicePageTemplate).
    // `un-a-un` est stocké sous `services.unAUn` (camelCase TS).
    const hasCopy =
      service === "un-a-un"
        ? !!ville.copy?.services?.unAUn
        : service === "sites-web-augmentes"
          ? !!ville.copy?.services?.sitesWeb
          : !!ville.copy?.services?.[service];
    if (!hasCopy) continue;
    // Porte de qualité (28/11/2026) : seule une ville publiable entre au plan du site. Ce
    // constructeur n'est appelé que drapeau allumé (ids déclarés ci-dessus) ; la garde reste
    // pour qu'un appel direct éteint n'émette rien.
    if (!villeIndexableParPorte(ville.slug)) continue;
    const frUrl = `${SITE_URL}/fr${pathFr}/${ville.slug}`;
    const enUrl = `${SITE_URL}/en${pathEn}/${ville.slug}`;
    const langs = { fr: frUrl, en: enUrl, "x-default": frUrl };
    entries.push({
      url: frUrl,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.7,
      alternates: { languages: langs },
    });
    entries.push({
      url: enUrl,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.7,
      alternates: { languages: langs },
    });
  }
  return entries;
}

// Refonte villes 2026-05-26 — `buildImplantationsVillesVerticalesSitemap` supprimé
// (les 10 750 pages ville×verticale n'existent plus, 301 redirects via next.config.ts).
