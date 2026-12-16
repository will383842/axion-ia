// Cartes d'image à contenu fixe (services, offres, événement) : `/api/og/images/<slug>?v=<version>`.
// Le contenu vient de `src/lib/images/cartes.ts`, jamais de l'URL : un slug inconnu rend 404.
import { rendreImage } from "@/lib/images";
import { CARTES, estSlugCarte } from "@/lib/images/cartes";
import { IMAGES_VERSION } from "@/lib/images/cache";

export const runtime = "nodejs";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ slug: string }> },
): Promise<Response> {
  const { slug } = await params;
  if (!estSlugCarte(slug)) {
    return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  const c = CARTES[slug];
  const versionnee = new URL(req.url).searchParams.get("v") === IMAGES_VERSION;
  return rendreImage(c.role, c.donnees as never, "partage", { versionnee });
}
