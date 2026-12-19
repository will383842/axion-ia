// Spécimens PDF de la refonte 2027 (charte v2) — route console, jamais publique.
//
// Lot P0 : montre les pièces v2027 AVANT toute bascule, avec des données fictives et le filigrane
// « SPÉCIMEN » sur chaque page. Rien de ce que sert cette route n'est émis à un client.
//
// Verrous, dans cet ordre :
//   1. SESSION et RÔLE admin (comme `api/qualiopi/devis/[id]/apercu`) : 401 hors session, 403 sinon.
//      401 en texte, pas une redirection : un `Location:` livrerait le préfixe secret de la console ;
//   2. LISTE BLANCHE : `piece` doit être une clé de `SPECIMENS_V2027` (jamais un chemin construit) ;
//   3. aucune mise en cache (`no-store`), aucune indexation (`X-Robots-Tag`).
import { NextResponse, type NextRequest } from "next/server";

import { auth } from "@/auth";
import { enTeteContentDisposition, CONSULTATION } from "@/lib/content-disposition";
import { avecFiligraneApercu } from "@/server/qualiopi/documents/apercu-filigrane";
import { renderPdfToBuffer } from "@/server/qualiopi/documents/render";
import {
  SPECIMENS_V2027,
  specimenConnu,
} from "@/server/qualiopi/documents/templates/v2027/specimens";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PRIVE = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow",
} as const;

function texte(status: number, message: string): NextResponse {
  return new NextResponse(message, {
    status,
    headers: { ...PRIVE, "Content-Type": "text/plain; charset=utf-8" },
  });
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ piece: string }> },
): Promise<NextResponse> {
  const session = await auth();
  if (!session?.user) return texte(401, "Unauthorized");
  const role = (session.user as { role?: string }).role;
  if (role !== "admin" && role !== "super_admin") return texte(403, "Forbidden");

  const { piece } = await params;
  if (!/^[a-z0-9-]{1,40}$/.test(piece) || !specimenConnu(piece)) return texte(404, "Not found");

  const element = avecFiligraneApercu(SPECIMENS_V2027[piece]!(), "SPÉCIMEN");
  const { buffer } = await renderPdfToBuffer(element);

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      ...PRIVE,
      "Content-Type": "application/pdf",
      "Content-Disposition": enTeteContentDisposition(CONSULTATION, `specimen-${piece}.pdf`),
    },
  });
}
