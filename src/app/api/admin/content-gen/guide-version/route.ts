/**
 * GET /api/admin/content-gen/guide-version?version=v2.0-xxxxxxxx[&page=&limite=&jours=]
 *
 * Articles produits avec une version du Guide de conviction (lecture seule, jamais le corps).
 * Auth : admin uniquement (session NextAuth).
 */

import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/auth";
import { FORMAT_VERSION_GUIDE } from "@/server/content-gen/brand/version-guide";
import { rechercherParVersionGuide } from "@/server/content-gen/provenance/recherche-par-version-guide";

export const dynamic = "force-dynamic";

/** Entier strictement positif, borné ; sinon `undefined` (valeur par défaut de la recherche). */
function entier(valeur: string | null, max: number): number | undefined {
  if (!valeur || !/^\d+$/.test(valeur)) return undefined;
  const n = Number(valeur);
  return n >= 1 ? Math.min(n, max) : undefined;
}

export async function GET(req: NextRequest): Promise<NextResponse> {
  const session = await auth();
  const role = (session?.user as { role?: string } | undefined)?.role;
  if (!session?.user || (role !== "admin" && role !== "super_admin")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const params = req.nextUrl.searchParams;
  const version = params.get("version") ?? "";
  if (!FORMAT_VERSION_GUIDE.test(version)) {
    return NextResponse.json({ error: "version mal formée" }, { status: 400 });
  }

  const page = entier(params.get("page"), 10_000);
  const limite = entier(params.get("limite"), 100);
  const jours = entier(params.get("jours"), 365);
  const resultat = await rechercherParVersionGuide({
    version,
    ...(page ? { page } : {}),
    ...(limite ? { limite } : {}),
    ...(jours ? { jours } : {}),
  });

  return NextResponse.json(resultat, { status: 200, headers: { "Cache-Control": "no-store" } });
}
