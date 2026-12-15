// Carte de partage (1200 × 675, zone sûre 1200 × 630) d'une page ville : « Axion-IA.com à <ville> »,
// le département, la carte de France en brique. Servie à /api/og/ville/<slug>, rendue par le module
// d'images (`@/lib/images`, rôle « ville »). Aucune requête base : lecture statique du catalogue des
// villes, l'image se génère donc avec les stubs de build. Runtime Node : polices lues par `readFile`.
// Slug inconnu : 404 (jamais une carte au nom d'une ville inventée).
import { rendreImage } from "@/lib/images";
import { nomDepartement } from "@/content/villes/journee-ia-locale";
import { getVille } from "@/content/villes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CACHE = "public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800";

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ville = getVille(slug);
  if (!ville) {
    return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  const reponse = await rendreImage("ville", {
    ville: ville.nameFr,
    departement: nomDepartement(ville),
  });
  const headers = new Headers(reponse.headers);
  headers.set("Cache-Control", CACHE);
  return new Response(reponse.body, { status: reponse.status, headers });
}
