/**
 * P-sitemap-5 — pages 2 et suivantes du plan d'images « fr » (`/sitemaps/images-fr/2.xml`…).
 * Interrupteur éteint, page hors limite ou nom inattendu : 404.
 */
import { decoupageActif, numeroDePage } from "@/lib/seo/sitemap-decoupage";
import { repondreImagesFr } from "../../images-fr.xml/route";

export const dynamic = "force-dynamic";
export const revalidate = 3600;

export async function GET(
  request: Request,
  { params }: { params: Promise<{ fichier: string }> },
): Promise<Response> {
  const page = numeroDePage((await params).fichier);
  if (page === null || !decoupageActif()) return new Response("Not Found", { status: 404 });
  return repondreImagesFr(page, request);
}
