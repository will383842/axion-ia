// Carte d'aperçu par défaut (convention Next `opengraph-image`) : la carte « marque » du système
// d'images, rendue en runtime nodejs (polices Manrope/Fraunces lues par readFile). Aucun import de
// `@/env` ni de `@/lib/brand` (cause du 502 d'avril 2026). Les pages portant leur propre
// `openGraph.images` n'utilisent pas ce fichier.
import { ALT_NEUTRE, rendreImage } from "@/lib/images";
import { OG_IMAGE_LARGEUR, OG_IMAGE_HAUTEUR } from "@/lib/og-format";

export const runtime = "nodejs";

export const alt = ALT_NEUTRE;

export const size = { width: OG_IMAGE_LARGEUR, height: OG_IMAGE_HAUTEUR };

export const contentType = "image/png";

export default async function OpengraphImage(): Promise<Response> {
  return rendreImage("marque", {}, "partage", { versionnee: false });
}
