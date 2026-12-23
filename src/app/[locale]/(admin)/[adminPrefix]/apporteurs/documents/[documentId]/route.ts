// « Voir / télécharger » un document joint aux e-mails des apporteurs — route ADMIN authentifiée
// uniquement. Le PDF vit sur le stockage privé : aucune adresse publique, aucune clé au navigateur ;
// le serveur contrôle la session et le rôle, puis sert le fichier en flux.

import { NextResponse } from "next/server";

import { auth } from "@/auth";
import { cleAServir } from "@/features/apporteurs-reseau/documents-annexes-console";
import { fluxTelechargementR2 } from "@/lib/r2-storage";
import { refuserSiHorsConsole } from "@/server/auth/garde-route-console";
import { peutEngager } from "@/server/auth/habilitations";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ locale: string; adminPrefix: string; documentId: string }> },
): Promise<NextResponse> {
  const horsConsole = await refuserSiHorsConsole(params);
  if (horsConsole) return horsConsole;
  const session = await auth();
  if (!session?.user?.id) return new NextResponse("Non connecté.", { status: 401 });
  const role = (session.user as { role?: string }).role;
  if (!peutEngager(role, "contresigner")) return new NextResponse("Accès refusé.", { status: 403 });

  const { documentId } = await params;
  const sha = new URL(req.url).searchParams.get("version");
  const cible = await cleAServir(documentId, sha);
  if (!cible) return new NextResponse("Document introuvable.", { status: 404 });
  const flux = await fluxTelechargementR2(cible.cle).catch(() => null);
  if (!flux) return new NextResponse("Fichier indisponible. Réessayez plus tard.", { status: 404 });

  return new NextResponse(flux, {
    headers: {
      "Content-Type": "application/pdf",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": `inline; filename="${cible.nomFichier}"`,
      "Cache-Control": "private, no-store",
      "Content-Security-Policy": "sandbox",
      "X-Robots-Tag": "noindex",
    },
  });
}
