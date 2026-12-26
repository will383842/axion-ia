/**
 * image-jsonld-graph.service.ts — GAP-12 perfection 2026
 *
 * Construit le JSON-LD `@graph` chained sur chaque page image-bank :
 *   - Organization (Axion-IA.com)
 *   - WebSite (search action)
 *   - WebPage (mainEntity = image)
 *   - BreadcrumbList
 *   - ImageObject (la pièce maîtresse, §6 prompt v1.1)
 *   - Subject (Service | Article — simple référence @id/@type/url)
 *
 * Émet UN SEUL <script type="application/ld+json"> avec @graph racine.
 * Pas de scripts JSON-LD isolés multiples.
 *
 * @see axionia/_AUDIT/PROMPT-IMAGE-BANK-AUDIT-AUTOPILOT-2026.md §2.6 + §6
 */

import { sansDateDeCreation } from "@/lib/identite-sans-date-creation";
import type { ImageAsset, ImageAssetTranslation } from "../../../../prisma/generated/client";
import { buildImageObjectJsonLd, proprietesLicence, type SourceLicence } from "./image-seo.service";
import { versionedImageUrl } from "../utils/paths";
import { titreAffiche } from "../utils/titre-affiche";
import { FOUNDER_PERSON_ID } from "@/lib/brand";
import { buildSpeakableSpecification } from "@/lib/seo/speakable-universal";
import { BRAND } from "@/lib/brand";
import { isEnLocaleDisabled } from "@/lib/i18n/en-to-fr-redirect";
import { BRAND_LOGO, ORGANIZATION_SAME_AS } from "@/lib/seo";
import { DESCRIPTION_ENTITE_EN, DESCRIPTION_ENTITE_FR } from "@/content/journee-ia-commun";

// Même nom que `buildOrganizationJsonLd` (seo.ts) : un @id = un seul nom.
const SITE_NAME = `${BRAND.name}.com`;
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://axion-ia.com";
const ORG_ID = `${SITE_URL}/#organization`;
const WEBSITE_ID = `${SITE_URL}/#website`;

// ──────────────────────────────────────────────────────────
// Types
// ──────────────────────────────────────────────────────────

type SchemaOrgNode = Record<string, unknown> & { "@type": string | string[]; "@id"?: string };

export type ImageDetailGraphArgs = {
  image: ImageAsset;
  translation: ImageAssetTranslation;
  locale: "fr" | "en";
  cdnUrl: string;
  pageUrl: string;
  /**
   * Adresse canonique si elle diffère de `pageUrl` (image jumelle) : portée par les `url`. Les `@id`
   * restent ceux de CETTE page : un même `@id` ne doit pas porter deux noms ni deux fichiers.
   */
  canonicalUrl?: string;
  breadcrumb: { name: string; url: string }[];
  // Wikidata Q-id (optionnel, cf. inputs-will-required B7)
  wikidataQid?: string;
};

export type HubImage = Pick<ImageAsset, "id" | "slug" | "filePath" | "width" | "height"> &
  Partial<Omit<SourceLicence, "id">> & {
    /** Titre affiché de l'image (`name`) ; absent = `name` omis, jamais écrit vide. */
    title?: string | null;
    /** Vignette (`thumbnailUrl`) ; absente pour les anciennes images : alors omise. */
    thumbnailPath?: string | null;
    fileHash?: string | null;
    updatedAt?: Date | null;
  };

export type GalleryHubGraphArgs = {
  /** Nom et description réellement affichés ; à défaut, libellés génériques. */
  pageName?: string;
  pageDescription?: string;
  locale: "fr" | "en";
  pageUrl: string;
  hubModule?: "interventions" | "audits" | "implementations" | null;
  totalImages: number;
  /** Images de la vue ; sert de section unique si `sections` est absent. */
  images: HubImage[];
  /** Sections affichées : un `ItemList` par section, `url` = page « voir tout ». */
  sections?: Array<{ name: string; url: string; images: HubImage[] }>;
  breadcrumb: { name: string; url: string }[];
};

// ──────────────────────────────────────────────────────────
// Building blocks (per node)
// ──────────────────────────────────────────────────────────

function buildOrganization(args: { wikidataQid?: string; inLanguage: string }): SchemaOrgNode {
  // V1-11 : liste `sameAs` unique (`ORGANIZATION_SAME_AS`, seo.ts), identique sur tout le site.
  const sameAs: string[] = [...ORGANIZATION_SAME_AS];
  if (args.wikidataQid) sameAs.unshift(`https://www.wikidata.org/wiki/${args.wikidataQid}`);

  return {
    "@type": "Organization",
    "@id": ORG_ID,
    name: SITE_NAME,
    legalName: BRAND.legalName,
    url: SITE_URL,
    logo: {
      "@type": "ImageObject",
      // Logo rectangle officiel, version claire avec marges (décision de Will, 17/12/2026) :
      // jamais le logo rond `logo-axion-ia.png`. Même source que `#logo` (`seo.ts`).
      url: BRAND_LOGO.url,
      width: BRAND_LOGO.width,
      height: BRAND_LOGO.height,
    },
    description: args.inLanguage === "fr-FR" ? DESCRIPTION_ENTITE_FR : DESCRIPTION_ENTITE_EN,
    sameAs,
    // Aligné sur le nœud `#organization` du layout (`seo.ts`) : même `@id`, donc
    // mêmes faits (audit SEO 2026-11-11). Avant : 2024 ici, 2026 là-bas.
    ...(sansDateDeCreation() ? {} : { foundingDate: "2026" }),
    contactPoint: {
      "@type": "ContactPoint",
      contactType: "customer service",
      email: "contact@axion-ia.com",
      areaServed: "FR",
      availableLanguage: ["fr-FR", "en-US"],
    },
    knowsAbout: [
      "Intelligence Artificielle",
      "Audit IA",
      "Claude Anthropic",
      "Operational AI consulting",
      "Automatisation des processus",
      "ChatGPT enterprise",
    ],
    areaServed: { "@type": "Country", name: "France" },
    // Pays seulement (décision Williams 2026-11-08, cf. `buildSiegePostalAddress`
    // de `seo.ts`) : la ville du siège ne figure pas dans les données structurées.
    address: {
      "@type": "PostalAddress",
      addressCountry: "FR",
    },
  };
}

function buildWebSite(args: { inLanguage: string }): SchemaOrgNode {
  return {
    "@type": "WebSite",
    "@id": WEBSITE_ID,
    name: SITE_NAME,
    url: SITE_URL,
    publisher: { "@id": ORG_ID },
    // Seules les langues réellement servies : tant que l'anglais est coupé (301 → FR),
    // `en-US` ne figure pas (même interrupteur que les hreflang).
    inLanguage: isEnLocaleDisabled() ? ["fr-FR"] : ["fr-FR", "en-US"],
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${SITE_URL}/${args.inLanguage === "fr-FR" ? "fr" : "en"}/recherche?q={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
  };
}

function buildWebPage(args: {
  pageUrl: string;
  canonicalUrl: string;
  pageName: string;
  pageDescription: string;
  inLanguage: string;
  imageId: string;
  breadcrumbId: string;
  datePublished?: Date | null;
  dateModified?: Date | null;
}): SchemaOrgNode {
  return {
    "@type": "WebPage",
    "@id": `${args.pageUrl}#webpage`,
    url: args.canonicalUrl,
    name: args.pageName,
    description: args.pageDescription,
    isPartOf: { "@id": WEBSITE_ID },
    primaryImageOfPage: { "@id": args.imageId },
    inLanguage: args.inLanguage,
    breadcrumb: { "@id": args.breadcrumbId },
    mainEntity: { "@id": args.imageId },
    // E-E-A-T : autorité + éditeur rattachés à l'entité Organization canonique
    // (`/#organization`) → consolide le graphe et la confiance (qui publie ?).
    author: { "@id": ORG_ID },
    publisher: { "@id": ORG_ID },
    // Speakable au niveau WebPage (`speakable` n'existe pas sur ImageObject) :
    // chaque sélecteur vise un élément réellement rendu par la fiche 2027
    // (`h1`, `[data-en-bref]` = « En bref », `figcaption`). Un test le vérifie.
    speakable: buildSpeakableSpecification({
      selectors: ["h1", "[data-en-bref]", "figcaption"],
    }),
    ...(args.datePublished ? { datePublished: args.datePublished.toISOString() } : {}),
    ...(args.dateModified ? { dateModified: args.dateModified.toISOString() } : {}),
  };
}

function buildBreadcrumb(args: {
  pageUrl: string;
  items: { name: string; url: string }[];
}): SchemaOrgNode {
  return {
    "@type": "BreadcrumbList",
    "@id": `${args.pageUrl}#breadcrumb`,
    itemListElement: args.items.map((item, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: item.name,
      item: item.url,
    })),
  };
}

/**
 * G9-6 — Nœud « sujet » : simple RÉFÉRENCE vers l'entité décrite sur sa propre
 * page (offre, article). On n'y met ni nom, ni description, ni prix : un même
 * `@id` ne doit jamais porter deux noms différents d'une page à l'autre, et un
 * `Course` sans offre ou un `Event` sans date seraient invalides. Les types
 * `Course` et `Event` sont donc ramenés à `Service`.
 */
/** @id du nœud sujet : porté par CETTE page (aucune hypothèse sur la page cible). */
function subjectNodeId(pageUrl: string): string {
  return `${pageUrl}#subject`;
}

function buildSubjectEntity(args: {
  image: ImageAsset;
  translation: ImageAssetTranslation;
  pageUrl: string;
  inLanguage: string;
}): SchemaOrgNode | null {
  const subjectUrl = args.image.subjectOfUrl;
  if (!subjectUrl) return null;
  const type = args.image.subjectOfType === "Article" ? "Article" : "Service";
  return {
    "@id": subjectNodeId(args.pageUrl),
    "@type": type,
    url: subjectUrl,
  };
}

// ──────────────────────────────────────────────────────────
// Graphs publics
// ──────────────────────────────────────────────────────────

/**
 * Page détail image `/[locale]/galerie/[slug]` — @graph 6 entités.
 */
export function buildImageDetailGraph(args: ImageDetailGraphArgs): {
  "@context": string;
  "@graph": SchemaOrgNode[];
} {
  const inLanguage = args.locale === "fr" ? "fr-FR" : "en-US";

  const canonicalUrl = args.canonicalUrl ?? args.pageUrl;
  const imageObject = buildImageObjectJsonLd({
    image: args.image,
    translation: args.translation,
    locale: args.locale,
    cdnUrl: args.cdnUrl,
    pageUrl: args.pageUrl,
    ...(args.canonicalUrl ? { canonicalUrl: args.canonicalUrl } : {}),
  });

  // Un @id = un seul sens : le nœud Organization du graphe porte le nom ;
  // le créateur n'en est ici que la référence (pas de `name` concurrent).
  const creator = (imageObject as Record<string, unknown>).creator as
    Record<string, unknown> | undefined;
  if (creator && creator["@id"] === ORG_ID) {
    (imageObject as Record<string, unknown>).creator = { "@id": ORG_ID };
  }

  const nodes: SchemaOrgNode[] = [
    buildOrganization({
      ...(args.wikidataQid ? { wikidataQid: args.wikidataQid } : {}),
      inLanguage,
    }),
    buildWebSite({ inLanguage }),
    buildWebPage({
      pageUrl: args.pageUrl,
      canonicalUrl,
      pageName: titreAffiche(
        args.translation.metaTitle ?? args.translation.title ?? "",
        args.image,
      ),
      pageDescription: args.translation.metaDescription ?? args.translation.caption ?? "",
      inLanguage,
      imageId: `${args.pageUrl}#image`,
      breadcrumbId: `${args.pageUrl}#breadcrumb`,
      datePublished: args.image.publishedAt,
      dateModified: args.image.updatedAt,
    }),
    buildBreadcrumb({ pageUrl: args.pageUrl, items: args.breadcrumb }),
    imageObject as unknown as SchemaOrgNode,
  ];
  // Le nœud sujet est relié à l'image (`about`) : sinon il resterait isolé.
  if (args.image.subjectOfUrl) {
    (imageObject as Record<string, unknown>).about = { "@id": subjectNodeId(args.pageUrl) };
  }

  const subject = buildSubjectEntity({
    image: args.image,
    translation: args.translation,
    pageUrl: args.pageUrl,
    inLanguage,
  });
  if (subject) nodes.push(subject);

  return {
    "@context": "https://schema.org",
    "@graph": nodes,
  };
}

/** Créateur d'une image de la liste : identique à celui de sa fiche (Person du fondateur ou référence à l'Organization). */
function createurDeListe(img: HubImage): unknown {
  const { creator } = proprietesLicence({
    image: {
      id: img.id,
      copyrightHolder: img.copyrightHolder ?? null,
      licenseType: img.licenseType ?? null,
      licenseUrl: img.licenseUrl ?? null,
      publishedAt: img.publishedAt ?? null,
      updatedAt: img.updatedAt ?? null,
      createdAt: img.createdAt ?? img.publishedAt ?? img.updatedAt ?? new Date(0),
      slug: img.slug,
      slugCanonique: img.slugCanonique ?? null,
      module: img.module ?? null,
    },
    locale: "fr",
    pageUrl: "",
    organizationId: ORG_ID,
  }) as { creator: Record<string, unknown> };
  return creator["@id"] === FOUNDER_PERSON_ID ? creator : { "@id": ORG_ID };
}

/** Adresse réelle de la page de service de chaque module (`src/i18n/routing.ts`). */
const PAGE_SERVICE: Record<"audits" | "implementations" | "interventions", string> = {
  audits: "audit",
  implementations: "implementation",
  interventions: "interventions",
};

/**
 * Page hub `/[locale]/galerie/{module}/` — @graph CollectionPage + ItemList.
 */
export function buildGalleryHubGraph(args: GalleryHubGraphArgs): {
  "@context": string;
  "@graph": SchemaOrgNode[];
} {
  const inLanguage = args.locale === "fr" ? "fr-FR" : "en-US";

  const dejaDecrites = new Set<string>();
  const itemListElementDe = (images: HubImage[]) =>
    images.slice(0, 24).map((img, idx) => {
      const url = `${SITE_URL}/${args.locale}/galerie/${img.slug}`;
      const id = `${url}#image`;
      // Un @id = un seul nœud complet dans le graphe : une image déjà décrite
      // dans une section précédente n'y revient que par référence.
      if (dejaDecrites.has(id)) {
        return { "@type": "ListItem", position: idx + 1, item: { "@id": id } };
      }
      dejaDecrites.add(id);
      return {
        "@type": "ListItem",
        position: idx + 1,
        item: {
          "@type": "ImageObject",
          "@id": id,
          url,
          ...(img.title?.trim() ? { name: titreAffiche(img.title, img) } : {}),
          // P0 2026-06-14 — l'ancien `/image-bank/{id}/image-md.webp` renvoyait 404.
          // G0 2026-11-29 — `filePath` est la SEULE source de vérité du fichier servi
          // (même URL que le détail et le sitemap). D3 — `?v=<empreinte>` comme eux.
          contentUrl: versionedImageUrl(SITE_URL, img.filePath, img),
          ...(img.thumbnailPath
            ? { thumbnailUrl: versionedImageUrl(SITE_URL, img.thumbnailPath, img) }
            : {}),
          width: img.width,
          height: img.height,
          // Crédit et licence à chaque usage de l'image, calculés par la MÊME
          // fonction que la fiche ; `acquireLicensePage` = la fiche, pas le hub.
          ...proprietesLicence({
            image: {
              id: img.id,
              copyrightHolder: img.copyrightHolder ?? null,
              licenseType: img.licenseType ?? null,
              licenseUrl: img.licenseUrl ?? null,
              publishedAt: img.publishedAt ?? null,
              updatedAt: img.updatedAt ?? null,
              createdAt: img.createdAt ?? img.publishedAt ?? img.updatedAt ?? new Date(0),
              slug: img.slug,
              slugCanonique: img.slugCanonique ?? null,
              module: img.module ?? null,
            },
            locale: args.locale,
            pageUrl: url,
            organizationId: ORG_ID,
          }),
          // Même créateur que la fiche (même @id). Organization : simple référence au nœud du
          // graphe ; photo du fondateur : la Person, telle que la fiche la décrit.
          creator: createurDeListe(img),
        },
      };
    });

  const moduleLabel =
    args.hubModule === "audits"
      ? args.locale === "fr"
        ? "Audits IA"
        : "AI Audits"
      : args.hubModule === "implementations"
        ? args.locale === "fr"
          ? "Mise en place sur mesure"
          : "AI Implementations"
        : args.hubModule === "interventions"
          ? args.locale === "fr"
            ? "Interventions & Formations"
            : "Interventions & Training"
          : args.locale === "fr"
            ? "Banque d'images"
            : "Image bank";

  const pageName = args.pageName ?? moduleLabel;
  const pageDescription =
    args.pageDescription ??
    (args.locale === "fr"
      ? `Banque d'images ${moduleLabel} d'Axion-IA.com — ${args.totalImages} images, sous licence CC BY 4.0 hors logos, images réservées et images faites par IA.`
      : `${moduleLabel} image bank by Axion-IA.com — ${args.totalImages} images, CC BY 4.0 except logos, reserved-rights and AI-made images.`);

  const sections = args.sections ?? [{ name: pageName, url: args.pageUrl, images: args.images }];
  const listes = sections.map((section, i) => {
    const itemListElement = itemListElementDe(section.images);
    return {
      "@type": "ItemList",
      "@id": `${args.pageUrl}#itemlist${i === 0 ? "" : `-${i + 1}`}`,
      name: section.name,
      url: section.url,
      numberOfItems: itemListElement.length,
      itemListElement,
    };
  });
  const premiere = sections.flatMap((section) => section.images)[0];
  const premiereId = premiere ? `${SITE_URL}/${args.locale}/galerie/${premiere.slug}#image` : null;

  return {
    "@context": "https://schema.org",
    "@graph": [
      buildOrganization({ inLanguage }),
      buildWebSite({ inLanguage }),
      buildBreadcrumb({ pageUrl: args.pageUrl, items: args.breadcrumb }),
      // Un seul nœud de page : `CollectionPage` est déjà un `WebPage`.
      {
        "@type": ["CollectionPage", "ImageGallery"],
        "@id": `${args.pageUrl}#collection`,
        url: args.pageUrl,
        name: pageName,
        description: pageDescription,
        inLanguage,
        isPartOf: { "@id": WEBSITE_ID },
        breadcrumb: { "@id": `${args.pageUrl}#breadcrumb` },
        ...(premiereId ? { primaryImageOfPage: { "@id": premiereId } } : {}),
        about: args.hubModule
          ? {
              "@type": "Service",
              "@id": `${SITE_URL}/${args.locale}/${PAGE_SERVICE[args.hubModule]}#service`,
              name: moduleLabel,
              provider: { "@id": ORG_ID },
            }
          : { "@id": ORG_ID },
        mainEntity: listes.map((l) => ({ "@id": l["@id"] })),
      },
      ...listes,
    ],
  };
}
