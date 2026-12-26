/**
 * L'avenant 2.8 d'un apporteur (ou `?quel=contrat` / `?quel=preuve`), en PDF, depuis la console (lot S3). Le PDF est généré par le
 * lot S5 (`pdfCle`) ; tant qu'il n'existe pas, la route rend 404.
 */

import { NextResponse } from "next/server";

import { auth } from "@/auth";
import type { PieceAvenant } from "@/features/apporteurs-reseau/avenant/noms-pieces";
import {
  lirePdfAvenant,
  versionCibleDeLaPiece,
} from "@/features/apporteurs-reseau/avenant/console";
import { refuserSiHorsConsole } from "@/server/auth/garde-route-console";
import { peutEngager } from "@/server/auth/habilitations";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NOMS_FICHIER: Record<PieceAvenant, string> = {
  avenant: "avenant-apporteur-2-8.pdf",
  contrat: "contrat-apporteur-2-8.pdf",
  preuve: "preuve-acceptation-avenant.pdf",
  fiche: "fiche-des-commissions-jointe.pdf",
};

/** Avenant n° 4 : des noms qui disent la bonne version. Les autres avenants gardent les noms d'avant. */
const NOMS_FICHIER_2_13: Record<PieceAvenant, string> = {
  avenant: "avenant-4-apporteur-2-13.pdf",
  contrat: "contrat-apporteur-2-13.pdf",
  preuve: "preuve-acceptation-avenant-4.pdf",
  fiche: "fiche-des-commissions-avenant-4.pdf",
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function refus(statut: number, texte: string): NextResponse {
  return new NextResponse(texte, {
    status: statut,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "private, no-store" },
  });
}

export async function GET(
  req: Request,
  { params }: { params: Promise<{ locale: string; adminPrefix: string; id: string }> },
): Promise<NextResponse> {
  const horsConsole = await refuserSiHorsConsole(params);
  if (horsConsole) return horsConsole;
  const session = await auth();
  if (!session?.user?.id) return refus(401, "Session expirée : reconnectez-vous.");
  const role = (session.user as { role?: string }).role ?? "";
  if (!peutEngager(role, "contresigner")) return refus(403, "Réservé aux administrateurs.");
  const { id } = await params;
  if (!UUID.test(id)) return refus(404, "Avenant introuvable.");
  const demande = new URL(req.url).searchParams.get("quel");
  const quel: PieceAvenant =
    demande === "contrat" || demande === "preuve" || demande === "fiche" ? demande : "avenant";
  // `?ligne=<uuid>` (contrat 2.11 allumé, « Mes documents » liste chaque avenant) : une ligne précise de CET
  // apporteur ; `lirePdfAvenant` l'ignore interrupteur éteint. Toute autre valeur : ignorée.
  const ligne = new URL(req.url).searchParams.get("ligne");
  const ligneId = ligne && UUID.test(ligne) ? ligne.toLowerCase() : null;
  const pdf = ligneId
    ? await lirePdfAvenant(id.toLowerCase(), quel, ligneId)
    : await lirePdfAvenant(id.toLowerCase(), quel);
  if (!pdf) return refus(404, "Avenant introuvable.");
  // Le nom du fichier seulement : une lecture en panne ne prive pas du document.
  const version = await versionCibleDeLaPiece(id.toLowerCase(), ligneId ?? undefined).catch(
    () => null,
  );
  const noms = version === "2.13" ? NOMS_FICHIER_2_13 : NOMS_FICHIER;
  return new NextResponse(pdf as unknown as BodyInit, {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${noms[quel]}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex",
    },
  });
}
