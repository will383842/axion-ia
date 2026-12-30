/**
 * Ouvrir une pièce d'apporteur depuis la console (réseau d'apporteurs, démarrage manuel).
 *
 * Lecture seule : administrateurs, responsable qualité et secrétariat (04/12/2026) ; pièces d'identité et RIB. La photo demande en plus
 * le même droit que la fiche (`peutVoirPhotoApporteur`) : sans lui, 403. Hors couple
 * (pièce, apporteur) : 404. Un fichier ne sort qu'avec un verdict antivirus « sain »
 * (409 infecté, 503 antivirus indisponible), comme les documents de projet. Servi
 * en ligne pour être lu dans le navigateur (PDF, JPG, PNG seulement, contrôlés au
 * dépôt), sous une politique de sécurité qui interdit tout script (images ; un PDF part sans `sandbox`,
 * que Chrome n'affiche pas).
 */

import { NextResponse } from "next/server";

import { auth } from "@/auth";
import { entetesPiece } from "@/features/apporteurs-reseau/entetes-piece";
import { lireOctetsPiece } from "@/features/apporteurs-reseau/requetes-console";
import { signalerErreurReseau } from "@/features/apporteurs-reseau/signaler";
import { prisma } from "@/lib/prisma";
import { analyserOctets } from "@/server/careers/clamav";
import { MESSAGE_TROP_GROS, noterVerdict } from "@/server/securite/fichiers-a-controler";
import { refuserSiHorsConsole } from "@/server/auth/garde-route-console";
import {
  peutLireContratEtPiecesApporteur,
  peutVoirPhotoApporteur,
} from "@/server/auth/habilitations";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TYPES = new Set(["application/pdf", "image/jpeg", "image/png"]);
const SANS_CACHE = {
  "Content-Type": "text/plain; charset=utf-8",
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex",
};

function refus(statut: number, texte: string): NextResponse {
  return new NextResponse(texte, { status: statut, headers: SANS_CACHE });
}

export async function GET(
  _req: Request,
  {
    params,
  }: { params: Promise<{ locale: string; adminPrefix: string; id: string; pieceId: string }> },
): Promise<NextResponse> {
  const horsConsole = await refuserSiHorsConsole(params);
  if (horsConsole) return horsConsole;
  const session = await auth();
  if (!session?.user?.id) return refus(401, "Session expirée : reconnectez-vous.");
  const role = (session.user as { role?: string }).role ?? "";
  if (!peutLireContratEtPiecesApporteur(role))
    return refus(403, "Accès réservé à l'administration, à la qualité et au secrétariat.");
  const { id, pieceId } = await params;
  if (!UUID.test(id) || !UUID.test(pieceId)) return refus(404, "Pièce introuvable.");
  const p = await lireOctetsPiece(id.toLowerCase(), pieceId.toLowerCase());
  if (!p || !TYPES.has(p.typeMime)) return refus(404, "Pièce introuvable.");
  if (p.type === "photo" && !peutVoirPhotoApporteur(role))
    return refus(403, "Réservé aux administrateurs.");
  const verdict = await analyserOctets(p.octets, 30_000, "pièce d'apporteur, à l'ouverture");
  // Un fichier « à contrôler » perd sa marque sur un verdict sain ; bloqué, il le reste.
  const suite = await noterVerdict("PieceApporteur", pieceId.toLowerCase(), verdict);
  if (suite === "infecte") return refus(409, "L'antivirus a trouvé un risque dans ce fichier.");
  if (suite === "trop_gros") return refus(409, MESSAGE_TROP_GROS);
  if (suite === "muet") {
    return refus(
      503,
      "La vérification antivirus est momentanément indisponible. Réessayez dans quelques minutes.",
    );
  }
  // Trace de l'ouverture (qui, quelle pièce, quel type) : jamais bloquante, jamais de nom de fichier.
  try {
    await prisma.activityLog.create({
      data: {
        adminUserId: UUID.test(session.user.id) ? session.user.id : null,
        action: "apporteur_reseau.piece_ouverte",
        targetType: "apporteur_reseau",
        targetId: id.toLowerCase(),
        changes: { pieceId: pieceId.toLowerCase(), type: p.type, role },
      },
    });
  } catch (err) {
    signalerErreurReseau("apporteurs-piece:ouverture-journal", err);
  }
  return new NextResponse(p.octets as unknown as BodyInit, {
    status: 200,
    headers: entetesPiece(p.typeMime, p.nomFichier, p.octets.length),
  });
}
