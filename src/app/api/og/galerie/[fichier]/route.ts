/**
 * Carte de partage d'une image de la galerie : `/api/og/galerie/<slug>.jpg?v=<version>` (1200 × 630, JPEG).
 * Déclarée seulement par `og:image` et `twitter:image` de la fiche, quand le format de l'image serait coupé par les
 * réseaux. Fabriquée à la demande depuis le fichier du site, puis gardée en cache (un an à l'adresse versionnée).
 */
import fs from "node:fs/promises";
import path from "node:path";

import { imageEstUnLogo } from "@/content/galerie/classement";
import { versionCartePartage } from "@/lib/galerie/carte-partage";
import { lireAvecFiletSlug } from "@/lib/galerie/filet-slug-g9-3";
import { TRADUCTION_SANS_RETIREES } from "@/lib/galerie/images-retirees";
import { enTetesCache } from "@/lib/images/cache";
import { prisma } from "@/lib/prisma";
import { DEFAULT_LICENSE_URL } from "@/server/image-bank/constants";
import {
  estSousDroitsReserves,
  mentionDroitsReserves,
  montreLeFondateur,
} from "@/server/image-bank/droits-reserves";
import { rendreCartePartage } from "@/server/image-bank/services/carte-partage.service";
import { resolveCreditHolder } from "@/server/image-bank/services/image-seo.service";
import { getStorageBasePath, imageVersionFor } from "@/server/image-bank/utils/paths";
import { copyrightNoticeBanque, xmpBanque } from "@/server/image-bank/xmp-banque";

export const runtime = "nodejs";

const NOM = /^([a-z0-9-]{1,200})\.jpg$/;

function introuvable(): Response {
  return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
}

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
      where: { slug: slugLu, isPublished: true, AND: [TRADUCTION_SANS_RETIREES] },
      include: { image: true },
    }),
  );
  if (!ligne?.image) return introuvable();
  const image = ligne.image;
  const source = await lireFichier(image);
  if (!source) return introuvable();

  // Crédit écrit dans le fichier. Logos et images du fondateur : jamais CC BY.
  const titulaire = resolveCreditHolder(image.copyrightHolder);
  const annee = (image.publishedAt ?? image.updatedAt ?? image.createdAt).getFullYear();
  const reservee =
    estSousDroitsReserves(image) ||
    imageEstUnLogo({ slug: image.slug ?? slug, module: image.module });
  const xmp = reservee
    ? xmpBanque({
        creditText: titulaire,
        copyrightNotice: mentionDroitsReserves(titulaire, annee, "fr"),
        droitsReserves: true,
        ficheUrl: `https://axion-ia.com/fr/galerie/${slug}`,
      })
    : montreLeFondateur({ slug: image.slug ?? slug })
      ? null
      : xmpBanque({
          creditText: titulaire,
          copyrightNotice: copyrightNoticeBanque(titulaire, annee),
          licenseUrl: DEFAULT_LICENSE_URL,
          ficheUrl: `https://axion-ia.com/fr/galerie/${slug}`,
        });

  const carte = await rendreCartePartage(source, xmp);
  // Cache d'un an seulement à l'adresse que la page déclare : son contenu ne changera plus.
  const versionnee =
    new URL(requete.url).searchParams.get("v") === versionCartePartage(imageVersionFor(image));
  return new Response(new Uint8Array(carte), {
    headers: {
      "Content-Type": "image/jpeg",
      "Content-Length": String(carte.length),
      ...enTetesCache(versionnee),
    },
  });
}
