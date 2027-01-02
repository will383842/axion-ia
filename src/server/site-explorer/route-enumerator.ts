// Énumérateur unifié des URLs publiques — SOURCE DE VÉRITÉ de la découverte.
//
// Remplace la logique dupliquée de `src/scripts/scan-site-routes.ts` (qui
// plafonnait les villes à 200, se trompait de patterns `/fr/audits/[ville]` et
// oubliait connaissances/KB, actualités, glossaire, FAQ, presse, comparaisons,
// stack-ia, implementation/par-fonction). Réutilise les MÊMES fonctions de
// contenu que `src/app/sitemap.ts` pour rester en phase avec ce que le site
// rend réellement. FR canonique uniquement (EN désactivé, cf. AGENTS.md).
//
// Chaque source est isolée dans un try/catch : une source qui throw (DB
// indisponible, fixture cassée) ne fait jamais échouer tout le scan. Sous build
// `stub.invalid`, le Proxy Prisma renvoie [] → les sources DB sont simplement
// vides (les sources fichiers/TS restent découvertes).

import { readdirSync } from "node:fs";
import { join, relative } from "node:path";

import { prisma } from "@/lib/prisma";
import { adminPath } from "@/lib/admin-path";
import { SITE_URL } from "@/lib/seo";
import { listPublishedMembers } from "@/lib/equipe/collaborateurs";
import { membresIndexablesEquipe } from "@/lib/equipe/hub";
import { SLUG_DIRIGEANT_PRINCIPAL } from "@/lib/equipe/regles";
import { videosSiteActives } from "@/server/videos/config";

import { getIndexableVillesCore } from "@/content/villes/core";
import {
  VILLES_SERVICES_AVEC_COPY,
  type ServiceVilleAvecCopy,
} from "@/generated/villes-services-avec-copy";
import { REGIONS } from "@/content/regions";
import {
  getIndexableBlogPosts,
  getAllBlogSectorSlugs,
  getAllBlogCompanySizeSlugs,
  getAllBlogServiceTypeSlugs,
} from "@/content/blog";
import {
  getAllBlogCategorySlugs,
  getAllBlogTagSlugs,
  getAllBlogAuthorSlugs,
  getAllFaqIds,
  getAllHelpSlugs,
  getAllHelpCategorySlugs,
} from "@/content/transversal";
import { getAllComparisonSlugs } from "@/content/comparaisons";
import { getAllSlugs as getAllCaseStudySlugs, getAllIndustrySlugs } from "@/content/case-studies";
import { AUTOMATISATION_SLUGS_FR } from "@/content/automatisations";
import { listGlossaryTermSlugs } from "@/content/glossary-extension";
import { getAllStackToolSlugs } from "@/content/stack-ia-details";
import { PRESS_RELEASES } from "@/content/press";
import { communiqueRetire, SLUGS_RETIRES } from "@/lib/presse/communiques-retires";
import { communiqueIndexable } from "@/server/press/indexabilite";
import { avisPubliesStrict } from "@/server/reviews/presence";
import { lireInterrupteur } from "@/server/espace-client/interrupteur";
import {
  etatsDepuisLignes,
  lireDrapeauEnvoi,
  PREFIXE_CLES_FORMATEURS,
} from "@/server/qualiopi/formateurs-independants/interrupteurs";
import { LOT_PEDAGOGIE } from "@/server/qualiopi/pedagogie/interrupteur";
import { LOT_RECLAMATIONS } from "@/server/qualiopi/reclamations/interrupteur";
import { cleInterrupteurQualiopi, etatDepuisValeur } from "@/server/qualiopi/socle/interrupteurs";
import {
  isQualiopiCertificationObtenue,
  isQualiopiPublicDisclosureEnabled,
} from "@/server/qualiopi/config/flag";
import { CAS_CONCRETS_AFFICHES } from "@/content/preuves-sociales";
import { isGalleryPageIndexable, slugCanoniqueJumelle } from "@/server/image-bank/indexabilite";
import {
  buildKnowledgeSitemapChunk,
  countKnowledgePublicEntries,
} from "@/server/exporters/knowledge-sitemap";

import type { SiteRouteType } from "../../../prisma/generated/client";
import {
  RAISONS_HORS_INDEX,
  type ArticleIndexationTier,
  type RaisonHorsIndex,
} from "./indexability";
import { TRADUCTION_SANS_RETIREES } from "@/lib/galerie/images-retirees";
import { REFONTE, type ChoixRefonte, type PageRefonte } from "@/lib/refonte/pages";
import { SEUIL_INDEXATION, passagesVisibles } from "@/content/ils-parlent-de-nous";

const LOCALE = "fr";

/** Route brute découverte (avant enrichissement indexabilité + catégorie). */
export interface EnumeratedRoute {
  pathPattern: string;
  pathRendered: string | null;
  pathSlug: string | null;
  type: SiteRouteType;
  section: string | null;
  source: string;
  filePath?: string | null;
  editable?: boolean;
  editorRoute?: string | null;
  sourceDbTable?: string | null;
  sourceDbId?: string | null;
  cityIds?: string[];
  /** Tier d'indexation (articles DB) — propagé à `computeIndexability`. */
  articleTier?: ArticleIndexationTier | string | null;
  /** Page hors index exprès, quand la source le sait (galerie, presse) — idem. */
  raisonHorsIndex?: RaisonHorsIndex;
}

// ─────────────────────────── Helpers ───────────────────────────

function sectionOf(pathPattern: string): string | null {
  const segments = pathPattern.split("/").filter(Boolean);
  // [0] = locale, [1] = section
  return segments[1] ?? null;
}

function dbRoute(
  pattern: string,
  slug: string,
  partial: Partial<EnumeratedRoute> & { source: string },
): EnumeratedRoute {
  return {
    pathPattern: pattern,
    pathRendered: pattern.replace(/\[[^\]]+\]/, slug),
    pathSlug: slug,
    type: "dynamic_db",
    section: sectionOf(pattern),
    ...partial,
  };
}

function fsListRoute(pattern: string, slug: string, source: string): EnumeratedRoute {
  return {
    pathPattern: pattern,
    pathRendered: pattern.replace(/\[[^\]]+\]/, slug),
    pathSlug: slug,
    type: "dynamic_filesystem",
    section: sectionOf(pattern),
    source,
  };
}

// ─────────────────────────── Filesystem (statiques + templates) ───────────────────────────

const APP_DIR = join(process.cwd(), "src", "app");
const EXCLUDED_SEGMENTS = ["(admin)", "[adminPrefix]", "(auth)", "api", ".well-known"];

function isPublicPath(pathPattern: string): boolean {
  const forbidden = [
    "(admin)",
    "[adminPrefix]",
    "(auth)",
    "/api/",
    "_next",
    "/api",
    "/login",
    "/logout",
  ];
  return !forbidden.some((f) => pathPattern.includes(f));
}

function walkPages(dir: string, results: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walkPages(full, results);
    else if (entry.name === "page.tsx") results.push(full);
  }
  return results;
}

function scanFilesystem(): EnumeratedRoute[] {
  const out: EnumeratedRoute[] = [];
  for (const file of walkPages(APP_DIR)) {
    const relFromApp = relative(APP_DIR, file).replace(/\\/g, "/");
    if (relFromApp.split("/").some((s) => EXCLUDED_SEGMENTS.includes(s) || s.startsWith("_")))
      continue;
    const pattern = "/" + relFromApp.replace(/\/page\.tsx$/, "").replace("[locale]", LOCALE);
    if (!isPublicPath(pattern)) continue;
    const params = pattern.match(/\[(?!locale)[^\]]+\]/g);
    out.push({
      pathPattern: pattern,
      pathRendered: params ? null : pattern,
      pathSlug: null,
      type: params && params.length > 0 ? "dynamic_template" : "static",
      section: sectionOf(pattern),
      source: "filesystem",
      filePath: `src/app/${relFromApp}`,
    });
  }
  return out;
}

// ─────────────────────────── Sources DB ───────────────────────────

async function enumArticles(): Promise<EnumeratedRoute[]> {
  const articles = await prisma.article.findMany({
    where: { status: "published" },
    select: {
      id: true,
      isNews: true,
      indexationTier: true,
      templateVariant: true,
      translations: { where: { locale: LOCALE as never }, select: { slug: true } },
    },
  });
  const out: EnumeratedRoute[] = [];
  for (const a of articles) {
    const slug = a.translations[0]?.slug;
    if (!slug) continue;
    const isGuide = a.templateVariant?.startsWith("guide") || slug.startsWith("guide-");
    const section = a.isNews ? "actualites" : isGuide ? "guides" : "blog";
    out.push(
      dbRoute(`/fr/${section}/[slug]`, slug, {
        source: "prisma:articles",
        articleTier: a.indexationTier as string,
        editable: true,
        editorRoute: adminPath("fr", `content-gen/publications/${a.id}/edit`),
        sourceDbTable: "articles",
        sourceDbId: a.id,
      }),
    );
  }
  return out;
}

async function enumCaseStudiesDb(): Promise<EnumeratedRoute[]> {
  const items = await prisma.caseStudy.findMany({
    where: { status: "published" },
    select: {
      id: true,
      translations: { where: { locale: LOCALE as never }, select: { slug: true } },
    },
  });
  return items
    .map((cs) => ({ id: cs.id, slug: cs.translations[0]?.slug }))
    .filter((x): x is { id: string; slug: string } => !!x.slug)
    .map((x) =>
      dbRoute(`/fr/cas-concrets/[slug]`, x.slug, {
        source: "prisma:case_studies",
        editable: true,
        editorRoute: adminPath("fr", `case-studies/${x.id}`),
        sourceDbTable: "case_studies",
        sourceDbId: x.id,
      }),
    );
}

export async function enumGallery(): Promise<EnumeratedRoute[]> {
  const items = await prisma.imageAssetTranslation.findMany({
    where: { languageCode: "fr", isPublished: true, AND: [TRADUCTION_SANS_RETIREES] },
    select: {
      slug: true,
      imageId: true,
      description: true,
      aiSummary: true,
      image: {
        select: {
          module: true,
          targetCity: true,
          geoPlacename: true,
          isActive: true,
          deletedAt: true,
          publishedAt: true,
        },
      },
    },
  });
  // Mêmes règles que la page et le plan d'images : `noindex`, ou canonique vers la fiche principale EN LIGNE.
  const enLigne = new Map(
    items
      .filter((t) => t.image.isActive && !t.image.deletedAt && t.image.publishedAt)
      .map((t) => [t.slug, t] as const),
  );
  const out: EnumeratedRoute[] = [];
  for (const t of items) {
    if (!t.slug) continue;
    const raison = !isGalleryPageIndexable("fr", t, t.image)
      ? RAISONS_HORS_INDEX.ficheNoindex
      : (await slugCanoniqueJumelle(t.slug, (s) => enLigne.get(s) ?? null))
        ? RAISONS_HORS_INDEX.canoniqueAilleurs
        : null;
    out.push(
      dbRoute(`/fr/galerie/[slug]`, t.slug, {
        source: "prisma:image_assets",
        sourceDbTable: "image_assets",
        sourceDbId: t.imageId,
        ...(raison ? { raisonHorsIndex: raison } : {}),
      }),
    );
    out.push(
      dbRoute(`/fr/galerie/[slug]/telecharger`, t.slug, {
        source: "prisma:image_assets",
        sourceDbTable: "image_assets",
        sourceDbId: t.imageId,
        // Recensée (une mise en index malgré le blocage doit se voir), jamais « à indexer » ni inspectée
        // (chaque lecture compterait un téléchargement, cf. `estTelechargement`).
        raisonHorsIndex: RAISONS_HORS_INDEX.robots,
      }),
    );
  }
  return out;
}

/** Lignes de la table `authors` sans page (404), sans lien ni entrée au plan du site : pas recensées. */
const ANCIENNES_ADRESSES: ReadonlySet<string> = new Set(["will"]);

/**
 * Table `authors` : alimente aujourd'hui `/fr/equipe/williams` et `/fr/equipe/manon` (slugs
 * réservés, jamais dans `team_members`). GARDÉE : la retirer ferait disparaître ces deux fiches
 * du recensement. Source prioritaire en cas de doublon de chemin avec `team_members`.
 */
export async function enumAuthors(): Promise<EnumeratedRoute[]> {
  const items = await prisma.author.findMany({ select: { id: true, slug: true } });
  return items
    .filter((a): a is { id: string; slug: string } => !!a.slug && !ANCIENNES_ADRESSES.has(a.slug))
    .map((a) =>
      dbRoute(`/fr/equipe/[slug]`, a.slug, {
        source: "prisma:authors",
        sourceDbTable: "authors",
        sourceDbId: a.id,
      }),
    );
}

/**
 * Fiches `TeamMember` au statut PUBLIÉ seulement (jamais brouillon, à valider, aperçu ni retrait,
 * ni demande d'effacement) → `/fr/equipe/<slug>`. Données personnelles : on ne copie QUE l'id et
 * le slug. Une fiche publiée est toujours `index, follow` (décision du 13/12/2026) ; le palier
 * `tier_2_noindex_follow` ne touche plus que les fiches dont l'adresse ne correspond pas (la page répond 404).
 * Williams et Manon ont une fiche d'éditorial toujours indexée : jamais marquées noindex ici.
 */
export async function enumTeamMembers(): Promise<EnumeratedRoute[]> {
  const rows = await prisma.teamMember.findMany({
    where: { status: "publie", erasureRequestedAt: null },
    select: { id: true, slug: true },
  });
  if (rows.length === 0) return [];
  const indexables = new Set<string>([
    SLUG_DIRIGEANT_PRINCIPAL,
    "manon",
    ...membresIndexablesEquipe(await listPublishedMembers()).map((m) => m.slug),
  ]);
  const vus = new Set<string>();
  const out: EnumeratedRoute[] = [];
  for (const r of rows) {
    if (!r.slug || vus.has(r.slug)) continue;
    vus.add(r.slug);
    out.push(
      dbRoute(`/fr/equipe/[slug]`, r.slug, {
        source: "prisma:team_members",
        sourceDbTable: "team_members",
        sourceDbId: r.id,
        ...(indexables.has(r.slug) ? {} : { articleTier: "tier_2_noindex_follow" }),
      }),
    );
  }
  return out;
}

/** Vidéos du site publiées, SEULEMENT si l'interrupteur `VIDEOS_SITE_ENABLED` est allumé (sinon /fr/videos = 404). */
export async function enumVideos(): Promise<EnumeratedRoute[]> {
  if (!videosSiteActives()) return [];
  const rows = await prisma.siteVideo.findMany({
    where: { statut: "publiee" },
    select: { id: true, slug: true },
  });
  const vus = new Set<string>();
  const out: EnumeratedRoute[] = [];
  for (const r of rows) {
    if (!r.slug || vus.has(r.slug)) continue;
    vus.add(r.slug);
    out.push(
      dbRoute(`/fr/videos/[slug]`, r.slug, {
        source: "prisma:site_videos",
        sourceDbTable: "site_videos",
        sourceDbId: r.id,
      }),
    );
  }
  return out;
}

async function enumKnowledge(): Promise<EnumeratedRoute[]> {
  const total = await countKnowledgePublicEntries();
  if (total <= 0) return [];
  const CHUNK = 1000;
  const chunks = Math.ceil(total / CHUNK);
  const out: EnumeratedRoute[] = [];
  const seen = new Set<string>();
  for (let i = 1; i <= chunks; i++) {
    const entries = await buildKnowledgeSitemapChunk(i, CHUNK);
    for (const e of entries) {
      const rendered = e.url.replace(SITE_URL, "");
      if (!rendered.startsWith("/fr/")) continue; // FR canonique uniquement
      if (seen.has(rendered)) continue;
      seen.add(rendered);
      const segments = rendered.split("/").filter(Boolean); // [fr, section, ..., slug]
      if (segments.length < 3) continue;
      const slug = segments[segments.length - 1]!;
      const pattern = segments.slice(0, -1).join("/");
      out.push({
        pathPattern: `/${pattern}/[slug]`,
        pathRendered: rendered,
        pathSlug: slug,
        type: "dynamic_db",
        section: segments[1] ?? null,
        source: "prisma:knowledge",
        sourceDbTable: "knowledge_entries",
      });
    }
  }
  return out;
}

// ─────────────────────────── Villes (hub + 5 verticales) ───────────────────────────

// `service` : clé de la table générée `VILLES_SERVICES_AVEC_COPY` (même condition que
// l'ancien `!!ville.copy?.services?.<service>`, sans charger les textes des villes).
const SERVICE_VILLE_PATHS: ReadonlyArray<{
  key: string;
  segment: string;
  service: ServiceVilleAvecCopy;
}> = [
  {
    key: "audit",
    segment: "audit",
    service: "audit",
  },
  {
    key: "interventions",
    segment: "interventions",
    service: "interventions",
  },
  {
    key: "implementation",
    segment: "implementation",
    service: "implementation",
  },
  {
    key: "un-a-un",
    segment: "un-a-un",
    service: "unAUn",
  },
  {
    key: "sites-web-augmentes",
    segment: "sites-web-augmentes",
    service: "sitesWeb",
  },
];

export function enumVilles(): EnumeratedRoute[] {
  const out: EnumeratedRoute[] = [];
  // Pages région `/fr/implantations/<region>` (métropole) — l'indexabilité
  // (Corse noindex, etc.) est décidée par computeIndexability.
  for (const region of REGIONS) {
    if (region.type !== "metropole") continue;
    out.push({
      pathPattern: `/fr/implantations/[region]`,
      pathRendered: `/fr/implantations/${region.slug}`,
      pathSlug: region.slug,
      type: "dynamic_filesystem",
      section: "implantations",
      source: "content:regions",
    });
  }
  // Hub ville `/fr/implantations/<region>/<slug>` — toutes les villes AVEC copy
  // (indexables à terme ; le drip décide si index|noindex aujourd'hui).
  for (const ville of getIndexableVillesCore()) {
    const services = VILLES_SERVICES_AVEC_COPY[ville.slug] ?? [];
    out.push({
      pathPattern: `/fr/implantations/[region]/[ville]`,
      pathRendered: `/fr/implantations/${ville.region}/${ville.slug}`,
      pathSlug: ville.slug,
      type: "dynamic_filesystem",
      section: "implantations",
      source: "content:villes",
      sourceDbTable: "cities",
      cityIds: [ville.inseeCode],
    });
    // Pages ville×service — uniquement si copy.services.<verticale> présent
    // (sinon stub anti-doorway permanent, non catalogué = bruit).
    for (const svc of SERVICE_VILLE_PATHS) {
      if (!services.includes(svc.service)) continue;
      out.push({
        pathPattern: `/fr/${svc.segment}/par-ville/[ville]`,
        pathRendered: `/fr/${svc.segment}/par-ville/${ville.slug}`,
        pathSlug: ville.slug,
        type: "dynamic_filesystem",
        section: svc.segment,
        source: "content:villes",
        sourceDbTable: "cities",
        cityIds: [ville.inseeCode],
      });
    }
  }
  return out;
}

// ─────────────────────────── Contenu fixtures (TS) ───────────────────────────

function enumFixtureContent(): EnumeratedRoute[] {
  const out: EnumeratedRoute[] = [];
  const add = (pattern: string, slugs: ReadonlyArray<string>, source: string) => {
    for (const s of slugs) out.push(fsListRoute(pattern, String(s), source));
  };

  // Blog (fixtures FS) + taxonomies
  add(
    `/fr/blog/[slug]`,
    getIndexableBlogPosts().map((p) => p.slug),
    "content:blog",
  );
  add(`/fr/blog/categorie/[slug]`, getAllBlogCategorySlugs(), "content:blog");
  add(`/fr/blog/tag/[slug]`, getAllBlogTagSlugs(), "content:blog");
  add(`/fr/blog/auteur/[slug]`, getAllBlogAuthorSlugs(), "content:blog");
  add(`/fr/blog/secteur/[slug]`, getAllBlogSectorSlugs(), "content:blog");
  add(`/fr/blog/taille/[slug]`, getAllBlogCompanySizeSlugs(), "content:blog");
  add(`/fr/blog/service/[slug]`, getAllBlogServiceTypeSlugs(), "content:blog");

  // Cas concrets (fixtures) + filtres secteur
  add(`/fr/cas-concrets/[slug]`, getAllCaseStudySlugs(), "content:case-studies");
  add(`/fr/cas-concrets/secteur/[slug]`, getAllIndustrySlugs(), "content:case-studies");

  // FAQ + centre d'aide
  add(`/fr/faq/[slug]`, getAllFaqIds(), "content:faq");
  add(`/fr/centre-aide/[slug]`, getAllHelpSlugs(), "content:help");
  add(`/fr/centre-aide/categorie/[slug]`, getAllHelpCategorySlugs(), "content:help");

  // Glossaire, comparaisons, implementation par-fonction, stack-ia
  add(`/fr/glossaire/[slug]`, listGlossaryTermSlugs(), "content:glossary");
  add(`/fr/comparaisons/[slug]`, getAllComparisonSlugs(), "content:comparaisons");
  add(`/fr/implementation/par-fonction/[slug]`, AUTOMATISATION_SLUGS_FR, "content:automatisations");
  add(`/fr/stack-ia/[slug]`, getAllStackToolSlugs(), "content:stack-ia");

  return out;
}

/**
 * Communiqués du dépôt. La page ne sert que ceux PUBLIÉS depuis la console : non publié, elle répond 404 ;
 * forme retirée, elle redirige ; trop court, elle est en `noindex`. Base illisible : l'appelant garde les
 * adresses sans raison, une panne ne fait jamais passer une page pour fermée exprès.
 */
export async function enumPresse(): Promise<EnumeratedRoute[]> {
  const routes = PRESS_RELEASES.filter((r) => !SLUGS_RETIRES.has(r.slug)).map((r) =>
    fsListRoute(`/fr/presse/[slug]`, r.slug, "content:press"),
  );
  // Construction du site : la base est un leurre qui répond « vide », il ne dit rien des communiqués.
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) return routes;
  try {
    const publies = await prisma.pressReleaseTranslation.findMany({
      where: {
        locale: LOCALE,
        slug: { in: routes.map((r) => r.pathSlug!) },
        release: { status: "published", deletedAt: null },
      },
      select: {
        slug: true,
        title: true,
        dek: true,
        body: true,
        release: { select: { pdfStoragePath: true } },
      },
    });
    const parSlug = new Map(publies.map((p) => [p.slug, p]));
    return routes.map((r) => {
      const p = parSlug.get(r.pathSlug!);
      if (!p) return { ...r, raisonHorsIndex: RAISONS_HORS_INDEX.eteinte };
      const texte = { slug: p.slug, title: p.title, dek: p.dek ?? "", body: p.body ?? "" };
      if (communiqueRetire(texte)) return { ...r, raisonHorsIndex: RAISONS_HORS_INDEX.redirigee };
      return communiqueIndexable({ body: p.body, pdfUrl: p.release.pdfStoragePath })
        ? r
        : { ...r, raisonHorsIndex: RAISONS_HORS_INDEX.fermee };
    });
  } catch (e) {
    console.warn("[route-enumerator] communiqués illisibles :", (e as Error).message);
    return routes;
  }
}

// ─────────────────────────── Orchestration ───────────────────────────

/**
 * Énumère TOUTES les URLs publiques (FR canonique). Robuste : chaque source est
 * isolée ; une erreur de source est loguée et la découverte continue.
 */
export async function enumerateAllRoutes(): Promise<EnumeratedRoute[]> {
  const all: EnumeratedRoute[] = [];
  const sync: Array<[string, () => EnumeratedRoute[]]> = [
    ["filesystem", scanFilesystem],
    ["villes", enumVilles],
    ["fixtures", enumFixtureContent],
  ];
  for (const [name, fn] of sync) {
    try {
      all.push(...fn());
    } catch (e) {
      console.warn(`[route-enumerator] source "${name}" failed:`, (e as Error).message);
    }
  }

  const asyncSources: Array<[string, () => Promise<EnumeratedRoute[]>]> = [
    ["articles", enumArticles],
    ["case-studies", enumCaseStudiesDb],
    ["gallery", enumGallery],
    ["press", enumPresse],
    ["authors", enumAuthors], // avant team-members : la source authors gagne sur williams/manon
    ["team-members", enumTeamMembers],
    ["videos", enumVideos],
    ["knowledge", enumKnowledge],
  ];
  // Le dédoublonnage ne vaut QUE pour les sources ajoutées par ce lot (authors, team-members,
  // videos) : les sources existantes gardent leur comportement exact (aucun changement silencieux).
  const nouvelles: EnumeratedRoute[] = [];
  const SOURCES_DEDOUBLONNEES = new Set(["authors", "team-members", "videos"]);
  for (const [name, fn] of asyncSources) {
    try {
      const routes = await fn();
      if (SOURCES_DEDOUBLONNEES.has(name)) nouvelles.push(...routes);
      else all.push(...routes);
    } catch (e) {
      console.warn(`[route-enumerator] source "${name}" failed:`, (e as Error).message);
    }
  }

  return appliquerInterrupteurs([...all, ...dedoublonnerParChemin(nouvelles)]);
}

/**
 * Pages nées avec la refonte : sans ancienne version, elles répondent 404 tant que leur clé n'est pas à
 * « nouvelle ». Seule la CLÉ est écrite ici, jamais son état. Liste tenue à jour par
 * `src/app/__tests__/site-explorer-pages-eteintes.spec.ts`. `/fr/pour/[public]` n'y est pas : ses adresses ne
 * sont pas recensées une par une.
 */
export const CLE_PAGE_SANS_ANCIENNE_VERSION: Readonly<Record<string, PageRefonte>> = {
  "/fr/affiches-ia": "affiches",
  "/fr/ce-que-l-ia-fait": "cas-usage-hub",
  "/fr/ce-que-l-ia-fait/tableaux-de-bord-sans-excel": "cas-usage",
  "/fr/ce-que-l-ia-fait/trier-les-e-mails": "cas-usage",
  "/fr/ce-que-l-ia-fait/veille-appels-d-offres": "cas-usage",
  "/fr/ils-parlent-de-nous": "ils-parlent-de-nous",
  "/fr/ils-parlent-de-nous/[slug]": "ils-parlent-de-nous",
  "/fr/plan-du-site": "plan-du-site",
  "/fr/presse/kit-media": "presse",
  "/fr/retrouvez": "retrouvez",
};

const CLE_DOSSIER_EN_LIGNE = `${PREFIXE_CLES_FORMATEURS}dossier_en_ligne`;

/** L'espace client a son propre lecteur (`lireInterrupteur`) : sa clé ne se cite pas hors de son module. */
export const estEspaceClient = (pathPattern: string): boolean =>
  /^\/fr\/espace-client(?:\/|$)/.test(pathPattern);

/** Autres pages privées qu'un réglage de la console éteint : réglage éteint ou absent, elles répondent 404 exprès. */
export const REGLAGES_PAGES_PRIVEES: ReadonlyArray<{
  readonly cle: string;
  readonly concerne: (pathPattern: string) => boolean;
  readonly eteint: (valeur: unknown) => boolean;
}> = [
  {
    cle: cleInterrupteurQualiopi(LOT_PEDAGOGIE),
    concerne: (p) => p === "/fr/portail/mon-espace/supports",
    eteint: (v) => etatDepuisValeur(v) === "eteint",
  },
  {
    // Seul « actif » ouvre le formulaire à un visiteur anonyme (`formulaireOuvert`), comme l'explorateur.
    cle: cleInterrupteurQualiopi(LOT_RECLAMATIONS),
    concerne: (p) => p === "/fr/reclamations/deposer",
    eteint: (v) => etatDepuisValeur(v) !== "actif",
  },
  {
    cle: CLE_DOSSIER_EN_LIGNE,
    concerne: (p) => p === "/formateur/dossier/retrouver",
    eteint: (v) =>
      !lireDrapeauEnvoi(
        etatsDepuisLignes([{ key: CLE_DOSSIER_EN_LIGNE, value: v }]),
        "dossier_en_ligne",
      ),
  },
];

/** Adresses éteintes par ces réglages. Base en panne : aucune, une panne n'éteint pas une page. */
async function pagesPriveesEteintes(routes: EnumeratedRoute[]): Promise<string[]> {
  const chemins = [...new Set(routes.map((r) => r.pathPattern))];
  const espace = chemins.filter(estEspaceClient);
  // « illisible » n'est pas « éteint » : une panne ne ferme rien ici non plus.
  const espaceEteint = espace.length > 0 && (await lireInterrupteur()) === "eteint" ? espace : [];
  const reglages = REGLAGES_PAGES_PRIVEES.filter((g) => chemins.some(g.concerne));
  if (reglages.length === 0) return espaceEteint;
  try {
    const lignes = await prisma.setting.findMany({
      where: { key: { in: reglages.map((g) => g.cle) } },
      select: { key: true, value: true },
    });
    const valeurs = new Map<string, unknown>(lignes.map((l) => [l.key, l.value]));
    return [
      ...espaceEteint,
      ...reglages
        .filter((g) => g.eteint(valeurs.get(g.cle)))
        .flatMap((g) => chemins.filter(g.concerne)),
    ];
  } catch (e) {
    console.warn("[route-enumerator] réglages illisibles :", (e as Error).message);
    return espaceEteint;
  }
}

/**
 * Pages que le site éteint ou redirige par un interrupteur : mêmes fonctions que les pages elles-mêmes.
 * `cles` et `passages` : ceux du site, remplacés seulement par les tests.
 */
export async function appliquerInterrupteurs(
  routes: EnumeratedRoute[],
  cles: Readonly<Record<PageRefonte, ChoixRefonte>> = REFONTE.pages,
  passages: number = passagesVisibles().length,
): Promise<EnumeratedRoute[]> {
  const { eteinte, fermee } = RAISONS_HORS_INDEX;
  const raisons = new Map<string, RaisonHorsIndex>();
  if (!CAS_CONCRETS_AFFICHES) raisons.set("/fr/cas-concrets/[slug]", eteinte);
  if (!videosSiteActives()) raisons.set("/fr/videos", eteinte);
  // Pages de travail : 404 sur le site en ligne, le seul que l'explorateur lit.
  raisons.set("/fr/design", eteinte);
  raisons.set("/fr/components", eteinte);
  if (!isQualiopiPublicDisclosureEnabled() || !isQualiopiCertificationObtenue())
    raisons.set("/fr/certification-qualiopi", eteinte);
  // « Ils parlent de nous » : même ouverte, 404 sans aucun passage, puis `noindex` sous le seuil.
  // Catalogue : clé fermée, la page ne répond pas 404, elle renvoie vers /fr/formations.
  if (cles.catalogue !== "nouvelle") raisons.set("/fr/catalogue", RAISONS_HORS_INDEX.redirigee);
  if (passages === 0) raisons.set("/fr/ils-parlent-de-nous", eteinte);
  else if (passages < SEUIL_INDEXATION) raisons.set("/fr/ils-parlent-de-nous", fermee);
  for (const [chemin, cle] of Object.entries(CLE_PAGE_SANS_ANCIENNE_VERSION))
    if (cles[cle] !== "nouvelle") raisons.set(chemin, eteinte);
  for (const chemin of await pagesPriveesEteintes(routes)) raisons.set(chemin, eteinte);
  // Lecture stricte : une base en panne lève, elle ne fait pas croire que les avis sont masqués.
  const avis = await avisPubliesStrict().catch(() => null);
  if (avis === false) raisons.set("/fr/avis", fermee);
  return routes.map((r) => {
    const raison = raisons.get(r.pathPattern);
    return raison && !r.raisonHorsIndex ? { ...r, raisonHorsIndex: raison } : r;
  });
}

/**
 * Un même chemin rendu n'est recensé qu'une fois : la PREMIÈRE source gagne. Aucune route n'est
 * supprimée en silence : chaque doublon écarté est journalisé (chemin, source gardée, source écartée).
 */
export function dedoublonnerParChemin(routes: EnumeratedRoute[]): EnumeratedRoute[] {
  const gardees = new Map<string, EnumeratedRoute>();
  const out: EnumeratedRoute[] = [];
  for (const r of routes) {
    if (!r.pathRendered) {
      out.push(r);
      continue;
    }
    const deja = gardees.get(r.pathRendered);
    if (deja) {
      console.warn(
        `[route-enumerator] doublon de chemin ${r.pathRendered} : source "${deja.source}" gardée, "${r.source}" écartée`,
      );
      continue;
    }
    gardees.set(r.pathRendered, r);
    out.push(r);
  }
  return out;
}
