/**
 * Public route — `/[locale]/galerie/[slug]/telecharger/route.ts`
 *
 * Download avec watermark on-the-fly via Sharp composite.
 * Rate-limit Redis 10 downloads/min/IP (anti-abus).
 * Track `image_download_logs` (RGPD : IP SHA-256 hashée avec IP_HASH_SALT).
 *
 * Deux familles de stockage :
 *   - Slug-based  : filePath = "images/axion-ia-*.webp" → lu depuis public/ (Next.js)
 *   - UUID-based  : filePath = "/image-bank/{uuid}/…"   → lu depuis Docker volume
 *
 * Query param `?format=jpeg` → conversion WebP → JPEG via Sharp.
 */

import fs from "node:fs/promises";
import path from "node:path";

import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { headers } from "next/headers";

import { prisma } from "@/lib/prisma";
import { lireAvecFiletSlug } from "@/lib/galerie/filet-slug-g9-3";
import { checkRateLimit } from "@/lib/rate-limit";
import { imageWatermarkService } from "@/server/image-bank/services/image-watermark.service";
import { hashImageBankIp } from "@/server/image-bank/utils/ip-hash";
import { getStorageBasePath } from "@/server/image-bank/utils/paths";
import { ipDepuisEntetes } from "@/lib/client-ip";
import {
  estSansLicenceAnnoncee,
  estSousDroitsReserves,
  libelleDroitsReserves,
  licenceAffichee,
  mentionDroitsReserves,
} from "@/server/image-bank/droits-reserves";
import {
  CREDIT_ORGANISATION,
  resolveCreditHolder,
  resolveCreditLine,
} from "@/server/image-bank/services/image-seo.service";
import { copyrightNoticeBanque, xmpBanque, xmpSansLicence } from "@/server/image-bank/xmp-banque";
import { ajouterXmpWebp, retirerExifWebp } from "@/server/image-bank/xmp-webp";
import {
  DEFAULT_CREDIT_TEXT,
  DEFAULT_LICENSE_TYPE,
  DEFAULT_LICENSE_URL,
} from "@/server/image-bank/constants";
import { SANS_IMAGES_RETIREES } from "@/lib/galerie/images-retirees";

const RATE_LIMIT_MAX = 10;
const RATE_LIMIT_WINDOW_SEC = 60;
const RATE_LIMIT_KEY_PREFIX = "image-bank:download:ip:";

const ALLOWED_VARIANTS = ["sm", "md", "lg", "xl", "original"] as const;
type VariantKey = (typeof ALLOWED_VARIANTS)[number];

/**
 * Les anciennes images CC BY portent « Axion IA SAS » en ligne de crédit : le fichier remis (JPG ou
 * WebP) dit « Axion-IA.com », comme la page. Le fichier d'origine n'est pas touché ; le titulaire (`dc:rights`)
 * et le crédit d'un tiers sont gardés.
 */
function avecLigneDeCredit(xmp: string): string {
  return xmp.replace(
    /(<photoshop:Credit>)([^<]*)(<\/photoshop:Credit>)/g,
    (_tout, avant: string, credit: string, apres: string) =>
      `${avant}${resolveCreditHolder(credit) === CREDIT_ORGANISATION ? DEFAULT_CREDIT_TEXT : credit}${apres}`,
  );
}

// `string` : c'est ce que Next passe à un segment dynamique (contrat de `validator.ts`).
type Contexte = { params: Promise<{ locale: string; slug: string }> };

/** Code court d'une erreur Prisma. Pas le message : il peut reprendre l'empreinte d'IP (le journal "error" de Prisma, lui, peut encore l'écrire). */
function codeErreur(err: unknown): string {
  const e = err as { code?: string; errorCode?: string; meta?: { code?: string } } | null;
  return e?.meta?.code ?? e?.code ?? e?.errorCode ?? "inconnu";
}

export async function GET(request: NextRequest, contexte: Contexte) {
  return repondre(request, contexte, true);
}

/** Mêmes statut et en-têtes que GET, sans corps ; rien n'est téléchargé, donc rien n'est compté. */
export async function HEAD(request: NextRequest, contexte: Contexte) {
  const reponse = await repondre(request, contexte, false);
  return new NextResponse(null, { status: reponse.status, headers: reponse.headers });
}

async function repondre(request: NextRequest, { params }: Contexte, compter: boolean) {
  const { locale, slug } = await params;
  const url = new URL(request.url);
  const variantParam = url.searchParams.get("variant") ?? "lg";
  const withWatermark = url.searchParams.get("watermark") !== "false";
  const format = url.searchParams.get("format"); // "jpeg"/"jpg" → JPEG conversion

  if (!ALLOWED_VARIANTS.includes(variantParam as VariantKey)) {
    return NextResponse.json({ error: "Invalid variant" }, { status: 400 });
  }
  const variant = variantParam as VariantKey;

  const reqHeaders = await headers();
  const ip = ipDepuisEntetes(reqHeaders);
  const ipHash = hashImageBankIp(ip);

  const rate = await checkRateLimit(`${RATE_LIMIT_KEY_PREFIX}${ipHash}`, {
    limit: RATE_LIMIT_MAX,
    windowSec: RATE_LIMIT_WINDOW_SEC,
  });

  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many downloads. Try again in a minute." },
      {
        status: 429,
        headers: {
          "Retry-After": String(Math.ceil((rate.resetAt - Date.now()) / 1000)),
          "X-RateLimit-Limit": String(RATE_LIMIT_MAX),
          "X-RateLimit-Remaining": String(rate.remaining),
        },
      },
    );
  }

  // G9-3 : un slug renommé est aussi cherché sous son ancien nom.
  const { ligne: image, filet } = await lireAvecFiletSlug(locale, slug, (slugLu) =>
    prisma.imageAsset.findFirst({
      where: {
        translations: { some: { slug: slugLu, languageCode: locale } },
        deletedAt: null,
        publishedAt: { not: null },
        isActive: true,
        AND: [SANS_IMAGES_RETIREES],
      },
      include: { translations: { where: { languageCode: locale }, take: 1 } },
    }),
  );

  if (!image) {
    return NextResponse.json({ error: "Image not found" }, { status: 404 });
  }

  // ── Résolution du fichier selon le type de stockage ─────────────────────────
  const isSlugBased = image.filePath && !image.filePath.startsWith("/image-bank");

  let buffer: Buffer;
  if (isSlugBased) {
    // Images seedées dans public/ — lecture directe depuis le filesystem Next.js
    const relativePath = image.filePath.replace(/^\//, "");
    const fullPath = path.join(process.cwd(), "public", relativePath);
    try {
      buffer = await fs.readFile(fullPath);
    } catch {
      return NextResponse.json({ error: "Image file not found" }, { status: 404 });
    }
  } else {
    // Images admin uploadées dans le volume Docker.
    //
    // 🔴 GEO-094 — cette ligne recopiait la résolution du chemin avec un défaut
    // DIFFÉRENT de celui de l'écriture : `/data/image-bank` ici contre
    // `/var/data/image-bank` dans le pipeline d'import. Comme la variable n'est
    // déclarée nulle part, les deux défauts s'appliquaient réellement en
    // production — on lisait donc dans un dossier où rien n'a jamais été écrit.
    // On appelle désormais la MÊME fonction que l'écriture : la divergence
    // devient impossible par construction.
    const storageBasePath = getStorageBasePath();
    const variantFilename = variant === "original" ? "original" : `image-${variant}.webp`;
    const variantPath = path.join(storageBasePath, image.id, variantFilename);
    try {
      buffer = await fs.readFile(variantPath);
    } catch {
      return NextResponse.json({ error: "Variant not found" }, { status: 404 });
    }
  }

  // Licence qui fait foi : un logo ou une photo du fondateur est réservé même si la base dit CC BY.
  const licence = licenceAffichee({
    slug,
    slugCanonique: image.slug,
    module: image.module,
    licenseType: image.licenseType,
  });
  const reservee = estSousDroitsReserves({ licenseType: licence });
  // Image faite par IA : le fichier remis ne porte ni licence ni « © », seulement crédit et source.
  const sansLicence = estSansLicenceAnnoncee({ licenseType: licence });

  // ── Watermark (WebP uniquement, avant conversion éventuelle) ──────────────────
  let outputBuffer: Buffer = buffer;
  if (image.watermarkEnabled && withWatermark && format !== "jpeg" && format !== "jpg") {
    // Un fichier que Sharp ne lit pas est servi tel quel.
    outputBuffer = await imageWatermarkService
      .apply(buffer, {
        position: "bottom-right",
        opacity: 0.65,
        // Logo ou image réservée : le filigrane ne doit pas annoncer une licence libre.
        ...(reservee
          ? { text: `© ${new Date().getFullYear()} Axion IA SAS — tous droits réservés` }
          : {}),
        ...(sansLicence ? { text: DEFAULT_CREDIT_TEXT } : {}),
      })
      .catch(() => buffer);
  }

  const jpegDemande = format === "jpeg" || format === "jpg";

  // XMP du fichier d'origine (le filigrane l'efface). `null` : fichier illisible.
  const lu = await (async () => {
    try {
      const sharp = (await import("sharp")).default;
      const meta = await sharp(buffer).metadata();
      return { xmp: meta.xmp?.toString("utf8"), format: meta.format };
    } catch {
      return null;
    }
  })();
  const source = lu?.xmp;

  // Pas de JPG d'un fichier illisible : la conversion lèverait une erreur 500.
  if (!lu && jpegDemande) {
    return NextResponse.json({ error: "Image file unreadable" }, { status: 422 });
  }
  // Repli : le fichier part tel quel, sans XMP réécrit.
  let repli = false;
  const sansMention = () => {
    repli = true;
    if (reservee)
      console.warn("[telecharger] image réservée remise sans mention de droits", image.id);
  };

  // Image réservée : le fichier remis porte toujours sa mention de droits (XMP), jamais CC BY. Le
  // XMP du fichier source est repris, sauf s'il annonce une licence libre (dépôt par la console) ou
  // d'autres conditions que la fiche (usage de presse absent d'un logo, ou resté sur un portrait).
  let xmpDroits: string | null = null;
  if (reservee) {
    const titulaire = resolveCreditHolder(image.copyrightHolder);
    const libelle = libelleDroitsReserves(licence, "fr");
    xmpDroits =
      source &&
      !/creativecommons|CC[ -]BY/i.test(source) &&
      source.includes(libelle) &&
      /usage de presse/i.test(source) === /usage de presse/i.test(libelle)
        ? source
        : xmpBanque({
            creditText: resolveCreditLine(image.copyrightHolder),
            createur: titulaire,
            titulaire,
            copyrightNotice: mentionDroitsReserves(
              titulaire,
              (image.publishedAt ?? image.updatedAt ?? image.createdAt).getFullYear(),
              "fr",
              licence,
            ),
            droitsReserves: true,
            conditions: libelle,
            ficheUrl: `https://axion-ia.com/${locale}/galerie/${slug}`,
          });
  }

  // Crédit écrit dans le fichier remis, le même en JPG et en WebP. Image réservée (logo compris) :
  // `xmpDroits` fait foi, jamais la licence lue en base ni celle du fichier. Sinon : le XMP du
  // fichier, crédit « Axion-IA.com », ou à défaut un XMP CC BY 4.0.
  let xmp = xmpDroits;
  if (sansLicence) {
    // Jamais le XMP du fichier : il peut encore annoncer une licence (dépôt ancien par la console).
    xmp = xmpSansLicence({
      creditText: resolveCreditLine(image.copyrightHolder),
      createur: resolveCreditHolder(image.copyrightHolder),
      ficheUrl: `https://axion-ia.com/${locale}/galerie/${slug}`,
    });
  }
  if (!xmp) {
    const titulaire = resolveCreditHolder(image.copyrightHolder);
    const date = image.publishedAt ?? image.updatedAt ?? image.createdAt;
    const licenceLibre = (licence ?? DEFAULT_LICENSE_TYPE)
      .toUpperCase()
      .replace("CC-BY-4.0", "CC BY 4.0");
    xmp = source
      ? avecLigneDeCredit(source)
      : xmpBanque({
          creditText: resolveCreditLine(image.copyrightHolder),
          createur: titulaire,
          titulaire,
          copyrightNotice: copyrightNoticeBanque(titulaire, date.getFullYear(), licenceLibre),
          licenseUrl: DEFAULT_LICENSE_URL,
          ficheUrl: `https://axion-ia.com/${locale}/galerie/${slug}`,
        });
  }

  // ── Conversion JPEG on-the-fly si demandée ────────────────────────────────────
  let contentType = "image/webp";
  let fileExtension = "webp";

  if (jpegDemande) {
    const sharp = (await import("sharp")).default;
    // Le JPG n'a pas de transparence : sans fond posé, le tour d'un logo détouré sortirait noir.
    // La conversion efface les métadonnées : le crédit est réécrit.
    outputBuffer = await sharp(buffer)
      .flatten({ background: "white" })
      .jpeg({ quality: 92 })
      .withXmp(xmp)
      .toBuffer();
    contentType = "image/jpeg";
    fileExtension = "jpg";
  } else if (lu) {
    try {
      // Original JPEG ou PNG servi sans filigrane : ré-encodé, sinon il sortirait sans crédit et
      // sous un type faux (la réponse annonce du WebP).
      if (lu.format !== "webp" && outputBuffer === buffer) {
        const sharp = (await import("sharp")).default;
        outputBuffer = await sharp(buffer).rotate().webp({ quality: 92 }).toBuffer();
      }
      // L'EXIF d'un fichier ancien peut porter « © » : retiré quand aucune licence n'est annoncée.
      if (sansLicence) outputBuffer = retirerExifWebp(outputBuffer);
      outputBuffer = ajouterXmpWebp(outputBuffer, xmp); // conteneur seul : pixels inchangés
    } catch {
      // Conteneur illisible : fichier servi tel quel.
      sansMention();
    }
  } else {
    sansMention();
  }

  // Jamais un fichier à l'ancienne licence pour une image réservée, même en repli.
  if (
    repli &&
    (reservee || sansLicence) &&
    /creativecommons|CC[ -]BY/i.test(outputBuffer.toString("latin1"))
  ) {
    return NextResponse.json({ error: "Image file unreadable" }, { status: 422 });
  }

  if (compter) suivreTelechargement(image.id, variant, ipHash, reqHeaders.get("user-agent"));

  const t = image.translations[0];
  const nomFichier = filet ? slug : (t?.slug ?? image.id);
  const filename = `${nomFichier}-${variant}.${fileExtension}`;

  return new NextResponse(new Uint8Array(outputBuffer), {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Content-Length": String(outputBuffer.length),
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store, max-age=0",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}

/** Journal et compteur, non bloquants : un échec ne fait jamais échouer un téléchargement. */
function suivreTelechargement(
  imageId: string,
  variant: VariantKey,
  ipHash: string,
  userAgent: string | null,
) {
  void prisma.imageDownloadLog
    .create({
      data: {
        imageId,
        variant,
        ipHash,
        userAgent: userAgent?.slice(0, 255) ?? "",
        downloadedAt: new Date(),
      },
    })
    .catch((err: unknown) =>
      console.error("[telecharger] téléchargement non journalisé", codeErreur(err)),
    );

  // 🔴 GEO-036 (audit GEO/AEO 2026-08-14) — ÉCRITURE BRUTE, et ce n'est pas une
  // coquetterie : `prisma.imageAsset.update()` déclenche le `@updatedAt` du
  // modèle, et `sitemaps/images-fr.xml` lit précisément `updatedAt` pour son
  // `<lastmod>`. Chaque téléchargement — donc chaque passage de robot sur les
  // 576 URLs `/telecharger` exposées par les pages galerie — réécrivait la date
  // de dernière modification de l'image. Résultat mesuré par l'audit : 7 lignes
  // bumpées en 8 h 20 de nuit, sans publication, sans seed, sans activité
  // humaine. Le signal de fraîcheur envoyé à Google devenait du bruit de crawl.
  //
  // Un `UPDATE` SQL direct ne touche QUE le compteur : `@updatedAt` est appliqué
  // par le client Prisma, pas par la base. Le compteur reste vivant (il est
  // affiché dans la console d'administration, `image-bank/_v2/OverviewV2.tsx`) et
  // la ligne éditoriale cesse d'être polluée.
  //
  // `::uuid` obligatoire : le paramètre part en texte et `id` est un UUID (sinon `uuid = text`,
  // et le compteur ne bouge jamais).
  void prisma.$executeRaw`UPDATE image_assets SET download_count = download_count + 1 WHERE id = ${imageId}::uuid`.catch(
    (err: unknown) => console.warn("[telecharger] compteur non incrémenté", codeErreur(err)),
  );
}
