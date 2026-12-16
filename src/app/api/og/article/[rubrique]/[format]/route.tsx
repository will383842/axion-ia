// Illustration de rubrique des articles en 4:3 et 1:1 (JSON-LD Article : Google demande plusieurs
// ratios, 16:9 étant servi par `../route.tsx`). Même recette, même table fermée de rubriques :
// 9 rubriques × 2 formats, mis en cache. Aucune requête base, aucun import d'environnement.
import { RUBRIQUES, type Rubrique } from "@/lib/images/charte";
import { rendreImage } from "@/lib/images";
import { donneesIllustrationRubrique } from "@/lib/images/illustration-rubrique";
import { FORMATS_ILLUSTRATION_ARTICLE } from "@/lib/seo/illustration-article";

export const runtime = "nodejs";
export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return RUBRIQUES.flatMap((rubrique) =>
    Object.keys(FORMATS_ILLUSTRATION_ARTICLE).map((format) => ({ rubrique, format })),
  );
}

export async function GET(
  _requete: Request,
  { params }: { params: Promise<{ rubrique: string; format: string }> },
): Promise<Response> {
  const { rubrique, format } = await params;
  const nom = FORMATS_ILLUSTRATION_ARTICLE[format as keyof typeof FORMATS_ILLUSTRATION_ARTICLE];
  if (!nom) return new Response("Format inconnu", { status: 404 });
  const connue = (RUBRIQUES as readonly string[]).includes(rubrique);
  const donnees = donneesIllustrationRubrique(connue ? (rubrique as Rubrique) : "generale");
  return rendreImage("article", donnees, nom, { versionnee: false });
}
