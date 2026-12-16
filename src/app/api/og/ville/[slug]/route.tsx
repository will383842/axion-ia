// Carte de partage (1200 × 675, zone sûre 1200 × 630) d'une page ville : « L'IA pour les entreprises
// de <ville> », la carte de France et le cachet de la ville. Servie à /api/og/ville/<slug>, rendue
// par le module d'images (`@/lib/images`, rôle « ville »). Le nom vient du catalogue
// (`getVilleCore(slug).nameFr`, jamais fabriqué depuis le slug) : aucune base, aucune signature,
// aucune clé. Runtime Node : polices lues par `readFile`. Slug inconnu : 404, jamais une carte au
// nom d'une ville inventée.
import { getVilleCore } from "@/content/villes/core";
import { nomDepartement } from "@/content/villes/journee-ia-locale";
import { rendreImage } from "@/lib/images";

export const runtime = "nodejs";

const CACHE = "public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ slug: string }> },
): Promise<Response> {
  const { slug } = await params;
  const ville = getVilleCore(slug);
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
