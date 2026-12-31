// Template : src/server/image-bank/services/image-seo.service.ts
//
// JSON-LD ImageObject + BreadcrumbList + calculateSeoScore.
//
// Toutes les constantes (segments URL, BCP-47, defaults license/copyright)
// viennent de `../constants` — SSOT du module. Voir aussi spec détaillée
// `references/jsonld-imageobject.md`.

import type { ImageAsset, ImageAssetTranslation } from "../../../../prisma/generated/client";

import {
  ALT_LENGTH_MAX,
  ALT_LENGTH_MIN,
  CACHE_TAGS,
  DEFAULT_ACCESSIBILITY_CONTROL,
  DEFAULT_ACCESSIBILITY_FEATURES,
  DEFAULT_ACCESSIBILITY_HAZARD,
  DEFAULT_COPYRIGHT_HOLDER,
  DEFAULT_CREDIT_TEXT,
  DEFAULT_LICENSE_TYPE,
  DEFAULT_LICENSE_URL,
  resolveCopyrightHolder,
  GALLERY_LABEL,
  GALLERY_SEGMENT,
  HOME_LABEL,
  LOCALE_BCP47,
  type ImageBankLocale,
  type ImageWithRelations,
} from "../constants";
import { pageUrlFor, versionedImageUrl } from "../utils/paths";
import type { SeoScoreBreakdown } from "../types";
import { FOUNDER, FOUNDER_PERSON_ID, founderUrl } from "@/lib/brand";
import { urlContactLicenceImages, urlLicenceDesImages } from "@/lib/licence-images";
import { titreAffiche } from "../utils/titre-affiche";
import { imageEstUnLogo, MENTION_LOGO_DROITS_RESERVES } from "@/content/galerie/classement";
import { imageEstFaiteParIa, SOURCE_NUMERIQUE_IA } from "@/content/galerie/images-ia";
import {
  estPhotoFondateur,
  estSansLicenceAnnoncee,
  estSousDroitsReserves,
  licenceAffichee,
  mentionDroitsReserves,
} from "../droits-reserves";

/**
 * Titulaire des droits tel qu'affiché PARTOUT (JSON-LD, mention FR, ligne
 * d'attribution visible). Titulaire par défaut → société légale « Axion IA SAS » ;
 * titulaire réel (photographe, tiers) → conservé tel quel.
 */
/** Titulaire des droits et créateur des images de la banque (décision de Will, 02/12/2026). */
export const CREDIT_ORGANISATION = "Axion IA SAS";

export function resolveCreditHolder(raw?: string | null): string {
  const holder = resolveCopyrightHolder(raw);
  // « AXION IA SAS » (ancienne saisie) est la même société : une seule graphie affichée.
  return holder === DEFAULT_COPYRIGHT_HOLDER ||
    holder.toUpperCase() === CREDIT_ORGANISATION.toUpperCase()
    ? CREDIT_ORGANISATION
    : holder;
}

/**
 * Ligne de crédit affichée (page, `creditText`, `photoshop:Credit` des fichiers) : la marque
 * « Axion-IA.com » quand la société est titulaire (décision de Will, 22/12/2026), sinon le tiers.
 */
export function resolveCreditLine(raw?: string | null): string {
  const holder = resolveCreditHolder(raw);
  return holder === CREDIT_ORGANISATION ? DEFAULT_CREDIT_TEXT : holder;
}

/**
 * Vrai seulement si l'image porte le portrait de Williams. Aucune collection
 * « Fondateur » n'existe aujourd'hui : toujours faux (décision de Will, 02/12).
 */
export function imageShowsFounder(image: {
  slug?: string | null;
  slugCanonique?: string | null;
  licenseType?: string | null;
}): boolean {
  return estPhotoFondateur(image);
}

/** Champs d'`ImageAsset` dont dépendent le crédit et la licence. */
export type SourceLicence = {
  id: string;
  copyrightHolder: string | null;
  licenseType: string | null;
  licenseUrl: string | null;
  publishedAt: Date | null;
  updatedAt: Date | null;
  createdAt: Date;
  /** Sert à reconnaître un logo (classement de la galerie) : jamais de licence libre pour lui. */
  slug?: string | null;
  /** Slug canonique (celui de l'image, pas de sa traduction) : reconnaît une photo du fondateur. */
  slugCanonique?: string | null;
  module?: string | null;
};

function buildCopyrightNotice(image: SourceLicence, date: Date, lang: ImageBankLocale): string {
  const year = date.getFullYear();
  const holder = resolveCreditHolder(image.copyrightHolder);
  const licenseType =
    (image.licenseType ?? DEFAULT_LICENSE_TYPE).toUpperCase().replace("CC-BY-4.0", "CC BY 4.0") ||
    "CC BY 4.0";
  // G9-6 — pages FR : mention en français, avec l'année et le même titulaire.
  if (lang === "fr") return `© ${year} ${holder} — Licence ${licenseType}`;
  return `© ${year} ${holder}. Licensed under ${licenseType} — axion-ia.com`;
}

/**
 * Crédit et licence d'une image : UNE seule fonction, pour la fiche et pour le hub
 * (Google demande ces données à chaque endroit où l'image paraît). `pageUrl` est
 * l'adresse de la FICHE de l'image : c'est elle que porte `acquireLicensePage`.
 */
export function proprietesLicence(args: {
  image: SourceLicence;
  locale: ImageBankLocale;
  pageUrl: string;
  organizationId: string;
}): Record<string, unknown> {
  const { image } = args;
  const creditHolder = resolveCreditHolder(image.copyrightHolder);
  const creditText = resolveCreditLine(image.copyrightHolder);
  const referenceDate = image.publishedAt ?? image.updatedAt ?? image.createdAt;
  // Logo d'Axion IA : tous droits réservés (licence = mentions légales, acquisition = contact).
  const logo = imageEstUnLogo(image);
  // Photo sous « tous droits réservés » (dont toute photo du fondateur) : mêmes règles que le logo pour
  // la licence (mentions légales + contact, jamais une licence libre), et le crédit reste donné.
  const licence = licenceAffichee(image);
  const reservee = estSousDroitsReserves({ licenseType: licence });
  // Image faite par IA : aucune licence annoncée, donc ni titulaire ni mention « © ».
  const sansLicence = estSansLicenceAnnoncee({ licenseType: licence });
  const droits = {
    copyrightHolder: {
      "@type": "Organization",
      name: creditHolder,
    },
    copyrightYear: referenceDate.getFullYear(),
    copyrightNotice: logo
      ? `© ${referenceDate.getFullYear()} ${creditHolder} — ${MENTION_LOGO_DROITS_RESERVES}`
      : reservee
        ? mentionDroitsReserves(creditHolder, referenceDate.getFullYear(), args.locale, licence)
        : buildCopyrightNotice(image, referenceDate, args.locale),
  };
  return {
    // Créateur : la Person « Williams Jullin » seulement si l'image porte son
    // portrait ; sinon l'Organization (même @id que le graphe).
    creator: imageShowsFounder(image)
      ? {
          "@type": "Person",
          "@id": FOUNDER_PERSON_ID,
          name: FOUNDER.fullName,
          url: founderUrl(),
        }
      : {
          "@type": "Organization",
          "@id": args.organizationId,
          name: CREDIT_ORGANISATION,
        },
    ...(sansLicence ? {} : droits),
    creditText,
    // Logo et image réservée : `license` renvoie à la section « tous droits réservés » des mentions
    // légales (jamais une licence libre) ; `acquireLicensePage` au contact (réutilisation sur demande).
    ...(sansLicence
      ? {}
      : logo || reservee
        ? {
            license: urlLicenceDesImages(),
            acquireLicensePage: urlContactLicenceImages(),
          }
        : {
            license: image.licenseUrl || DEFAULT_LICENSE_URL,
            acquireLicensePage: args.pageUrl,
          }),
  };
}

interface SiteConfig {
  siteUrl: string;
  siteName: string;
  organizationId: string;
}

export class ImageSeoService {
  constructor(private readonly config: SiteConfig) {}

  /**
   * JSON-LD `ImageObject` schema.org canonique.
   * Null-safe sur toutes les timestamps (bug observé SOS-Expat → GSC 5xx).
   */
  generateImageObjectJsonLd(
    image: ImageAsset,
    translation: ImageAssetTranslation,
    lang: ImageBankLocale,
    /** Adresse canonique d'une image jumelle ; absente = la fiche elle-même. */
    canonicalUrl?: string,
  ): Record<string, unknown> {
    const pageUrl = pageUrlFor(this.config.siteUrl, lang, translation.slug);
    const urlDeclaree = canonicalUrl ?? pageUrl;
    // D3 — l'URL déclarée porte l'empreinte de contenu (`?v=…`), exactement
    // comme le `<img>` de la page détail et le sitemap images : une seule URL.
    const contentUrl = versionedImageUrl(this.config.siteUrl, image.filePath, image);

    const modifiedAt = image.updatedAt ?? image.publishedAt ?? image.createdAt;

    // Enrichissement JSON-LD 2026 — perfection extrême SEO/AEO/GEO :
    //   - accessibilityFeature/Hazard/Control : WCAG 2.2 metadata images accessibles
    //   - abstract (= ai_summary) : version courte citable par LLMs
    //   - keywords par locale : Google indexe per-language
    //   - additionalProperty : géo/audience/secteur tags
    //   - contentSize : taille bytes pour MediaObject
    //   - address : adresse postale en plus de GeoCoordinates
    //   - subjectOf : Article qui utilise l'image (V1.5)
    //   - associatedMedia : Variants WebP/AVIF/OG en MediaObject nested
    const schema: Record<string, unknown> = {
      "@context": "https://schema.org",
      "@type": "ImageObject",
      "@id": `${pageUrl}#image`,
      contentUrl,
      url: urlDeclaree,
      name: titreAffiche(translation.title, image),
      alternateName: translation.alt,
      caption: translation.caption ?? translation.title,
      description: translation.description ?? translation.caption ?? translation.title,
      width: { "@type": "QuantitativeValue", value: image.width, unitCode: "E37" },
      height: { "@type": "QuantitativeValue", value: image.height, unitCode: "E37" },
      encodingFormat: `image/${image.fileFormat || "webp"}`,
      contentSize: image.fileSize ? `${image.fileSize}` : undefined,
      inLanguage: LOCALE_BCP47[lang],
      representativeOfPage: true,
      isFamilyFriendly: true,
      isAccessibleForFree: true,
      // WCAG 2.2 accessibility metadata (perfection accessibility 2026)
      accessibilityFeature: [...DEFAULT_ACCESSIBILITY_FEATURES],
      accessibilityHazard: DEFAULT_ACCESSIBILITY_HAZARD,
      accessibilityControl: [...DEFAULT_ACCESSIBILITY_CONTROL],
      // Créateur : la Person « Williams Jullin » seulement si l'image porte son
      // portrait ; sinon l'Organization (même @id que le graphe).
      ...proprietesLicence({
        image: { ...image, slug: translation.slug, slugCanonique: image.slug },
        locale: lang,
        pageUrl: urlDeclaree,
        organizationId: this.config.organizationId,
      }),
      // Pas de `speakable` ici : la propriété n'existe pas sur ImageObject
      // (schema.org). Elle est portée par le nœud WebPage du graphe.
    };

    // Abstract (= ai_summary) — version courte 1 phrase citable par LLMs (AEO).
    if (translation.aiSummary) {
      schema.abstract = translation.aiSummary;
    }

    // Texte OCR présent DANS l'image (schema.org `text`) — Google Vision et les
    // LLMs l'exploitent pour comprendre/citer le contenu visuel (AEO). Audit
    // images 2026-06-20 : seul vrai gap AEO restant, données alimentées par
    // l'enrichment Claude Vision (`embeddedText`).
    if (translation.embeddedText) {
      schema.text = translation.embeddedText;
    }

    if (image.thumbnailPath) {
      const thumbnailUrl = versionedImageUrl(this.config.siteUrl, image.thumbnailPath, image);
      schema.thumbnailUrl = thumbnailUrl;
      schema.thumbnail = { "@type": "ImageObject", contentUrl: thumbnailUrl };
    }

    if (image.publishedAt) schema.datePublished = image.publishedAt.toISOString();
    if (image.publishedAt) schema.uploadDate = image.publishedAt.toISOString();
    if (modifiedAt) schema.dateModified = modifiedAt.toISOString();

    if (image.photographerName) {
      const photographer: Record<string, unknown> = {
        "@type": "Person",
        name: image.photographerName,
      };
      if (image.photographerUrl) photographer.url = image.photographerUrl;
      schema.author = [photographer];
    }

    if (image.geoPlacename) {
      const place: Record<string, unknown> = {
        "@type": "Place",
        name: image.geoPlacename,
      };
      // GeoCoordinates si dispo
      if (image.geoPosition) {
        const [lat, lon] = image.geoPosition.split(";").map(parseFloat);
        if (typeof lat === "number" && !isNaN(lat) && typeof lon === "number" && !isNaN(lon)) {
          place.geo = {
            "@type": "GeoCoordinates",
            latitude: lat,
            longitude: lon,
          };
        }
      }
      // PostalAddress dérivée du placename (ex : "Lyon, France" → addressLocality+addressCountry).
      // Heuristique simple : split sur dernière virgule = country.
      const [locality, ...countryParts] = image.geoPlacename.split(",").map((s) => s.trim());
      if (locality && countryParts.length > 0) {
        place.address = {
          "@type": "PostalAddress",
          addressLocality: locality,
          addressCountry: countryParts[countryParts.length - 1],
        };
      }
      schema.contentLocation = place;
    }

    // Keywords — Google indexe les keywords flat. Pour AEO/GEO multi-lang, on
    // joint primary + secondary en un seul string (Google norm).
    const keywords: string[] = [];
    if (image.keywordsPrimary) keywords.push(image.keywordsPrimary);
    if (Array.isArray(image.keywordsSecondary)) {
      keywords.push(...(image.keywordsSecondary as string[]));
    }
    if (keywords.length > 0) {
      schema.keywords = keywords.join(", ");
    }

    // additionalProperty — tags géo/audience structurés (AEO + Google Knowledge Graph).
    // Permet à Perplexity/Claude de filter sur "images B2B France PME".
    const additionalProperty: Array<{ "@type": "PropertyValue"; name: string; value: string }> = [];
    const targetCountries = (image.targetCountries as string[] | null) ?? [];
    if (targetCountries.length > 0) {
      additionalProperty.push({
        "@type": "PropertyValue",
        name: "targetCountries",
        value: targetCountries.join(","),
      });
    }
    if (image.geoRegion) {
      additionalProperty.push({
        "@type": "PropertyValue",
        name: "geoRegion",
        value: image.geoRegion,
      });
    }
    if (additionalProperty.length > 0) {
      schema.additionalProperty = additionalProperty;
    }

    // Procédé de création : dit SEULEMENT quand la preuve existe (liste fermée `images-ia`), jamais
    // d'après la base. Jamais d'`isBasedOn`. Le créateur reste inchangé.
    if (imageEstFaiteParIa(translation.slug) || imageEstFaiteParIa(image.slug)) {
      schema.digitalSourceType = SOURCE_NUMERIQUE_IA;
    }

    return schema;
  }

  /**
   * BreadcrumbList — Home > Galerie > [Category] > Title.
   */
  generateBreadcrumbJsonLd(
    image: ImageWithRelations,
    translation: ImageAssetTranslation,
    lang: ImageBankLocale,
  ): Record<string, unknown> {
    const galleryUrl = `${this.config.siteUrl}/${lang}/${GALLERY_SEGMENT[lang]}/`;
    const pageUrl = pageUrlFor(this.config.siteUrl, lang, translation.slug);

    const items: Array<{ "@type": "ListItem"; position: number; name: string; item: string }> = [
      {
        "@type": "ListItem",
        position: 1,
        name: HOME_LABEL[lang],
        item: `${this.config.siteUrl}/${lang}/`,
      },
      {
        "@type": "ListItem",
        position: 2,
        name: GALLERY_LABEL[lang],
        item: galleryUrl,
      },
    ];

    if (image.category) {
      const catTr = image.category.translations.find((t) => t.languageCode === lang);
      if (catTr) {
        items.push({
          "@type": "ListItem",
          position: 3,
          name: catTr.name,
          item: `${galleryUrl}?category=${catTr.slug}`,
        });
      }
    }

    items.push({
      "@type": "ListItem",
      position: items.length + 1,
      name: translation.title,
      item: pageUrl,
    });

    return {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: items,
    };
  }

  /**
   * Calcule le SEO score 0-100 selon barème § 7.2 spec maître.
   * Gate publication : score ≥ `SEO_SCORE_PUBLISH_GATE` (cf. constants).
   * Retourne le breakdown détaillé pour affichage admin.
   */
  calculateSeoScore(image: ImageAsset & { translations: ImageAssetTranslation[] }): number {
    return this.calculateSeoScoreBreakdown(image).total;
  }

  calculateSeoScoreBreakdown(
    image: ImageAsset & { translations: ImageAssetTranslation[] },
  ): SeoScoreBreakdown {
    const frTr = image.translations.find((t) => t.languageCode === "fr");
    const enTr = image.translations.find((t) => t.languageCode === "en");
    const countries = (image.targetCountries as string[] | null) ?? [];
    const secondaryKeywords = (image.keywordsSecondary as string[] | null) ?? [];

    const altFr =
      frTr?.alt && frTr.alt.length >= ALT_LENGTH_MIN && frTr.alt.length <= ALT_LENGTH_MAX ? 20 : 0;
    const altEn =
      enTr?.alt && enTr.alt.length >= ALT_LENGTH_MIN && enTr.alt.length <= ALT_LENGTH_MAX ? 15 : 0;
    const caption = frTr?.caption ? 10 : 0;
    const description = frTr?.description && frTr.description.length >= 50 ? 10 : 0;
    const metaTitles = frTr?.metaTitle && enTr?.metaTitle ? 5 : 0;
    const countriesScore = countries.length >= 1 ? 5 : 0;
    const geoPosition = image.geoPosition ? 5 : 0;
    const photographer = image.photographerName ? 5 : 0;
    const keywords = image.keywordsPrimary && secondaryKeywords.length >= 2 ? 10 : 0;
    const avif = image.avifPath ? 10 : 0;
    const iptc = 5; // assumé OK si import a réussi (Sharp `.withMetadata()`)

    const total = Math.min(
      altFr +
        altEn +
        caption +
        description +
        metaTitles +
        countriesScore +
        geoPosition +
        photographer +
        keywords +
        avif +
        iptc,
      100,
    );

    return {
      total,
      altFr,
      altEn,
      caption,
      description,
      metaTitles,
      countries: countriesScore,
      geoPosition,
      photographer,
      keywords,
      avif,
      iptc,
    };
  }

  /** Cache tag pour invalidation manuelle. */
  static readonly CACHE_TAGS = CACHE_TAGS;
}

// ─────────────────────────────────────────────────────────────────────────────
// Standalone functional facade (used by image-jsonld-graph.service.ts)
// ─────────────────────────────────────────────────────────────────────────────

export type ImageObjectJsonLd = Record<string, unknown>;

export function buildImageObjectJsonLd(args: {
  image: ImageAsset;
  translation: ImageAssetTranslation;
  locale: ImageBankLocale;
  cdnUrl: string;
  pageUrl: string;
  canonicalUrl?: string;
}): ImageObjectJsonLd {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://axion-ia.com";
  const service = new ImageSeoService({
    siteUrl,
    siteName: "Axion-IA.com",
    organizationId: `${siteUrl}/#organization`,
  });
  return service.generateImageObjectJsonLd(
    args.image,
    args.translation,
    args.locale,
    args.canonicalUrl,
  );
}
