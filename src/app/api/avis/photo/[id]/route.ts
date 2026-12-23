// Sert la photo publique optimisée d'un avis client.
// Route sous /api/* → exclue du proxy next-intl. Autorisée au crawl dans robots.ts
// (`/api/avis/photo/`) pour l'indexation Google Images. Cache 1 h (non immuable : la bascule du bouton doit prendre effet).

import { readReviewPhotoPublic } from "@/server/reviews/photo-storage";
import { avisPublies } from "@/server/reviews/presence";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  // Bouton général éteint (ou moins de 3 avis) : plus aucune photo d'avis n'est servie.
  if (!(await avisPublies())) return new Response("Not found", { status: 404 });
  const { id } = await params;
  const clean = id.replace(/\.webp$/i, "").replace(/[^a-z0-9-]/gi, "");
  const buf = await readReviewPhotoPublic(clean);
  if (!buf) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "public, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
