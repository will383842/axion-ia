// Images du kit réseaux sociaux : `/api/og/kit/<format>?role=…&d=…&v=…&s=…` (format : carre, portrait-4-5,
// story, epingle, miniature, ou dimensions `1080x1350`). Mêmes URL signées que le module d'images : sans
// signature valide, la carte « marque » neutre est rendue. Poids borné à 300 Ko (`rendreImageKit`).
import { enTetesCache } from "@/lib/images/cache";
import { formatKit, rendreImageKit } from "@/lib/images/kit";
import { lireUrlImage } from "@/lib/images/url";

export const runtime = "nodejs";

export async function GET(
  requete: Request,
  contexte: { params: Promise<{ format: string }> },
): Promise<Response> {
  const { format } = await contexte.params;
  const f = formatKit(format);
  if (!f) return new Response("Format inconnu.", { status: 404 });
  const url = new URL(requete.url);
  const p = lireUrlImage(url.searchParams.get("role") ?? "", url.searchParams);
  const image = await rendreImageKit(p.role, p.donnees as never, f.format);
  return new Response(new Uint8Array(image.octets), {
    status: 200,
    headers: { "Content-Type": image.typeMime, ...enTetesCache(p.versionnee && !p.repli) },
  });
}
