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

import { readFile } from "node:fs/promises";
import { basename, join } from "node:path";

import { getStorageBasePath, imageCacheControl } from "@/server/image-bank/utils/paths";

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

/** Un identifiant de dossier est un uuid — on refuse tout séparateur. */
const ID_DOSSIER = /^[A-Za-z0-9_-]+$/;

function introuvable(): Response {
  return new Response("Not found", {
    status: 404,
    headers: { "Cache-Control": "no-store" },
  });
}

async function servir(
  request: Request,
  params: Promise<{ id: string; file: string }>,
): Promise<Response> {
  const { id, file } = await params;
  const nom = basename(file);

  if (!ID_DOSSIER.test(id) || nom !== file || !NOM_VARIANT.test(nom)) {
    return introuvable();
  }

  let octets: Buffer;
  try {
    octets = await readFile(join(getStorageBasePath(), id, nom));
  } catch {
    return introuvable();
  }

  const ext = nom.slice(nom.lastIndexOf(".") + 1).toLowerCase();
  return new Response(new Uint8Array(octets), {
    status: 200,
    headers: {
      "Content-Type": CONTENT_TYPES[ext] ?? "application/octet-stream",
      "Content-Length": String(octets.length),
      "Cache-Control": imageCacheControl(request.url),
      "X-Content-Type-Options": "nosniff",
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
