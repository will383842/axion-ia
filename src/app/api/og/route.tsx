// Ancienne route d'aperçu `/api/og?title=…` : gardée VIVANTE pour les liens déjà indexés ou partagés,
// mais elle rend désormais la carte « marque » du système d'images de la charte (fond encre, un mot
// du titre coloré et souligné, pied « Axion-IA.com »). L'ancien rendu crème (fond clair, pied sans « .com ») n'existe
// plus. Les paramètres `accent` et `eyebrow` d'autrefois sont acceptés et ignorés.
//
// Le titre est libre dans l'URL : il passe les règles de contenu de la charte (8 mots au plus, ni
// chiffre, ni prix, ni mot interdit). S'il ne les passe pas, `rendreImage` rend la carte « marque »
// neutre, sans cache immuable. Plus aucune page du site n'émet cette URL : les pages utilisent
// `/api/og/carte/page/<chemin>` (voir `src/lib/seo/carte-par-chemin.ts`).
import { rendreImage } from "@/lib/images";
import { accentLibre, titreLibre } from "@/lib/images/titre-libre";

export const runtime = "nodejs";

export async function GET(req: Request): Promise<Response> {
  const titre = titreLibre(new URL(req.url).searchParams.get("title"));
  const accent = accentLibre(titre);
  // Pas de `v=` sur ces URL : jamais de cache immuable (la carte suit la charte si elle change).
  const rendu = await rendreImage("marque", accent ? { titre, accent } : { titre }, "partage", {
    versionnee: false,
  });
  // Le rendu est une fonction pure de `title` : le CDN peut le garder (GEO-058), sans `immutable`.
  return new Response(rendu.body, {
    status: rendu.status,
    headers: {
      "Content-Type": rendu.headers.get("Content-Type") ?? "image/png",
      "Cache-Control": "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400",
    },
  });
}
