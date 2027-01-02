import type { Metadata } from "next";
import { sansDateDeCreation } from "@/lib/identite-sans-date-creation";
import { routing, type Locale } from "@/i18n/routing";
import { env } from "@/env";
import { isEnLocaleDisabled } from "@/lib/i18n/en-to-fr-redirect";
import { buildServiceAreasServed } from "@/lib/service-coverage";
import { IDENTITE_LEGALE } from "@/lib/identite-legale-ssot";
import {
  FOUNDER,
  FOUNDER_PERSON_ID,
  founderUrl,
  BRAND,
  CONTACT_PUBLIC,
  NOM_ENTITE_JSONLD,
  NOMS_ALTERNATIFS_JSONLD,
} from "@/lib/brand";
import {
  DESCRIPTION_ENTITE_EN,
  DESCRIPTION_ENTITE_FR,
  DESCRIPTION_SITE_EN,
  DESCRIPTION_SITE_FR,
} from "@/content/journee-ia-commun";
import { buildOrganizationSameAs } from "@/lib/seo/wikidata-sameas";
import { buildSpeakableSpecification } from "@/lib/seo/speakable-universal";
import { EDITORIAL_BASELINE_ISO, dateModifiedDeChemin } from "@/lib/seo/fraicheur";
import { getPageImages, getRepresentativePageImage } from "@/lib/seo/page-images";
import { noeudImageDePartage, type ImageDePartage } from "@/lib/seo/image-de-partage";
// Titre de la page `/faq/par-thematique` : le même que celui de ses métadonnées (fichier lu seulement).
// eslint-disable-next-line no-restricted-imports -- une seule source pour ce titre ; dossier non modifiable ici.
import { THEMATIQUES } from "@/app/[locale]/faq/_v2027/contenu-2027";
import {
  creditImageUnsplash,
  estImageUnsplash,
  nomPhotographeUnsplash,
} from "@/lib/images/photos-unsplash-locales";
import {
  URL_LICENCE_UNSPLASH_SITE,
  urlContactLicenceImages,
  urlLicenceDesImages,
} from "@/lib/licence-images";
import { estFichierFaitParIa } from "@/content/galerie/images-ia";
import { estFichierPhotoDuFondateur } from "@/content/galerie/photos-fondateur";
import { buildLocalBusinessSameAsFR } from "@/lib/seo/local-citations";

// SITE_URL vit désormais dans `@/lib/site-url`, un module tier-0 sans autre
// dépendance que `@/env`. Ce fichier fait 2 249 lignes et tire tout le graphe
// SEO : y laisser la constante obligeait chaque appelant — jusqu'au formateur
// de notifications de chaque worker — à charger l'ensemble (30 s mesurés le
// 2026-08-04). Voir l'en-tête de `site-url.ts`.
//
// Importé pour l'usage interne de ce fichier, puis réexporté pour que les
// ~228 fichiers qui l'attendent depuis `@/lib/seo` continuent de fonctionner
// sans changement.
import { SITE_URL } from "@/lib/site-url";
import { OG_IMAGE_LARGEUR, OG_IMAGE_HAUTEUR } from "@/lib/og-format";
import { surchargeOgPour } from "@/server/seo/og-overrides";
import { VERSION_CARTES_PAGE } from "@/lib/images/cache";
import { PRIX_PUBLICS_AFFICHES } from "@/content/pricing";
import { buildOffresOrganisation } from "@/lib/seo/organisation-offres";
import { APERCUS_LARGES } from "@/lib/seo/apercus-larges";
export { SITE_URL };

/**
 * R7 (ordre de Williams du 08/11/2026) — un montant ne sort dans les données
 * structurées publiques que si l'interrupteur `PRIX_PUBLICS_AFFICHES` est allumé, ou si
 * l'appelant certifie que CE palier reste affiché (`prixPublic: prixAffichable(palier)`,
 * vrai pour la seule Journée IA). Les montants restent dans `pricing.ts` : rallumer
 * l'interrupteur réémet les `Offer` telles qu'avant. Garde :
 * `src/app/canaux-machine-sans-prix.spec.ts`.
 */
function montantJsonLdAutorise(prixPublic?: boolean): boolean {
  return PRIX_PUBLICS_AFFICHES || prixPublic === true;
}

// Logo officiel Axion-IA.com, RECTANGLE (décision de Will, 17/12/2026) — cible de
// `Organization.logo` pour le Knowledge Panel Google + carte éditeur (publisher).
//
// Avant (audit Knowledge Panel 2026-07-06) : `logo` pointait vers
// `${SITE_URL}/opengraph-image` = bannière OpenGraph 1200×630 marketing, NON
// conforme aux guidelines Google « logo » (attend une image carrée-ish, ratio
// ~1:1, ≥112×112, fond neutre). Résultat : logo mal rendu / ignoré dans l'encadré
// marque. Désormais un vrai logo dédié, statique et crawlable (`public/logo-axion-ia.png`).
//
// Décision de Will : le logo rond `logo-axion-ia.png` n'est PLUS le logo de marque (Google Images
// et les IA l'affichaient). Seuls les deux logos rectangles officiels servent : version CLAIRE pour
// le JSON-LD (lisible sur fond blanc). Google rogne le logo en carré : on publie la version claire
// avec marges (1254×1254, fond blanc, ratio 1:1, logo rectangle entier au centre).
export const BRAND_LOGO = {
  path: "/logo-axion-ia-rectangle-clair-marges.png",
  url: `${SITE_URL}/logo-axion-ia-rectangle-clair-marges.png`,
  width: 1254,
  height: 1254,
} as const;

/** Les deux logos rectangles officiels, par fond (clair : fonds clairs ; sombre : fonds sombres). */
export const LOGOS_RECTANGLES = {
  clair: { path: "/logo-axion-ia-rectangle-clair.png", width: 1257, height: 533 },
  sombre: { path: "/logo-axion-ia-rectangle-sombre.png", width: 1276, height: 541 },
} as const;

/**
 * `@id` du nœud Service de La Journée IA. Défini ici (et ré-exporté par
 * `seo/journee-ia-service.ts`, qui construit le nœud) pour que le catalogue
 * d'offres de l'Organization le référence sans dépendance circulaire.
 */
export const JOURNEE_IA_SERVICE_ID = `${SITE_URL}/fr/journee-ia#service`;

// ImageObject réutilisable du logo — `@id` `#logo` partagé pour que
// Organization / LocalBusiness / publisher pointent la MÊME entité image
// (déduplication du graphe, cohérence Knowledge Panel).
export function buildBrandLogoImageObject() {
  return {
    "@type": "ImageObject",
    "@id": `${SITE_URL}/#logo`,
    url: BRAND_LOGO.url,
    contentUrl: BRAND_LOGO.url,
    width: BRAND_LOGO.width,
    height: BRAND_LOGO.height,
    caption: "Axion-IA.com",
  } as const;
}

// Build timestamp ISO — signal de fraîcheur AI Overviews 2026.
//
// Sprint SEO perfection 2026-05-14 : aligné sur `process.env.BUILD_TIME` injecté
// par `next.config.ts` (même source de vérité que `app/sitemap.ts`). Avant ce
// fix, `new Date()` runtime générait un timestamp différent à chaque cold-start
// du worker → `dateModified` Google/Perplexity/Claude.ai mentait à chaque
// redémarrage du process (~1× par jour en prod, plus en dev).
//
// Maintenant : 1 seul timestamp ISO partagé entre `sitemap.xml` <lastmod> +
// `dateModified` de TOUTES les pages metadata. Cohérence parfaite des signaux
// de fraîcheur, ce que Google/LLMs reconnaissent comme « site activement
// maintenu » plutôt que « site qui ment sur sa fraîcheur ».
//
// Ordre de fallback :
//   1. `process.env.BUILD_TIME` (set par CI/CD Coolify, prod)
//   2. `new Date().toISOString()` (dev local, cold-start)
//
// Pour override par page (article blog, cas concret), passer `dateModified`
// explicitement aux factories. Pour services canoniques (audit, interventions),
// la build-date est suffisante — elle marque que le site est actif et maintenu.
export const BUILD_DATE = process.env.BUILD_TIME ?? new Date().toISOString();

/**
 * Date éditoriale FIGÉE pour les `dateModified` des pages statiques/hubs
 * (audit fraîcheur 2026-06-08). Remplace `BUILD_DATE` partout où une page
 * evergreen affichait une « dernière modification » qui glissait à CHAQUE
 * deploy sans changement de contenu (date-gaming → gaspillage de crawl-budget
 * sur un site jeune). À bumper À LA MAIN lors d'une refonte de contenu large.
 *
 * Audit SEO 2026-11-11 (I2) : plus de copie à « garder en sync » — la valeur
 * DÉRIVE de `EDITORIAL_BASELINE_ISO` (`seo/fraicheur.ts`), que `sitemap.ts` lit
 * aussi. Pour le `dateModified` d'une page statique, ne PAS utiliser cette
 * constante : `buildWebPageJsonLd` lit la date réelle de la route
 * (`dateModifiedDeChemin`), la même que son `<lastmod>`.
 * Cf. `_AUDIT/PLAN-FRESHNESS-EXHAUSTIF-2026-06-08.md`.
 */
export const SITE_EDITORIAL_DATE = EDITORIAL_BASELINE_ISO;

interface ProductSeoInput {
  locale: Locale;
  /** Localized pathname WITHOUT locale prefix, e.g. /interventions/essentielle. */
  path: string;
  title: string;
  description: string;
  /** Optional alternate path per-locale; defaults to `path`. */
  alternates?: Partial<Record<Locale, string>>;
  /**
   * Optional explicit OG image URL. If absent, falls back to dynamic
   * `/api/og?title=...` generated image. Always emitted in `openGraph.images`
   * + `twitter.images` for LinkedIn/Slack/Twitter/Facebook previews.
   */
  ogImage?: string;
  /**
   * Dimensions RÉELLES de `ogImage`, en pixels.
   *
   * 🔴 Recensement OG 2026-08-17 — sans ces champs, la fabrique déclarait
   * `1200×630` pour **toute** image, y compris celles qu'elle n'a pas
   * fabriquées. Les 133 photos de blog mesuraient 1080×607 : on annonçait donc
   * une taille que le fichier n'avait pas.
   *
   * 🔑 Une dimension inventée est pire qu'une dimension absente : LinkedIn et
   * Facebook réservent la vignette d'après ce qu'on déclare, avant même de
   * télécharger le fichier. Quand `ogImage` est fourni SANS ces deux champs,
   * on n'émet donc plus `og:image:width`/`height` du tout — le crawler mesure
   * lui-même, ce qui est lent mais exact.
   *
   * Les deux doivent être fournis ensemble ; l'un sans l'autre est ignoré.
   */
  ogImageWidth?: number;
  ogImageHeight?: number;
  /**
   * Sous-ligne de la carte `/api/og` (le « eyebrow » de la maquette).
   *
   * 🔴 Recensement OG 2026-08-17 — `/api/og` accepte ce paramètre depuis sa
   * refonte du 2026-08-13, et **aucun appelant ne l'a jamais passé**. Les
   * 1 533 cartes du site portent donc rigoureusement la même sous-ligne.
   *
   * ⚠️ Volontairement NON câblé par famille pour l'instant. Remplacer la
   * ligne de marque par une étiquette de rubrique n'est pas un gain évident :
   * on gagne une information de contexte, on perd la promesse commerciale. Ce
   * point est un arbitrage éditorial, pas une correction technique — le
   * paramètre existe pour que la surcharge en console puisse s'en servir, et
   * pour qu'un choix par famille soit possible une fois le rendu vu.
   *
   * Sans effet quand `ogImage` est fourni : la carte n'est alors pas la nôtre.
   */
  ogEyebrow?: string;
  /**
   * Optional accent for `/api/og` dynamic image (purple/orange/green). Le défaut
   * (accent omis) = terracotta, signature de marque. `primary` (bleu) RETIRÉ
   * 2026-06-20 — la marque ne doit jamais émettre de carte OG bleue.
   */
  ogAccent?: "purple" | "orange" | "green";
  /**
   * Texte alternatif de l'image d'aperçu (Open Graph ET Twitter). Sans ce
   * paramètre l'alt Open Graph reprend le titre d'aperçu et l'image Twitter
   * reste une simple URL : rien ne change pour les pages existantes.
   */
  ogImageAlt?: string;
  /**
   * VIS-05/SEO-05 — type OpenGraph. Défaut "website" (rétro-compat). Les pages
   * d'article (blog/actualites/guides/connaissances/centre-aide) passent
   * "article" pour un og:type correct (preview sociale + signal éditorial).
   */
  ogType?: "website" | "article" | "profile";
  /**
   * Page d'une personne (`ogType === "profile"`) : émis en `openGraph.firstName`, JAMAIS `lastName`.
   */
  profil?: { prenom: string };
  /**
   * Page servie en français seulement : n'ajoute jamais `en` aux `languages` des alternates,
   * même quand l'anglais est rallumé.
   */
  seulementFr?: boolean;
  /**
   * SEO news 2026 — métadonnées OpenGraph `article:*` (émises UNIQUEMENT si
   * `ogType==="article"`). Lues par Facebook/LinkedIn/crawlers news pour la
   * fraîcheur + l'attribution. `authors`/`tags` alimentent aussi les champs
   * Next `Metadata.authors`/`keywords` (redondance utile).
   */
  article?: {
    publishedTime?: string;
    modifiedTime?: string;
    authors?: string[];
    section?: string;
    tags?: string[];
  };
  /**
   * SEO news 2026 — URL absolue d'un flux RSS/Atom à exposer en autodiscovery
   * (`alternates.types["application/rss+xml"]`). Permet à Feedly/Apple News/
   * navigateurs de découvrir le flux depuis la page (hub /actualites).
   */
  rssFeed?: string;
}

/**
 * P0-7 audit E2E NAV+CTA 2026-05-15 — résout le slug localisé à partir du
 * chemin FR canonical en consultant `routing.pathnames` (next-intl). Match
 * exact + pattern matching pour les routes `[slug]` dynamiques. Si aucun
 * mapping trouvé, retourne le `path` inchangé (legacy behaviour).
 *
 * Avant ce helper, `buildProductMetadata` réutilisait le slug FR pour
 * l'alternate EN ⇒ ~40 pages annonçaient un `<link hreflang="en" href="...">`
 * pointant vers une URL EN inexistante (e.g. `/en/interventions/collectives`
 * au lieu de `/en/interventions/team-trainings`).
 */
function resolveLocalizedPath(path: string, locale: Locale): string {
  const pathnames = routing.pathnames as Record<string, string | Record<Locale, string>>;
  // 1) Match exact (cas fréquent : pages statiques non dynamiques)
  const exact = pathnames[path];
  if (exact !== undefined) {
    return typeof exact === "string" ? exact : exact[locale];
  }
  // 2) Pattern match (routes dynamiques `[slug]`, `[region]`, etc.). Compare
  //    segment par segment : un segment de la clé qui commence par `[` matche
  //    n'importe quel segment du chemin réel.
  const pathSegs = path.split("/").filter(Boolean);
  for (const [key, value] of Object.entries(pathnames)) {
    const keySegs = key.split("/").filter(Boolean);
    if (keySegs.length !== pathSegs.length) continue;
    const matches = keySegs.every((seg, i) => seg.startsWith("[") || seg === pathSegs[i]);
    if (!matches) continue;
    const template = typeof value === "string" ? value : value[locale];
    const tmplSegs = template.split("/").filter(Boolean);
    // Réinjecte les valeurs réelles aux positions des paramètres dynamiques
    return "/" + tmplSegs.map((seg, i) => (seg.startsWith("[") ? pathSegs[i] : seg)).join("/");
  }
  // 3) Fallback : path inchangé
  return path;
}

/**
 * Longueur maximale servie d'une meta description. Au-delà,
 * `truncateMetaDescription()` coupe et ajoute une ellipse — **silencieusement**.
 *
 * 🔑 Exporté pour que le garde-fou statique
 * (`src/lib/__tests__/meta-description-longueur.spec.ts`) mesure la MÊME valeur
 * que le rendu. Un seuil recopié dans le test dérive du seuil réel sans que
 * personne ne le voie ; c'est la classe de défaut que ce garde-fou existe pour
 * empêcher, il aurait été absurde de la reproduire dans le garde-fou lui-même.
 */
export const META_DESCRIPTION_MAX = 158;

/**
 * Plafond de la méta-description d'un ARTICLE DE BLOG (`/blog/<slug>`, `ogType: "article"`).
 * La porte qualité accepte 110 à 160 caractères ; le rendu doit donc servir ces textes
 * INTACTS. Les autres pages gardent `META_DESCRIPTION_MAX`.
 */
export const META_DESCRIPTION_ARTICLE_MAX = 160;

/**
 * Borne une meta description à 158 caractères (anti-troncature SERP Google).
 * Coupe au dernier mot complet sous la limite + ellipse. Perfection 2026 :
 * démontre un contrôle éditorial et évite les « … » imposés par le moteur.
 */
export function truncateMetaDescription(d: string, max = META_DESCRIPTION_MAX): string {
  if (d.length <= max) return d;
  const slice = d.slice(0, max - 1);
  const lastSpace = slice.lastIndexOf(" ");
  return `${(lastSpace > 60 ? slice.slice(0, lastSpace) : slice).trimEnd()}…`;
}

// ---------------------------------------------------------------------------
// Filet de sécurité longueur des métadonnées d'ARTICLES (P0 qualité 2026-06-25)
// ---------------------------------------------------------------------------
// L'audit a relevé des metaTitle/metaDescription chroniquement trop courts
// (metaTitle 33-50 car au lieu de 50-60 ; metaDescription 107-144 au lieu de
// 140-160). Les prompts ont été durcis côté generators ; ici on ajoute un
// garde-fou DÉTERMINISTE et PUR au rendu, qui ne s'applique QUE lorsque la
// valeur est manquante ou trop courte (zéro régression sur les valeurs déjà
// dans la fourchette). Volontairement conservateur : on n'allonge jamais
// artificiellement avec du remplissage creux — on s'appuie sur des données déjà
// présentes (title de l'article, suffixe de marque, excerpt/directAnswer).

/**
 * La marque est-elle déjà dans le titre ? Reconnaît « Axion-IA » et « Axion IA » (espace,
 * espace insécable) : vérification en ligne du 04/12/2026, point 6 (marque doublée).
 */
function porteLaMarque(t: string): boolean {
  return /Axion[-\s\u00a0\u202f]IA/i.test(t);
}

const TITLE_BRAND_SUFFIX = " · Axion-IA.com";
/** En dessous, le metaTitle est considéré absent/cassé → fallback sur le title. */
const META_TITLE_MISSING_BELOW = 30;
/** En dessous (mais ≥ MISSING), on suffixe la marque tant que ≤ 60 car. */
const META_TITLE_SUFFIX_BELOW = 45;
const META_TITLE_MAX = 60;
/** En dessous, la metaDescription est considérée trop courte → fallback. */
const META_DESCRIPTION_MIN = 80;

/**
 * Garde-fou metaTitle au rendu (articles). Pur/déterministe.
 * - metaTitle absent ou < 30 car → on prend le `title` de l'article.
 * - titre retenu < 45 car → on suffixe «  · Axion-IA.com » SI ça reste ≤ 60 car
 *   (sinon on laisse tel quel : mieux vaut un titre court qu'un titre tronqué).
 * Ne touche jamais un metaTitle déjà ≥ 45 car (cas nominal).
 */
export function ensureArticleMetaTitle(
  metaTitle: string | null | undefined,
  title: string,
): string {
  const mt = (metaTitle ?? "").trim();
  const base = mt.length >= META_TITLE_MISSING_BELOW ? mt : title.trim();
  if (base.length >= META_TITLE_SUFFIX_BELOW) return base;
  // GEO-057 — `endsWith` laissait passer « … Axion-IA.com … » et fabriquait un
  // deuxième « · Axion-IA.com ». La marque ne doit apparaître qu'UNE fois, où
  // qu'elle soit déjà.
  if (porteLaMarque(base)) return base;
  const suffixed = `${base}${TITLE_BRAND_SUFFIX}`;
  return suffixed.length <= META_TITLE_MAX ? suffixed : base;
}

/**
 * Titre d'un guide : « <titre> · Guide Axion-IA.com » seulement si le total reste ≤ 60
 * caractères ; sinon le titre seul (`buildProductMetadata` applique ensuite la règle des
 * articles : marque ajoutée par le gabarit, ou titre seul si elle ferait déborder).
 */
export function titreGuideAvecLibelle(titre: string): string {
  const avecLibelle = `${titre} · Guide Axion-IA.com`;
  return avecLibelle.length <= META_TITLE_MAX ? avecLibelle : titre;
}

/**
 * Garde-fou metaDescription au rendu (articles). Pur/déterministe.
 * - metaDescription absente ou < 80 car → fallback sur le 1er candidat non vide
 *   ≥ 80 car parmi (excerpt, directAnswer), tronqué proprement par
 *   `truncateMetaDescription`. Si aucun candidat n'atteint 80 car, on renvoie le
 *   plus long disponible (jamais pire que l'existant).
 * Ne touche jamais une metaDescription déjà ≥ 80 car (cas nominal).
 */
export function ensureArticleMetaDescription(
  metaDescription: string | null | undefined,
  fallbacks: { excerpt?: string | null; directAnswer?: string | null },
): string {
  const md = (metaDescription ?? "").trim();
  if (md.length >= META_DESCRIPTION_MIN) return md;
  const candidates = [md, (fallbacks.excerpt ?? "").trim(), (fallbacks.directAnswer ?? "").trim()];
  const acceptable = candidates.find((c) => c.length >= META_DESCRIPTION_MIN);
  const best = acceptable ?? candidates.reduce((a, b) => (b.length > a.length ? b : a), "");
  return best ? truncateMetaDescription(best, META_DESCRIPTION_ARTICLE_MAX) : md;
}

/**
 * 🔴 POURQUOI CETTE FONCTION EST DEVENUE ASYNCHRONE — recensement OG 2026-08-17.
 *
 * Elle consulte désormais la table des surcharges d'aperçu (`og_overrides`),
 * qui est ce que Will DÉCIDE depuis la console, par-dessus ce que le code
 * calcule. C'est le seul point du site par lequel passent 146 des 150 pages :
 * y brancher la surcharge les rend toutes modifiables d'un coup, sans toucher
 * une ligne dans chacune.
 *
 * 🔑 LE COÛT N'EST PAS UNE REQUÊTE PAR PAGE. Le chargeur garde la table entière
 * en mémoire du process (elle se compte en dizaines de lignes) ; le coût
 * marginal d'une page est une recherche dans une Map.
 *
 * ⚠️ LA SURCHARGE NE TOUCHE QUE L'APERÇU SOCIAL. Ni le `<title>` de la page, ni
 * sa meta description, ni sa canonique ne bougent : retoucher une vignette et
 * modifier son référencement sont deux décisions différentes, et les confondre
 * ferait changer le SEO en croyant changer une image.
 *
 * Sous le build `stub.invalid`, le chargeur rend une table vide : les pages
 * pré-rendues sont donc EXACTEMENT celles d'avant. C'est l'enregistrement
 * d'une surcharge qui régénère la page, pas le build.
 */
export async function buildProductMetadata({
  locale,
  path,
  title,
  description,
  alternates,
  ogImage,
  ogImageWidth,
  ogImageHeight,
  ogEyebrow,
  ogAccent,
  ogImageAlt,
  ogType = "website",
  profil,
  seulementFr,
  article,
  rssFeed,
}: ProductSeoInput): Promise<Metadata> {
  const fr = alternates?.fr ?? resolveLocalizedPath(path, "fr");
  const en = alternates?.en ?? resolveLocalizedPath(path, "en");

  // La décision humaine, s'il y en a une, passe AVANT le calcul.
  //
  // On interroge sur le chemin complet servi (préfixe de locale inclus), parce
  // que c'est ce que Will voit dans l'explorateur d'URLs et ce qu'il copie pour
  // poser une surcharge. `normalizePath` plus bas ne s'applique qu'aux
  // canoniques : ici on compare des chemins tels quels.
  const surcharge = await surchargeOgPour(`/${locale}${path === "/" ? "" : path}`);
  const ogImageEffectif = surcharge?.ogImage ?? ogImage;
  const ogLargeurEffective = surcharge?.ogImage
    ? (surcharge.ogImageWidth ?? undefined)
    : ogImageWidth;
  const ogHauteurEffective = surcharge?.ogImage
    ? (surcharge.ogImageHeight ?? undefined)
    : ogImageHeight;
  const ogEyebrowEffectif = surcharge?.ogEyebrow ?? ogEyebrow;
  // Titre et description de l'APERÇU uniquement — le `<title>` et la meta
  // description de la page restent ceux calculés par l'appelant.
  const ogTitreEffectif = surcharge?.ogTitle?.trim() || title;

  // Default OG image : dynamic `/api/og` with title + optional accent.
  // For pages that need a custom static OG (homepage), pass `ogImage`.
  const resolvedOgImage =
    ogImageEffectif ??
    urlOgParDefaut({
      title: ogTitreEffectif,
      accent: ogAccent,
      eyebrow: ogEyebrowEffectif,
      path,
    });
  // Dimensions déclarées aux réseaux sociaux (`og:image:width` / `height`).
  //
  // 🔴 Recensement OG 2026-08-17 — ces deux nombres étaient écrits en dur à
  // `1200` / `630` pour toutes les images, mesurées ou non. C'était faux sur
  // les 1 667 URLs indexables : nos cartes rendent 1200×675, les photos de
  // blog mesuraient 1080×607. Trois cas, et un seul est honnête par défaut :
  //
  //   1. aucune `ogImage` → c'est NOTRE carte `/api/og`, dont la taille est la
  //      constante partagée avec le renderer. On peut la déclarer.
  //   2. `ogImage` + dimensions fournies → l'appelant a mesuré, on le suit.
  //   3. `ogImage` sans dimensions → on ne sait pas. On n'émet RIEN plutôt
  //      qu'un nombre inventé.
  //
  // La même règle s'applique à une image posée par surcharge : si Will n'a pas
  // renseigné ses dimensions, on n'en déclare aucune plutôt que de reprendre
  // celles de notre carte, qui ne décriraient pas SON fichier.
  const dimensionsDeclarees: { width: number; height: number } | Record<string, never> =
    ogImageEffectif
      ? ogLargeurEffective !== undefined && ogHauteurEffective !== undefined
        ? { width: ogLargeurEffective, height: ogHauteurEffective }
        : {}
      : { width: OG_IMAGE_LARGEUR, height: OG_IMAGE_HAUTEUR };
  // EN locale désactivé (2026-05-16) → omettre hreflang="en" pour ne pas
  // signaler à Google une alternate EN qui répond 301. Quand EN sera
  // réactivé (EN_LOCALE_ENABLED=true), hreflang="en" revient automatique.
  const enDisabled = isEnLocaleDisabled();
  // title-double-suffix fix (2026-06-14) : le root layout déclare
  // `title.template = "%s · Axion-IA.com"`. Next.js l'applique à toute `title` string
  // renvoyée ici. Si le titre source porte DÉJÀ la marque, le template la
  // ré-ajoute → « … · Axion-IA.com · Axion-IA.com ». On renvoie alors `{ absolute }`
  // (bypass template) ; sinon la string brute (le template appose le suffixe).
  //
  // GEO-057 (audit GEO/AEO 2026-08-15) — le test était `endsWith(" · Axion-IA.com")`
  // et ne couvrait donc QUE le suffixe exact. Un titre qui porte la marque
  // AILLEURS qu'en toute fin la reprenait une seconde fois via le template.
  // Trois familles vivantes le prouvaient en SERP :
  //   · `/faq/[slug]`      « … · FAQ Axion-IA.com »            → « … · FAQ Axion-IA.com · Axion-IA.com »
  //   · `/stack-ia/[tool]` « … · cabinet Axion-IA.com »        → « … · cabinet Axion-IA.com · Axion-IA.com »
  //   · `/blog/page/N`     « … · Axion-IA.com · page 2 »       → « … · page 2 · Axion-IA.com »
  // On généralise donc le bypass à « la marque est DÉJÀ quelque part dans le
  // titre ». C'est un SUR-ENSEMBLE strict de l'ancien test : tout titre finissant
  // par ` · Axion-IA.com` contient « Axion-IA.com », donc le comportement existant est
  // conservé au bit près. Aucun titre ne perd sa marque : on cesse seulement de
  // l'écrire deux fois.
  // P0 qualité 2026-06-25 — filet de sécurité longueur titre pour les ARTICLES
  // uniquement (ogType="article"). Si le titre fourni est court (< 45 car), on le
  // suffixe «  · Axion-IA.com » sans dépasser 60 car. Déterministe, ne touche que les
  // titres courts ; les pages services (ogType="website") restent inchangées.
  const effectiveTitle = ogType === "article" ? ensureArticleMetaTitle(title, title) : title;
  // Titre affiché des ARTICLES : si le suffixe du gabarit le ferait dépasser
  // 60 caractères, on rend le titre seul (sans la marque).
  const suffixeDeborde =
    ogType === "article" && effectiveTitle.length + TITLE_BRAND_SUFFIX.length > META_TITLE_MAX;
  const resolvedTitle: NonNullable<Metadata["title"]> =
    porteLaMarque(effectiveTitle) || suffixeDeborde ? { absolute: effectiveTitle } : effectiveTitle;
  // Sprint Web Vitals fix 2026-05-17 — normalize canonical (strip trailing
  // slash sauf root pour éviter Lighthouse `canonical` audit fail).
  // Next.js 16 defaults trailingSlash=false : `/fr/` doit pointer canonical
  // `/fr` (sans slash) pour matcher la canonical URL servie. Sinon Lighthouse
  // détecte un mismatch entre URL testée (sans slash) et canonical (avec).
  const normalizePath = (p: string): string => (p === "/" ? "" : p.replace(/\/+$/, ""));
  const frNorm = normalizePath(fr);
  const enNorm = normalizePath(en);
  const pathNorm = normalizePath(path);
  // Perfection 2026 — description bornée 158 car (SERP/OG/Twitter cohérents).
  // Articles de blog seulement : plafond 160 (méta acceptée par la porte, servie intacte).
  const plafondDescription =
    ogType === "article" && /^\/blog\/[^/]+$/.test(path)
      ? META_DESCRIPTION_ARTICLE_MAX
      : META_DESCRIPTION_MAX;
  const metaDescription = truncateMetaDescription(description, plafondDescription);
  // Description de l'APERÇU. Bornée elle aussi : une surcharge trop longue
  // serait tronquée par les réseaux, autant le faire proprement chez nous.
  const ogDescriptionEffective = surcharge?.ogDescription?.trim()
    ? truncateMetaDescription(surcharge.ogDescription.trim(), plafondDescription)
    : metaDescription;
  const languages: Record<string, string> = {
    fr: `/fr${frNorm}`,
    "x-default": `/fr${frNorm}`,
  };
  if (!enDisabled && !seulementFr) {
    languages.en = `/en${enNorm}`;
  }
  // SEO news 2026 — auteurs/keywords Next Metadata (redondance signal) + flux RSS
  // autodiscovery. `article:*` OG émis uniquement pour ogType="article".
  const articleAuthors = (article?.authors ?? []).filter(Boolean);
  const articleTags = (article?.tags ?? []).filter(Boolean);
  const ogArticleFields =
    ogType === "article" && article
      ? {
          ...(article.publishedTime ? { publishedTime: article.publishedTime } : {}),
          ...(article.modifiedTime ? { modifiedTime: article.modifiedTime } : {}),
          ...(articleAuthors.length > 0 ? { authors: articleAuthors } : {}),
          ...(article.section ? { section: article.section } : {}),
          ...(articleTags.length > 0 ? { tags: articleTags } : {}),
        }
      : {};
  const ogProfilFields = ogType === "profile" && profil ? { firstName: profil.prenom } : {};
  return {
    title: resolvedTitle,
    description: metaDescription,
    // `<meta name="author">` porte le NOM (jamais une URL) ; l'URL de la page d'auteur
    // va dans `url`. L'URL seule ne sert qu'à `article:author` (Open Graph, ci-dessus).
    ...(articleAuthors.length > 0
      ? {
          authors: articleAuthors.map((auteur) =>
            /^https?:\/\//.test(auteur)
              ? { name: FOUNDER.fullName, url: auteur }
              : { name: auteur },
          ),
        }
      : {}),
    ...(articleTags.length > 0 ? { keywords: articleTags } : {}),
    alternates: {
      canonical: `/${locale}${pathNorm}`,
      languages,
      ...(rssFeed ? { types: { "application/rss+xml": rssFeed } } : {}),
    },
    // 🔑 `title` et `description` ci-dessus sont ceux de la PAGE. Ceux
    // ci-dessous sont ceux de l'APERÇU, et eux seuls peuvent être surchargés.
    // Les confondre reviendrait à modifier le référencement d'une page en
    // croyant retoucher sa vignette.
    openGraph: {
      type: ogType,
      locale: locale === "fr" ? "fr_FR" : "en_US",
      url: `${SITE_URL}/${locale}${pathNorm}`,
      title: ogTitreEffectif,
      description: ogDescriptionEffective,
      siteName: "Axion-IA.com",
      images: [
        {
          url: resolvedOgImage,
          ...dimensionsDeclarees,
          alt: ogImageAlt ?? ogTitreEffectif,
        },
      ],
      ...ogArticleFields,
      ...ogProfilFields,
    },
    twitter: {
      card: "summary_large_image",
      title: ogTitreEffectif,
      description: ogDescriptionEffective,
      images: ogImageAlt ? [{ url: resolvedOgImage, alt: ogImageAlt }] : [resolvedOgImage],
    },
    // Refonte AEO 2026-06-22 — directives fines : snippets illimités (réponses
    // directes citées par Google/AI Overviews) + vignettes large (Discover/Images)
    // + previews vidéo. Sans ça Google peut tronquer le snippet et limiter l'image.
    robots: {
      index: true,
      follow: true,
      ...APERCUS_LARGES,
      googleBot: {
        index: true,
        follow: true,
        "max-snippet": -1,
        "max-image-preview": "large",
        "max-video-preview": -1,
      },
    },
  };
}

/**
 * URL de la carte d'aperçu par défaut d'une page : `/api/og/carte/page/<chemin sans locale>`.
 * Déterministe, sans signature ni clé : le rôle et le titre sont résolus côté serveur par la route
 * (`src/lib/seo/carte-par-chemin.ts`), jamais lus dans l'URL. Chemin inconnu : carte neutre.
 */
export function urlCarteParDefaut(path: string): string {
  const chemin = (path.split("?")[0] ?? "").split("#")[0] ?? "";
  const propre = chemin.replace(/\/+$/, "");
  return `${SITE_URL}/api/og/carte/page${propre.startsWith("/") ? propre : ""}?v=${VERSION_CARTES_PAGE}`;
}

/**
 * URL de la carte d'aperçu d'une page. Avec `path` (chemin sans locale) : carte du système
 * d'images (`/api/og/carte/page/…`). Sans `path` : ancienne URL `/api/og`, dont la route ignore
 * désormais tout paramètre et sert la carte « marque » neutre ; à éviter, toujours passer `path`. Source unique du calcul :
 * `buildProductMetadata` l'appelle, et les pages qui déclarent leur `primaryImageOfPage` en
 * JSON-LD s'en servent pour pointer vers la même image que l'aperçu social.
 */
export function urlOgParDefaut({
  title,
  eyebrow,
  accent,
  path,
}: {
  title: string;
  eyebrow?: string | undefined;
  accent?: string | undefined;
  /** Chemin sans préfixe de locale. */
  path?: string | undefined;
}): string {
  if (path !== undefined) return urlCarteParDefaut(path);
  return (
    `${SITE_URL}/api/og?title=${encodeURIComponent(title)}` +
    `${accent ? `&accent=${accent}` : ""}` +
    `${eyebrow ? `&eyebrow=${encodeURIComponent(eyebrow)}` : ""}`
  );
}

interface ServiceJsonLdInput {
  locale: Locale;
  path: string;
  name: string;
  description: string;
  /** Price in EUR HT. Omit for "on-quote" services. */
  priceEur?: number;
  /**
   * R7 — `priceEur` n'est émis (Offer) que si l'interrupteur des prix publics est allumé
   * ou si ce drapeau vaut `true`. Passer `prixAffichable(palier)` : seule la Journée IA
   * le rend vrai interrupteur coupé.
   */
  prixPublic?: boolean;
  serviceType?: string;
  /** Autres noms courants du service (recopié seulement s’il est fourni). */
  alternateName?: readonly string[];
  /** Catégorie schema.org du service (recopiée seulement si elle est fournie). */
  category?: string;
  /**
   * ISO date string — signal de fraîcheur Google AI Overviews 2026. Default :
   * `BUILD_DATE` (cold-start du serveur Next). Passer explicitement pour
   * écraser (ex. service modifié à une date connue).
   */
  dateModified?: string;
  /** Single area served (legacy, string). Use `areasServed` for multi-region. */
  area?: string;
  /**
   * Multi-area coverage — Country + administrative regions + city channels.
   * Sprint 14.9 levier 2 : signal AEO/GEO « disponible partout en France »
   * pour pages services canoniques (`/audit`, `/interventions`, `/implementation`).
   * Chaque entrée typée en `Country` / `AdministrativeArea` / `City` selon
   * Schema.org. Optionnel `url` pour pointer vers la page locale dédiée
   * (ex. `/implantations/[region]`).
   */
  areasServed?: ReadonlyArray<{
    type: "Country" | "AdministrativeArea" | "City";
    name: string;
    url?: string;
  }>;
  /**
   * Canaux de service géolocalisés — top métropoles où Axion-IA.com délivre la
   * prestation sur site. Émis comme `availableChannel` Schema.org. Permet
   * aux LLMs d'énumérer les villes éligibles quand un utilisateur demande
   * « où est-ce que ce service est disponible ? ».
   */
  availableChannels?: ReadonlyArray<{ name: string; url?: string }>;
  /** `@id` du nœud Service (permet aux autres nœuds de la page de le référencer). */
  id?: string;
  /**
   * `@id` d'un nœud Organization émis ailleurs sur la page (layout). Si fourni,
   * `provider` devient une simple référence ; sinon le nœud en ligne historique.
   */
  providerId?: string;
  /** Public visé (BusinessAudience) avec fourchette d'effectif facultative. */
  audience?: { audienceType: string; minEmployees?: number; maxEmployees?: number };
  /**
   * Précisions de l'offre. Sans effet si `priceEur` est absent. Chaque champ
   * n'est émis que s'il est fourni.
   */
  offer?: {
    unitText?: string;
    unitCode?: string;
    valueAddedTaxIncluded?: boolean;
    eligibleCustomerType?: string;
    sellerId?: string;
  };
  /** URL des conditions applicables au service. */
  termsOfService?: string;
  /** `@id` du nœud WebPage dont ce service est l'objet principal. */
  mainEntityOfPageId?: string;
  /**
   * Speakable specification — auto-injecte `speakable` (selectors CSS) sur
   * Service JSON-LD pour citation Google Assistant / Alexa / Claude voice.
   * Sprint perfection AEO 2026-05-28 (Will). Default désormais `true` :
   * toutes les ~26 pages services bénéficient automatiquement du signal
   * AEO vocal sans modification. Pour bypass (rare), passer
   * `speakable: false`. Custom selectors via `{ selectors: [...] }`.
   * Selectors par défaut : `h1`, `h2`, `[data-speakable]`.
   */
  speakable?: boolean | { selectors: ReadonlyArray<string> };
}

export function buildServiceJsonLd({
  locale,
  path,
  name,
  description,
  priceEur,
  prixPublic,
  serviceType,
  alternateName,
  category,
  dateModified,
  area,
  areasServed,
  availableChannels,
  speakable,
  id,
  providerId,
  audience,
  offer,
  termsOfService,
  mainEntityOfPageId,
}: ServiceJsonLdInput) {
  const url = `${SITE_URL}/${locale}${path}`;

  // Audit perfection 2026-05-12 : auto-injection `areasServed` par défaut
  // (France + régions indexables, métropole + DROM — AUCUNE ville depuis
  // l'audit du 2026-11-11 : ~2 157 villes avec URL pesaient ~248 Ko par nœud)
  // si la page n'a rien passé
  // explicitement. Élimine le boilerplate sur les ~25 pages services qui
  // utilisaient `buildServiceJsonLd` sans préciser leur couverture. Pour
  // bypass (ex. service hors France), passer explicitement `areasServed: []`.
  // Import-time dependency : `buildServiceAreasServed` est déclaré PLUS BAS
  // dans ce fichier pour éviter le cycle d'import avec service-coverage.ts.
  const resolvedAreasServed =
    areasServed === undefined ? buildServiceAreasServed(locale) : areasServed;

  // Schema.org : `areaServed` peut être un string OU un tableau d'objets
  // typés (Country/AdministrativeArea/City). On privilégie `areasServed`
  // (multi) et on retombe sur `area` (string legacy) seulement si non fourni.
  const areaServedNode =
    resolvedAreasServed && resolvedAreasServed.length > 0
      ? resolvedAreasServed.map((a) => ({
          "@type": a.type,
          name: a.name,
          ...(a.url ? { url: a.url } : {}),
        }))
      : area
        ? area
        : undefined;

  return {
    "@context": "https://schema.org",
    "@type": "Service",
    ...(id ? { "@id": id } : {}),
    name,
    description,
    url,
    // dateModified : émis UNIQUEMENT si l'appelant fournit une vraie date.
    // Audit fraîcheur 2026-06-08 : on a retiré le défaut `?? BUILD_DATE` qui
    // faisait avancer la date de ~29 pages services à CHAQUE deploy sans
    // changement de contenu (date-gaming, mauvais pour un faible crawl-budget).
    // Mieux vaut OMETTRE le champ que mentir : Google tolère l'absence.
    // Cf. `_AUDIT/PLAN-FRESHNESS-EXHAUSTIF-2026-06-08.md`.
    ...(dateModified ? { dateModified } : {}),
    provider: providerId ? { "@id": providerId } : { "@id": `${SITE_URL}/#organization` },
    ...(audience
      ? {
          audience: {
            "@type": "BusinessAudience",
            audienceType: audience.audienceType,
            ...(audience.minEmployees !== undefined || audience.maxEmployees !== undefined
              ? {
                  numberOfEmployees: {
                    "@type": "QuantitativeValue",
                    ...(audience.minEmployees !== undefined
                      ? { minValue: audience.minEmployees }
                      : {}),
                    ...(audience.maxEmployees !== undefined
                      ? { maxValue: audience.maxEmployees }
                      : {}),
                  },
                }
              : {}),
          },
        }
      : {}),
    ...(serviceType ? { serviceType } : {}),
    ...(alternateName && alternateName.length > 0 ? { alternateName: [...alternateName] } : {}),
    ...(category ? { category } : {}),
    ...(areaServedNode !== undefined ? { areaServed: areaServedNode } : {}),
    ...(availableChannels && availableChannels.length > 0
      ? {
          availableChannel: availableChannels.map((c) => ({
            "@type": "ServiceChannel",
            name: c.name,
            ...(c.url ? { serviceUrl: c.url } : {}),
          })),
        }
      : {}),
    ...(typeof priceEur === "number" && montantJsonLdAutorise(prixPublic)
      ? {
          offers: {
            "@type": "Offer",
            price: priceEur.toString(),
            priceCurrency: "EUR",
            availability: "https://schema.org/InStock",
            url,
            ...(offer
              ? {
                  priceSpecification: {
                    "@type": "UnitPriceSpecification",
                    price: priceEur,
                    priceCurrency: "EUR",
                    ...(offer.valueAddedTaxIncluded !== undefined
                      ? { valueAddedTaxIncluded: offer.valueAddedTaxIncluded }
                      : {}),
                    ...(offer.unitText ? { unitText: offer.unitText } : {}),
                    ...(offer.unitCode ? { unitCode: offer.unitCode } : {}),
                  },
                  ...(offer.eligibleCustomerType
                    ? { eligibleCustomerType: offer.eligibleCustomerType }
                    : {}),
                  ...(offer.sellerId ? { seller: { "@id": offer.sellerId } } : {}),
                }
              : {}),
          },
        }
      : {}),
    ...(termsOfService ? { termsOfService } : {}),
    ...(mainEntityOfPageId ? { mainEntityOfPage: { "@id": mainEntityOfPageId } } : {}),
    // Speakable specification — OPT-IN depuis 2026-06-22 (révision AEO Will).
    // Speakable est pertinent pour le CONTENU-RÉPONSE (articles/news/FAQ), pas
    // pour les pages services/villes/tarifs où la valeur vocale est nulle et où
    // Google l'ignore de toute façon. Donc default OFF ici : on n'émet Speakable
    // que si le caller le demande explicitement (`speakable:true` ou selectors).
    ...(speakable === true || (typeof speakable === "object" && speakable.selectors)
      ? {
          speakable: buildSpeakableSpecification({
            selectors:
              typeof speakable === "object" && speakable.selectors
                ? speakable.selectors
                : ["h1", "h2", "[data-speakable]", "[data-answer]", "[data-faq-a]"],
          }),
        }
      : {}),
  } as const;
}

interface FaqJsonLdInput {
  items: ReadonlyArray<{ question: string; answer: string }>;
  /**
   * Sélecteur CSS pour Speakable AEO 2026 (Google Assistant + Alexa). Defaults
   * à `[data-faq-q],[data-faq-a]` — convention site Axion-IA.com pour marquer les
   * réponses lisibles à voix haute. Passer `false` pour désactiver speakable
   * (rare : ex. FAQ confidentielle technique).
   */
  speakable?: boolean | string;
  /**
   * Date de dernière révision éditoriale ISO. Émise seulement si fournie
   * (audit fraîcheur 2026-06-08 : plus de défaut `BUILD_DATE` qui glissait à
   * chaque deploy). Passer une vraie date stable, jamais un timestamp de build.
   */
  dateModified?: string;
  /**
   * `@id` du nœud `Person` à créditer comme auteur de la FAQ.
   *
   * Le défaut historique CRÉDITE MANON, la persona éditoriale IA — cohérent
   * pour les FAQ produites par le content-gen, faux partout ailleurs. Une page
   * d'autorité signée d'une vraie personne qui attribue ses réponses à une
   * persona générée détruit exactement le signal E-E-A-T qu'elle cherche à
   * poser. Les appelants concernés passent leur propre `@id` (ex.
   * `FOUNDER_PERSON_ID`) ; le défaut reste inchangé pour ne rien casser
   * ailleurs.
   */
  authorId?: string;
}

export function buildFaqJsonLd({
  items,
  speakable = true,
  dateModified,
  authorId = FOUNDER_PERSON_ID,
}: FaqJsonLdInput) {
  // Auto-injection Speakable (audit perfection 2026-05-12) — chaque FAQ est
  // désormais éligible Google Assistant / Alexa quand un utilisateur demande
  // "Axion-IA.com, comment ça se passe une formation IA ?" via vocal. Sans
  // override, on cible les attributs data-faq-q et data-faq-a (à appliquer
  // dans les composants InterventionFaqList / FaqAccordion progressivement).
  const speakableSelector = typeof speakable === "string" ? speakable : "[data-faq-q],[data-faq-a]";
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    // Perfection 2026 — publisher/author rattachés (E-E-A-T pour Perplexity/Claude :
    // une FAQPage orpheline d'éditeur pèse moins en attribution).
    publisher: { "@id": `${SITE_URL}/#organization` },
    author: { "@id": authorId },
    // dateModified émis seulement si fourni (audit fraîcheur 2026-06-08 : retrait
    // du défaut BUILD_DATE qui avançait à chaque deploy). FAQPage ⊂ WebPage ⊂
    // CreativeWork → dateModified valide quand on a une vraie date stable.
    ...(dateModified ? { dateModified } : {}),
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: { "@type": "Answer", text: item.answer },
    })),
    ...(speakable !== false
      ? {
          speakable: buildSpeakableSpecification({ selectors: [speakableSelector] }),
        }
      : {}),
  } as const;
}

export { buildBreadcrumbNode } from "@/lib/seo/breadcrumb-node";

interface BreadcrumbJsonLdInput {
  locale: Locale;
  items: ReadonlyArray<{ name: string; href: string }>;
}

export function buildBreadcrumbJsonLd({ locale, items }: BreadcrumbJsonLdInput) {
  // P2-24 audit E2E NAV+CTA 2026-05-15 — `@id` ajouté pour relier ce
  // BreadcrumbList aux schemas WebPage/Article via `isPartOf` (bonus AEO/GEO
  // 2026 : citations Claude.ai / Perplexity / SGE). L'id pointe sur l'URL
  // de la feuille (dernier item) + ancre `#breadcrumb`.
  const leafItem = items[items.length - 1];
  const leafUrl = leafItem
    ? `${SITE_URL}/${locale}${leafItem.href === "/" ? "" : leafItem.href}`
    : `${SITE_URL}/${locale}`;
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "@id": `${leafUrl}#breadcrumb`,
    itemListElement: items.map((item, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: item.name,
      item: `${SITE_URL}/${locale}${item.href === "/" ? "" : item.href}`,
    })),
  } as const;
}

// ============================================================
// WebPage / CollectionPage JSON-LD — factory centrale
// ============================================================
//
// Avant 2026-06-22, le nœud `WebPage`/`CollectionPage` était hand-rollé dans
// ~30 pages (chacune réécrivant @id/url/isPartOf/publisher/inLanguage/speakable…).
// Cette factory centralise la construction : 1 source de vérité pour les
// défauts (isPartOf #website, publisher #organization), le `speakable` (via
// `buildSpeakableSpecification`), la normalisation d'URL canonique, et les
// signaux de fraîcheur/E-E-A-T 2026 (`dateModified`, `lastReviewed`,
// `reviewedBy`). Tous les champs page-spécifiques restent passables en option
// (mainEntity, hasPart, about, mentions, breadcrumb, potentialAction, abstract,
// alternativeHeadline) → migration sans perte.
//
// Périmètre : nœuds page-level UNIQUEMENT. Les sous-nœuds minimalistes
// (`Article.mainEntityOfPage = {@id}`, `DefinedTerm.subjectOf`,
// `Product.subjectOf`) ne passent PAS par ici — ils restent des refs `{@id,url}`.

type WebPageType = "WebPage" | "CollectionPage" | "AboutPage" | "ContactPage" | "ProfilePage";

interface WebPageJsonLdInput {
  locale: Locale;
  /** Pathname localisé SANS préfixe de locale (ex. `/sous-processeurs`). */
  path: string;
  /** Titre de la page (name schema.org). */
  name: string;
  /** Sous-type schema.org. Défaut `WebPage` ; `CollectionPage` pour les listings. */
  type?: WebPageType;
  description?: string;
  /**
   * `@id` explicite. Défaut : `${url}#webpage` (ou `#collectionpage`). Sert de
   * point d'ancrage pour les cross-refs `@graph` (breadcrumb, mainEntity…).
   */
  id?: string;
  /** ISO date de publication. */
  datePublished?: string;
  /**
   * ISO date de dernière modification (signal de fraîcheur). Absent : la date
   * réelle de la route si `path` est une route statique connue (même source que
   * son `<lastmod>` de `pages.xml`, `seo/fraicheur.ts`), sinon omis.
   */
  dateModified?: string;
  /**
   * ISO date de dernière revue éditoriale/conformité (E-E-A-T 2026). Distinct de
   * `dateModified` : « contenu vérifié à jour le … ». Omis si absent.
   */
  lastReviewed?: string;
  /** Entité ayant revu la page (paire avec `lastReviewed`). */
  reviewedBy?: { name: string; type?: "Organization" | "Person"; url?: string };
  /**
   * `isPartOf`. Défaut `{ "@id": ${SITE_URL}/#website }`. Passer `null` pour omettre,
   * ou un objet pour pointer une section/collection parente.
   */
  isPartOf?: Record<string, unknown> | null;
  /**
   * `publisher`. Défaut `{ "@id": ${SITE_URL}/#organization }`. Passer `null` pour omettre.
   */
  publisher?: Record<string, unknown> | null;
  /**
   * Speakable AEO. `false`/absent = omis. `true` = selectors par défaut
   * (`buildSpeakableSpecification`). `{ selectors }` = selectors ciblés.
   */
  speakable?: boolean | { selectors: ReadonlyArray<string> };
  /** `mainEntity` (entité principale décrite par la page). Passthrough. */
  mainEntity?: unknown;
  /** `hasPart` (sous-éléments d'une CollectionPage : ListItem, cartes…). Passthrough. */
  hasPart?: unknown;
  /** `about` (sujet de la page : Thing / DefinedTerm / Organization). Passthrough. */
  about?: unknown;
  /** `mentions` (entités mentionnées). Passthrough. */
  mentions?: unknown;
  /** `breadcrumb` — ref `{ "@id": ${url}#breadcrumb }` quand le breadcrumb est dans le même graph. */
  breadcrumb?: { "@id": string } | string;
  /** `potentialAction` (ReserveAction, SearchAction…). Passthrough. */
  potentialAction?: unknown;
  /** Résumé court answer-ready (schema.org `abstract`). */
  abstract?: string;
  /** Titre alternatif (schema.org `alternativeHeadline`). */
  alternativeHeadline?: string;
  /** `inLanguage`. Défaut = `locale`. */
  inLanguage?: string;
  /** Échappatoire pour champs rares non modélisés (mergé tel quel). */
  extra?: Record<string, unknown>;
}

/**
 * Factory `WebPage` / `CollectionPage` (et sous-types). Centralise les défauts
 * de marque (isPartOf #website, publisher #organization), le speakable et la
 * normalisation d'URL. Retourne un objet JSON-LD pur (à passer à `<JsonLd>` ou
 * `<JsonLdGraph>`).
 */
export function buildWebPageJsonLd(input: WebPageJsonLdInput) {
  const {
    locale,
    path,
    name,
    type = "WebPage",
    description,
    id,
    datePublished,
    dateModified,
    lastReviewed,
    reviewedBy,
    isPartOf,
    publisher,
    speakable,
    mainEntity,
    hasPart,
    about,
    mentions,
    breadcrumb,
    potentialAction,
    abstract,
    alternativeHeadline,
    inLanguage,
    extra,
  } = input;

  // URL canonique normalisée (strip trailing slash sauf racine) — cohérent avec
  // `buildProductMetadata`.
  const normPath = path === "/" ? "" : path.replace(/\/+$/, "");
  const url = `${SITE_URL}/${locale}${normPath}`;
  const resolvedId = id ?? `${url}#${type === "CollectionPage" ? "collectionpage" : "webpage"}`;

  // isPartOf / publisher : défaut #website / #organization, `null` pour omettre.
  const resolvedIsPartOf =
    isPartOf === null ? undefined : (isPartOf ?? { "@id": `${SITE_URL}/#website` });
  const resolvedPublisher =
    publisher === null ? undefined : (publisher ?? { "@id": `${SITE_URL}/#organization` });

  // dateModified : la valeur passée, sinon la date réelle de la route statique
  // (audit SEO 2026-11-11, I2). Jamais antérieure à `datePublished` : une date
  // de modification avant la publication serait incohérente, on l'omet alors.
  const dateRouteConnue = dateModified ?? dateModifiedDeChemin(path, locale);
  const resolvedDateModified =
    dateRouteConnue && (!datePublished || dateRouteConnue >= datePublished)
      ? dateRouteConnue
      : dateModified;

  const resolvedSpeakable =
    speakable === true || (typeof speakable === "object" && speakable?.selectors)
      ? buildSpeakableSpecification(
          typeof speakable === "object" && speakable.selectors
            ? { selectors: speakable.selectors }
            : undefined,
        )
      : undefined;

  return {
    "@context": "https://schema.org",
    "@type": type,
    "@id": resolvedId,
    url,
    name,
    inLanguage: inLanguage ?? locale,
    ...(description ? { description } : {}),
    ...(abstract ? { abstract } : {}),
    ...(alternativeHeadline ? { alternativeHeadline } : {}),
    ...(resolvedIsPartOf ? { isPartOf: resolvedIsPartOf } : {}),
    ...(resolvedPublisher ? { publisher: resolvedPublisher } : {}),
    ...(datePublished ? { datePublished } : {}),
    ...(resolvedDateModified ? { dateModified: resolvedDateModified } : {}),
    ...(lastReviewed ? { lastReviewed } : {}),
    ...(reviewedBy
      ? {
          reviewedBy: {
            "@type": reviewedBy.type ?? "Organization",
            name: reviewedBy.name,
            ...(reviewedBy.url ? { url: reviewedBy.url } : {}),
          },
        }
      : {}),
    ...(about !== undefined ? { about } : {}),
    ...(mentions !== undefined ? { mentions } : {}),
    ...(mainEntity !== undefined ? { mainEntity } : {}),
    ...(hasPart !== undefined ? { hasPart } : {}),
    ...(breadcrumb !== undefined
      ? { breadcrumb: typeof breadcrumb === "string" ? { "@id": breadcrumb } : breadcrumb }
      : {}),
    ...(potentialAction !== undefined ? { potentialAction } : {}),
    ...(resolvedSpeakable ? { speakable: resolvedSpeakable } : {}),
    ...(extra ?? {}),
  } as const;
}

/**
 * Convenience wrapper — `CollectionPage` (pages listing : hubs, catégories,
 * annuaires). Force `type: "CollectionPage"`.
 */
export function buildCollectionPageJsonLd(input: Omit<WebPageJsonLdInput, "type">) {
  return buildWebPageJsonLd({ ...input, type: "CollectionPage" });
}

interface OrganizationJsonLdInput {
  locale: Locale;
  /** Override default contact email. Défaut : `COMPANY_EMAIL`, sinon `CONTACT_PUBLIC.email`. */
  contactEmail?: string;
  /** Override default contact type label. Defaults to FR/EN customer service. */
  contactType?: string;
  /** Numéro TVA FR (FR-TVA). Will fournit plus tard. */
  vatID?: string;
  /** Numéro d'immatriculation RCS / SIREN. Will fournit plus tard. */
  registrationNumber?: string;
  /**
   * Certification Qualiopi (Phase B uniquement). Émet un nœud `hasCredential`
   * (`EducationalOccupationalCredential`) reconnu par le Ministère du Travail —
   * signal SEO/AEO/GEO « organisme de formation certifié » sur TOUTES les pages
   * (le nœud `#organization` est partagé + hérité par le `provider` des Course).
   * Données passées par la couche qualiopi (DB-sourcée, gated) ; `description`
   * porte la mention obligatoire pré-formatée. Omis si absent. seo.ts reste
   * générique (n'importe jamais le module qualiopi).
   */
  qualiopiCertification?: {
    /** N° de certificat Qualiopi. */
    number: string;
    /** Mention obligatoire complète (pré-formatée : catégories + validité). */
    description: string;
    /** Organisme certificateur (COFRAC), optionnel. */
    issuer?: string;
  };
}

/**
 * Adresse publique du nœud `#organization` : le PAYS SEULEMENT.
 *
 * Décision de Williams Jullin du 2026-11-08 (audit harmonie, décision n°19) :
 * aucune rue, aucun code postal, aucune localité, aucune région dans les
 * données structurées. Axion-IA.com intervient partout en France ; une adresse de
 * siège dans le JSON-LD ancrait l'entité sur une ville et contredisait ce
 * positionnement.
 *
 * L'adresse complète du siège, telle qu'au Kbis, reste dans les documents où
 * la loi l'exige : mentions légales, CGV, devis et pied d'e-mail
 * (`src/content/legal.ts`, `src/lib/email/legal-footer.ts`). Elle n'est PAS
 * retirée de là, et ce n'est pas ce fichier qui la porte.
 *
 * ⚠️ Ne pas rajouter `streetAddress`, `addressLocality`, `postalCode` ni
 * `addressRegion` « pour le rapprochement NAP » : cet arbitrage a été fait
 * (l'ancienne version l'invoquait) et la décision ci-dessus l'emporte.
 * `identite-legale-registre.spec.ts` verrouille « pays seulement ».
 *
 * FONCTION plutôt que constante de module, par cohérence avec le reste du
 * fichier : `seo.ts` est importé par des composants clients, et une constante
 * top-level y serait évaluée à l'import.
 */
function buildSiegePostalAddress() {
  return {
    "@type": "PostalAddress",
    addressCountry: "FR",
  } as const;
}

/**
 * Adresse postale COMPLÈTE du siège, pour le champ `address` du nœud `#organization`
 * (décision de Will, 2026-12-20 : le pays seul ne suffisait pas aux moteurs).
 * Lue dans la SSOT `IDENTITE_LEGALE` ; le complément de domiciliation n'est
 * volontairement PAS émis. `foundingLocation` reste « pays seulement ».
 */
function buildSiegePostalAddressComplete() {
  return {
    "@type": "PostalAddress",
    streetAddress: IDENTITE_LEGALE.rue,
    postalCode: IDENTITE_LEGALE.codePostal,
    addressLocality: IDENTITE_LEGALE.ville,
    addressCountry: "FR",
  } as const;
}

/**
 * Étiquette le `PropertyValue.propertyID` de l'identifiant légal d'après la
 * FORME de la valeur, au lieu de la supposer.
 *
 * Historique : le champ était étiqueté en dur « immatriculation RCS » alors que
 * `COMPANY_REGISTRATION_NUMBER` porte un SIRET (14 chiffres) — le pied de page
 * des emails, lui, l'étiquette « SIRET ». Une même env var, deux libellés
 * contradictoires, dont un faux côté données structurées.
 *
 * Aucun numéro n'est codé en dur ici (gate CI `check-anti-siren.sh`) : seul le
 * nombre de chiffres est observé. 9 ⇒ SIREN, 14 ⇒ SIRET, sinon on retombe sur
 * le libellé générique (cas « RCS Grenoble 108 018 631 »).
 */
function describeRegistrationNumber(value: string): string {
  const digits = value.replace(/\D/g, "").length;
  const hasLetters = /[A-Za-z]/.test(value);
  if (!hasLetters && digits === 14) return "SIRET";
  if (!hasLetters && digits === 9) return "SIREN";
  return "immatriculation RCS";
}

/**
 * V1-11 — LISTE UNIQUE des profils externes (`sameAs`) de l'entité Axion-IA.com.
 *
 * Tout JSON-LD qui décrit l'`Organization` (`/#organization`) reprend CETTE liste,
 * jamais une sienne : une entité dont les profils changent d'une page à l'autre
 * n'est plus une seule entité aux yeux des moteurs. Le Q-number Wikidata
 * (optionnel, env) s'ajoute devant via `buildOrganizationSameAs()`.
 *
 * - LinkedIn : page ENTREPRISE (vanity `company/axion-ia-france`), jamais le profil personnel.
 * - Facebook : page entreprise `axioniacom`, jamais un profil personnel.
 * - X : UN seul compte, `AxionIAFrance` (celui du pied de page des e-mails et de /carrieres).
 * - F6S et Crunchbase : fiches corrigées et relues à la main (arbitrage A4, 2026-08-16) ;
 *   leur vérification automatique est impossible (mur anti-robot).
 * - YouTube : chaîne officielle.
 * - Instagram et TikTok : comptes personnels du fondateur, exclus (ils restent sur la Person).
 */
export const ORGANIZATION_SAME_AS: readonly string[] = [
  CONTACT_PUBLIC.linkedinEntreprise,
  "https://www.facebook.com/axioniacom",
  "https://x.com/AxionIAFrance",
  "https://about.me/axion-ia",
  "https://www.indiehackers.com/AxionIA",
  "https://www.f6s.com/axion-ia1",
  "https://www.crunchbase.com/organization/axion-ia",
  "https://www.youtube.com/@Axion-IA-com",
  // Instagram et TikTok sont des comptes de Williams Jullin : ils vont sur la Person (FOUNDER.profilsSociaux), jamais ici, sinon l'entreprise et la personne deviennent une seule entité.
  // Profil pro Pinterest, créé le 26/11/2026.
  "https://www.pinterest.com/axion_ia/",
];

// Layout-level Organization JSON-LD — single source of truth for AEO/GEO 2026
// (Claude.ai / Perplexity / SGE / Bing Copilot citations).
//
// Strategy : maximize the number of stable identifying fields so that LLM
// answer engines unambiguously identify "Axion-IA.com" the entity (vs other
// AI consultancies). `sameAs` provides external corroboration, `foundingLocation`
// + `areaServed` ground geography, `contactPoint` makes it actionable.
//
// `vatID` + `identifier (immatriculation RCS / SIREN)` + `telephone` + `address` :
// audit GSC 2026-06-05 A-14 (faille E-E-A-T Trust). Câblés par défaut sur les env
// vars `COMPANY_*` (toutes `optional` dans `env.ts`) — Will les renseigne côté Coolify
// (RUN scope) et le schéma Organization les émet automatiquement, sans réécrire les
// call sites. Tout reste conditionnel : env absent ⇒ champ omis ⇒ 0 régression.
export function buildOrganizationJsonLd({
  locale,
  contactEmail = env.COMPANY_EMAIL ?? CONTACT_PUBLIC.email,
  contactType,
  vatID = env.COMPANY_VAT_NUMBER,
  registrationNumber = env.COMPANY_REGISTRATION_NUMBER,
  qualiopiCertification,
}: OrganizationJsonLdInput) {
  const isFr = locale === "fr";
  const resolvedContactType = contactType ?? (isFr ? "Service client" : "Customer service");
  return {
    "@context": "https://schema.org",
    "@id": `${SITE_URL}/#organization`,
    "@type": "Organization",
    name: NOM_ENTITE_JSONLD,
    legalName: BRAND.legalName,
    alternateName: [...NOMS_ALTERNATIFS_JSONLD],
    url: SITE_URL,
    // Logo carré dédié (Knowledge Panel Google) — cf. `BRAND_LOGO`. Émis en
    // ImageObject `#logo` partagé (audit Knowledge Panel 2026-07-06).
    logo: buildBrandLogoImageObject(),
    image: { "@id": `${SITE_URL}/#logo` },
    // Positionnement actuel (audit SEO 2026-11-11, B3) : partenaire IA des PME et
    // des TPE, offre phare La Journée IA. Texte repris de `journee-ia-commun.ts`
    // (mêmes phrases que l'accueil et `llms.txt`), jamais réécrit ici.
    description: isFr ? DESCRIPTION_ENTITE_FR : DESCRIPTION_ENTITE_EN,
    // Slogan de marque (SSOT `BRAND`) — signal d'identité pour le Knowledge
    // Panel + citabilité LLM (audit Knowledge Panel 2026-07-06).
    slogan: isFr ? BRAND.sloganFr : BRAND.sloganEn,
    // Wikidata Q-number prepended si WIKIDATA_QNUMBER_AXIONIA configuré
    // (Sprint v7 Phase 10 — Knowledge Graph triangulation). Fallback safe :
    // sans env var, retombe sur les 2 sources sociales historiques.
    // Profils/citations entité (audit GSC 2026-06-05 A-16). Liens nofollow côté
    // plateformes (n'apportent pas d'autorité) mais corroborent l'entité pour Google
    // + LLMs (sameAs = vérification d'identité, pas de link juice).
    // LinkedIn = vanity public réel `company/axion-ia-france` (confirmé Will 2026-06-05 ;
    // page interne /company/123134154).
    // Liste unique `ORGANIZATION_SAME_AS` (V1-11) : la même sur tout le site.
    sameAs: [...buildOrganizationSameAs(), ...ORGANIZATION_SAME_AS],
    // Offre phare (audit SEO 2026-11-11, B3) : le catalogue pointe la Journée IA,
    // référencée par l'`@id` de son nœud Service (émis en entier par l'accueil et
    // la landing, `seo/journee-ia-service.ts`) — jamais redéfinie ici, donc
    // aucun second nœud concurrent sous le même `@id`. Avant : `/interventions`,
    // un hub redirigé. Aucun prix ici : il vit dans le seul nœud Service.
    hasOfferCatalog: {
      "@type": "OfferCatalog",
      name: isFr ? "Offres IA d’Axion-IA.com" : "Axion-IA.com AI offers",
      url: `${SITE_URL}/fr/journee-ia`,
      itemListElement: [
        {
          "@type": "Offer",
          position: 1,
          itemOffered: { "@id": JOURNEE_IA_SERVICE_ID },
        },
        // G10 : une `Offer` par offre réelle, noms et descriptions lus dans `pricing.ts`,
        // aucun prix (cf. `seo/organisation-offres.ts`).
        ...buildOffresOrganisation(SITE_URL, `${SITE_URL}/#organization`, 2),
      ],
    },
    ...(sansDateDeCreation() ? {} : { foundingDate: "2026" }),
    // Lieu de fondation : pays seulement (décision Williams 2026-11-08, cf.
    // `buildSiegePostalAddress`). La visibilité Paris / Île-de-France / toute la
    // France reste portée par `areaServed` + les pages pSEO villes/régions.
    foundingLocation: {
      "@type": "Place",
      address: buildSiegePostalAddress(),
    },
    // Fondateur — E-E-A-T : un humain nommé identifiable derrière l'entité
    // (Williams Jullin, LinkedIn réel). Renforce la confiance Google + la
    // citabilité LLM. Audit E-E-A-T 2026-06-22 (P1) — identité dérivée du SSOT
    // `FOUNDER` (lib/brand.ts) et consolidée sur l'entité canonique
    // `/equipe/williams` : `@id` aligné sur le nœud Person émis par
    // `buildPersonWilliamsJsonLd()` → une seule entité Person fusionnée par
    // Google (avant : nom « Williams » + url `/a-propos#will` divergeaient de la
    // page d'autorité `/equipe/williams`).
    founder: {
      "@type": "Person",
      "@id": FOUNDER_PERSON_ID,
      name: FOUNDER.fullName,
      jobTitle: isFr ? FOUNDER.jobTitleFr : FOUNDER.jobTitleEn,
      url: founderUrl(),
      sameAs: [...FOUNDER.profilsSociaux],
    },
    areaServed: ["FR"],
    knowsLanguage: ["fr"],
    contactPoint: {
      "@type": "ContactPoint",
      contactType: resolvedContactType,
      email: contactEmail,
      availableLanguage: ["French"],
      ...(env.COMPANY_PHONE ? { telephone: env.COMPANY_PHONE } : {}),
    },
    // Adresse du siège complète (décision Will 2026-12-20), sans complément.
    address: buildSiegePostalAddressComplete(),
    ...(vatID ? { vatID } : {}),
    ...(registrationNumber
      ? {
          identifier: {
            "@type": "PropertyValue",
            propertyID: describeRegistrationNumber(registrationNumber),
            value: registrationNumber,
          },
        }
      : {}),
    // Certification Qualiopi (Phase B) — `hasCredential` reconnu par le Ministère
    // du Travail. Émis sur TOUTES les pages via le nœud #organization partagé +
    // hérité par le `provider` des Course (fiches formations). Omis si absent.
    ...(qualiopiCertification
      ? {
          hasCredential: {
            "@type": "EducationalOccupationalCredential",
            "@id": `${SITE_URL}/#qualiopi`,
            name: "Certification Qualiopi",
            description: qualiopiCertification.description,
            credentialCategory: "certification qualité",
            ...(qualiopiCertification.number ? { identifier: qualiopiCertification.number } : {}),
            recognizedBy: [
              {
                "@type": "GovernmentOrganization",
                name: "Ministère du Travail",
                url: "https://travail-emploi.gouv.fr/qualiopi-la-marque-de-certification-qualite-des-prestataires-de-formation",
              },
              ...(qualiopiCertification.issuer
                ? [{ "@type": "Organization", name: qualiopiCertification.issuer }]
                : []),
            ],
          },
        }
      : {}),
  } as const;
}

/**
 * Forme compacte de l'entité, servie par le layout hors accueil et /a-propos (H7b L4) :
 * même `@id` que la forme complète, que ces deux pages émettent.
 */
export function buildOrganizationReferenceJsonLd() {
  return {
    "@context": "https://schema.org",
    "@id": `${SITE_URL}/#organization`,
    "@type": "Organization",
    name: NOM_ENTITE_JSONLD,
    url: SITE_URL,
    logo: buildBrandLogoImageObject(),
    // Des pages citent le fondateur par son seul `@id` (auteur, mention) : il reste défini ici.
    founder: {
      "@type": "Person",
      "@id": FOUNDER_PERSON_ID,
      name: FOUNDER.fullName,
      url: founderUrl(),
    },
  } as const;
}

interface WebsiteJsonLdInput {
  locale: Locale;
}

export function buildWebsiteReferenceJsonLd({ locale }: WebsiteJsonLdInput) {
  return {
    "@context": "https://schema.org",
    "@id": `${SITE_URL}/#website`,
    "@type": "WebSite",
    name: NOM_ENTITE_JSONLD,
    url: `${SITE_URL}/${locale}`,
    publisher: { "@id": `${SITE_URL}/#organization` },
  } as const;
}

// WebSite JSON-LD with SearchAction — pairs with `/recherche` (FR) / `/search`
// (EN). Toujours émis dans le même `@graph` que le nœud `#organization` (layout),
// donc `publisher` le référence par `@id` (fusion d'entité, pas de mini-Organization
// concurrent). NB : la « sitelinks searchbox » Google a été supprimée (nov. 2024) ;
// le `SearchAction` ci-dessous est conservé (inoffensif, exploité par certains
// moteurs de réponse) mais ne génère plus de barre de recherche dans la SERP.
export function buildWebsiteJsonLd({ locale }: WebsiteJsonLdInput) {
  const isFr = locale === "fr";
  return {
    "@context": "https://schema.org",
    "@id": `${SITE_URL}/#website`,
    "@type": "WebSite",
    name: NOM_ENTITE_JSONLD,
    // Nom de site Google : « Axion IA », « AxionIA » et le domaine sont reliés au même site
    // (Search Console 28/11/2026 : « axion-ia.com » en position 32,7).
    alternateName: [...NOMS_ALTERNATIFS_JSONLD],
    url: `${SITE_URL}/${locale}`,
    inLanguage: locale,
    description: isFr ? DESCRIPTION_SITE_FR : DESCRIPTION_SITE_EN,
    publisher: { "@id": `${SITE_URL}/#organization` },
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${SITE_URL}/${locale}/${isFr ? "recherche" : "search"}?q={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
  } as const;
}

interface PersonJsonLdInput {
  locale: Locale;
  /** Slug of the person under `/a-propos` or `/blog/auteur/[slug]`. Defaults to "will". */
  slug?: string;
  /** Override default name. */
  name?: string;
  /** Override default jobTitle. */
  jobTitle?: string;
  /** Optional avatar absolute URL. Defaults to OG image. */
  image?: string;
  /** Override default LinkedIn / X profile URLs. */
  sameAs?: ReadonlyArray<string>;
}

// Person JSON-LD — E-E-A-T 2026 signal (Experience-Expertise-Authoritativeness-
// Trust). Critical for AEO/GEO : LLM answer engines need a named human author
// to attribute claims to. Without a Person schema, Axion-IA.com is a faceless
// `Organization` and gets cited less often in answer-mode SERPs.
//
// Used at /a-propos page-level + /blog/auteur/[slug] for blog post bylines.
//
// Sprint S6.3 P1-3 (2026-05-15) — anti-fuite Manon : la doctrine v2.1 impose
// que les personas IA n'aient AUCUN réseau social. Cette factory utilise le
// LinkedIn de Will en default — si un appelant lui passe `slug:"manon"` (ou
// tout autre persona AuthorProfile.isPersona:true), il leak le LinkedIn de
// Will sur la persona IA. On throw plutôt que de leak silencieusement : les
// personas DOIVENT passer par `buildPersonManonJsonLd` (factory dédiée DB-
// driven). Garde-fou défense-en-profondeur : la page `/blog/auteur/manon`
// 404 déjà côté `getAllBlogAuthorSlugs()`, mais cette garde anticipe une
// promotion Manon vers une page auteure DB-managée (Sprint 14+).
const PERSONA_SLUGS = new Set(["manon"]);

export function buildPersonJsonLd({
  locale,
  // 2026-08-17 — le défaut valait `"will"` alors que `FOUNDER.slug` vaut `"williams"` :
  // tout appelant qui ne précisait rien fabriquait un nœud Person ancré sur
  // `/a-propos#will`, une ancre morte, DISTINCT de la fiche `/fr/equipe/williams`. Deux
  // identifiants pour une personne ne se renforcent pas, ils se partagent l'autorité.
  slug = FOUNDER.slug,
  // Audit E-E-A-T 2026-06-22 (P1) — identité par défaut dérivée du SSOT `FOUNDER`
  // (lib/brand.ts) au lieu de littéraux divergents. `name` = nom complet d'entité
  // (« Williams Jullin »), cohérent avec `Organization.founder` + la page
  // `/equipe/williams`. Un appelant peut toujours surcharger name/jobTitle/sameAs.
  name = FOUNDER.fullName,
  jobTitle,
  image,
  sameAs,
}: PersonJsonLdInput) {
  if (PERSONA_SLUGS.has(slug)) {
    throw new Error(
      `buildPersonJsonLd refuse le slug persona '${slug}' (doctrine v2.1 — zéro réseau social). ` +
        `Utiliser buildPersonManonJsonLd depuis @/lib/seo-content-gen-factories avec AuthorProfile DB.`,
    );
  }
  const isFr = locale === "fr";
  const resolvedJobTitle = jobTitle ?? (isFr ? FOUNDER.jobTitleFr : FOUNDER.jobTitleEn);
  const resolvedImage = image ?? `${SITE_URL}/opengraph-image`;
  /**
   * Le fondateur porte l'`@id` canonique et l'URL de SA fiche ; tout autre slug garde
   * l'ancre `/a-propos#{slug}` d'avant. Un `@id` est un nom d'entité : le poser sur
   * quelqu'un d'autre fusionnerait deux personnes, ce qui est pire que de n'en nommer
   * aucune. Le slug legacy `"will"` est reconnu pour que les appelants non migrés
   * convergent au lieu de continuer à diverger en silence.
   */
  const estLeFondateur = slug === FOUNDER.slug || slug === "will";
  // Les profils sociaux du fondateur ne s'appliquent QU'AU fondateur : un autre auteur
  // (ex. /blog/auteur/[slug]) ne reçoit aucun `sameAs` par défaut — ce serait lui prêter
  // les comptes de quelqu'un d'autre.
  const resolvedSameAs = sameAs ?? (estLeFondateur ? [...FOUNDER.profilsSociaux] : []);
  return {
    "@context": "https://schema.org",
    "@type": "Person",
    ...(estLeFondateur ? { "@id": FOUNDER_PERSON_ID } : {}),
    name,
    jobTitle: resolvedJobTitle,
    url: estLeFondateur
      ? founderUrl()
      : `${SITE_URL}/${locale}/${isFr ? "a-propos" : "about"}#${slug}`,
    image: resolvedImage,
    ...(resolvedSameAs.length > 0 ? { sameAs: resolvedSameAs } : {}),
    worksFor: { "@id": `${SITE_URL}/#organization` },
    knowsAbout: [
      isFr ? "Intelligence artificielle opérationnelle" : "Operational AI",
      isFr ? "Audit IA d'entreprise" : "Enterprise AI audits",
      isFr ? "Implémentation IA" : "AI implementation",
      isFr ? "Automatisation processus métier" : "Business process automation",
      "Retrieval-Augmented Generation (RAG)",
      isFr ? "Modèles de langage de grande taille (LLM)" : "Large Language Models (LLM)",
      isFr ? "Formation à l’intelligence artificielle en entreprise" : "AI training for companies",
      isFr
        ? "Article 4 du règlement européen sur l’IA (maîtrise de l’IA)"
        : "Article 4 of the EU AI Act (AI literacy)",
    ],
    knowsLanguage: ["fr"],
  } as const;
}

interface ArticleJsonLdInput {
  locale: Locale;
  /** Path WITHOUT locale prefix, e.g. `/blog/3-quick-wins-2026`. */
  path: string;
  headline: string;
  description: string;
  /** ISO date string. */
  datePublished: string;
  /** ISO date string. Falls back to `datePublished`. */
  dateModified?: string;
  /** Article body (full text) — used for `articleBody` AEO signal. */
  articleBody?: string;
  /** Author slug — defaults to "will". */
  authorSlug?: string;
  /** Author display name — defaults to "Will". */
  authorName?: string;
  /** Auteur explicite (ex. l'organisation `{ "@id": ".../#organization" }`) : remplace le nœud Person. */
  author?: { "@id": string };
  /** Image absolute URL. Defaults to OG dynamic. */
  image?: string;
  /** Tags / keywords. */
  keywords?: ReadonlyArray<string>;
  /** Article section (category). */
  articleSection?: string;
  /** Word count for AEO depth signal. */
  wordCount?: number;
  /**
   * Short summary (< 200 chars). schema.org `abstract` — utilisé par Perplexity
   * et Claude.ai pour résumé court dans les Overviews. Si absent, `description`
   * sert de fallback mais `abstract` est plus précis (formulation answer-ready).
   */
  abstract?: string;
  /**
   * Sources externes citées dans l'article (études, articles, rapports).
   * schema.org `citation` array — Perplexity 2026 cite 80% des sources passées
   * en citation. Boost AEO majeur.
   */
  citations?: ReadonlyArray<{ name: string; url: string; author?: string; datePublished?: string }>;
  /**
   * Sources sur lesquelles l'article est BASÉ (étude principale, rapport
   * gouv, INSEE, etc.). schema.org `isBasedOn` — différent de `citation`
   * (qui sont des références ponctuelles). Signal d'autorité plus fort
   * pour Claude/Perplexity (« cet article s'appuie sur X »).
   */
  isBasedOn?: ReadonlyArray<{
    name: string;
    url: string;
    type?: "Report" | "Article" | "Dataset" | "ScholarlyArticle" | "WebPage";
  }>;
  /**
   * Entités/concepts mentionnés (Things, technologies, entreprises). schema.org
   * `mentions` array — enrichit le Knowledge Graph Google et aide les LLMs à
   * comprendre les associations entité→sujet.
   */
  mentions?: ReadonlyArray<{
    name: string;
    url?: string;
    type?: "Thing" | "Organization" | "Product" | "Person" | "Place";
  }>;
  /**
   * Speakable specification (AEO / voice / AI Overviews). Auto-injecté par défaut
   * (selectors h1/h2/[data-speakable]/[data-answer]/[data-faq-a]) ; passer `false`
   * pour désactiver, ou `{ selectors: [...] }` pour cibler. Aligne les articles FS
   * sur les pages Service (qui émettent déjà speakable) et sur les articles DB.
   */
  speakable?: boolean | { selectors: ReadonlyArray<string> };
}

// Article JSON-LD — full AEO/GEO 2026 spec :
// - `dateModified` distinct from `datePublished` (Google + LLMs valorisent l'écart
//   pour comprendre la fraîcheur ; sans dateModified = signal faible).
// - `author` typed as Person (vs string) → E-E-A-T.
// - `publisher` Organization avec logo (requis Google for AMP-style cards).
// - `image`, `articleBody`, `wordCount`, `keywords`, `articleSection` →
//   richesse maximale pour citations.
// - `mainEntityOfPage` → Google AI Overviews / SGE l'utilise pour ancrer
//   la citation sur l'URL canonique.
export function buildArticleJsonLd({
  locale,
  path,
  headline,
  description,
  datePublished,
  dateModified,
  articleBody,
  // 2026-08-17 — défauts dérivés du SSOT. `"will"` / `"Williams"` fabriquaient, sur CHAQUE
  // article sans auteur explicite, un nœud Person anonyme (aucun `@id`) ancré sur une ancre
  // morte : le volume éditorial du site n'alimentait donc aucune entité. C'est le gisement
  // d'autorité le plus large du dépôt, et il se perdait sur deux valeurs par défaut.
  authorSlug = FOUNDER.slug,
  authorName = FOUNDER.fullName,
  author,
  image,
  keywords,
  articleSection,
  wordCount,
  abstract,
  citations,
  isBasedOn,
  mentions,
  speakable = true,
}: ArticleJsonLdInput) {
  const isFr = locale === "fr";
  const url = `${SITE_URL}/${locale}${path}`;
  const resolvedImage = image ?? urlCarteParDefaut(path);
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    // VIS-13 — borne à 110 car. (recommandation Google Rich Results).
    headline: headline.length > 110 ? `${headline.slice(0, 109).trimEnd()}…` : headline,
    description,
    image: resolvedImage,
    datePublished,
    dateModified: dateModified ?? datePublished,
    /**
     * L'auteur d'un article signé du fondateur cite l'entité canonique, il ne la
     * redécrit pas. Sans `@id`, chaque article créait un `Person` anonyme de plus :
     * des centaines de nœuds homonymes, aucun ne renforçant la fiche `/fr/equipe/williams`.
     * Les autres auteurs reçoivent l'`@id` de LEUR fiche équipe (P-ia-13), jamais celui du
     * fondateur : le leur poser fusionnerait deux personnes distinctes.
     */
    author: author
      ? author
      : authorSlug === FOUNDER.slug || authorSlug === "will"
        ? { "@type": "Person", "@id": FOUNDER_PERSON_ID, name: authorName, url: founderUrl() }
        : {
            "@type": "Person",
            // P-ia-13 : l'auteur non-fondateur reçoit l'`@id` CANONIQUE de sa fiche équipe
            // (`/fr/equipe/<slug>#person`, comme `idPersonneHub` et `collaborateur-jsonld`),
            // jamais celui du fondateur, et le même en FR et en EN : un identifiant par locale
            // ou par page ferait deux personnes.
            // Un nom libre (espaces, accents) n'est pas une fiche : pas d'`@id` plutôt qu'un faux.
            ...(authorSlug && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(authorSlug)
              ? { "@id": `${SITE_URL}/fr/equipe/${authorSlug}#person` }
              : {}),
            name: authorName,
            url: `${SITE_URL}/${locale}/${isFr ? "a-propos" : "about"}#${authorSlug}`,
          },
    // Perfection 2026 — référence le nœud Organization complet du layout
    // (@id #organization : adresse, vatID, sameAs) au lieu d'un Organization
    // partiel inline → cohérence @id cross-type (JSON-LD reste valide).
    publisher: { "@id": `${SITE_URL}/#organization` },
    mainEntityOfPage: { "@type": "WebPage", "@id": url },
    inLanguage: locale,
    ...(articleBody ? { articleBody } : {}),
    ...(keywords && keywords.length ? { keywords: keywords.join(", ") } : {}),
    ...(articleSection ? { articleSection } : {}),
    ...(typeof wordCount === "number" ? { wordCount } : {}),
    ...(abstract ? { abstract } : {}),
    ...(citations && citations.length
      ? {
          citation: citations.map((c) => ({
            "@type": "CreativeWork",
            name: c.name,
            url: c.url,
            ...(c.author ? { author: { "@type": "Person", name: c.author } } : {}),
            ...(c.datePublished ? { datePublished: c.datePublished } : {}),
          })),
        }
      : {}),
    ...(isBasedOn && isBasedOn.length
      ? {
          isBasedOn: isBasedOn.map((b) => ({
            "@type": b.type ?? "CreativeWork",
            name: b.name,
            url: b.url,
          })),
        }
      : {}),
    ...(mentions && mentions.length
      ? {
          mentions: mentions.map((m) => ({
            "@type": m.type ?? "Thing",
            name: m.name,
            ...(m.url ? { url: m.url } : {}),
          })),
        }
      : {}),
    // AEO 2026 — Speakable pour citation vocale / AI Overviews. h2 d'article DB
    // portent déjà `data-speakable` (buildToc) ; AnswerCard porte `data-answer` ;
    // les réponses 40-60 mots sous chaque H2 portent `data-aeo="answer"` (2026-06-22).
    ...(speakable !== false
      ? {
          speakable: buildSpeakableSpecification({
            selectors:
              typeof speakable === "object" && speakable.selectors
                ? speakable.selectors
                : [
                    "h1",
                    "h2",
                    "[data-speakable]",
                    "[data-answer]",
                    '[data-aeo="answer"]',
                    "[data-faq-a]",
                  ],
          }),
        }
      : {}),
  } as const;
}

interface FaqSpeakableInput {
  items: ReadonlyArray<{ question: string; answer: string }>;
  /** CSS selector to scope Speakable extraction. Defaults to `[itemprop='text']`. */
  speakableSelector?: string;
  /**
   * Sélecteurs CSS additionnels à inclure dans Speakable. Permet à une page
   * d'étendre la couverture vocale au-delà du FAQ (ex: home → ajouter
   * `[data-speakable-hero]` pour que voice search lise aussi le H1 + intro).
   * Cf. audit Speakable 2026-05-24 (P1-1).
   */
  additionalSelectors?: ReadonlyArray<string>;
  /**
   * Date de dernière révision éditoriale ISO. Émise seulement si fournie
   * (audit fraîcheur 2026-06-08 : plus de défaut `BUILD_DATE`). Date stable réelle.
   */
  dateModified?: string;
}

// FAQPage JSON-LD enriched with `speakable` — Google Assistant + Alexa + Bixby
// + voice-first AI agents read these aloud as answer snippets. AEO 2026 :
// every FAQ section is a potential voice citation node.
//
// Why a separate factory (vs amending `buildFaqJsonLd`) : Speakable adds
// a `speakable` property at the FAQPage level that not every caller wants
// (some FAQs are too long to be spoken). Opt-in only.
export function buildFaqSpeakableJsonLd({
  items,
  speakableSelector,
  additionalSelectors,
  dateModified,
}: FaqSpeakableInput) {
  // Speakable v2.6 best practice : couvrir question (itemprop=name) ET réponse (itemprop=text)
  // pour que voice search lise le Q+R complet. `additionalSelectors` permet
  // d'étendre la couverture au-delà de la FAQ (ex: hero home).
  const baseSelectors = speakableSelector
    ? [speakableSelector]
    : ["[itemprop='name']", "[itemprop='text']", "[data-faq-q]", "[data-faq-a]"];
  const selectors = additionalSelectors
    ? [...baseSelectors, ...additionalSelectors]
    : baseSelectors;
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    // dateModified émis seulement si fourni (audit fraîcheur 2026-06-08, cohérent
    // avec buildFaqJsonLd — retrait du défaut BUILD_DATE).
    ...(dateModified ? { dateModified } : {}),
    // `numberOfItems` : recommandé Google Search Console (rich results validator
    // émet warning sans). Aligne avec audit AEO 2026-05-24 (P1-4).
    numberOfItems: items.length,
    // Use buildSpeakableSpecification helper from main (DRY across all schemas).
    speakable: buildSpeakableSpecification({ selectors }),
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: { "@type": "Answer", text: item.answer },
    })),
  } as const;
}

interface LocalBusinessJsonLdInput {
  locale: Locale;
  /** Path WITHOUT locale prefix, e.g. `/implantations/ile-de-france/paris`. */
  path: string;
  /** Localised name, e.g. "Cabinet IA opérationnel à Paris". */
  name: string;
  /** Localised description (40-80 words for SGE/Perplexity citation). */
  description: string;
  /** Area served — admin region or city. */
  areaServed: { type: "Place" | "AdministrativeArea" | "City"; name: string };
  /** Optional postal address (city-level pages). */
  address?: { city?: string; region?: string; country?: string; postalCode?: string };
  /** Optional geo coordinates. */
  geo?: { latitude: number; longitude: number };
  /** Optional price range (e.g. "€€€"). */
  priceRange?: string;
  /**
   * Opening hours typés Schema.org (cf. https://schema.org/OpeningHoursSpecification).
   * **Pas de default** depuis Sprint Correctif P1-2 2026-05-23 (audit E2E passe 2).
   * Avant : default Mo-Fr 09:00-18:00 → fake-claim de bureau ouvert dans chaque
   * ville où LB émis. Maintenant : omettre = pas d'openingHours dans le JSON-LD
   * (compatible Service Area Business pattern Google). À passer explicitement
   * UNIQUEMENT pour les pages avec un vrai bureau physique (aucune aujourd'hui :
   * Axion-IA.com intervient partout en France).
   * Cert C6 2026-05-08 : forme objet typée requise (Google Validator rejette les
   * arrays de strings type "Mo-Fr 09:00-18:00").
   */
  openingHours?: ReadonlyArray<{
    dayOfWeek: ReadonlyArray<
      "Monday" | "Tuesday" | "Wednesday" | "Thursday" | "Friday" | "Saturday" | "Sunday"
    >;
    /** Format HH:MM 24h. */
    opens: string;
    /** Format HH:MM 24h. */
    closes: string;
  }>;
}

/**
 * Default opening hours utilisables par la page /a-propos ou /contact (aucun bureau
 * public aujourd'hui). Sprint Correctif P1-2 2026-05-23 : ces hours ne sont PLUS
 * appliquées automatiquement par `buildLocalBusinessJsonLd` (cf. commentaire
 * de la fonction) — à passer explicitement.
 */
// Source : les créneaux de réservation (Calendly, heure de Paris). Si les
// créneaux changent, changer ici et sur les fiches externes en même temps.
export const DEFAULT_HEADQUARTERS_OPENING_HOURS = [
  {
    dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
    opens: "09:00",
    closes: "19:00",
  },
  {
    dayOfWeek: ["Saturday"],
    opens: "09:00",
    closes: "12:00",
  },
] as const;

// LocalBusiness JSON-LD — Service Area Business safe mode.
//
// Sprint Correctif P1-2 (2026-05-23 — audit E2E passe 2 runtime + décision Will
// 2026-05-23) : Axion-IA.com = entreprise qui sert toute la France. Pour
// chaque page ville/région : on émet `ProfessionalService` (compatible LocalBusiness
// schema.org) avec `areaServed` mais SANS les attributs qui claim un bureau
// physique (`geo`, `openingHoursSpecification`, `priceRange`, `address.postalCode`)
// SAUF si le caller passe ces valeurs explicitement.
//
// Avant : `priceRange='€€€'` + `openingHours=DEFAULT_OPENING_HOURS` étaient appliqués
// par défaut → chaque ville prétendait avoir un bureau ouvert 9h-18h Mo-Fr avec un
// tarif € € €. Source de risque "deceptive structured data" (Google guidelines).
//
// Maintenant : ces champs ne sont émis QUE si explicitement passés. Les pages
// ville (`implantations/[ville]`, `audit/par-ville/[ville]`, etc.) appellent
// sans `geo`/`openingHours`/`priceRange` → JSON-LD propre Service Area Business.
// Décision Williams 2026-11-08 : aucune adresse de siège dans les données
// structurées publiques (pays seulement) ; l'adresse reste dans les mentions
// légales.
//
// Référence Google : « Do not mark up an address that is not a real, accurate
// physical address. » → https://developers.google.com/search/docs/appearance/structured-data/local-business
export function buildLocalBusinessJsonLd({
  locale,
  path,
  name,
  description,
  areaServed,
  address,
  geo,
  priceRange,
  openingHours,
}: LocalBusinessJsonLdInput) {
  const url = `${SITE_URL}/${locale}${path}`;
  const sameAsAnnuaires = buildLocalBusinessSameAsFR();
  return {
    "@context": "https://schema.org",
    "@type": "ProfessionalService",
    name,
    description,
    url,
    image: BRAND_LOGO.url,
    // Rattachement à l'entité canonique par `@id` (le nœud `#organization` est
    // émis sur toutes les pages via le layout) — évite un mini-Organization
    // concurrent (audit Knowledge Panel 2026-07-06).
    parentOrganization: { "@id": `${SITE_URL}/#organization` },
    areaServed: {
      "@type": areaServed.type,
      name: areaServed.name,
    },
    knowsLanguage: ["fr"],
    // 🔴 GEO-046 (audit GEO/AEO 2026-08-14) — `buildLocalBusinessSameAsFR()`
    // existait, exporte, teste... et N'AVAIT AUCUN APPELANT. Le module de
    // citations locales etait donc inerte pour DEUX raisons independantes : ses
    // donnees sont vides, et rien ne l'appelait. On corrige ici la seconde.
    //
    // Aujourd'hui cette liste est VIDE (toutes les entrees ont `listingUrl:
    // null`) : la cle `sameAs` n'est donc pas emise, et le JSON-LD est
    // strictement inchange. Ce qui change, c'est que le jour ou les URLs sont
    // renseignees, elles ARRIVENT — au lieu de rester dans un module que
    // personne n'interroge.
    //
    // ⚠️ ARBITRAGE A4 — NE PAS renseigner ces `listingUrl` avant d'avoir
    // CORRIGE les fiches correspondantes. Les deux plus visibles (LinkedIn, Les
    // Pepites Tech) ancrent aujourd'hui l'entite a PARIS et ecorchent le nom du
    // fondateur : les declarer en `sameAs` reviendrait a SIGNER SOI-MEME
    // l'erreur que les moteurs arbitrent deja contre nous. L'ordre est :
    // corriger les fiches (R-01 a R-03), puis renseigner ici.
    ...(sameAsAnnuaires.length > 0 ? { sameAs: [...sameAsAnnuaires] } : {}),
    // R7 — un `priceRange` symbolique (« €€ ») passe ; une fourchette chiffrée seulement
    // interrupteur des prix publics allumé.
    ...(priceRange && (!/\d/.test(priceRange) || PRIX_PUBLICS_AFFICHES) ? { priceRange } : {}),
    ...(address
      ? {
          address: {
            "@type": "PostalAddress",
            ...(address.city ? { addressLocality: address.city } : {}),
            ...(address.region ? { addressRegion: address.region } : {}),
            ...(address.postalCode ? { postalCode: address.postalCode } : {}),
            addressCountry: address.country ?? "FR",
          },
        }
      : {}),
    ...(geo
      ? {
          geo: {
            "@type": "GeoCoordinates",
            latitude: geo.latitude,
            longitude: geo.longitude,
          },
        }
      : {}),
    ...(openingHours && openingHours.length > 0
      ? {
          openingHoursSpecification: openingHours.map((spec) => ({
            "@type": "OpeningHoursSpecification",
            dayOfWeek: spec.dayOfWeek,
            opens: spec.opens,
            closes: spec.closes,
          })),
        }
      : {}),
  } as const;
}

interface PlaceJsonLdInput {
  locale: Locale;
  /** Path WITHOUT locale prefix. */
  path: string;
  name: string;
  geo: { latitude: number; longitude: number };
  /** Parent administrative area (region for a city, country for a region). */
  containedInPlace?: { name: string; url?: string };
  /** Population for differentiation (anti-doorway pages). */
  population?: number;
  /** sameAs URLs for entity reconciliation (Wikipedia, Wikidata). Audit Will 2026-05-27. */
  sameAs?: ReadonlyArray<string>;
}

// Place JSON-LD — paired with LocalBusiness for city/region pages. Useful
// for Google Maps + Wikipedia-style entity reconciliation by AI Overviews.
//
// Audit Will 2026-05-27 : ajout `sameAs` (Wikipedia + Wikidata) pour booster
// E-E-A-T cross-domain. Knowledge Graph mondiale liée à l'entité géographique.
export function buildPlaceJsonLd({
  locale,
  path,
  name,
  geo,
  containedInPlace,
  population,
  sameAs,
}: PlaceJsonLdInput) {
  const url = `${SITE_URL}/${locale}${path}`;
  return {
    "@context": "https://schema.org",
    "@type": "Place",
    name,
    url,
    geo: {
      "@type": "GeoCoordinates",
      latitude: geo.latitude,
      longitude: geo.longitude,
    },
    ...(containedInPlace
      ? {
          containedInPlace: {
            "@type": "Place",
            name: containedInPlace.name,
            ...(containedInPlace.url ? { url: containedInPlace.url } : {}),
          },
        }
      : {}),
    ...(typeof population === "number"
      ? {
          additionalProperty: {
            "@type": "PropertyValue",
            propertyID: "population",
            value: population,
          },
        }
      : {}),
    ...(sameAs && sameAs.length > 0 ? { sameAs } : {}),
  } as const;
}

interface ItemListJsonLdInput {
  locale: Locale;
  /** Path WITHOUT locale prefix. */
  path: string;
  /** ItemList name (e.g. "Stack IA Axion-IA.com"). */
  name: string;
  items: ReadonlyArray<{ url: string; name: string; position: number; description?: string }>;
}

// ItemList JSON-LD — used for /stack-ia (catalogue), /implantations (régions),
// region pages (top villes), city listings. AEO/GEO : LLMs use ItemList
// to enumerate options when answering "what AI tools / cities does Axion-IA.com cover?".
export function buildItemListJsonLd({ locale, path, name, items }: ItemListJsonLdInput) {
  const url = `${SITE_URL}/${locale}${path}`;
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name,
    url,
    numberOfItems: items.length,
    itemListElement: items.map((item) => ({
      "@type": "ListItem",
      position: item.position,
      name: item.name,
      url: item.url,
      ...(item.description ? { description: item.description } : {}),
    })),
  } as const;
}

interface ProductJsonLdInput {
  locale: Locale;
  /** Path WITHOUT locale prefix. */
  path: string;
  name: string;
  description: string;
  /** Brand / vendor name (e.g. "Anthropic", "OpenAI"). */
  brand?: string;
  /** Image absolute URL. */
  image?: string;
  /** Category (e.g. "Modèle de langage", "Agent autonome"). */
  category?: string;
  /** Optional offer block. */
  offer?: {
    priceRange?: string; // ex "€20-€200/mois"
    availability?: "InStock" | "PreOrder" | "Discontinued";
    url?: string;
  };
}

// Product JSON-LD — used for /stack-ia tools (catalogue d'outils IA tiers
// recommandés par Axion-IA.com). Permet à Google AI Overviews de citer chaque
// outil individuellement quand un utilisateur demande "quel outil pour X ?".
export function buildProductJsonLd({
  locale,
  path,
  name,
  description,
  brand,
  image,
  category,
  offer,
}: ProductJsonLdInput) {
  const url = `${SITE_URL}/${locale}${path}`;
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name,
    description,
    url,
    ...(image ? { image } : {}),
    ...(brand ? { brand: { "@type": "Brand", name: brand } } : {}),
    ...(category ? { category } : {}),
    ...(offer
      ? {
          offers: {
            "@type": "Offer",
            ...(offer.priceRange ? { priceRange: offer.priceRange } : {}),
            availability: `https://schema.org/${offer.availability ?? "InStock"}`,
            ...(offer.url ? { url: offer.url } : { url }),
          },
        }
      : {}),
  } as const;
}

interface HowToStepInput {
  name: string;
  text: string;
  /** Optional image URL for the step. */
  image?: string;
  /** Optional URL anchor for deep linking. */
  url?: string;
}

interface HowToJsonLdInput {
  locale: Locale;
  /** Path WITHOUT locale prefix. */
  path: string;
  name: string;
  description: string;
  /** Estimated total time, ISO 8601 duration (e.g. "P5D" = 5 days). */
  totalTime?: string;
  /** Estimated cost. */
  estimatedCost?: { currency: string; value: string };
  /** Tools / supplies needed (optional). */
  supply?: ReadonlyArray<string>;
  /** Steps in order. */
  steps: ReadonlyArray<HowToStepInput>;
}

// HowTo JSON-LD — used for /methodologie (4-step Axion-IA.com process : cadrage
// → démo → plan → mise en production). Critical for AEO 2026 : Google AI
// Overviews et Perplexity citent les HowTo schemas pour répondre aux
// requêtes "comment faire X" / "quelles étapes pour Y".
export function buildHowToJsonLd({
  locale,
  path,
  name,
  description,
  totalTime,
  estimatedCost,
  supply,
  steps,
}: HowToJsonLdInput) {
  const url = `${SITE_URL}/${locale}${path}`;
  return {
    "@context": "https://schema.org",
    "@type": "HowTo",
    name,
    description,
    url,
    inLanguage: locale,
    ...(totalTime ? { totalTime } : {}),
    // R7 — un coût estimé en euros est un montant public : interrupteur requis.
    ...(estimatedCost && PRIX_PUBLICS_AFFICHES
      ? {
          estimatedCost: {
            "@type": "MonetaryAmount",
            currency: estimatedCost.currency,
            value: estimatedCost.value,
          },
        }
      : {}),
    ...(supply && supply.length
      ? {
          supply: supply.map((s) => ({ "@type": "HowToSupply", name: s })),
        }
      : {}),
    step: steps.map((s, idx) => ({
      "@type": "HowToStep",
      position: idx + 1,
      name: s.name,
      text: s.text,
      ...(s.image ? { image: s.image } : {}),
      ...(s.url ? { url: s.url } : { url: `${url}#step-${idx + 1}` }),
    })),
  } as const;
}

// ============================================================
// Course JSON-LD (City Domination 2026-05-18 P1-2 + audit A4 P1)
// ============================================================
//
// Schema.org `Course` activé sur les pages /interventions/collectives/*
// (sessions 4h, 1-jour, 2-jours, 3-jours-plus). Le naming brand reste
// "intervention" en URL et copy canonique, mais le schema déclare la
// sémantique formative pour permettre la citation AEO "formation IA" par
// Google AI Overviews / Perplexity / Claude.
//
// Doctrine 2026 : `Course` doit avoir au moins 1 `CourseInstance` pour
// être éligible aux rich results. On émet `Onsite` par défaut (interventions
// sur site client), modes additionnels possibles (`Hybrid`, `Online`) selon
// l'offre.

export interface CourseJsonLdInput {
  /** Locale "fr" | "en" (path canonical). */
  readonly locale: string;
  /** Path canonical (ex. "/interventions/collectives/1-jour"). */
  readonly path: string;
  /** Nom canonique (ex. "Intervention collective 1 jour IA opérationnelle"). */
  readonly name: string;
  /** Description longue éligible rich results (≥ 50 caractères). */
  readonly description: string;
  /**
   * Mode pédagogique : `Onsite` (par défaut intervention sur site client),
   * `Hybrid` (partiel distanciel), `Online` (full distanciel). Schema.org
   * accepte plusieurs.
   */
  readonly courseMode?: ReadonlyArray<"Onsite" | "Hybrid" | "Online">;
  /** Durée ISO 8601 (ex. "PT7H" pour 1 jour, "PT4H" pour 4h). SSOT : `formationDurationIso` (src/content/formations). */
  readonly duration?: string;
  /** Niveau éducatif (par défaut "Professional" — public B2B Axion-IA.com). */
  readonly educationalLevel?: string;
  /**
   * Audience cible textuelle (ex. "Décideurs, managers, équipes opérationnelles").
   * Schema.org `BusinessAudience.audienceType`.
   */
  readonly audienceType?: string;
  /** Prix offre (HT — Axion-IA.com FR régime TVA FR). */
  readonly priceEurHt?: number;
  /**
   * Catégorie pédagogique (ex. "IA opérationnelle", "ChatGPT entreprise").
   * Schema.org `Course.about`.
   */
  readonly about?: string;
}

export function buildCourseJsonLd(input: CourseJsonLdInput) {
  const url = `${SITE_URL}/${input.locale}${input.path}`;
  const courseMode = input.courseMode ?? ["Onsite"];
  const educationalLevel = input.educationalLevel ?? "Professional";
  return {
    "@context": "https://schema.org",
    "@type": "Course",
    "@id": `${url}#course`,
    name: input.name,
    description: input.description,
    url,
    inLanguage: input.locale === "fr" ? "fr-FR" : "en-US",
    provider: { "@id": `${SITE_URL}/#organization` },
    educationalLevel,
    ...(input.about ? { about: input.about } : {}),
    ...(input.audienceType
      ? {
          audience: {
            "@type": "BusinessAudience",
            audienceType: input.audienceType,
          },
        }
      : {}),
    hasCourseInstance: courseMode.map((mode) => ({
      "@type": "CourseInstance",
      courseMode: mode,
      ...(input.duration ? { courseWorkload: input.duration } : {}),
      // Onsite : on indique France comme area (sans adresse fixe — Axion-IA.com
      // intervient chez le client, pas dans un local Axion-IA.com).
      ...(mode === "Onsite"
        ? {
            location: {
              "@type": "Place",
              name: "Sur site client, partout en France",
              address: {
                "@type": "PostalAddress",
                addressCountry: "FR",
              },
            },
          }
        : {}),
    })),
    // R7 — formations : aucun prix public interrupteur coupé (cf. `montantJsonLdAutorise`).
    // Une formation payante garde alors une Offer SANS montant, `category: "Paid"` : c'est
    // ce que demande l'éligibilité Google « Course info » quand le prix n'est pas publié.
    ...(typeof input.priceEurHt === "number"
      ? montantJsonLdAutorise()
        ? {
            offers: {
              "@type": "Offer",
              url,
              price: input.priceEurHt.toString(),
              priceCurrency: "EUR",
              availability: "https://schema.org/InStock",
              category: "Professional training",
            },
          }
        : { offers: { "@type": "Offer", category: "Paid" } }
      : {}),
  } as const;
}

interface ReviewJsonLdInput {
  /** Author name (client / role / company anonymized). */
  authorName: string;
  /** Optional author role (e.g. "DRH"). */
  authorRole?: string;
  /** Rating 1-5. */
  ratingValue: number;
  /** Best rating (defaults to 5). */
  bestRating?: number;
  /** Review body. */
  reviewBody: string;
  /**
   * Item being reviewed. `Service` est EXCLU volontairement : Google le rejette
   * comme host d'avis (« Type d'objet non valide pour itemReviewed »). Cf. SSOT
   * `service-lines.ts` (types productisés).
   */
  itemReviewed: { type: "Organization"; name: string };
  /** Date in ISO format. */
  datePublished?: string;
}

// Review JSON-LD — used for testimonials / cas-concrets when client gives
// explicit consent. Contributes to AggregateRating si plusieurs Reviews
// sont agrégés. Star rating affiché dans Google SERP cards (rich results).
export function buildReviewJsonLd({
  authorName,
  authorRole,
  ratingValue,
  bestRating = 5,
  reviewBody,
  itemReviewed,
  datePublished,
}: ReviewJsonLdInput) {
  // Forme « entité notée AVEC review nichée » (et NON un `Review` portant un
  // `itemReviewed`). Google évalue l'entité `itemReviewed` comme item principal
  // du rich result : un `Product` isolé (name seul) est jugé invalide car il exige
  // `offers` / `review` / `aggregateRating` (GSC « Il faut indiquer offers, review
  // ou aggregateRating » — 2026-07-07, /avis/[slug] type Product). En nichant la
  // Review DANS l'entité, la propriété `review` satisfait cette exigence pour tous
  // les types (Product / Course / Service / Organization). Cf. doc Google « Review
  // snippet » (exemple Product + review). Un seul consommateur : `reviewToJsonLd`.
  return {
    "@context": "https://schema.org",
    "@type": itemReviewed.type,
    "@id": `${SITE_URL}/#organization`,
    name: itemReviewed.name,
    review: {
      "@type": "Review",
      author: {
        "@type": "Person",
        name: authorName,
        ...(authorRole ? { jobTitle: authorRole } : {}),
      },
      reviewRating: {
        "@type": "Rating",
        ratingValue,
        bestRating,
      },
      reviewBody,
      ...(datePublished ? { datePublished } : {}),
    },
  } as const;
}

interface AggregateRatingJsonLdInput {
  /** Average rating. */
  ratingValue: number;
  /** Number of reviews. */
  reviewCount: number;
  /** Best rating (defaults to 5). */
  bestRating?: number;
  /** Item being rated (`Service` exclu : rejeté par Google comme host d'avis). */
  itemReviewed: { type: "Product" | "Organization" | "Course"; name: string };
}

// AggregateRating JSON-LD — used to summarize multiple Reviews. Affiche
// les étoiles agrégées dans Google SERP (rich results). À utiliser sur
// la page Service principale ou /a-propos quand on a ≥ 3 reviews collectées.
export function buildAggregateRatingJsonLd({
  ratingValue,
  reviewCount,
  bestRating = 5,
  itemReviewed,
}: AggregateRatingJsonLdInput) {
  return {
    "@context": "https://schema.org",
    "@type": "AggregateRating",
    ratingValue,
    reviewCount,
    bestRating,
    itemReviewed: {
      "@type": itemReviewed.type,
      name: itemReviewed.name,
    },
  } as const;
}

interface DatasetJsonLdInput {
  locale: Locale;
  /** Path WITHOUT locale prefix. */
  path: string;
  name: string;
  description: string;
  /** Optional keywords. */
  keywords?: ReadonlyArray<string>;
  /** License URL (e.g. CC BY 4.0). */
  license?: string;
  /** Date of publication. */
  datePublished?: string;
  /** Date of last update. */
  dateModified?: string;
  /** Distribution format(s). */
  distribution?: ReadonlyArray<{ encodingFormat: string; contentUrl: string }>;
  /** Spatial coverage (e.g. "France"). */
  spatialCoverage?: string;
  /** Temporal coverage (e.g. "2020/2025"). */
  temporalCoverage?: string;
}

// Dataset JSON-LD — pour ROI calculator outputs, datasets stratégie IA,
// chiffres consolidés Axion-IA.com. Permet à Google Dataset Search de citer
// Axion-IA.com et à Claude/Perplexity de référencer les chiffres avec source.
export function buildDatasetJsonLd({
  locale,
  path,
  name,
  description,
  keywords,
  license,
  datePublished,
  dateModified,
  distribution,
  spatialCoverage,
  temporalCoverage,
}: DatasetJsonLdInput) {
  const url = `${SITE_URL}/${locale}${path}`;
  return {
    "@context": "https://schema.org",
    "@type": "Dataset",
    name,
    description,
    url,
    inLanguage: locale,
    creator: { "@id": `${SITE_URL}/#organization` },
    ...(keywords && keywords.length ? { keywords: keywords.join(", ") } : {}),
    ...(license ? { license } : {}),
    ...(datePublished ? { datePublished } : {}),
    ...(dateModified ? { dateModified: dateModified ?? datePublished } : {}),
    ...(distribution && distribution.length
      ? {
          distribution: distribution.map((d) => ({
            "@type": "DataDownload",
            encodingFormat: d.encodingFormat,
            contentUrl: d.contentUrl,
          })),
        }
      : {}),
    ...(spatialCoverage ? { spatialCoverage } : {}),
    ...(temporalCoverage ? { temporalCoverage } : {}),
  } as const;
}

interface ImageObjectJsonLdInput {
  /** Absolute image URL. */
  url: string;
  /** Image caption / alt-equivalent. */
  caption?: string;
  /** Image dimensions. */
  width?: number;
  height?: number;
  /** Date created (ISO). */
  uploadDate?: string;
  /** Content licence URL. */
  license?: string;
  /**
   * Texte d'attribution (Schema.org `creditText`). Requis par Google dès
   * qu'une `license` est déclarée, sinon warning « Champ creditText manquant »
   * dans le rapport GSC « Métadonnées d'image ». Default : "Axion-IA.com".
   */
  creditText?: string;
}

// ImageObject JSON-LD — pour les images riches (cas-concrets photo, hero
// schemas avec contexte sémantique). Aide Google Image Search à comprendre
// et citer les visuels Axion-IA.com. Utiliser sur les pages avec images qui
// méritent leur propre indexation (illustrations originales).
export function buildImageObjectJsonLd({
  url,
  caption,
  width,
  height,
  uploadDate,
  license,
  creditText = "Axion-IA.com",
}: ImageObjectJsonLdInput) {
  return {
    "@context": "https://schema.org",
    "@type": "ImageObject",
    contentUrl: url,
    url,
    ...(caption ? { caption } : {}),
    ...(typeof width === "number" ? { width } : {}),
    ...(typeof height === "number" ? { height } : {}),
    ...(uploadDate ? { uploadDate } : {}),
    // creditText accompagne toujours `license` (exigence Google Image metadata).
    ...(license ? { license, creditText } : {}),
  } as const;
}

// ============================================================
// ImageGraph JSON-LD (Sprint perfection 2026-05-28 — Will + audit sub-agent)
// ============================================================
//
// Émet un `@graph` ImageObject array pour exposer plusieurs images d'une
// page à l'indexation Google Images / Bing / Pinterest et permettre la
// citation par AI Overviews / Perplexity / Claude Vision. Pattern enrichi
// vs `buildImageObjectJsonLd` qui ne gère qu'une seule image.
//
// Champs par image : `@id` stable + `contentUrl` + `name` (titre) + `alt`
// (description SEO dense) + dimensions + license CC BY 4.0 par défaut +
// creator/copyrightHolder Organization Axion-IA.com + datePublished + inLanguage.
//
// Centralise le pattern dupliqué inline dans `/interventions/collectives`.
// Réutilisable pour : home, audit, implementation, un-a-un, codage-dev,
// sites-web-augmentes, cas-concrets, ressources, actualites.

interface ImageGraphImageInput {
  /** Path relatif (ex. "/illustrations/formations/formateur-ia-claude.png"). */
  src: string;
  /** Titre court de l'image (Schema.org `name`). */
  name: string;
  /** Alt text dense pour SEO + a11y (Schema.org `description`). */
  alt: string;
  /** Dimensions en pixels (recommandé pour CLS-safe pre-render). */
  width?: number;
  height?: number;
  /** Format encoding (ex. "image/png", "image/avif"). Default : "image/png". */
  encodingFormat?: string;
  /** Date de publication ISO. Omise si non fournie (plus de défaut BUILD_DATE). */
  datePublished?: string;
  /**
   * `representativeOfPage` — signale à Google Images que l'image représente la
   * page (candidate vignette/hero). Default `false`. Une seule image par page
   * devrait être `true`.
   */
  representativeOfPage?: boolean;
}

interface ImageGraphJsonLdInput {
  /** Locale "fr" | "en". */
  locale: Locale;
  /** Tableau d'images (1 à N). */
  images: ReadonlyArray<ImageGraphImageInput>;
  /** License URL. Default : CC BY 4.0. */
  license?: string;
  /**
   * Nom de l'Organization creator/copyrightHolder. Default : "Axion-IA.com".
   * Permet override pour pages partenariat/presse si besoin.
   */
  organizationName?: string;
}

export function buildImageGraphJsonLd({
  locale,
  images,
  license = "https://creativecommons.org/licenses/by/4.0/",
  organizationName = "Axion-IA.com",
}: ImageGraphJsonLdInput) {
  return {
    "@context": "https://schema.org",
    "@graph": images.map((img) => {
      // Trois cas de droits. 1. Photo Unsplash (IMAGES-125) : licence et crédit
      // d'origine, jamais nos droits. 2. Portrait du fondateur : tous droits
      // réservés, jamais CC BY (mentions légales). 3. Autre image : CC BY 4.0, sauf
      // image faite par IA : ni licence, ni titulaire, ni « © ».
      const unsplash = estImageUnsplash(img.src);
      const reservee = !unsplash && estFichierPhotoDuFondateur(img.src);
      const faiteParIa = !unsplash && estFichierFaitParIa(img.src);
      const nomPhotographe = unsplash ? nomPhotographeUnsplash(img.src) : null;
      const photographe = nomPhotographe ? { "@type": "Person", name: nomPhotographe } : null;
      // VIS-17 (audit visibilité 2026-06-05) — aligne sur l'@id canonique de
      // l'Organization globale (`/#organization`) pour fusionner l'entité dans
      // le graphe (avant : `#org` ≠ `/#organization` → entité non reliée).
      const organisation = {
        "@type": "Organization",
        "@id": `${SITE_URL}/#organization`,
        name: organizationName,
      };
      return {
        "@type": "ImageObject",
        "@id": `${SITE_URL}${img.src}#image`,
        contentUrl: `${SITE_URL}${img.src}`,
        url: `${SITE_URL}${img.src}`,
        name: img.name,
        description: img.alt,
        ...(typeof img.width === "number" ? { width: img.width } : {}),
        ...(typeof img.height === "number" ? { height: img.height } : {}),
        encodingFormat: img.encodingFormat ?? "image/png",
        representativeOfPage: img.representativeOfPage === true,
        ...(unsplash
          ? {
              license: URL_LICENCE_UNSPLASH_SITE,
              creditText: creditImageUnsplash(img.src, locale === "fr" ? "fr" : "en"),
              acquireLicensePage: URL_LICENCE_UNSPLASH_SITE,
            }
          : {}),
        // Photographe connu seulement : auteur et titulaire, jamais notre organisation.
        ...(photographe
          ? {
              creator: photographe,
              copyrightHolder: photographe,
              copyrightNotice: `© ${photographe.name}`,
            }
          : {}),
        // `/cgu` n'a jamais existé : les 141 ImageObject des pages marketing
        // pointaient un 404 (audit GEO/AEO 2026-08-14, GEO-016). La page réelle
        // est `/conditions-generales` (EN : `/terms`), résolue via `routing.pathnames`.
        // Portrait du fondateur (« tous droits réservés ») : mentions légales + contact, jamais CC.
        ...(reservee
          ? {
              license: urlLicenceDesImages(),
              acquireLicensePage: urlContactLicenceImages(),
            }
          : {}),
        ...(unsplash || reservee || faiteParIa
          ? {}
          : {
              license,
              acquireLicensePage: `${SITE_URL}/${locale}${resolveLocalizedPath("/conditions-generales", locale)}`,
            }),
        ...(unsplash
          ? {}
          : {
              creator: organisation,
              ...(faiteParIa
                ? {}
                : {
                    copyrightHolder: organisation,
                    copyrightNotice: `© ${organizationName} ${img.datePublished?.slice(0, 4) ?? "2026"} — ${
                      !reservee
                        ? "CC BY 4.0"
                        : locale === "fr"
                          ? "Tous droits réservés"
                          : "All rights reserved"
                    }`,
                  }),
              // creditText : exigé par Google dès qu'on déclare `license` +
              // `acquireLicensePage` (rapport « Métadonnées d'image » GSC). Sans lui,
              // warning « Champ creditText manquant ». Texte d'attribution lisible.
              creditText: organizationName,
            }),
        // datePublished émis seulement si fourni (audit fraîcheur 2026-06-08 :
        // retrait du défaut BUILD_DATE qui datait les images de ~28 hubs statiques
        // au timestamp du build). Les pages galerie DB passent leur vraie date via
        // un autre builder (image-seo.service.ts) — non affectées.
        ...(img.datePublished ? { datePublished: img.datePublished } : {}),
        inLanguage: locale,
      };
    }),
  } as const;
}

/** Déduit le MIME `encodingFormat` depuis l'extension du fichier statique. */
function encodingFormatFromSrc(src: string): string {
  const ext = src.split(".").pop()?.toLowerCase();
  switch (ext) {
    case "avif":
      return "image/avif";
    case "webp":
      return "image/webp";
    case "jpg":
    case "jpeg":
      return "image/jpeg";
    case "svg":
      return "image/svg+xml";
    default:
      return "image/png";
  }
}

/**
 * Construit le `@graph` d'`ImageObject` d'une page DEPUIS le manifeste SSOT
 * (`src/lib/seo/page-images.ts`). Retourne `null` si la page n'a aucune image
 * déclarée — l'appelant omet alors le `<JsonLd>`. C'est le consommateur n°2 du
 * manifeste (le rendu de la page = n°1, le sitemap images = n°3), ce qui garantit
 * que le JSON-LD ne diverge jamais des images réellement affichées ni du sitemap.
 */
export function buildPageImageGraphJsonLd({ locale, path }: { locale: Locale; path: string }) {
  const images = getPageImages(path);
  if (images.length === 0) {
    const partage = locale === "fr" ? imageDePartageParDefaut(path) : null;
    // Même forme (et même type) qu'avec des images au manifeste, sans les champs de licence.
    return partage
      ? ({
          "@context": "https://schema.org",
          "@graph": [noeudImageDePartage(partage)],
        } as unknown as ReturnType<typeof buildImageGraphJsonLd>)
      : null;
  }
  return buildImageGraphJsonLd({
    locale,
    images: images.map((im) => ({
      src: im.src,
      name: locale === "fr" ? im.nameFr : im.nameEn,
      alt: locale === "fr" ? im.altFr : im.altEn,
      width: im.width,
      height: im.height,
      encodingFormat: im.encodingFormat ?? encodingFormatFromSrc(im.src),
      ...(im.representativeOfPage ? { representativeOfPage: true } : {}),
    })),
  });
}

/**
 * Pages sans photo au manifeste dont le JSON-LD est construit sans leurs métadonnées : chemin →
 * titre passé à `buildProductMetadata`. Les autres pages sans photo partent de leurs métadonnées
 * (`jsonLdImagePrincipaleDePartage`).
 */
const TITRES_DE_PARTAGE: Readonly<Record<string, string>> = {
  "/faq/par-thematique": THEMATIQUES.titreMeta,
};

/**
 * L'image `og:image` par défaut d'une de ces pages : même calcul que `buildProductMetadata`.
 * Limite : une surcharge d'aperçu posée depuis la console (lecture en base) n'est pas suivie ici.
 */
function imageDePartageParDefaut(path: string): ImageDePartage | null {
  const titre = TITRES_DE_PARTAGE[path];
  if (!titre) return null;
  return {
    url: urlOgParDefaut({ title: titre, path }),
    alt: titre,
    width: OG_IMAGE_LARGEUR,
    height: OG_IMAGE_HAUTEUR,
  };
}

/**
 * Nœud `primaryImageOfPage` pour un WebPage/CollectionPage : référence l'`@id`
 * de l'ImageObject représentatif de la page (déjà émis par
 * `buildPageImageGraphJsonLd`). Retourne `undefined` si la page n'a pas d'image.
 */
export function buildPrimaryImageOfPage(path: string): { "@id": string } | undefined {
  const rep = getRepresentativePageImage(path);
  if (rep) return { "@id": `${SITE_URL}${rep.src}#image` };
  const partage = imageDePartageParDefaut(path);
  return partage ? { "@id": `${partage.url}#image` } : undefined;
}

interface QAPageJsonLdInput {
  locale: Locale;
  /** Path WITHOUT locale prefix. */
  path: string;
  /** Main question. */
  question: string;
  /** Accepted answer. */
  acceptedAnswer: { text: string; authorName?: string };
  /** Optional suggested answers. */
  suggestedAnswers?: ReadonlyArray<{ text: string; authorName?: string }>;
  /** Date de publication/relecture. Émise si fournie. */
  datePublished?: string | Date;
}

// JSON-LD d'une page détail centrée sur une question (/centre-aide/[slug]) :
// WebPage portant la Question et sa réponse acceptée. Pas de QAPage : la page
// est écrite par le site, sans formulaire de réponse (P-dc-2 lot 1).
export function buildQAPageJsonLd({
  locale,
  path,
  question,
  acceptedAnswer,
  suggestedAnswers,
  datePublished,
}: QAPageJsonLdInput) {
  const url = `${SITE_URL}/${locale}${path}`;
  // P-dc-2 lot 1 — WebPage, pas QAPage (invalide sans réponses d'utilisateurs) :
  // ni `answerCount` ni `upvoteCount`. Auteur = l'Organisation (contenu du site).
  const orgRef = { "@id": `${SITE_URL}/#organization` } as const;
  const dateIso = datePublished ? new Date(datePublished).toISOString() : undefined;
  return {
    "@context": "https://schema.org",
    "@type": "WebPage",
    mainEntity: {
      "@type": "Question",
      name: question,
      text: question,
      url,
      author: orgRef,
      ...(dateIso ? { datePublished: dateIso } : {}),
      acceptedAnswer: {
        "@type": "Answer",
        text: acceptedAnswer.text,
        url,
        author: acceptedAnswer.authorName
          ? { "@type": "Person", name: acceptedAnswer.authorName }
          : orgRef,
        ...(dateIso ? { datePublished: dateIso } : {}),
      },
      ...(suggestedAnswers && suggestedAnswers.length
        ? {
            suggestedAnswer: suggestedAnswers.map((a) => ({
              "@type": "Answer",
              text: a.text,
              author: a.authorName ? { "@type": "Person", name: a.authorName } : orgRef,
            })),
          }
        : {}),
    },
  } as const;
}
