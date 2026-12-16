/**
 * GET /api/refonte/apercu?on=1|0 : active / désactive l'aperçu de la refonte 2027 (draftMode de Next).
 *
 * Réservé à l'admin : même contrôle que `src/app/api/admin/**` (`auth()` de `@/auth`, rôle admin ou
 * super_admin). Sans session → 401 ; connecté sans rôle admin → 403. Aucun cookie n'est posé dans ces cas.
 * Réponse toujours `noindex`, jamais mise en cache. Redirige ensuite vers /fr.
 */
import { cookies, draftMode } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/auth";

export const dynamic = "force-dynamic";

const ENTETES = {
  "Cache-Control": "no-store",
  "X-Robots-Tag": "noindex, nofollow",
} as const;

export async function GET(request: NextRequest): Promise<NextResponse> {
  // Un GET change un état : refus des navigations venues d'un autre site (anti-CSRF).
  if (request.headers.get("sec-fetch-site") === "cross-site") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403, headers: ENTETES });
  }
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: ENTETES });
  }
  const role = (session.user as { role?: string }).role;
  if (role !== "admin" && role !== "super_admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403, headers: ENTETES });
  }

  const on = request.nextUrl.searchParams.get("on");
  if (on !== "1" && on !== "0") {
    return NextResponse.json(
      { error: "Paramètre on=1 ou on=0 requis" },
      { status: 400, headers: ENTETES },
    );
  }

  const brouillon = await draftMode();
  if (on === "1") {
    brouillon.enable();
    // Next pose ce cookie en SameSite=None : on le repose en Lax, durée de 8 h.
    const jar = await cookies();
    const valeur = jar.get("__prerender_bypass")?.value;
    if (valeur) {
      jar.set({
        name: "__prerender_bypass",
        value: valeur,
        httpOnly: true,
        secure: true,
        sameSite: "lax",
        path: "/",
        maxAge: 8 * 3600,
      });
    }
  } else {
    brouillon.disable();
  }

  // Chemin relatif fixe : jamais d'adresse prise dans la requête (pas de redirection ouverte).
  return new NextResponse(null, { status: 307, headers: { ...ENTETES, Location: "/fr" } });
}
