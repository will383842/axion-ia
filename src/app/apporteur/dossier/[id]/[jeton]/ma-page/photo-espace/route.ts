// Aperçu de la photo déjà déposée dans l'espace, pour « Ma page » : la photo courante DU DOSSIER du lien (id + jeton
// contrôlés AVANT toute lecture), ré-encodée en petit WebP. Jamais publique, jamais en cache ; 404 neutre sinon.

import sharp from "sharp";

import { lireDossierParLien } from "@/features/apporteurs-reseau/donnees";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { lirePhotoEspace } from "@/features/apporteurs-reseau/page-equipe-photo-espace";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SANS_CACHE = { "Cache-Control": "private, no-store" } as const;
const NON_TROUVE = () => new Response("Not found", { status: 404, headers: SANS_CACHE });

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string; jeton: string }> },
): Promise<Response> {
  const { id, jeton } = await params;
  if (id.toLowerCase() === ID_DOSSIER_EXEMPLE) return NON_TROUVE();
  const dossier = await lireDossierParLien(id, jeton);
  if (!dossier || etatDeLaPage(dossier.statut) !== "signe" || dossier.restreint) {
    return NON_TROUVE();
  }
  try {
    const photo = await lirePhotoEspace(dossier.id);
    if (!photo) return NON_TROUVE();
    const octets = await sharp(photo.octets, { limitInputPixels: 50_000_000, failOn: "error" })
      .rotate()
      .resize(512, 512, { fit: "cover" })
      .webp({ quality: 80 })
      .toBuffer();
    return new Response(new Uint8Array(octets), {
      headers: {
        "Content-Type": "image/webp",
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "same-origin",
        ...SANS_CACHE,
      },
    });
  } catch {
    return NON_TROUVE();
  }
}
