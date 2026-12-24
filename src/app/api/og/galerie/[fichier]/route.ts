/**
 * Carte de partage d'une image de la galerie : `/api/og/galerie/<slug>.jpg?v=<version>` (1200 × 630, JPEG).
 * Déclarée seulement par `og:image` et `twitter:image` de la fiche, quand le format de l'image serait coupé par les
 * réseaux. Fabriquée à la demande depuis le fichier du site, puis gardée en cache un an.
 *
 * Route publique, et chaque rendu coûte du calcul : seule l'adresse exacte déclarée par la fiche fabrique la carte.
 * Toute autre (`v` absent, périmé ou inventé, paramètre en plus) est renvoyée vers elle, sans rendu.
 */
import fs from "node:fs/promises";
import path from "node:path";

import { urlCartePartage } from "@/lib/galerie/carte-partage";
import { lireAvecFiletSlug } from "@/lib/galerie/filet-slug-g9-3";
import { TRADUCTION_SANS_RETIREES } from "@/lib/galerie/images-retirees";
import { isEnLocaleDisabled } from "@/lib/i18n/en-to-fr-redirect";
import { enTetesCache } from "@/lib/images/cache";
import { prisma } from "@/lib/prisma";
import { DEFAULT_LICENSE_URL } from "@/server/image-bank/constants";
import {
  estSansLicenceAnnoncee,
  estSousDroitsReserves,
  licenceAffichee,
  mentionDroitsReserves,
  montreLeFondateur,
} from "@/server/image-bank/droits-reserves";
import { rendreCartePartage } from "@/server/image-bank/services/carte-partage.service";
import {
  resolveCreditHolder,
  resolveCreditLine,
} from "@/server/image-bank/services/image-seo.service";
import { getStorageBasePath, imageVersionFor } from "@/server/image-bank/utils/paths";
import { copyrightNoticeBanque, xmpBanque, xmpSansLicence } from "@/server/image-bank/xmp-banque";

export const runtime = "nodejs";

const NOM = /^([a-z0-9-]{1,200})\.jpg$/;

function introuvable(): Response {
  return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
}

/** Adresse relative : derrière le proxy, l'hôte vu par la requête n'est pas celui du site. */
function renvoyer(adresse: string): Response {
  return new Response(null, {
    status: 302,
    headers: { Location: adresse, "Cache-Control": "no-store" },
  });
}

/** Image de partage générale du site : une fiche dont le fichier manque garde un aperçu. */
const REPLI = "/opengraph-image";

/** Le vrai fichier de l'image : dossier `public/` (galerie du dépôt) ou volume de la banque (images importées). */
async function lireFichier(image: { id: string; filePath: string }): Promise<Buffer | null> {
  const importee = /^\/image-bank\/|\/var\/data\//.test(image.filePath);
  const racine = importee
    ? path.resolve(getStorageBasePath(), image.id)
    : path.resolve(process.cwd(), "public");
  const nom = importee
    ? path.basename(image.filePath)
    : (image.filePath.split("?")[0] ?? "").replace(/^\/+/, "");
  const chemin = path.resolve(racine, nom);
  if (!chemin.startsWith(racine + path.sep)) return null;
  return fs.readFile(chemin).catch(() => null);
}

export async function GET(
  requete: Request,
  { params }: { params: Promise<{ fichier: string }> },
): Promise<Response> {
  const slug = NOM.exec((await params).fichier)?.[1];
  if (!slug) return introuvable();

  const { ligne } = await lireAvecFiletSlug("fr", slug, (slugLu) =>
    prisma.imageAssetTranslation.findFirst({
      where: {
        slug: slugLu,
        // Les deux langues partagent souvent le slug : une fiche dépubliée en français ne doit pas
        // ressortir par sa traduction anglaise, que le site ne sert plus.
        languageCode: { in: isEnLocaleDisabled() ? ["fr"] : ["fr", "en"] },
        isPublished: true,
        image: { deletedAt: null, isActive: true },
        AND: [TRADUCTION_SANS_RETIREES],
      },
      include: { image: true },
    }),
  );
  if (!ligne?.image) return introuvable();
  const image = ligne.image;
  const adresse = urlCartePartage("", slug, imageVersionFor(image));
  if (new URL(requete.url).search !== adresse.slice(adresse.indexOf("?"))) return renvoyer(adresse);
  const source = await lireFichier(image);
  if (!source) return renvoyer(REPLI);

  // Crédit écrit dans le fichier. Logos et images du fondateur : jamais CC BY.
  const titulaire = resolveCreditHolder(image.copyrightHolder);
  const annee = (image.publishedAt ?? image.updatedAt ?? image.createdAt).getFullYear();
  const licence = licenceAffichee({
    slug,
    slugCanonique: image.slug,
    module: image.module,
    licenseType: image.licenseType,
  });
  const reservee = estSousDroitsReserves({ licenseType: licence });
  const xmp = estSansLicenceAnnoncee({ licenseType: licence })
    ? // Image faite par IA : crédit et source seulement.
      xmpSansLicence({
        creditText: resolveCreditLine(image.copyrightHolder),
        createur: titulaire,
        ficheUrl: `https://axion-ia.com/fr/galerie/${slug}`,
      })
    : reservee
      ? xmpBanque({
          creditText: titulaire,
          copyrightNotice: mentionDroitsReserves(titulaire, annee, "fr", licence),
          droitsReserves: true,
          ficheUrl: `https://axion-ia.com/fr/galerie/${slug}`,
        })
      : montreLeFondateur({ slug: image.slug ?? slug })
        ? null
        : xmpBanque({
            // Crédit : « Axion-IA.com » ; « Axion IA SAS » reste le titulaire du copyright.
            creditText: resolveCreditLine(image.copyrightHolder),
            copyrightNotice: copyrightNoticeBanque(titulaire, annee),
            licenseUrl: DEFAULT_LICENSE_URL,
            ficheUrl: `https://axion-ia.com/fr/galerie/${slug}`,
          });

  // Fichier illisible : même repli qu'un fichier absent.
  const carte = await rendreCartePartage(source, xmp).catch((err: unknown) => {
    console.error("[og/galerie] rendu impossible :", slug, err);
    return null;
  });
  if (!carte) return renvoyer(REPLI);
  return new Response(new Uint8Array(carte), {
    headers: {
      "Content-Type": "image/jpeg",
      "Content-Length": String(carte.length),
      // Adresse versionnée : son contenu ne changera plus.
      ...enTetesCache(true),
    },
  });
}
