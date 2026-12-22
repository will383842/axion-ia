// Carte d'aperçu par défaut d'une page : /api/og/carte/page/<chemin sans locale>?v=<version>.
// Déterministe : le rôle et le titre sont résolus ici, côté serveur, depuis le chemin (nom de la
// ville depuis les données du site). Aucune signature, aucune clé : les pages pré-rendues au build
// portent cette URL telle quelle. Chemin inconnu : carte « marque » neutre (200), sans cache
// immuable. Runtime nodejs (polices et logo lus par readFile). Aucun import de @/env.
import { rendreImage } from "@/lib/images";
import { estVersionneeCartePage } from "@/lib/images/cache";
import { carteDuChemin } from "@/lib/seo/carte-par-chemin";

export const runtime = "nodejs";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ chemin?: string[] }> },
): Promise<Response> {
  const { chemin } = await params;
  const carte = carteDuChemin(chemin ?? []);
  const versionnee = estVersionneeCartePage(new URL(request.url).searchParams.get("v"));
  return rendreImage(carte.role, carte.donnees as never, "partage", {
    versionnee,
    repli: !carte.reconnu,
  });
}
