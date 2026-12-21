/**
 * Sert un fichier de la banque d'images (`/image-bank/<uuid>/<fichier>`).
 *
 * Décision D3 (Will) — le cache long n'est JAMAIS posé sur une adresse stable :
 *  - URL avec empreinte de contenu (`?v=<hash>`) → `Cache-Control: public,
 *    max-age=31536000, immutable` : le contenu de cette adresse ne changera pas,
 *    une image modifiée prend une nouvelle adresse (cf. `imageVersionFor`) ;
 *  - URL nue (anciens liens, partages) → `public, max-age=3600`, sans
 *    `immutable`, pour qu'un changement de fichier soit revalidé en une heure.
 *
 * Le routage public de `/image-bank/*` peut aussi être assuré en amont (Caddy /
 * CDN, cf. ADR 0042) ; quand la requête atteint Next, c'est cette route qui
 * applique la règle, et c'est la même quel que soit le variant demandé.
 */

import { readFile, stat } from "node:fs/promises";
import { basename, join } from "node:path";

import {
  slugEstPhotoFondateurHorsGoogle,
  X_ROBOTS_FICHIER_PHOTO_FONDATEUR,
} from "@/content/galerie/photos-fondateur-hors-google";
import {
  getStorageBasePath,
  imageCacheControl,
  MARQUEUR_EPINGLE,
} from "@/server/image-bank/utils/paths";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CONTENT_TYPES: Record<string, string> = {
  webp: "image/webp",
  avif: "image/avif",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
};

/** Variants produits par le pipeline d'import (jamais l'original). */
const NOM_VARIANT = /^(?:image-(?:sm|md|lg|xl)|thumb|og|square)\.(?:webp|avif|jpg|jpeg|png)$/i;

/**
 * Nom parlant des images d'ÉPINGLE : `<nom>-(sm|md|lg|xl|thumb|og).(webp|avif)`. Accepté
 * seulement si l'asset est de `sourceType = 'epingle'` ET que son slug vaut `<nom>-<id[0..8]>`
 * (le nom ne se devine donc pas) ; le fichier servi est le variant du pipeline.
 */
const NOM_PARLANT = /^([a-z0-9-]{3,80})-(sm|md|lg|xl|thumb|og)\.(webp|avif)$/;

/** Un identifiant de dossier est un uuid : testé AVANT toute requête (base ou disque). */
const ID_DOSSIER = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Cache d'une image d'épingle : un jour, jamais `immutable` (elle peut être retirée ou remplacée). */
const CACHE_EPINGLE = "public, max-age=86400";

function introuvable(): Response {
  return new Response("Not found", {
    status: 404,
    headers: { "Cache-Control": "no-store" },
  });
}

/** Vrai si l'une des traductions de l'image porte un slug de photo du fondateur. */
async function estPhotoFondateur(id: string): Promise<boolean> {
  try {
    const { prisma } = await import("@/lib/prisma");
    const lignes = await prisma.imageAssetTranslation.findMany({
      where: { imageId: id },
      select: { slug: true },
    });
    return lignes.some((l) => slugEstPhotoFondateurHorsGoogle(l.slug));
  } catch {
    return false;
  }
}

async function servir(
  request: Request,
  params: Promise<{ id: string; file: string }>,
): Promise<Response> {
  const { id, file } = await params;
  const nom = basename(file);

  if (!ID_DOSSIER.test(id) || nom !== file) return introuvable();

  const dossier = join(getStorageBasePath(), id);
  let nomDisque = nom;
  let epingle = false;
  const parlant = NOM_VARIANT.test(nom) ? null : NOM_PARLANT.exec(nom);
  if (!NOM_VARIANT.test(nom) && !parlant) return introuvable();

  // Une image d'épingle retirée (`isActive = false`) ne se sert plus, quelle que soit la forme du
  // nom. Les autres images ne coûtent qu'un `stat` du marqueur : aucune requête ajoutée.
  const marquee = parlant
    ? true
    : await stat(join(dossier, MARQUEUR_EPINGLE)).then(
        () => true,
        () => false,
      );
  if (marquee) {
    try {
      const { prisma } = await import("@/lib/prisma");
      const asset = await prisma.imageAsset.findUnique({
        where: { id },
        select: { slug: true, sourceType: true, isActive: true },
      });
      if (parlant) {
        const [, base] = parlant as unknown as [string, string];
        if (
          !asset ||
          asset.sourceType !== "epingle" ||
          asset.slug !== `${base}-${id.slice(0, 8)}`
        ) {
          return introuvable();
        }
      }
      if (asset?.sourceType === "epingle") {
        if (!asset.isActive) return introuvable();
        epingle = true;
      }
    } catch {
      // Base injoignable : jamais une 500 ici.
      return introuvable();
    }
  }
  // Photo du fondateur cachée de Google : l'en-tête `noindex` part avec le fichier. Une seule
  // lecture par fichier (traductions de l'image) ; base injoignable => fichier servi sans
  // l'en-tête (jamais une 500 : l'image reste lisible, la fiche reste en `noindex`).
  const photoFondateur = await estPhotoFondateur(id);
  if (parlant) {
    const [, , variante, ext] = parlant as unknown as [string, string, string, string];
    nomDisque =
      variante === "thumb" || variante === "og" ? `${variante}.${ext}` : `image-${variante}.${ext}`;
  }

  let octets: Buffer;
  try {
    octets = await readFile(join(dossier, nomDisque));
  } catch {
    return introuvable();
  }

  const ext = nomDisque.slice(nomDisque.lastIndexOf(".") + 1).toLowerCase();
  return new Response(new Uint8Array(octets), {
    status: 200,
    headers: {
      "Content-Type": CONTENT_TYPES[ext] ?? "application/octet-stream",
      "Content-Length": String(octets.length),
      "Cache-Control": epingle ? CACHE_EPINGLE : imageCacheControl(request.url),
      "X-Content-Type-Options": "nosniff",
      ...(photoFondateur ? { "X-Robots-Tag": X_ROBOTS_FICHIER_PHOTO_FONDATEUR } : {}),
    },
  });
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string; file: string }> },
): Promise<Response> {
  return servir(request, params);
}

export async function HEAD(
  request: Request,
  context: { params: Promise<{ id: string; file: string }> },
): Promise<Response> {
  const response = await servir(request, context.params);
  return new Response(null, { status: response.status, headers: response.headers });
}
