// Illustration de rubrique des articles (cartes du blog et image de partage) : PNG 1200 × 675,
// zone sûre 1200 × 630, rendu par le système d'images (`@/lib/images`). Aucun texte libre ici :
// le titre est le libellé de la rubrique (table fermée), donc 9 images au total, mises en cache.
// Aucune requête base, aucun import d'environnement : se génère avec les stubs de build.
import { RUBRIQUES, type Rubrique } from "@/lib/images/charte";
import { rendreImage } from "@/lib/images";
import { donneesIllustrationRubrique } from "@/lib/images/illustration-rubrique";

export const runtime = "nodejs";
export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return RUBRIQUES.map((rubrique) => ({ rubrique }));
}

export async function GET(
  _requete: Request,
  { params }: { params: Promise<{ rubrique: string }> },
): Promise<Response> {
  const { rubrique } = await params;
  const connue = (RUBRIQUES as readonly string[]).includes(rubrique);
  const donnees = donneesIllustrationRubrique(connue ? (rubrique as Rubrique) : "generale");
  return rendreImage("article", donnees, "partage", { versionnee: false });
}
