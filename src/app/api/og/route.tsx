// Ancienne route d'aperçu `/api/og?title=…` : gardée VIVANTE pour les liens déjà indexés ou partagés,
// mais elle n'écrit plus aucun texte libre. Le paramètre `title` (et tout autre paramètre) est ignoré :
// la route sert toujours la même carte « marque » neutre du système d'images de la charte (fond
// ivoire, titre par défaut, pied « Axion-IA.com »), avec un cache long. Ce qui vient de l'URL ne
// s'écrit jamais sous le logo.
//
// Plus aucune page du site n'émet cette URL : les pages utilisent `/api/og/carte/page/<chemin>`
// (voir `src/lib/seo/carte-par-chemin.ts`), dont le titre est lu côté serveur.
import { rendreImage } from "@/lib/images";

export const runtime = "nodejs";

export async function GET(): Promise<Response> {
  // Aucune donnée : ni `Request`, ni paramètre n'entrent dans le rendu.
  const rendu = await rendreImage("marque", {}, "partage", { versionnee: false });
  return new Response(rendu.body, {
    status: rendu.status,
    headers: {
      "Content-Type": rendu.headers.get("Content-Type") ?? "image/png",
      // La carte est la même pour toute requête : une semaine chez le navigateur, un mois en CDN.
      "Cache-Control": "public, max-age=604800, s-maxage=2592000, stale-while-revalidate=86400",
    },
  });
}
