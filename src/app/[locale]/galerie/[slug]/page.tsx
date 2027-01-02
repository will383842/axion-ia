/**
 * Public page — gallery image detail `/galerie/[slug]`.
 * Server Component, ISR revalidate 3600. JSON-LD @graph chained 6 entités.
 */

import type { Metadata } from "next";
import { getImageProps } from "next/image";
import { notFound } from "next/navigation";
import Link from "next/link";
import ReactDOM from "react-dom";

import { prisma } from "@/lib/prisma";
import { lireAvecFiletSlug } from "@/lib/galerie/filet-slug-g9-3";
import { ficheSansPrix } from "@/lib/galerie/retirer-prix-affiches";
import { sansGrenobleHorsSaFiche } from "@/lib/galerie/sans-grenoble";
import { FOUNDER, FOUNDER_PERSON_ID } from "@/lib/brand";
import { imageEstUnLogo, MENTION_LOGO_DROITS_RESERVES } from "@/content/galerie/classement";
import { imageEstFaiteParIa, MENTION_IMAGE_IA } from "@/content/galerie/images-ia";
import {
  consigneDroitsReserves,
  estSansLicenceAnnoncee,
  estSousDroitsReserves,
  libelleDroitsReserves,
  licenceAffichee,
  mentionDroitsReserves,
  montreLeFondateur,
} from "@/server/image-bank/droits-reserves";
import { buildImageDetailGraph } from "@/server/image-bank/services/image-jsonld-graph.service";
import { imageBankService } from "@/server/image-bank/services/image-bank.service";
import { liensDeFiche } from "@/server/image-bank/services/image-liens.service";
import {
  buildImageFaqItems,
  buildImageFaqJsonLd,
  lireFaqFiche,
} from "@/server/image-bank/services/image-faq.service";
import {
  imageShowsFounder,
  resolveCreditHolder,
  resolveCreditLine,
} from "@/server/image-bank/services/image-seo.service";
import { isGalleryPageIndexable } from "@/server/image-bank/indexabilite";
import { lirePrincipaleJumelle } from "@/server/image-bank/principale-jumelle";
import { absoluteUrl, imageVersionFor, withImageVersion } from "@/server/image-bank/utils/paths";
import { titreAffiche } from "@/server/image-bank/utils/titre-affiche";
import { avecTextesFondateur, faqFicheFondateur } from "@/content/galerie/textes-photos-fondateur";
import { ficheMarquee, insecables, marqueEntiere } from "@/lib/galerie/typographie";
import { taillesImageFiche } from "@/lib/galerie/cadre-fiche";
import { avecTexteImage, sansRepetition, texteDeLImage } from "@/server/image-bank/texte-image";
import { CARTE_PARTAGE, seraitRecadree, urlCartePartage } from "@/lib/galerie/carte-partage";
import { ficheFinie } from "@/server/image-bank/utils/finitions";
import { GalleryGrid } from "@/components/galerie/GalleryGrid";
import { CONTEXTE_MODULE_FR } from "../hub-contenu";
import { plafonnerDescriptionMeta } from "@/server/image-bank/utils/description-meta";
import type { Module } from "@/server/image-bank/taxonomy";
import { isEnLocaleDisabled } from "@/lib/i18n/en-to-fr-redirect";
import { avecApercu, pageNouvelle } from "@/lib/refonte/choix";
import { TRADUCTION_SANS_RETIREES } from "@/lib/galerie/images-retirees";
import { APERCUS_LARGES } from "@/lib/seo/apercus-larges";

export const revalidate = 3600;

// H4 — fiche cachable. Une route à segment dynamique SANS `generateStaticParams` n'est pas
// rangée en ISR : Next la sert en `no-store`, malgré `revalidate` (docs Next,
// generate-static-params.md : « You must return an empty array … in order to revalidate (ISR)
// paths at runtime »). Le tableau vide ne prérend RIEN au build (aucun appel base : contrat
// des stubs `stub.invalid` intact) ; chaque fiche est rendue à la première visite, puis
// servie en `s-maxage` pendant `revalidate`, puis régénérée en arrière-plan.
export function generateStaticParams(): Array<{ slug: string }> {
  return [];
}

/** Nœuds du graphe que le gabarit 2027 ou le layout déclarent déjà sur la même page. */
const DEJA_DECLARES: ReadonlySet<string> = new Set([
  "BreadcrumbList",
  "FAQPage",
  "Organization",
  "WebSite",
]);

interface PageProps {
  params: Promise<{ locale: "fr" | "en"; slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale, slug } = await params;
  const { ligne, filet } = await lireAvecFiletSlug(locale, slug, (slugLu) =>
    prisma.imageAssetTranslation.findFirst({
      where: {
        slug: slugLu,
        languageCode: locale,
        isPublished: true,
        AND: [TRADUCTION_SANS_RETIREES],
      },
      include: {
        image: {
          include: {
            translations: {
              where: { isPublished: true },
              select: { languageCode: true, slug: true },
            },
          },
        },
      },
    }),
  );
  // G9-3 : fiche trouvée par son ancien slug => les URL gardent le slug demandé.
  const lue = filet && ligne ? { ...ligne, slug } : ligne;
  // Montants retirés à l'affichage (filet de lecture, rien n'est écrit en base).
  // G9-9 : textes coupés en base, finis à l'affichage (après le retrait des prix).
  const tr = lue ? ficheMarquee(ficheFinie(avecTextesFondateur(ficheSansPrix(lue)))) : lue;
  if (!tr || !tr.image) return { robots: { index: false } };

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://axion-ia.com";
  const cdnUrl = process.env.IMAGE_BANK_CDN_URL ?? siteUrl;
  const segment = locale === "fr" ? "galerie" : "gallery";

  const otherLocale: "fr" | "en" = locale === "fr" ? "en" : "fr";
  const otherTr = tr.image.translations.find((t) => t.languageCode === otherLocale);
  const otherSlug = otherTr?.slug ?? tr.slug;
  // Canonical FR (toujours) — EN désactivé, FR seul indexable.
  const frSlug = locale === "fr" ? tr.slug : otherSlug;
  // Image jumelle (`images-jumelles.ts`) : la canonique est la fiche principale, si elle est en ligne.
  const principale = await lirePrincipaleJumelle(frSlug);
  const frHreflang = `${siteUrl}/fr/galerie/${principale ?? frSlug}`;

  // Image de partage. Format que les réseaux couperaient → carte 1200 × 630, image entière sur marges unies ;
  // sinon le vrai fichier. Réservé à `og:image` / `twitter:image` : la page et le JSON-LD gardent le vrai fichier.
  const isSlugBased = tr.image.filePath && !tr.image.filePath.startsWith("/image-bank");
  const partage = seraitRecadree(tr.image.width, tr.image.height)
    ? {
        url: urlCartePartage(siteUrl, tr.slug, imageVersionFor(tr.image)),
        width: CARTE_PARTAGE.largeur,
        height: CARTE_PARTAGE.hauteur,
        type: "image/jpeg",
      }
    : isSlugBased
      ? {
          url: `${siteUrl}/${tr.image.filePath.replace(/^\//, "")}`,
          // Taille réelle du fichier servi.
          ...(tr.image.width && tr.image.height
            ? { width: tr.image.width, height: tr.image.height }
            : {}),
          type: typeMimeImage(tr.image.fileFormat, tr.image.filePath),
        }
      : // Variante `og.webp` de l'import, déjà à 1200 × 630.
        { url: `${cdnUrl}/image-bank/${tr.image.id}/og.webp`, width: 1200, height: 630 };

  // Keywords (E-E-A-T / pertinence) — primary + secondary enrichis.
  // Fiche où paraît le fondateur : les mots-clés de la base parlent d'une prestation, ils ne sont pas repris.
  const portrait = montreLeFondateur({ slug: tr.image.slug ?? tr.slug });
  const metaKeywords: string[] = [];
  if (!portrait && tr.image.keywordsPrimary) metaKeywords.push(tr.image.keywordsPrimary);
  if (!portrait && Array.isArray(tr.image.keywordsSecondary)) {
    metaKeywords.push(
      ...tr.image.keywordsSecondary.filter((k): k is string => typeof k === "string"),
    );
  }

  const meta: Metadata = {
    // G2 (D1) — `<title>` propre : ni doublon, ni suffixe de gabarit. `absolute`
    // évite le `template: "%s · Axion-IA.com"` du layout, qui rallongeait le titre
    // au-delà des ~60 signes utiles.
    title: { absolute: titreAffiche(tr.metaTitle ?? tr.title, tr.image) },
    description: plafonnerDescriptionMeta(tr.metaDescription ?? tr.caption ?? tr.alt),
    authors: [{ name: "Axion-IA.com", url: siteUrl }],
    creator: "Axion-IA.com",
    publisher: "Axion-IA.com",
    ...(metaKeywords.length > 0 ? { keywords: metaKeywords } : {}),
    ...(tr.image.module ? { category: tr.image.module } : {}),
    alternates: {
      // Fix 2026-07-31 (audit indexation GSC) — le commentaire l.48 promet
      // « Canonical FR (toujours) » mais le code déclarait chaque locale
      // auto-canonique : une page /en/gallery/* se disait canonique d'elle-même
      // alors que proxy.ts la 301 vers FR (signal contradictoire, impressions
      // résiduelles /en/gallery/* en GSC). EN désactivé → canonique FR ;
      // EN réactivé → chaque locale redevient auto-canonique (symétrique du
      // gating `languages` ci-dessous).
      canonical:
        isEnLocaleDisabled() || principale
          ? frHreflang
          : `${siteUrl}/${locale}/${segment}/${tr.slug}`,
      // EN désactivé (301→FR) : ne PAS émettre l'alternate `en-US` — sinon on
      // signale à Google ~133 URLs /en/gallery/* qui ne font que 301, gaspillant
      // du crawl-budget (audit GSC A-04). Aligné sur le hub + le sitemap images.
      // Togglable : si EN_LOCALE_ENABLED=true, l'alternate EN est ré-émis.
      languages: {
        "fr-FR": frHreflang,
        ...(isEnLocaleDisabled() || principale
          ? {}
          : { "en-US": `${siteUrl}/en/gallery/${locale === "en" ? tr.slug : otherSlug}` }),
        "x-default": frHreflang,
      },
    },
    openGraph: {
      title: tr.ogTitle ?? tr.title,
      description: tr.ogDescription ?? tr.caption ?? tr.alt,
      type: "article",
      locale: locale === "fr" ? "fr_FR" : "en_US",
      url: principale ? frHreflang : `${siteUrl}/${locale}/${segment}/${tr.slug}`,
      images: [{ ...partage, alt: tr.alt }],
    },
    twitter: {
      card: "summary_large_image",
      title: tr.ogTitle ?? tr.title,
      description: tr.ogDescription ?? tr.caption ?? tr.alt,
      images: [partage.url],
    },
    robots: {
      // Garde-fou anti-doorway / anti-thin : on n'expose à l'index Google QUE les
      // pages qui portent un contenu unique et substantiel (description OU résumé
      // IA enrichi par Claude Vision). Une image au stade « seed » (alt = caption =
      // titre, sans description ni aiSummary) reste `follow` mais `noindex` tant que
      // l'enrichissement ne l'a pas remplie — évite que Google classe la galerie en
      // pages dupliquées / doorway. Après enrichissement, la page repasse `index`.
      // RÈGLE STRICTE : seul le FR est indexable. EN est désactivé (301→FR) ; on
      // force `noindex` sur toute locale ≠ fr en filet de sécurité (au cas où un
      // /en/* échapperait au 301 proxy). + garde anti-thin/doorway côté FR.
      // Jugé sur le texte d'origine : même verdict que le plan du site.
      index: isGalleryPageIndexable(locale, lue ?? tr, tr.image),
      follow: true,
      // Grands aperçus complets pour les seules vues indexables ; en `noindex`, rien de plus qu'avant.
      ...(isGalleryPageIndexable(locale, lue ?? tr, tr.image)
        ? APERCUS_LARGES
        : { "max-image-preview": "large", "max-snippet": -1 }),
    },
  };
  // Refonte 2027 : métadonnées de la fiche inchangées ; clé encore « ancienne » = aperçu admin, noindex.
  if (await pageNouvelle("galerie-fiche", locale)) return avecApercu("galerie-fiche", meta);
  return meta;
}

export default async function ImageDetailPublicPage({ params }: PageProps) {
  const { locale, slug } = await params;

  const { ligne, filet } = await lireAvecFiletSlug(locale, slug, (slugLu) =>
    prisma.imageAssetTranslation.findFirst({
      where: {
        slug: slugLu,
        languageCode: locale,
        isPublished: true,
        AND: [TRADUCTION_SANS_RETIREES],
      },
      include: {
        image: {
          include: {
            category: { include: { translations: true } },
            tags: { include: { tag: { include: { translations: true } } } },
          },
        },
      },
    }),
  );
  // G9-3 : fiche trouvée par son ancien slug => les URL gardent le slug demandé.
  const lue = filet && ligne ? { ...ligne, slug } : ligne;
  const tr = lue
    ? avecTexteImage(ficheMarquee(ficheFinie(avecTextesFondateur(ficheSansPrix(lue)))))
    : lue;

  if (!tr || !tr.image) notFound();
  const image = tr.image;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://axion-ia.com";
  const cdnUrl = process.env.IMAGE_BANK_CDN_URL ?? siteUrl;
  const segment = locale === "fr" ? "galerie" : "gallery";
  const pageUrl = `${siteUrl}/${locale}/${segment}/${tr.slug}`;
  // Image jumelle : les données structurées déclarent la même adresse que la canonique.
  const principale = locale === "fr" ? await lirePrincipaleJumelle(tr.slug) : null;
  const canonicalUrl = principale ? `${siteUrl}/fr/galerie/${principale}` : pageUrl;
  const downloadSegment = locale === "fr" ? "telecharger" : "download";

  // G9-6 — fil JSON-LD = fil visible (même module, mêmes libellés).
  const imageModuleCtx = getModuleContext(image.module, locale);
  const moduleUrl = moduleRubriqueUrl(siteUrl, locale, segment, image.module);
  const graph = buildImageDetailGraph({
    image,
    translation: tr,
    locale,
    cdnUrl,
    pageUrl,
    canonicalUrl,
    breadcrumb: [
      { name: locale === "fr" ? "Accueil" : "Home", url: `${siteUrl}/${locale}` },
      {
        name: locale === "fr" ? "Banque d'images" : "Image bank",
        url: `${siteUrl}/${locale}/${segment}`,
      },
      ...(imageModuleCtx
        ? [
            {
              name: imageModuleCtx.label,
              url: moduleUrl,
            },
          ]
        : []),
      { name: titreAffiche(tr.title, image), url: canonicalUrl },
    ],
  });

  // URL principale = EXACTEMENT le `contentUrl` du JSON-LD (image-seo.service) :
  // construit depuis `filePath`, jamais depuis le slug de traduction ni le CDN.
  // Une seule URL pour le <img> et pour les données structurées — Google Images
  // peut alors recouper ce qu'on déclare avec ce qu'on sert.
  // D3 — l'URL porte l'empreinte de contenu (`?v=…`) : cache d'un an immuable
  // possible, et nouvelle adresse dès que l'image change. Même valeur que le
  // JSON-LD (`image-seo.service`) et le sitemap images.
  const imageVersion = imageVersionFor(image);
  const contentUrl = withImageVersion(absoluteUrl(siteUrl, image.filePath), imageVersion);
  // Piste AVIF servie en amont du WebP quand le pipeline l'a produite.
  const avifPath = image.avifPath
    ? withImageVersion(absoluteUrl(siteUrl, image.avifPath), imageVersion)
    : null;

  // G0 (suite) — `<img>` natif (src = contentUrl déclaré, cf. plus bas) MAIS
  // attributs responsive produits par `getImageProps`, sans le composant :
  //   - sans `srcSet`/`sizes`, le `<source type="image/avif">` imposait l'AVIF
  //     PLEINE TAILLE au mobile (227 Ko mesurés) alors que le variant adapté
  //     pèse ~40 Ko ;
  //   - `getImageProps` renvoie les mêmes URLs `/_next/image` que celui-ci
  //     optimiserait, donc on garde la main sur le `src` (URL unique déclarée
  //     en JSON-LD) sans réintroduire le composant `<Image>`.
  // La source passée au loader doit rester un chemin local (même origine) :
  // `contentUrl` absolu serait refusé par `images.remotePatterns`.
  const heroWidth = image.width ?? 1280;
  const heroHeight = image.height ?? 720;
  // Gabarit 2027 : cadre de même taille pour toutes les images, donc largeur affichée selon le format.
  const gabarit2027 = await pageNouvelle("galerie-fiche", locale);
  const heroSizes = gabarit2027
    ? taillesImageFiche(heroWidth, heroHeight)
    : "(max-width: 640px) 100vw, (max-width: 1024px) 80vw, 1120px";
  const heroOptimisationSrc = withImageVersion(
    /^https?:\/\//.test(image.filePath)
      ? image.filePath
      : image.filePath.startsWith("/")
        ? image.filePath
        : `/${image.filePath}`,
    imageVersion,
  );
  const {
    props: { srcSet: heroSrcSet, sizes: heroSrcSizes },
  } = getImageProps({
    src: heroOptimisationSrc,
    alt: tr.alt ?? tr.title ?? "",
    width: heroWidth,
    height: heroHeight,
    sizes: heroSizes,
  });

  // `getImageProps` ne rend aucun composant : il n'émet donc pas le
  // `<link rel="preload" as="image">` qu'un `<Image priority>` poserait. On le
  // déclare explicitement, aligné sur le `srcSet` réellement servi, pour que
  // le LCP démarre avant le parse complet du HTML.
  ReactDOM.preload(avifPath ?? contentUrl, {
    as: "image",
    fetchPriority: "high",
    imageSrcSet: heroSrcSet,
    imageSizes: heroSrcSizes,
    ...(avifPath ? { type: "image/avif" } : {}),
  });

  // Download URLs
  const dlBase = `/${locale}/${segment}/${tr.slug}/${downloadSegment}`;
  const dlWebp = `${dlBase}`;
  const dlJpeg = `${dlBase}?format=jpeg`;

  // Sidebar metadata
  const orientation =
    !image.width || !image.height
      ? "—"
      : image.width > image.height
        ? locale === "fr"
          ? "Paysage"
          : "Landscape"
        : image.width < image.height
          ? "Portrait"
          : locale === "fr"
            ? "Carré"
            : "Square";

  const ratioStr = image.width && image.height ? calcRatio(image.width, image.height) : "—";

  const isFr = locale === "fr";
  // Origine dite seulement quand elle est prouvée ; sinon rien (jamais « photo réelle »).
  const faiteParIa = imageEstFaiteParIa(tr.slug) || imageEstFaiteParIa(image.slug);
  // G2 (D1) — même titre nettoyé pour `<h1>` et pour `<title>`.
  const pageTitle = titreAffiche(tr.title, image);

  // Dates lisibles (E-E-A-T fraîcheur) — formatées côté serveur (Server Component,
  // pas de risque d'hydration mismatch).
  const dateFmt: Intl.DateTimeFormatOptions = { year: "numeric", month: "long", day: "numeric" };
  const dateLocale = isFr ? "fr-FR" : "en-US";
  const publishedLabel = image.publishedAt
    ? image.publishedAt.toLocaleDateString(dateLocale, dateFmt)
    : null;
  const updatedLabel = image.updatedAt
    ? image.updatedAt.toLocaleDateString(dateLocale, dateFmt)
    : null;

  // Images liées (même module en priorité) — maillage interne + différenciation
  // anti-duplicate. Lecture best-effort : au build stub.invalid → [] (ISR runtime).
  const relatedBrutes = await imageBankService.findRelatedImages({
    imageId: image.id,
    lang: locale,
    module: image.module,
    slug: tr.slug,
    keywordsPrimary: image.keywordsPrimary,
    keywordsSecondary: image.keywordsSecondary,
    limit: 10,
  });
  // Grenoble n'est jamais montrée sur la fiche d'une autre ville.
  const ficheAffichee = {
    slug: tr.slug,
    targetCity: image.targetCity,
    geoPlacename: image.geoPlacename,
    ville: image.targetCity ?? image.geoPlacename,
  };
  // Nom et texte alternatif d'une photo du fondateur : ceux de sa propre fiche, donc distincts d'une vignette à l'autre.
  const related = sansGrenobleHorsSaFiche(relatedBrutes, ficheAffichee).map((v) => ({
    ...v,
    translations: v.translations.map((t) => avecTextesFondateur(t)),
  }));

  const moduleCtx = imageModuleCtx;
  const secondaryKeywords = Array.isArray(image.keywordsSecondary)
    ? (image.keywordsSecondary.filter((k) => typeof k === "string" && k.length > 0) as string[])
    : [];
  const creditHolder = resolveCreditHolder(image.copyrightHolder);
  const ligneCredit = resolveCreditLine(image.copyrightHolder);
  const copyrightYear = (image.publishedAt ?? image.updatedAt ?? image.createdAt).getFullYear();
  // Logo d'Axion IA : toujours réservé, usage de presse autorisé, quoi que dise la base.
  const logo = imageEstUnLogo({
    slug: tr.slug,
    slugCanonique: image.slug,
    module: image.module,
  });
  const licence = licenceAffichee({
    slug: tr.slug,
    slugCanonique: image.slug,
    module: image.module,
    licenseType: image.licenseType,
  });
  const reservee = estSousDroitsReserves({ licenseType: licence });
  // Image faite par IA : aucune licence ni « © » ; le crédit seul.
  const sansLicence = estSansLicenceAnnoncee({ licenseType: licence });
  const langueDroits = isFr ? "fr" : "en";
  // Phrase de droits, unique : page, FAQ visible et JSON-LD la reprennent. `null` = licence libre.
  const mentionDroits = logo
    ? MENTION_LOGO_DROITS_RESERVES
    : reservee
      ? mentionDroitsReserves(creditHolder, copyrightYear, langueDroits, licence)
      : null;
  const attribution = sansLicence
    ? `${isFr ? "Crédit :" : "Credit:"} ${ligneCredit} — « ${pageTitle} ». Source : ${pageUrl}`
    : (mentionDroits ??
      `${ligneCredit} — « ${pageTitle} ». © ${copyrightYear} ${creditHolder}. Licence CC BY 4.0. Source : ${pageUrl}`);
  // Crédit court sous l'image : la ligne de crédit (`creditText` du JSON-LD), puis les droits.
  const creditCourt = logo
    ? MENTION_LOGO_DROITS_RESERVES
    : sansLicence
      ? `${isFr ? "Crédit :" : "Credit:"} ${ligneCredit}`
      : `${isFr ? "Crédit :" : "Credit:"} ${ligneCredit} · ${
          mentionDroits ??
          `© ${copyrightYear} ${creditHolder} · ${isFr ? "Licence CC BY 4.0" : "CC BY 4.0 license"}`
        }`;

  // G2 (D1) — FAQ courte (licence, citation). La liste est
  // l'unique source : le visible et le nœud `FAQPage` reprennent les mêmes
  // chaînes, mot pour mot.
  const licenseLabel = reservee
    ? libelleDroitsReserves(licence, langueDroits)
    : (licence ?? "CC BY 4.0").replace(/^cc-by-4\.0$/i, "CC BY 4.0");
  // Toute image où il paraît (portraits et mises en situation) : ton de portrait de presse, questions neutres.
  // La signature et la licence, elles, ne changent que pour ses photos réservées (`fondateur` plus bas).
  const portrait = isFr && montreLeFondateur({ slug: image.slug ?? tr.slug });
  const faqItems = buildImageFaqItems({
    attribution,
    licenseLabel,
    locale,
    faqFiche: portrait ? faqFicheFondateur(tr.slug) : lireFaqFiche(tr.faq),
    droitsReserves: mentionDroits,
    objetReserve: logo ? "logo" : "image",
    sansLicence,
  }).map((item) =>
    gabarit2027
      ? {
          question: insecables(marqueEntiere(item.question)),
          // La mention à recopier (réponse sur la réutilisation) garde ses espaces d'origine.
          answer: item.answer.includes(attribution)
            ? item.answer
            : insecables(marqueEntiere(item.answer)),
        }
      : item,
  );
  const liensFiche = liensDeFiche(tr.liens, locale, ficheAffichee);
  const faqJsonLd = buildImageFaqJsonLd({ pageUrl, locale, items: faqItems });
  const pageGraph = {
    ...graph,
    "@graph": [...graph["@graph"], faqJsonLd],
  };

  // Maquette validée (G9, docs/image-bank/maquette-fiche.html) : mobile d'abord,
  // texte ≥ 16 px, zones tactiles ≥ 44 px (`min-h-11`), aucun défilement
  // horizontal, blocs contrastés, FAQ en `<details>` natifs, aucun JS client en
  // plus. Couleurs : variables du thème uniquement. Aucun texte ajouté : chaque
  // bloc affiche des données de la fiche ou un libellé déjà présent sur le site.
  const lien =
    "inline-flex min-h-11 min-w-11 items-center font-semibold underline underline-offset-4";
  const bouton =
    "focus-visible:ring-primary inline-flex min-h-11 flex-[1_1_12rem] items-center justify-center gap-2 rounded-full border px-5 py-2 text-center text-base font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2";
  const etiquette = "text-fg-soft mb-2 text-base font-semibold tracking-wide uppercase";
  const intituleBloc = "mb-4 font-serif text-2xl font-medium text-balance text-fg sm:text-3xl";

  if (gabarit2027) {
    const { CorpsFicheGalerie2027 } = await import("../_v2027/CorpsFiche");
    const fondateur = imageShowsFounder({ slug: image.slug, licenseType: image.licenseType });
    const details = [
      ...(image.width && image.height
        ? [{ nom: "Dimensions", valeur: `${image.width} × ${image.height} pixels` }]
        : []),
      { nom: "Orientation", valeur: orientation },
      { nom: "Format", valeur: image.fileFormat?.toUpperCase() ?? "WebP" },
      { nom: "Ratio", valeur: ratioStr },
      { nom: "Crédit", valeur: ligneCredit },
      ...(image.photographerName ? [{ nom: "Photographe", valeur: image.photographerName }] : []),
      ...(image.geoPlacename ? [{ nom: "Lieu", valeur: image.geoPlacename }] : []),
      ...(faiteParIa ? [{ nom: "Origine", valeur: MENTION_IMAGE_IA.fr }] : []),
    ];
    const liens = [
      ...(moduleCtx ? [{ href: moduleCtx.href, label: moduleCtx.label }] : []),
      { href: `/${locale}/journee-ia`, label: "La Journée IA" },
      { href: `/${locale}/contact`, label: "Nous contacter" },
      ...liensFiche,
    ].filter((c, i, tous) => tous.findIndex((d) => d.href === c.href) === i);
    return (
      <CorpsFicheGalerie2027
        titre={pageTitle}
        slug={tr.slug}
        slugCanonique={principale}
        alt={tr.alt ?? tr.title ?? ""}
        bref={tr.aiSummary ?? null}
        legende={tr.caption ?? null}
        description={tr.description ?? null}
        // Page du fondateur : le résumé n'y est pas affiché, il ne compte donc pas comme « déjà dit ».
        texteImage={sansRepetition(texteDeLImage(tr), [
          portrait ? null : tr.aiSummary,
          tr.description,
        ])}
        src={contentUrl}
        srcSet={heroSrcSet}
        sizes={heroSrcSizes}
        largeur={heroWidth}
        hauteur={heroHeight}
        logo={logo}
        reservee={reservee}
        credit={creditCourt}
        attribution={attribution}
        sansLicence={sansLicence}
        licence={reservee ? libelleDroitsReserves(licence, "fr") : `${licenseLabel}, avec crédit`}
        consigneDroits={consigneDroitsReserves(licence, "fr")}
        licenceHref={
          logo || reservee || sansLicence
            ? undefined
            : "https://creativecommons.org/licenses/by/4.0/"
        }
        telechargerJpeg={dlJpeg}
        telechargerWebp={dlWebp}
        details={details}
        // Mêmes mots que `keywords` du JSON-LD, le principal compris.
        sujets={
          portrait
            ? []
            : [...(image.keywordsPrimary ? [image.keywordsPrimary] : []), ...secondaryKeywords].map(
                marqueEntiere,
              )
        }
        etiquettes={
          portrait
            ? []
            : image.tags.map(
                ({ tag }) =>
                  tag.translations.find((t) => t.languageCode === locale)?.name ?? tag.slug,
              )
        }
        teinte={portrait ? null : (image.module ?? null)}
        publieLe={image.publishedAt ?? null}
        misAJourLe={image.updatedAt ?? null}
        auteur={
          fondateur
            ? { nom: "Williams Jullin", href: `/${FOUNDER.pageLocale}${FOUNDER.pagePath}` }
            : { nom: "Axion IA SAS", href: null }
        }
        rubrique={
          moduleCtx
            ? {
                nom: moduleCtx.label,
                blurb: moduleCtx.blurb,
                href: moduleCtx.href,
                cta: moduleCtx.cta,
              }
            : null
        }
        filRubrique={
          moduleCtx
            ? {
                nom: moduleCtx.label,
                href: moduleUrl.slice(siteUrl.length).replace(/^\/fr(?=\/)/, ""),
              }
            : null
        }
        faq={faqItems.map((f) => ({ q: f.question, r: f.answer }))}
        liens={liens}
        voisines={related.slice(0, 8)}
        fondateur={
          portrait
            ? { nom: FOUNDER.fullName, href: `/${FOUNDER.pageLocale}${FOUNDER.pagePath}` }
            : null
        }
        graphe={(pageGraph["@graph"] as Record<string, unknown>[])
          // Fil et FAQ : déclarés par leur propre composant. Organization et WebSite : déjà déclarés par le layout, sous les
          // mêmes `@id` et avec d'autres valeurs (nom du site, `sameAs`, adresse) : un `@id` = un seul nœud par page.
          .filter((n) => !DEJA_DECLARES.has(n["@type"] as string))
          .map((n) => {
            // Page signée par le fondateur (ses photos réservées) : même auteur dans la `WebPage`.
            if (fondateur && n["@type"] === "WebPage")
              return { ...n, author: { "@id": FOUNDER_PERSON_ID } };
            // Ni résumé ni mots-clés affichés sur ces pages : rien à déclarer non plus.
            if (n["@type"] !== "ImageObject") return n;
            if (!portrait)
              return typeof n.keywords === "string"
                ? { ...n, keywords: marqueEntiere(n.keywords) }
                : n;
            return Object.fromEntries(
              Object.entries(n).filter(([cle]) => cle !== "abstract" && cle !== "keywords"),
            );
          })}
      />
    );
  }

  return (
    // GEO-123 (audit GEO/AEO 2026-08-14) — conteneur de mise en page, pas un
    // `<main>` : le layout `[locale]` en porte deja un, et deux `<main>`
    // imbriques rendent le contenu principal non identifiable.
    <div className="bg-bg text-fg text-base leading-relaxed break-words">
      <script
        type="application/ld+json"
        // Un texte de la base contenant `</script>` ne doit pas fermer la balise.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(pageGraph).replace(/</g, "\\u003c") }}
      />

      <div className="mx-auto max-w-6xl px-4">
        {/* Breadcrumb visible — complète le BreadcrumbList JSON-LD + maillage. */}
        <nav aria-label="Breadcrumb" className="text-fg-soft">
          <ol className="flex flex-wrap items-center gap-x-2 py-3 text-base">
            <li className="flex min-h-11 items-center">
              <Link href={`/${locale}`} className="inline-flex min-h-11 items-center">
                {isFr ? "Accueil" : "Home"}
              </Link>
            </li>
            <li aria-hidden="true">/</li>
            <li className="flex min-h-11 items-center">
              <Link href={`/${locale}/${segment}`} className="inline-flex min-h-11 items-center">
                {isFr ? "Banque d'images" : "Image bank"}
              </Link>
            </li>
            {moduleCtx && (
              <>
                <li aria-hidden="true">/</li>
                <li className="flex min-h-11 items-center">
                  <Link
                    href={moduleUrl.slice(siteUrl.length)}
                    className="inline-flex min-h-11 items-center"
                  >
                    {moduleCtx.label}
                  </Link>
                </li>
              </>
            )}
            <li aria-hidden="true">/</li>
            <li className="text-fg flex min-h-11 items-center" aria-current="page">
              {pageTitle}
            </li>
          </ol>
        </nav>

        <header className="max-w-3xl pt-2 pb-6">
          <h1 className="font-serif text-3xl leading-tight font-medium text-balance sm:text-4xl lg:text-5xl">
            {pageTitle}
          </h1>
          {/* Réponse directe (AEO/GEO) : le résumé, juste sous le titre — bloc
              « En bref » contrasté de la maquette. Une seule occurrence. */}
          {tr.aiSummary && (
            <p className="image-about bg-mocha text-mocha-fg border-terracotta-on-mocha mt-4 rounded-2xl border-l-[6px] p-5 font-serif text-xl leading-snug sm:px-8 sm:py-6 sm:text-2xl">
              {tr.aiSummary}
            </p>
          )}
          {/* Byline E-E-A-T : autorité (qui ?) + fraîcheur (quand ?) visibles. */}
          <p className="text-fg-soft mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-base">
            {imageShowsFounder({ slug: image.slug, licenseType: image.licenseType }) ? (
              <Link
                href={`/${FOUNDER.pageLocale}${FOUNDER.pagePath}`}
                className="text-fg inline-flex min-h-11 items-center font-semibold"
              >
                {isFr ? "Par Williams Jullin" : "By Williams Jullin"}
              </Link>
            ) : (
              <span className="text-fg font-semibold">
                {isFr ? "Par Axion IA SAS" : "By Axion IA SAS"}
              </span>
            )}
            {publishedLabel && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  {isFr ? "Publié le " : "Published "}
                  <time dateTime={image.publishedAt?.toISOString()}>{publishedLabel}</time>
                </span>
              </>
            )}
            {updatedLabel && updatedLabel !== publishedLabel && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  {isFr ? "Mis à jour le " : "Updated "}
                  <time dateTime={image.updatedAt?.toISOString()}>{updatedLabel}</time>
                </span>
              </>
            )}
          </p>
        </header>
      </div>

      {/* Scène : le visuel (LCP) sur fond sable, pleine largeur au mobile. */}
      <div className="bg-sand-deep border-fg-muted border-y pb-4 sm:py-5 lg:py-10">
        <div className="mx-auto max-w-6xl px-4">
          <figure className="relative m-0">
            {/* Hauteur bornée à l'écran : sans elle, un visuel carré ou en hauteur
                s'étalait sur plusieurs écrans. La borne porte sur la largeur de la
                carte (ratio connu), donc la place reste réservée : aucun saut. */}
            <div
              className="bg-paper relative -mx-4 overflow-hidden sm:mx-auto sm:rounded-2xl sm:p-3 sm:shadow-lg"
              style={{ maxWidth: `calc(78svh * ${heroWidth / heroHeight} + 1.5rem)` }}
            >
              <picture>
                {avifPath && <source type="image/avif" srcSet={heroSrcSet} sizes={heroSrcSizes} />}
                <img
                  src={contentUrl}
                  srcSet={heroSrcSet}
                  sizes={heroSrcSizes}
                  alt={tr.alt ?? tr.title ?? ""}
                  width={heroWidth}
                  height={heroHeight}
                  fetchPriority="high"
                  className="h-auto w-full sm:rounded-xl"
                />
              </picture>
              {/* Badge CC BY 4.0 (jamais sur un logo ni une image à droits réservés) */}
              {!logo && !reservee && !sansLicence && (
                <span className="bg-mocha text-mocha-fg absolute right-3 bottom-3 rounded px-2 py-1 text-base font-semibold sm:right-6 sm:bottom-6">
                  CC BY 4.0
                </span>
              )}
            </div>
            <figcaption className="mt-4 flex flex-wrap justify-between gap-x-6 gap-y-2 text-base">
              {tr.caption && (
                <span className="max-w-xl font-serif text-lg italic">
                  {/* « Mise en situation » : mention gardée, en tout petit. Le texte
                      de la légende reste identique, seul son affichage change. */}
                  {/^Mise en situation\s*:\s*/.test(tr.caption) ? (
                    <>
                      <span className="text-fg-soft font-sans text-xs not-italic">
                        {tr.caption.match(/^Mise en situation\s*:\s*/)?.[0]}
                      </span>
                      {tr.caption.replace(/^Mise en situation\s*:\s*/, "")}
                    </>
                  ) : (
                    tr.caption
                  )}
                </span>
              )}
              {/* Crédit : même valeur que le JSON-LD (copyrightHolder / creditText). */}
              <span className="text-fg-soft">{creditCourt}</span>
            </figcaption>
            {/* Texte lu DANS l'image (OCR), bloc visible rendu serveur : chiffres et
                listes citables sans JavaScript. Absent si le champ est vide. */}
            {tr.embeddedText?.trim() && (
              <section className="bg-paper border-fg-muted mt-3 rounded-xl border p-4 text-base">
                <h2 className="text-lg font-semibold">
                  {isFr ? "Ce que dit l’image" : "What the image says"}
                </h2>
                <p className="mt-2 leading-relaxed whitespace-pre-line">{tr.embeddedText}</p>
              </section>
            )}
          </figure>

          {/* Boutons téléchargement.

              🔴 GEO-035 (audit GEO/AEO 2026-08-14) — `rel="nofollow"` OBLIGATOIRE.
              Ces deux ancres sont crawlables : sur ~288 pages galerie, elles
              exposent 576 URLs dont CHAQUE visite déclenche une transformation
              Sharp et deux écritures en base. Un robot qui suit les liens fait
              donc travailler l'origine pour rien, et faisait au passage remonter
              le `lastmod` du sitemap images (GEO-036, corrigé dans la route).

              `nofollow` dit aux moteurs de ne pas suivre ; la règle `Disallow`
              posée sur le segment `telecharger` dans `robots.ts` le double côté crawl, et le
              `X-Robots-Tag: noindex, nofollow` de la route ferme le troisième
              chemin. Les trois sont volontaires : un seul suffirait à un robot
              respectueux, les trois couvrent les autres. */}
          <div className="mt-4 flex flex-wrap gap-3">
            {/* Photo réservée : aucun téléchargement proposé, comme sur la fiche 2027. Un logo garde les siens. */}
            {!(reservee && !logo) && (
              <>
                <a
                  href={dlJpeg}
                  download
                  rel="nofollow"
                  className={`${bouton} bg-mocha text-mocha-fg border-mocha-fg hover:bg-mocha-soft`}
                >
                  <DownloadIcon className="h-4 w-4" />
                  {isFr ? "Télécharger JPG" : "Download JPG"}
                </a>
                <a
                  href={dlWebp}
                  download
                  rel="nofollow"
                  className={`${bouton} bg-paper text-fg border-fg-muted hover:bg-sand`}
                >
                  <DownloadIcon className="h-4 w-4" />
                  {isFr ? "Télécharger WebP" : "Download WebP"}
                </a>
              </>
            )}
            {!logo && (
              <a
                href="#licence"
                className={`${bouton} bg-paper text-fg border-fg-muted hover:bg-sand`}
              >
                {reservee
                  ? isFr
                    ? "Droits et crédit"
                    : "Rights and credit"
                  : sansLicence
                    ? isFr
                      ? "Crédit"
                      : "Credit"
                    : isFr
                      ? "Licence et citation"
                      : "License and credit"}
              </a>
            )}
          </div>
        </div>
      </div>

      <article>
        {/* Description + contexte métier : une colonne au mobile, deux au bureau. */}
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-8 px-4 py-10 lg:grid-cols-[2fr_1fr] lg:gap-14">
          <div className="min-w-0">
            {tr.description && (
              <>
                <h2 className={intituleBloc}>{isFr ? "Description" : "Description"}</h2>
                <p className="image-description max-w-prose text-lg leading-relaxed">
                  {tr.description}
                </p>
              </>
            )}
          </div>
          {/* Contexte métier + lien interne vers la page service correspondante. */}
          {moduleCtx && (
            <aside
              aria-labelledby="lien"
              className="bg-primary-soft border-primary self-start rounded-2xl border p-5"
            >
              <h2 id="lien" className="mb-2 font-serif text-xl font-medium">
                {isFr ? "En lien avec ce visuel" : "Related to this visual"}
              </h2>
              <p className="mb-3">{moduleCtx.blurb}</p>
              <Link href={moduleCtx.href} className={`${lien} text-primary`}>
                {moduleCtx.cta} <span aria-hidden="true">→</span>
              </Link>
            </aside>
          )}
        </div>

        {/* D1 (G2) — FAQ courte : licence, citation. Le texte affiché est la source
            exacte du nœud `FAQPage` du JSON-LD (une seule FAQ, `<details>` natifs). */}
        <section aria-labelledby="faq" className="bg-sand border-sand-deep border-y py-10">
          <div className="mx-auto max-w-3xl px-4">
            <h2 id="faq" className={intituleBloc}>
              {isFr ? "Questions fréquentes" : "Frequently asked questions"}
            </h2>
            {faqItems.map((item, i) => (
              <details
                key={item.question}
                open={i === 0}
                className="bg-paper border-fg-muted mb-3 rounded-xl border shadow-sm"
              >
                <summary className="flex min-h-14 cursor-pointer items-center justify-between gap-4 rounded-xl px-5 py-3">
                  <h3 className="text-base leading-snug font-bold">{item.question}</h3>
                  <span aria-hidden="true" className="text-terracotta flex-none text-2xl">
                    +
                  </span>
                </summary>
                <p className="text-fg-soft px-5 pb-5">{item.answer}</p>
              </details>
            ))}
          </div>
        </section>

        {/* Pour aller plus loin : libellés déjà présents sur le site. */}
        <section aria-labelledby="loin" className="mx-auto max-w-6xl px-4 py-10">
          <h2 id="loin" className={intituleBloc}>
            {isFr ? "Pour aller plus loin" : "Go further"}
          </h2>
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {[
              ...(moduleCtx ? [{ href: moduleCtx.href, label: moduleCtx.label }] : []),
              { href: `/${locale}/journee-ia`, label: isFr ? "La Journée IA" : "AI Day" },
              { href: `/${locale}/contact`, label: isFr ? "Nous contacter" : "Contact us" },
              ...liensFiche,
            ]
              .filter((c, i, tous) => tous.findIndex((d) => d.href === c.href) === i)
              .map((c) => (
                <li key={c.href}>
                  <Link
                    href={c.href}
                    className="bg-paper border-sand-deep border-t-mocha hover:border-terracotta flex h-full min-h-11 flex-col rounded-xl border border-t-4 p-5 shadow-sm"
                  >
                    <strong className="font-serif text-xl font-medium">{c.label}</strong>
                    <span aria-hidden="true" className="text-primary mt-auto pt-4 font-bold">
                      {isFr ? "Ouvrir" : "Open"} →
                    </span>
                  </Link>
                </li>
              ))}
          </ul>
        </section>

        {/* Bandeau contact : /contact et /journee-ia, jamais /appel dans ce bloc. */}
        <section aria-labelledby="contact" className="bg-mocha text-mocha-fg py-12">
          <div className="mx-auto max-w-6xl px-4">
            <h2 id="contact" className="mb-6 font-serif text-2xl font-medium sm:text-3xl">
              {isFr ? "Nous contacter" : "Contact us"}
            </h2>
            <div className="flex flex-wrap gap-3">
              <Link
                href={`/${locale}/contact`}
                className={`${bouton} bg-mocha-fg text-mocha border-mocha-fg sm:flex-[0_1_16rem]`}
              >
                {isFr ? "Nous écrire" : "Write to us"}
              </Link>
              <Link
                href={`/${locale}/journee-ia`}
                className={`${bouton} text-mocha-fg border-mocha-fg sm:flex-[0_1_16rem]`}
              >
                {isFr ? "La Journée IA" : "AI Day"}
              </Link>
            </div>
          </div>
        </section>

        {/* Licence, détails, sujets, attribution. */}
        <section id="licence" aria-labelledby="lic" className="mx-auto max-w-6xl px-4 py-10">
          <h2 id="lic" className={intituleBloc}>
            {logo
              ? isFr
                ? "Droits et téléchargement"
                : "Rights and download"
              : sansLicence
                ? isFr
                  ? "Crédit et téléchargement"
                  : "Credit and download"
                : isFr
                  ? "Licence et téléchargement"
                  : "License and download"}
          </h2>
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-[2fr_1fr] lg:gap-14">
            {/* Attribution CC BY 4.0 — utilité réelle pour la réutilisation. */}
            <div className="bg-paper border-fg-muted min-w-0 rounded-2xl border p-5">
              {logo ? (
                <p>{mentionDroits}</p>
              ) : reservee ? (
                <>
                  <p className="mb-3">{consigneDroitsReserves(licence, langueDroits)}</p>
                  <code className="bg-sand border-fg-muted block rounded-lg border border-dashed p-3 font-mono text-base leading-relaxed [overflow-wrap:anywhere] select-all">
                    {attribution}
                  </code>
                </>
              ) : (
                <>
                  <p className="mb-3">
                    {sansLicence
                      ? isFr
                        ? "Pour citer cette image :"
                        : "To credit this image:"
                      : isFr
                        ? "Réutilisez cette image librement en créditant :"
                        : "Reuse this image freely with credit:"}
                  </p>
                  <code className="bg-sand border-fg-muted block rounded-lg border border-dashed p-3 font-mono text-base leading-relaxed [overflow-wrap:anywhere] select-all">
                    {attribution}
                  </code>
                </>
              )}
            </div>
            <div className="min-w-0">
              <h3 className={etiquette}>{isFr ? "Détails" : "Details"}</h3>
              <dl>
                {image.width && image.height && (
                  <DetailRow label="Dimensions" value={`${image.width} × ${image.height} px`} />
                )}
                <DetailRow label="Orientation" value={orientation} />
                <DetailRow label="Format" value={image.fileFormat?.toUpperCase() ?? "WebP"} />
                <DetailRow label="Ratio" value={ratioStr} />
                {faiteParIa && (
                  <DetailRow
                    label={isFr ? "Origine" : "Origin"}
                    value={isFr ? MENTION_IMAGE_IA.fr : MENTION_IMAGE_IA.en}
                  />
                )}
                {reservee && !logo && (
                  <DetailRow label={isFr ? "Licence" : "License"} value={licenseLabel} />
                )}
                {sansLicence && (
                  <DetailRow label={isFr ? "Crédit" : "Credit"} value={ligneCredit} />
                )}
                {!logo && !reservee && !sansLicence && (
                  <DetailRow
                    label={isFr ? "Licence" : "License"}
                    value={
                      <a
                        href="https://creativecommons.org/licenses/by/4.0/"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-primary inline-flex min-h-11 items-center underline underline-offset-4"
                      >
                        {licenseLabel}
                      </a>
                    }
                  />
                )}
                {image.copyrightHolder && !sansLicence && (
                  <DetailRow label="© Copyright" value={creditHolder} />
                )}
                {image.photographerName && (
                  <DetailRow
                    label={isFr ? "Photographe" : "Photographer"}
                    value={image.photographerName}
                  />
                )}
                {image.geoPlacename && (
                  <DetailRow label={isFr ? "Lieu" : "Location"} value={image.geoPlacename} />
                )}
                {image.module && (
                  <DetailRow
                    label="Module"
                    value={image.subModule ? `${image.module} · ${image.subModule}` : image.module}
                  />
                )}
              </dl>

              {/* Sujets (keywords secondaires enrichis) — densité sémantique. */}
              {secondaryKeywords.length > 0 && (
                <>
                  <h3 className={`${etiquette} mt-6`}>{isFr ? "Sujets" : "Topics"}</h3>
                  <ul className="flex flex-wrap gap-2">
                    {secondaryKeywords.map((k) => (
                      <li
                        key={k}
                        className="bg-sand border-sand-deep rounded-full border px-3 py-1 text-base"
                      >
                        {k}
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {image.tags.length > 0 && (
                <>
                  <h3 className={`${etiquette} mt-6`}>Tags</h3>
                  <ul className="flex flex-wrap gap-2">
                    {image.tags.map(({ tag }) => (
                      <li
                        key={tag.id}
                        className="bg-sand border-sand-deep rounded-full border px-3 py-1 text-base"
                      >
                        {tag.translations.find((t) => t.languageCode === locale)?.name ?? tag.slug}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          </div>
        </section>
      </article>

      {/* Images similaires — maillage interne + différenciation anti-duplicate. */}
      {related.length > 0 && (
        <section aria-labelledby="sim" className="bg-sand border-sand-deep border-y py-10">
          <div className="mx-auto max-w-6xl px-4">
            <h2 id="sim" className={intituleBloc}>
              {isFr ? "Images similaires" : "Related images"}
            </h2>
            <GalleryGrid
              images={related}
              locale={locale}
              cdnUrl={cdnUrl}
              firstImagePriority={false}
            />
            <Link href={`/${locale}/${segment}`} className={`${lien} mt-4`}>
              {isFr ? "Voir toute la banque d'images" : "Browse the full image bank"}{" "}
              <span aria-hidden="true">→</span>
            </Link>
          </div>
        </section>
      )}
    </div>
  );
}

/**
 * URL « rubrique » du fil d'Ariane : la galerie filtrée `?module=` (réponse 200).
 * Les anciennes pages /audits, /implementations, /interventions-formations sont
 * des redirections 308 : on pointe directement vers l'URL finale. Fil JSON-LD et
 * fil visible utilisent ce même helper.
 */
function moduleRubriqueUrl(
  siteUrl: string,
  locale: "fr" | "en",
  segment: string,
  module: string | null,
): string {
  return `${siteUrl}/${locale}/${segment}?module=${module}`;
}

/**
 * Contexte métier d'une image selon son `module` → bloc informatif + lien interne
 * vers la page service correspondante. Renvoie `null` pour les modules sans page
 * service dédiée (logo, graphique, proposition…) afin d'éviter tout bloc générique
 * « doorway ». Le texte décrit ce que le visuel illustre — pas du remplissage SEO.
 */
function getModuleContext(
  module: string | null,
  locale: "fr" | "en",
): { label: string; blurb: string; href: string; cta: string } | null {
  if (!module) return null;
  // FR : textes en mots de dirigeant, contrôlés avec ceux du hub (`../hub-contenu`).
  if (locale === "fr") return CONTEXTE_MODULE_FR[module as Module] ?? null;
  const map: Record<string, { href: string; label: string; blurb: string; cta: string }> = {
    audits: {
      href: `/${locale}/audit`,
      label: "AI Audits",
      blurb:
        "This visual illustrates Axion-IA.com's AI audit approach: mapping your processes, spotting automatable tasks and quantifying ROI before any deployment.",
      cta: "Explore AI audit",
    },
    implementations: {
      href: `/${locale}/implementation`,
      label: "AI Implementations",
      blurb:
        "This visual illustrates an operational AI implementation: concrete automations grafted onto your tools, measured in hours and euros saved.",
      cta: "See implementations",
    },
    interventions: {
      href: `/${locale}/interventions`,
      label: "Interventions & training",
      blurb:
        "This visual illustrates Axion-IA.com's AI interventions and training: upskilling your teams on Claude and operational AI, on-site or remote.",
      cta: "See interventions",
    },
    "un-a-un": {
      href: `/${locale}/interventions/individuel`,
      label: "One-to-one coaching",
      blurb:
        "This visual illustrates one-to-one coaching: an Axion-IA.com expert by your side to embed AI into your work, at your pace.",
      cta: "One-to-one coaching",
    },
  };
  return map[module] ?? null;
}

// ── Helpers ────────────────────────────────────────────────────────────────────

/** Type MIME déclaré pour `og:image` : le format de la fiche, à défaut l'extension du fichier. */
function typeMimeImage(format: string | null | undefined, filePath: string): string {
  const brut = (format || filePath.split("?")[0]?.split(".").pop() || "webp").toLowerCase();
  const ext = brut === "jpg" ? "jpeg" : brut;
  return `image/${ext}`;
}

function calcRatio(w: number, h: number): string {
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const d = gcd(w, h);
  const rw = w / d;
  const rh = h / d;
  if (rw > 20 || rh > 20) return `${(w / h).toFixed(2)}:1`;
  return `${rw}:${rh}`;
}

function DetailRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="border-sand-deep flex justify-between gap-4 border-b py-2 text-base">
      <dt className="text-fg-soft">{label}</dt>
      <dd className="text-fg text-right font-semibold">{value}</dd>
    </div>
  );
}

function DownloadIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  );
}
