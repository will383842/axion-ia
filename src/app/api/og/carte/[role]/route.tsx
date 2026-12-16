// Carte signée du système d'images (appelants qui portent leurs données : kit, lots) : /api/og/carte/<rôle>?d=…&v=…&s=<HMAC>.
// Signature absente ou fausse, rôle inconnu, données refusées : carte « marque » neutre (200),
// jamais d'erreur. Runtime nodejs (polices et logo lus par readFile). Aucun import de @/env.
import { lireUrlImage, rendreImage } from "@/lib/images";

export const runtime = "nodejs";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ role: string }> },
): Promise<Response> {
  const { role } = await params;
  const lu = lireUrlImage(role, new URL(request.url).searchParams);
  return rendreImage(lu.role, lu.donnees as never, "partage", {
    versionnee: lu.versionnee,
    repli: lu.repli,
  });
}
