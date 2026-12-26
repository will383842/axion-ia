/**
 * Réseau d'apporteurs — le PDF d'une facture REÇUE (lot 4-F1), pour la console.
 *
 *   /apporteurs/commissions/facture-recue?id=<uuid>
 *
 * Lecture seule, rôle « facturer ». La clé de stockage est relue sur la ligne, jamais saisie. Une facture
 * acceptée, même retirée ensuite, reste lisible même interrupteur éteint.
 */

import { NextResponse, type NextRequest } from "next/server";

import { auth } from "@/auth";
import { lireContenuPiece } from "@/features/apporteurs-reseau/pieces-chiffrement";
import { primesSurFactureActives } from "@/features/apporteurs-reseau/interrupteur-primes-sur-facture";
import { prisma } from "@/lib/prisma";
import { getObjectBufferR2 } from "@/lib/r2-storage";
import { peutEngager } from "@/server/auth/habilitations";
import { refuserSiHorsConsole } from "@/server/auth/garde-route-console";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ locale: string; adminPrefix: string }> },
): Promise<NextResponse> {
  const horsConsole = await refuserSiHorsConsole(params);
  if (horsConsole) return horsConsole;
  const session = await auth();
  if (!session?.user?.id) return new NextResponse("Non connecté.", { status: 401 });
  if (!peutEngager((session.user as { role?: string }).role, "facturer"))
    return new NextResponse("Accès refusé.", { status: 403 });

  const id = req.nextUrl.searchParams.get("id") ?? "";
  if (!UUID.test(id)) return new NextResponse("Facture inconnue.", { status: 400 });
  const f = await prisma.apporteurFactureRecue.findUnique({
    where: { id },
    select: { cleR2: true, statut: true },
  });
  // Acceptée ou retirée : pièce gardée dix ans, lisible même interrupteur éteint.
  const gardee = f?.statut === "conforme" || f?.statut === "retiree";
  if (!f?.cleR2 || (!primesSurFactureActives() && !gardee))
    return new NextResponse("Facture introuvable.", { status: 404 });
  const stocke = await getObjectBufferR2(f.cleR2);
  if (!stocke) return new NextResponse("Fichier indisponible.", { status: 404 });
  return new NextResponse(new Uint8Array(lireContenuPiece(stocke)), {
    status: 200,
    headers: {
      "content-type": "application/pdf",
      "content-disposition": 'inline; filename="facture-recue.pdf"',
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
