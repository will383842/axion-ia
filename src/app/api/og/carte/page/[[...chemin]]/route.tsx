// Carte d'aperçu par défaut d'une page : /api/og/carte/page/<chemin sans locale>?v=<version>.
// Déterministe : le rôle et le titre sont résolus ici, côté serveur, depuis le chemin (nom de la
// ville depuis les données du site, titre d'un article depuis sa source de contenu). Jamais de texte
// lu dans l'URL. Aucune signature, aucune clé : les pages pré-rendues portent cette URL telle quelle.
// Chemin inconnu : carte « marque » neutre (200), sans cache immuable. Runtime nodejs (polices et
// logo lus par readFile). Aucun import de @/env.
import { rendreImage } from "@/lib/images";
import { estVersionneeCartePage } from "@/lib/images/cache";
import { SCHEMAS } from "@/lib/images/regles";
import { carteDuChemin } from "@/lib/seo/carte-par-chemin";
import { titreArticleDuChemin } from "@/lib/seo/titre-article-par-chemin";

export const runtime = "nodejs";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ chemin?: string[] }> },
): Promise<Response> {
  const { chemin } = await params;
  const segments = chemin ?? [];
  const carte = carteDuChemin(segments);
  let donnees = carte.donnees as Record<string, unknown>;
  let versionnee = estVersionneeCartePage(new URL(request.url).searchParams.get("v"));
  let repli = !carte.reconnu;

  // Page d'article : la carte porte le titre de l'article, lu dans la source de contenu. Un titre
  // qui change doit se voir : jamais de cache immuable sur ces cartes. Si le titre est introuvable
  // ou refusé par les règles de la charte, on sert la carte de la rubrique, sans cache immuable.
  if (carte.reconnu && carte.role === "article") {
    const article = await titreArticleDuChemin(segments);
    if (article.article) {
      versionnee = false;
      const propre = {
        ...donnees,
        ...(article.titre ? { titre: article.titre } : {}),
        ...(article.accent ? { accent: article.accent } : {}),
      };
      if (article.titre && SCHEMAS.article.safeParse(propre).success) donnees = propre;
      else repli = true;
    }
  }
  return rendreImage(carte.role, donnees as never, "partage", { versionnee, repli });
}
