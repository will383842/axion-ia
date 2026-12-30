/**
 * Réseau d'apporteurs — le PDF d'une facture REÇUE (lot 4-F1), pour la console.
 *
 *   /apporteurs/commissions/facture-recue?id=<uuid>
 *
 * Lecture seule, rôle « facturer ». La clé de stockage est relue sur la ligne, jamais saisie. Une facture
 * acceptée, même retirée ensuite, reste lisible même interrupteur éteint.
 */

import { createHash } from "node:crypto";

import { NextResponse, type NextRequest } from "next/server";

import { auth } from "@/auth";
import { lireContenuPiece } from "@/features/apporteurs-reseau/pieces-chiffrement";
import { primesSurFactureActives } from "@/features/apporteurs-reseau/interrupteur-primes-sur-facture";
import { signalerErreurReseau } from "@/features/apporteurs-reseau/signaler";
import { prisma } from "@/lib/prisma";
import { getObjectBufferR2 } from "@/lib/r2-storage";
import { peutEngager } from "@/server/auth/habilitations";
import { refuserSiHorsConsole } from "@/server/auth/garde-route-console";
import { MESSAGE_TROP_GROS, verifierAvantUsage } from "@/server/securite/fichiers-a-controler";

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
    select: { cleR2: true, statut: true, sha256: true, apporteurId: true },
  });
  // Acceptée ou retirée : pièce gardée dix ans, lisible même interrupteur éteint.
  const gardee = f?.statut === "conforme" || f?.statut === "retiree";
  if (!f?.cleR2 || (!primesSurFactureActives() && !gardee))
    return new NextResponse("Facture introuvable.", { status: 404 });
  const stocke = await getObjectBufferR2(f.cleR2);
  if (!stocke) return new NextResponse("Fichier indisponible.", { status: 404 });
  let octets: Uint8Array<ArrayBuffer>;
  try {
    octets = new Uint8Array(lireContenuPiece(stocke));
  } catch (err) {
    signalerErreurReseau("facture reçue : fichier illisible", err);
    return new NextResponse("Fichier illisible : redemandez la facture.", { status: 502 });
  }
  // Le fichier servi est celui qui a été contrôlé, ou rien.
  if (createHash("sha256").update(octets).digest("hex") !== f.sha256) {
    signalerErreurReseau(
      "facture reçue : empreinte différente",
      new Error("le fichier stocké n'est plus celui qui a été contrôlé"),
    );
    return new NextResponse("Fichier différent de la facture contrôlée.", { status: 502 });
  }
  // Reçue pendant une panne d'antivirus : servie seulement après un verdict sain.
  const controle = await verifierAvantUsage("ApporteurFactureRecue", id, async () => octets);
  if (controle === "infecte")
    return new NextResponse("L'antivirus a trouvé un risque dans ce fichier.", { status: 409 });
  if (controle === "trop_gros") return new NextResponse(MESSAGE_TROP_GROS, { status: 409 });
  if (controle === "muet")
    return new NextResponse(
      "La vérification antivirus est momentanément indisponible. Réessayez dans quelques minutes.",
      { status: 503 },
    );
  // Trace d'accès : sans elle, le document s'ouvre quand même.
  await prisma.activityLog
    .create({
      data: {
        adminUserId: session.user.id,
        action: "prime.facture_ouverte",
        targetType: "apporteur_facture_recue",
        targetId: id,
        changes: { apporteurId: f.apporteurId },
      },
    })
    .catch((err: unknown) => signalerErreurReseau("facture reçue : trace d'ouverture", err));
  return new NextResponse(octets, {
    status: 200,
    headers: {
      "content-type": "application/pdf",
      "content-disposition": 'inline; filename="facture-recue.pdf"',
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
