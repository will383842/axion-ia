/**
 * P-sitemap-5 — pages 2 et suivantes du plan d'images « blog » (`/sitemaps/images-blog/2.xml`…).
 * Interrupteur éteint, page hors limite ou nom inattendu : 404.
 */
import { decoupageActif, numeroDePage } from "@/lib/seo/sitemap-decoupage";
import { repondreImagesBlog } from "../../../sitemap-images-blog.xml/route";

export const dynamic = "force-dynamic";
export const revalidate = 3600;

export async function GET(
  request: Request,
  { params }: { params: Promise<{ fichier: string }> },
): Promise<Response> {
  const page = numeroDePage((await params).fichier);
  if (page === null || !decoupageActif()) return new Response("Not Found", { status: 404 });
  return repondreImagesBlog(page, request);
}
